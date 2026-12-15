// Manda por Telegram el ranking de playas del día. Lo corre GitHub Actions cada mañana.
// Variables de entorno:
//   TELEGRAM_TOKEN    token del bot (de @BotFather)
//   TELEGRAM_CHAT_ID  id del grupo o chat donde publicar
//   SITE_URL          link de la página (opcional)
//   FIREBASE_URL      base de los me gusta (opcional, para contar los de ayer)
//   DRY_RUN=1         muestra el mensaje en pantalla y no lo envía
import "../playas.js";

const P = globalThis.PLAYAS;
const { TELEGRAM_TOKEN, TELEGRAM_CHAT_ID, SITE_URL, FIREBASE_URL, DRY_RUN } = process.env;
const FROM = 10, TO = 19; // horas de playa que se tienen en cuenta

function fecha(day) {
  const [y, m, d] = day.split("-").map(Number);
  const s = new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("es-UY", { weekday: "long", day: "numeric", month: "numeric", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

async function likesDeAyer(today) {
  if (!FIREBASE_URL) return null;
  const [y, m, d] = today.split("-").map(Number);
  const ayer = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  try {
    const r = await fetch(FIREBASE_URL.replace(/\/+$/, "") + "/likes/" + ayer + ".json");
    if (!r.ok) return null;
    const o = (await r.json()) || {};
    const top = Object.entries(o).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0];
    if (!top) return null;
    const b = P.BEACHES.find(x => x.id === top[0]);
    return b ? `${b.name} (${top[1]} ${top[1] === 1 ? "voto" : "votos"})` : null;
  } catch { return null; }
}

export async function armarMensaje() {
  const today = P.nowLocal().slice(0, 10);
  const H = (await P.fetchForecast()).filter(h => h.day === today && h.hour >= FROM && h.hour <= TO);
  if (!H.length) throw new Error("No hay pronóstico para hoy");

  // Para cada playa, su mejor hora del día
  const mejores = P.BEACHES.map(b => {
    let best = null;
    for (const h of H) { const s = P.scoreBeach(b, h); if (!best || s.total > best.s.total) best = { s, h }; }
    return best;
  }).sort((a, b) => b.s.total - a.s.total);

  const top = mejores[0], h = top.h;
  const lineas = [
    `Playas de La Paloma · ${fecha(today)}`,
    "",
    `Mejor opción: ${top.s.b.name}, ${top.s.total} puntos (${P.label(top.s.total)}) a las ${h.hour} h`,
    `Viento ${P.dirName(h.wd)} ${Math.round(h.ws)} km/h · ` + (h.wh != null ? `olas ${P.m1(h.wh)} m ${P.dirName(h.wvd)} · ` : "") + `${Math.round(h.t)}°C · nubes ${h.cc}%` + (h.pp > 30 ? ` · lluvia ${h.pp}%` : ""),
    "",
    "Ranking del día (mejor hora de cada playa):",
    ...mejores.slice(0, 6).map((x, i) => `${i + 1}. ${x.s.b.name}: ${x.s.total} a las ${x.h.hour} h`)
  ];
  const ayer = await likesDeAyer(today);
  if (ayer) lineas.push("", `La más votada ayer: ${ayer}`);
  if (SITE_URL) lineas.push("", `Detalle por hora: ${SITE_URL}`);
  return lineas.join("\n");
}

async function enviar(texto) {
  const r = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: texto, disable_web_page_preview: true })
  });
  const j = await r.json();
  if (!j.ok) throw new Error("Telegram respondió: " + JSON.stringify(j));
}

const texto = await armarMensaje();
console.log(texto);
if (DRY_RUN === "1") process.exit(0);
if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) { console.error("Faltan TELEGRAM_TOKEN o TELEGRAM_CHAT_ID"); process.exit(1); }
await enviar(texto);
console.log("Mensaje enviado.");
