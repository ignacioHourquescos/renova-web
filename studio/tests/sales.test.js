import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import { validateSale, offlineCsv } from "../shared/sales.js";
import { assertLocalSalesRequest } from "../server/sales.js";

const now = Date.parse("2026-12-04T15:00:00Z");
const lead = { reference: "RN-123456789012345678901234", status: "vendido", gclid: "test_gclid", clickCapturedAt: "2026-12-01T15:00:00Z", saleAt: "2026-12-03T15:00:00Z", saleValue: 12345.67 };
test("venta requiere importe positivo, fecha válida y estado permitido", () => {
  assert.equal(validateSale(lead, now).saleValue, 12345.67);
  for (const input of [{ ...lead, saleValue: 0 }, { ...lead, saleValue: "NaN" }, { ...lead, saleValue: 1.001 }, { ...lead, saleAt: "2027-01-01" }, { status: "comprado" }]) assert.throws(() => validateSale(input, now));
  assert.equal(validateSale({ status: "cotizado", saleValue: 999 }, now).saleValue, null);
});
test("CSV usa fecha Argentina, importe decimal e ID estable; excluye ventas no atribuibles", () => {
  const result = offlineCsv([lead, { ...lead, reference: "sin-id", gclid: "" }, { ...lead, reference: "viejo", clickCapturedAt: "2026-01-01" }, { ...lead, reference: "antes", saleAt: "2026-11-01" }, { ...lead, reference: "sin-venta", status: "cotizado" }], now);
  assert.equal(result.count, 1);
  assert.equal(result.excluded.length, 3);
  assert.match(result.csv, /2026-12-03 12:00:00-0300/);
  assert.match(result.csv, /"12345.67","ARS","RN-123456789012345678901234"/);
  assert.equal(offlineCsv([lead], now).csv, offlineCsv([lead], now).csv);
});
test("API de ventas rechaza red externa, origen ajeno y peticiones sin cabecera", () => {
  const req = { headers: { host: "localhost:5173", origin: "http://localhost:5173", "x-renova-sales": "1" }, socket: { remoteAddress: "127.0.0.1" } };
  assert.doesNotThrow(() => assertLocalSalesRequest(req));
  assert.throws(() => assertLocalSalesRequest({ ...req, headers: { ...req.headers, origin: "https://otro.example" } }));
  assert.throws(() => assertLocalSalesRequest({ ...req, socket: { remoteAddress: "192.168.0.2" } }));
  assert.throws(() => assertLocalSalesRequest({ ...req, headers: { host: "localhost:5173" } }));
});
const source = fs.readFileSync(new URL("../../views/js/sales-tracking.js", import.meta.url), "utf8");
function browser({ enabled = true, search = "?gclid=test_gclid&utm_campaign=mayorista", stored = "{}", ok = true } = {}) {
  let click;
  const writes = [];
  const context = {
    window: { __RENOVA_SALES_CONFIG__: { enabled, slugs: ["distribuidor-de-aceites-lubricantes"], phone: "5491140565047" }, __LANDING_FIREBASE_CONFIG__: { apiKey: "public", projectId: "test-project" } },
    location: { pathname: "/distribuidor-de-aceites-lubricantes/", search },
    localStorage: { getItem: () => stored, setItem: () => {} }, URL, URLSearchParams, Uint8Array,
    crypto: { getRandomValues: bytes => bytes.fill(42) },
    console: { warn() {} },
    document: { addEventListener: (_, callback) => { click = callback; } },
    fetch: async (url, options) => { writes.push(JSON.parse(options.body)); return { ok, status: ok ? 200 : 403 }; }
  };
  vm.runInNewContext(source, context);
  return { writes, click(href) { const link = { href }; if (click) click({ target: { closest: () => link } }); return link.href; } };
}
test("tracking desactivado no modifica enlaces ni escribe datos", () => {
  const page = browser({ enabled: false });
  const href = "https://wa.me/5491140565047?text=Hola";
  assert.equal(page.click(href), href); assert.equal(page.writes.length, 0);
});
test("referencia consistente, enlace no bloqueado, sin duplicar escrituras", async () => {
  const page = browser();
  const href = "https://wa.me/5491140565047?text=Hola";
  const first = page.click(href);
  const second = page.click(first);
  assert.equal(first, second);
  assert.match(new URL(first).searchParams.get("text"), /^Hola\nConsulta: RN-[A-F0-9]{24}$/);
  assert.equal(page.writes.length, 1);
  const write = page.writes[0].writes[0];
  assert.equal(write.update.fields.gclid.stringValue, "test_gclid");
  assert.equal(write.update.fields.status.stringValue, "clic_whatsapp");
  assert.equal(write.currentDocument.exists, false);
  assert.equal(write.updateTransforms[0].setToServerValue, "REQUEST_TIME");
  await new Promise(resolve => setImmediate(resolve));
  page.click(href); assert.equal(page.writes.length, 1);
});
test("no modifica otros teléfonos, protocolos ni enlaces; falla de red permite WhatsApp", () => {
  const page = browser({ ok: false });
  for (const href of ["https://example.com/", "https://wa.me/5491111111111", "http://wa.me/5491140565047"]) assert.equal(page.click(href), href);
  assert.equal(page.writes.length, 0);
  assert.match(page.click("https://wa.me/5491140565047"), /Consulta/);
});
test("atribución vencida no se exporta como un clic nuevo", () => {
  const page = browser({ search: "", stored: JSON.stringify({ gclid: "expired", capturedAt: 1 }) });
  page.click("https://wa.me/5491140565047");
  assert.equal(page.writes[0].writes[0].update.fields.gclid, undefined);
});
