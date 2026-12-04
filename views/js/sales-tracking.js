(function () {
  "use strict";
  var options = window.__RENOVA_SALES_CONFIG__;
  var config = window.__LANDING_FIREBASE_CONFIG__;
  var slug = location.pathname.split("/").filter(Boolean)[0];
  if (!options || !options.enabled || !config || options.slugs.indexOf(slug) < 0) return;
  if (window.__renovaSalesBound) return;
  window.__renovaSalesBound = true;
  var key = "renova:sales:attribution:v1";
  var now = Date.now();
  var attribution = {};
  try { attribution = JSON.parse(localStorage.getItem(key) || "{}"); } catch (_) {}
  if (!attribution || now - attribution.capturedAt > 90 * 86400000 || !Number.isFinite(attribution.capturedAt) || attribution.capturedAt > now) attribution = {};
  var params = new URLSearchParams(location.search);
  // A new advertising click replaces the previous attribution; organic returns keep it.
  if (params.has("gclid") || params.has("gbraid") || params.has("wbraid") || params.has("utm_source")) {
    attribution = { capturedAt: now };
    ["gclid", "gbraid", "wbraid", "utm_source", "utm_medium", "utm_campaign"].forEach(function (name) {
      var value = params.get(name) || "";
      if (/^[A-Za-z0-9_.~+%-]{1,300}$/.test(value)) attribution[name] = value;
    });
    try { localStorage.setItem(key, JSON.stringify(attribution)); } catch (_) {}
  }
  var id = "";
  var saved = false;
  var pending = false;
  function reference() {
    if (!id) {
      var bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      id = "RN-" + Array.from(bytes, function (byte) { return byte.toString(16).padStart(2, "0"); }).join("").toUpperCase();
    }
    return id;
  }
  function record() {
    if (saved || pending) return;
    pending = true;
    var data = { reference: reference(), landing: slug, status: "clic_whatsapp" };
    ["gclid", "gbraid", "wbraid", "utm_source", "utm_medium", "utm_campaign"].forEach(function (name) {
      if (typeof attribution[name] === "string" && /^[A-Za-z0-9_.~+%-]{1,300}$/.test(attribution[name])) data[name] = attribution[name];
    });
    if (attribution.capturedAt) data.clickCapturedAt = new Date(attribution.capturedAt).toISOString();
    var fields = {};
    Object.keys(data).forEach(function (name) { fields[name] = { stringValue: data[name] }; });
    var name = "projects/" + config.projectId + "/databases/(default)/documents/sales_leads/" + id;
    fetch("https://firestore.googleapis.com/v1/projects/" + config.projectId + "/databases/(default)/documents:commit?key=" + encodeURIComponent(config.apiKey), {
      method: "POST", keepalive: true, headers: { "content-type": "application/json" },
      body: JSON.stringify({ writes: [{ update: { name: name, fields: fields }, currentDocument: { exists: false }, updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }] }] })
    }).then(function (response) {
      if (response.ok || response.status === 409) saved = true;
      else console.warn("No se pudo registrar la referencia de consulta. WhatsApp sigue disponible.");
    }).catch(function () { console.warn("Consulta sin registrar por falta de conexión."); }).finally(function () { pending = false; });
  }
  // Capture phase also handles links changed later by landing-live.js.
  document.addEventListener("click", function (event) {
    var link = event.target.closest && event.target.closest("a[href]");
    if (!link) return;
    var url;
    try { url = new URL(link.href); } catch (_) { return; }
    var phone = url.hostname === "wa.me" ? url.pathname.replace(/\D/g, "") : /^(api|web)\.whatsapp\.com$/.test(url.hostname) ? url.searchParams.get("phone") : "";
    if (url.protocol !== "https:" || phone !== options.phone) return;
    try {
      var message = (url.searchParams.get("text") || "Hola, quiero cotizar por mayor.").replace(/\s*Consulta: RN-[A-F0-9]{24}/g, "");
      url.searchParams.set("text", message + "\nConsulta: " + reference());
      link.href = url.toString();
      record();
    } catch (_) { /* Never block the original WhatsApp link. */ }
  }, true);
})();
