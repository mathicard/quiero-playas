// Herramienta de una sola vez: abre las páginas del Ministerio de Ambiente con un navegador real
// y anota de dónde cargan sus datos (pedidos de red), para después leerlos directamente.
// Lo corre el workflow "Descubrir fuentes" y guarda el resultado en data/descubrimiento.json.
import { chromium } from "playwright";
import fs from "node:fs";

const PAGINAS = [
  { id: "floraciones", url: "https://www.ambiente.gub.uy/visualizador/reporte.php?vis=reportes" },
  { id: "banderas", url: "https://www.ambiente.gub.uy/red-monitoreo/" }
];
const ROBOTS = "https://www.ambiente.gub.uy/robots.txt";

const out = { fecha: new Date().toISOString(), robots: null, paginas: [] };
try { const r = await fetch(ROBOTS); out.robots = { status: r.status, texto: (await r.text()).slice(0, 3000) }; } catch (e) { out.robots = { error: String(e) }; }

const browser = await chromium.launch();
for (const p of PAGINAS) {
  const page = await browser.newPage({ userAgent: "QuieroPlayas/1.0 (+https://mathicard.github.io/quiero-playas/)" });
  const pedidos = [];
  page.on("response", async res => {
    const req = res.request(), tipo = req.resourceType();
    if (!["xhr", "fetch", "script", "document", "other"].includes(tipo)) return;
    const ct = res.headers()["content-type"] || "";
    let muestra = "";
    if (/json|xml|text|javascript|csv/i.test(ct)) { try { muestra = (await res.text()).slice(0, 1500); } catch {} }
    pedidos.push({ tipo, metodo: req.method(), url: req.url(), status: res.status(), ct, cuerpo: req.postData()?.slice(0, 500) || null, muestra });
  });
  let error = null;
  try { await page.goto(p.url, { waitUntil: "networkidle", timeout: 60000 }); await page.waitForTimeout(5000); } catch (e) { error = String(e); }
  let html = ""; try { html = (await page.content()).slice(0, 20000); } catch {}
  let texto = ""; try { texto = (await page.innerText("body")).slice(0, 6000); } catch {}
  out.paginas.push({ ...p, error, pedidos, texto, html });
  await page.close();
}
await browser.close();
fs.mkdirSync("data", { recursive: true });
fs.writeFileSync("data/descubrimiento.json", JSON.stringify(out, null, 2));
console.log(out.paginas.map(p => `${p.id}: ${p.pedidos.length} pedidos${p.error ? " · error: " + p.error : ""}`).join("\n"));
