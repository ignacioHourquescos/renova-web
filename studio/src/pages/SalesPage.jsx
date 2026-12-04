import { useEffect, useState } from "react";
import { SALES_STATES } from "../../shared/sales.js";

const labels = { clic_whatsapp: "Clic en WhatsApp", contactado: "Contacto recibido", calificado: "Consulta calificada", cotizado: "Cotización enviada", vendido: "Venta concretada", descartado: "Descartado" };
async function request(path, options = {}) {
  const response = await fetch(`/api/sales${path}`, { ...options, headers: { "x-renova-sales": "1", "content-type": "application/json" }, cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "No se pudo completar la operación");
  return data;
}
function localDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function Lead({ lead, saved }) {
  const [status, setStatus] = useState(lead.status);
  const [value, setValue] = useState(lead.saleValue || "");
  const [date, setDate] = useState(localDate(lead.saleAt));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setNote("");
    try {
      const data = await request(`/${lead.reference}`, { method: "PUT", body: JSON.stringify({ status, saleValue: value, saleAt: date ? new Date(date).toISOString() : "" }) });
      saved(data.lead); setNote("Guardado");
    } catch (error) { setNote(error.message); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} style={{ border: "1px solid #ddd", borderRadius: 12, padding: 20, margin: "16px 0" }}>
    <h2>{lead.reference}</h2>
    <p>{new Date(lead.createdAt).toLocaleString("es-AR")} · {lead.landing}</p>
    <p>Origen: {lead.gclid ? "Google Ads" : lead.utm_source || "Sin origen confirmado"} · {lead.utm_campaign || "Sin campaña informada"}</p>
    <label>Estado <select value={status} onChange={e => setStatus(e.target.value)}>{SALES_STATES.map(state => <option key={state} value={state}>{labels[state]}</option>)}</select></label>
    {status === "vendido" && <div style={{ display: "flex", flexWrap: "wrap", gap: 16, margin: "16px 0" }}>
      <label>Importe de la venta (ARS) <input required type="number" min="0.01" step="0.01" value={value} onChange={e => setValue(e.target.value)} /></label>
      <label>Fecha y hora de la venta <input required type="datetime-local" value={date} onChange={e => setDate(e.target.value)} /></label>
    </div>}
    <button disabled={busy} type="submit">{busy ? "Guardando…" : "Guardar estado"}</button> <span role="status">{note}</span>
  </form>;
}
export function SalesPage() {
  const [leads, setLeads] = useState([]);
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [excluded, setExcluded] = useState([]);
  async function load(search = "") {
    setBusy(true); setMessage("");
    try { const data = await request(search ? `?reference=${encodeURIComponent(search.trim().toUpperCase())}` : ""); setLeads(data.leads); }
    catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  useEffect(() => { load(); }, []);
  async function download() {
    setBusy(true); setMessage("");
    try {
      const data = await request("/export"); setExcluded(data.excluded);
      setMessage(`${data.count} ventas listas para importar. ${data.excluded.length} ventas requieren revisión. Este archivo no sube datos a Google Ads.`);
      if (!data.count) return;
      const url = URL.createObjectURL(new Blob([data.csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a"); link.href = url; link.download = "renova-ventas-google-ads.csv"; link.click(); URL.revokeObjectURL(url);
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  return <main style={{ maxWidth: 1000, padding: 24, margin: "auto" }}>
    <h1>Consultas y ventas</h1>
    <p>Buscá la referencia que llegó en WhatsApp y marcá el avance. Un clic todavía no es un contacto recibido.</p>
    <p>Se muestran las últimas 100 consultas. Podés buscar cualquier referencia anterior. La exportación revisa todas las ventas.</p>
    <form onSubmit={e => { e.preventDefault(); load(reference); }}>
      <label>Referencia de WhatsApp <input value={reference} onChange={e => setReference(e.target.value)} placeholder="RN-…" /></label>
      <button disabled={busy}>Buscar</button> <button disabled={busy} type="button" onClick={() => { setReference(""); load(); }}>Últimas consultas</button>
    </form>
    <p><button disabled={busy} onClick={download}>Descargar ventas para Google Ads</button></p>
    <p role="status">{message || (busy ? "Cargando…" : "")}</p>
    {excluded.length > 0 && <ul>{excluded.map(item => <li key={item.reference}>{item.reference}: {item.reason}</li>)}</ul>}
    {!busy && !leads.length && <p>No hay consultas para mostrar.</p>}
    {leads.map(lead => <Lead key={lead.reference + lead.status + lead.saleAt} lead={lead} saved={updated => setLeads(items => items.map(item => item.reference === updated.reference ? updated : item))} />)}
  </main>;
}
