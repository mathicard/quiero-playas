// Lee fuentes oficiales que no tienen una API documentada. Cada lectura es independiente:
// si una fuente cambia o no responde, se omite y el resto sigue funcionando.
//   - INUMET: pronóstico oficial de la zona Este (archivo de datos que usa su propio sitio)
//   - INUMET: advertencias vigentes que mencionen Rocha, La Paloma o La Pedrera (portada del sitio)
//   - Ministerio de Ambiente: comunicados recientes sobre cianobacterias en la zona
// Uso directo: node bot/fuentes.mjs data/oficial.json  (guarda el resultado en ese archivo)

const UA = { "User-Agent": "QuieroPlayas/1.0 (+https://mathicard.github.io/quiero-playas/)" };
const ZONA = /rocha|la paloma|la pedrera|laguna de rocha|garz[oó]n|castillos|valizas|cabo polonio|aguas dulces|punta del diablo/i;
const DIAS_CIANO = 21;

async function texto(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(url + " respondió " + r.status);
  return r.text();
}
const frase = s => limpio(s).replace(/[.\s]+$/, "");
const limpio = s => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

// Pronóstico oficial de INUMET para la zona Este
export async function inumetPronostico() {
  const j = JSON.parse(await texto("https://www.inumet.gub.uy/reportes/pronosticos/pronosticoV4.json"));
  const items = (j.items || []).filter(it => limpio(it.zonaLarga).toLowerCase() === "este");
  return items.filter(it => it.diaMasN >= 0 && it.diaMasN <= 2).map(it => ({
    dia: it.diaMasN === 0 ? "hoy" : it.diaMasN === 1 ? "mañana" : "después",
    grupo: limpio(it.grupo),
    min: it.tempMin ?? null, max: it.tempMax ?? null,
    partes: (it.subgrupos || []).sort((a, b) => (a.orden || 0) - (b.orden || 0)).map(s => ({
      momento: limpio(s.subgrupo) || (s.orden === 1 ? "Mañana" : "Tarde y noche"),
      cielo: frase(s.descripcion), evolucion: frase(s.evolucion), extra: frase(s.descripcionExtra), viento: frase(s.vientos)
    }))
  }));
}

// Advertencias de INUMET: vienen dentro de la portada como variables de JavaScript
export async function inumetAdvertencias() {
  const html = await texto("https://www.inumet.gub.uy/");
  const out = [];
  for (const m of html.matchAll(/var\s+(aviso|alerta|advertencia)\w*\s*=\s*([\[{][\s\S]*?[\]}])\s*;/gi)) {
    let data; try { data = JSON.parse(m[2]); } catch { continue; }
    const lista = Array.isArray(data) ? data : [data];
    for (const a of lista) {
      const s = JSON.stringify(a);
      if (!ZONA.test(s)) continue;
      const pick = (...ks) => { for (const k of ks) for (const key of Object.keys(a || {})) if (key.toLowerCase().includes(k) && a[key] && typeof a[key] !== "object") return limpio(a[key]); return ""; };
      out.push({
        tipo: m[1].toLowerCase(),
        fenomeno: pick("fenomeno", "fenómeno", "titulo", "evento"),
        nivel: pick("nivel", "color", "severidad"),
        desde: pick("comienzo", "inicio", "desde"),
        url: "https://www.inumet.gub.uy/"
      });
    }
  }
  return out;
}

// Comunicados del Ministerio de Ambiente sobre cianobacterias en la zona, de las últimas semanas
export async function cianobacterias(hoy = new Date()) {
  const base = "https://www.gub.uy";
  const html = await texto(base + "/ministerio-ambiente/comunicacion/comunicados");
  const out = [], vistos = new Set();
  // Cada comunicado: fecha dd/mm/aaaa y un enlace con el título
  const re = /(\d{2})\/(\d{2})\/(\d{4})[\s\S]{0,600}?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  for (const m of html.matchAll(re)) {
    const titulo = limpio(m[5]);
    if (!/cianobacteri|floraci/i.test(titulo) || !ZONA.test(titulo)) continue;
    const fecha = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
    if ((hoy - fecha) / 86400000 > DIAS_CIANO) continue;
    const url = m[4].startsWith("http") ? m[4] : base + m[4];
    if (vistos.has(url)) continue; vistos.add(url);
    out.push({ titulo, fecha: `${m[1]}/${m[2]}/${m[3]}`, url });
  }
  return out;
}

export async function obtenerFuentes() {
  const [p, a, c] = await Promise.allSettled([inumetPronostico(), inumetAdvertencias(), cianobacterias()]);
  const err = r => r.status === "rejected" ? String(r.reason?.message || r.reason).slice(0, 200) : null;
  return {
    actualizado: new Date().toISOString(),
    inumet: { pronostico: p.status === "fulfilled" ? p.value : [], advertencias: a.status === "fulfilled" ? a.value : [] },
    cianobacterias: c.status === "fulfilled" ? c.value : [],
    errores: { pronostico: err(p), advertencias: err(a), cianobacterias: err(c) }
  };
}

// Ejecutado directamente: guarda el resultado en un archivo (solo cambia la fecha si cambió el contenido)
if (import.meta.url === `file://${process.argv[1]}`) {
  const fs = await import("node:fs");
  const destino = process.argv[2] || "data/oficial.json";
  const nuevo = await obtenerFuentes();
  let viejo = null; try { viejo = JSON.parse(fs.readFileSync(destino, "utf8")); } catch {}
  const sinFecha = o => JSON.stringify({ ...o, actualizado: null });
  if (viejo && sinFecha(viejo) === sinFecha(nuevo)) { console.log("Sin cambios en las fuentes oficiales."); process.exit(0); }
  fs.mkdirSync(destino.split("/").slice(0, -1).join("/") || ".", { recursive: true });
  fs.writeFileSync(destino, JSON.stringify(nuevo, null, 2) + "\n");
  console.log(JSON.stringify(nuevo, null, 2));
}
