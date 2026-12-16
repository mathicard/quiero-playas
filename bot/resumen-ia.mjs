// Escribe con IA la "Recomendación del día" de la página y la guarda en data/resumen.json.
// Usa la API gratuita de Google Gemini. Si no hay GEMINI_API_KEY, no hace nada y la página
// muestra el resumen automático que arma sola.
// Variables de entorno:
//   GEMINI_API_KEY  clave de https://aistudio.google.com/apikey (gratis)
//   GEMINI_MODEL    opcional, por defecto gemini-2.5-flash
//   DRY_RUN=1       muestra lo que pediría y no llama a la IA
import { readFile, writeFile } from "node:fs/promises";
import "../playas.js";

const P = globalThis.PLAYAS;
const { GEMINI_API_KEY, DRY_RUN } = process.env;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const SALIDA = process.argv[2] || "data/resumen.json";

if (!GEMINI_API_KEY && DRY_RUN !== "1") { console.log("Sin GEMINI_API_KEY: la página usa el resumen automático."); process.exit(0); }

const f = await P.fetchForecast(2);
const hoy = P.nowLocal().slice(0, 10), ahora = P.nowLocal().slice(0, 13);
const hs = f.filter(h => h.day === hoy && h.hour >= 10 && h.hour <= 18 && h.time.slice(0, 13) >= ahora);
if (hs.length < 2) { console.log("Ya no quedan horas de playa hoy."); process.exit(0); }

const filas = hs.map(h => {
  const r = P.rankAt(P.BEACHES, h, "sol");
  const w = P.weatherFor(r[0].b, h);
  return { hora: h.hour, playa: r[0].b.name, puntaje: r[0].total, temp: Math.round(w.t), viento: Math.round(w.ws) + " km/h del " + P.dirName(w.wd), nubes: Math.round(w.cc) + "%", lluvia: Math.round(w.pp) + "%", uv: Math.round(w.uv || 0), olas: w.wh != null ? w.wh.toFixed(1) + " m" : "sin dato" };
});
let aviso = "";
try { const o = JSON.parse(await readFile("data/oficial.json", "utf8")); aviso = (o.inumet?.advertencias || []).map(a => a.fenomeno || "advertencia").join(", "); } catch {}

const prompt = `Sos el que recomienda playa en La Paloma y La Pedrera (Rocha, Uruguay). Escribí la recomendación de hoy para tomar sol y bañarse, en español rioplatense (voseo), claro y cálido, en 3 oraciones como máximo y sin listas, sin emojis y sin rayas largas. Decí cuál es la mejor playa y en qué horario, cómo va a estar el viento, el cielo y la temperatura, y avisá solo lo que importe (lluvia, UV alto, viento fuerte). Usá únicamente estos datos y no inventes nada. Puntaje de 0 a 100 (80 o más es ideal, 60 o más buena, 40 o más regular).
Mejor playa hora por hora hoy: ${JSON.stringify(filas)}
Advertencias oficiales de INUMET: ${aviso || "ninguna"}`;

if (DRY_RUN === "1") { console.log(prompt); process.exit(0); }

try {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.4, maxOutputTokens: 400 } })
  });
  const j = await r.json();
  if (!r.ok) throw new Error("Gemini respondió " + r.status + ": " + JSON.stringify(j).slice(0, 300));
  const texto = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").replace(/—|–/g, ",").replace(/\s+/g, " ").trim();
  if (texto.length < 40 || texto.length > 700) throw new Error("Respuesta rara: " + texto.slice(0, 200));
  await writeFile(SALIDA, JSON.stringify({ fecha: hoy, texto, modelo: MODEL, actualizado: new Date().toISOString() }, null, 1) + "\n");
  console.log(texto);
} catch (e) {
  console.error("No se pudo escribir el resumen con IA, queda el automático:", e.message);
}
