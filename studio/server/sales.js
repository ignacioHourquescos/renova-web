import { api, decodeFields, encodeFields } from "./firestore.js";
import { validateSale, offlineCsv } from "../shared/sales.js";

const REF = /^RN-[A-F0-9]{24}$/;
export function assertLocalSalesRequest(req) {
  const host = String(req.headers.host || "");
  const remote = req.socket.remoteAddress;
  const origin = req.headers.origin;
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remote) ||
      req.headers["x-renova-sales"] !== "1" ||
      (origin && origin !== `http://${host}`)) {
    throw Object.assign(new Error("El registro de ventas solo se usa desde el editor local"), { status: 403 });
  }
}
export async function readSales(reference = "") {
  if (reference) {
    if (!REF.test(reference)) throw Object.assign(new Error("Referencia inválida"), { status: 400 });
    const doc = await api("GET", `documents/sales_leads/${reference}`);
    return doc ? [decodeFields(doc.fields)] : [];
  }
  const result = await api("POST", "documents:runQuery", { structuredQuery: {
    from: [{ collectionId: "sales_leads" }], orderBy: [{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }], limit: 100
  } });
  return (result || []).filter(row => row.document).map(row => decodeFields(row.document.fields));
}
export async function updateSale(reference, input) {
  const [old] = await readSales(reference);
  if (!old) throw Object.assign(new Error("No existe esa consulta"), { status: 404 });
  let update;
  try { update = validateSale(input); } catch (error) { error.status = 400; throw error; }
  if (update.saleAt && Date.parse(update.saleAt) < Date.parse(old.createdAt)) throw Object.assign(new Error("La venta no puede ser anterior a la consulta"), { status: 400 });
  const fields = encodeFields({ ...update, updatedAt: new Date().toISOString() });
  const mask = Object.keys(fields).map(key => `updateMask.fieldPaths=${key}`).join("&");
  await api("PATCH", `documents/sales_leads/${reference}?${mask}&currentDocument.exists=true`, { fields });
  return { ...old, ...update };
}
export async function exportSales() {
  // Paginated collection read prevents silently exporting only the first 100 leads.
  const leads = [];
  let token = "";
  do {
    const data = await api("GET", `documents/sales_leads?pageSize=200${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`);
    if (!data) break;
    leads.push(...(data.documents || []).map(doc => decodeFields(doc.fields)));
    token = data.nextPageToken || "";
  } while (token);
  return offlineCsv(leads);
}
