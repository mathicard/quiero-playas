// Herramienta de una sola vez: averigua de dónde cargan sus datos las páginas del Ministerio de Ambiente.
// Segunda versión: también anota las imágenes del mapa (pedidos WMS), lee el código del visor,
// y prueba el servicio de mapas que use el propio visor para pedir los datos de la capa de floraciones.
// Se identifica siempre como Quiero Playas y no reintenta páginas que rechazaron el acceso.
// Lo corre el workflow "Descubrir fuentes" y guarda el resultado en data/descubrimiento.json.
import { chromium } from "playwright";
import fs from "node:fs";

const UA = "QuieroPlayas/1.0 (+https://mathicard.github.io/quiero-playas/)";
const out = { fecha: new Date().toISOString(), version: 2, floraciones: {}, capas: {} };
const corto = (s, n = 3000) => String(s ?? "").slice(0, n);
async function bajar(url, opts = {}) {
  try { const r = await fetch(url, { headers: { "User-Agent": UA }, ...opts }); const t = await r.text(); return { url, status: r.status, ct: r.headers.get("content-type"), texto: t }; }
  catch (e) { return { url, error: String(e) }; }
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ userAgent: UA, locale: "es-UY", viewport: { width: 1280, height: 900 } });

// 1) Visor de floraciones: todos los pedidos, imágenes incluidas
{
  const page = await ctx.newPage(), pedidos = [];
  page.on("request", req => pedidos.push({ tipo: req.resourceType(), metodo: req.method(), url: req.url(), cuerpo: corto(req.postData(), 800) || null }));
  const respuestas = [];
  page.on("response", async res => {
    const ct = res.headers()["content-type"] || "";
    if (/json|xml|text\/plain|csv/i.test(ct)) { let m = ""; try { m = corto(await res.text(), 4000); } catch {} respuestas.push({ url: res.url(), status: res.status(), ct, muestra: m }); }
  });
  let error = null;
  try { await page.goto("https://www.ambiente.gub.uy/visualizador/reporte.php?vis=reportes", { waitUntil: "networkidle", timeout: 60000 }); await page.waitForTimeout(6000); }
  catch (e) { error = String(e); }
  // Clic en el centro del mapa, por si la capa responde con información del punto
  try { await page.mouse.click(640, 500); await page.waitForTimeout(4000); } catch {}
  out.floraciones.visor = { error, pedidos: pedidos.filter(p => !/\.(css|woff2?|ttf|png|jpg|gif|svg)(\?|$)/i.test(p.url) || /wms|mapserv|geoserver|ows|getmap|tile/i.test(p.url)), respuestas };
  // Variables globales del visor que contengan direcciones de servicios
  try {
    out.floraciones.globales = await page.evaluate(() => {
      const res = {};
      for (const k of Object.keys(window)) {
        try { const v = window[k]; const s = typeof v === "string" ? v : (v && typeof v === "object" && !(v instanceof Node) ? JSON.stringify(v) : ""); if (s && /wms|wfs|mapserv|geoserver|ows|c945|floraci/i.test(s)) res[k] = s.slice(0, 2000); } catch {}
      }
      return res;
    });
  } catch (e) { out.floraciones.globales = { error: String(e) }; }
  await page.close();
}

// 2) Código del visor: direcciones y menciones de servicios de mapas
{
  const js = await bajar("https://www.ambiente.gub.uy/visualizador/js/olnuevo2.js");
  const t = js.texto || "";
  const urls = [...new Set((t.match(/https?:\/\/[^\s"'`)<>]+|['"`][^'"`\s]*(?:mapserv|geoserver|wms|wfs|ows|\.php)[^'"`\s]*['"`]/gi) || []))].slice(0, 200);
  const contexto = [];
  for (const m of t.matchAll(/(wms|wfs|mapserv|geoserver|getfeatureinfo|typename|layers\s*:|\.php)/gi)) { contexto.push(t.slice(Math.max(0, m.index - 200), m.index + 300)); if (contexto.length > 60) break; }
  out.floraciones.codigo = { status: js.status, largo: t.length, urls, contexto };
}

// 3) Listado de geoservicios del Ministerio
{
  const r = await bajar("https://www.ambiente.gub.uy/oan/listado-de-capas/");
  const t = r.texto || "";
  const trozos = [];
  for (const m of t.matchAll(/floraci|c945|wfs|wms/gi)) { trozos.push(t.slice(Math.max(0, m.index - 300), m.index + 400).replace(/\s+/g, " ")); if (trozos.length > 40) break; }
  out.capas = { status: r.status, error: r.error, trozos };
}

// 4) Probar solo los servicios de mapas que aparecen en el visor o en el listado oficial de geoservicios
{
  const cand = new Set();
  const todo = JSON.stringify(out);
  for (const m of todo.matchAll(/https?:\/\/[^\s"'\\<>]*(?:mapserv|geoserver|wms|wfs|ows|cgi-bin)[^\s"'\\<>]*/gi)) cand.add(m[0].split(/[?#]/)[0]);
  const pruebas = [];
  for (const base of [...cand].slice(0, 15)) {
    const sep = base.includes("?") ? "&" : "?";
    const caps = await bajar(base + sep + "service=WFS&request=GetCapabilities");
    const t = caps.texto || "";
    const tipos = [...t.matchAll(/<(?:wfs:)?Name>([^<]+)<\/(?:wfs:)?Name>/g)].map(m => m[1]);
    const flor = tipos.filter(n => /c945|floraci|alga/i.test(n));
    const p = { base, status: caps.status, error: caps.error, ct: caps.ct, cantidadCapas: tipos.length, capasFloraciones: flor, inicio: corto(t, 600) };
    for (const tn of flor.slice(0, 2)) {
      for (const fmt of ["application/json", "json", "geojson"]) {
        const g = await bajar(base + sep + `service=WFS&version=1.1.0&request=GetFeature&typeName=${encodeURIComponent(tn)}&maxFeatures=20&outputFormat=${fmt}`);
        p["datos_" + tn + "_" + fmt] = { status: g.status, ct: g.ct, muestra: corto(g.texto, 6000) };
        if (g.status === 200 && /json/i.test(g.ct || "")) break;
      }
    }
    pruebas.push(p);
  }
  out.floraciones.servicios = pruebas;
}

await browser.close();
fs.mkdirSync("data", { recursive: true });
fs.writeFileSync("data/descubrimiento.json", JSON.stringify(out, null, 2));
console.log("Listo. Servicios probados:", out.floraciones.servicios.map(s => `${s.base} (${s.status ?? s.error}, ${s.cantidadCapas} capas, floraciones: ${s.capasFloraciones.join(", ") || "ninguna"})`).join(" | "));
