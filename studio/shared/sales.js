export const SALES_STATES = ["clic_whatsapp", "contactado", "calificado", "cotizado", "vendido", "descartado"];
export const SALES_CONVERSION = "Renova - Venta offline";
export function validateSale(input, now = Date.now()) {
  if (!SALES_STATES.includes(input.status)) throw new Error("Estado inválido");
  const result = { status: input.status, saleValue: null, saleAt: "" };
  if (input.status === "vendido") {
    if (!["string", "number"].includes(typeof input.saleValue) || !String(input.saleValue).trim()) throw new Error("Ingresá un importe válido");
    const value = Number(input.saleValue);
    const date = Date.parse(input.saleAt);
    if (!Number.isFinite(value) || value <= 0 || value > 1e10 || Math.abs(value * 100 - Math.round(value * 100)) > 0.0001) throw new Error("Ingresá un importe positivo con hasta dos decimales");
    if (!Number.isFinite(date) || date > now) throw new Error("La fecha de venta es inválida o futura");
    result.saleValue = value;
    result.saleAt = new Date(date).toISOString();
  }
  return result;
}
function cell(value) {
  let text = String(value ?? "");
  // Also protect CSVs opened in a spreadsheet.
  if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
export function offlineCsv(leads, now = Date.now()) {
  const rows = [["Google Click ID", "Conversion Name", "Conversion Time", "Conversion Value", "Conversion Currency", "Order ID"]];
  const excluded = [];
  for (const lead of leads) {
    if (lead.status !== "vendido") continue;
    const clickAt = Date.parse(lead.clickCapturedAt);
    const soldAt = Date.parse(lead.saleAt);
    let reason = "";
    if (!/^[A-Za-z0-9_.~+%-]{1,300}$/.test(lead.gclid || "")) reason = "Sin GCLID: requiere otro método de atribución";
    else if (!Number.isFinite(clickAt) || now - clickAt >= 90 * 86400000) reason = "Clic sin fecha válida o fuera de 90 días";
    else if (!Number.isFinite(soldAt) || soldAt < clickAt || soldAt > now || !(lead.saleValue > 0)) reason = "Revisar fecha o importe de la venta";
    if (reason) { excluded.push({ reference: lead.reference, reason }); continue; }
    const date = new Date(soldAt - 3 * 3600000).toISOString().slice(0, 19).replace("T", " ") + "-0300";
    rows.push([lead.gclid, SALES_CONVERSION, date, Number(lead.saleValue).toFixed(2), "ARS", lead.reference]);
  }
  return { csv: rows.map(row => row.map(cell).join(",")).join("\r\n"), count: rows.length - 1, excluded };
}
