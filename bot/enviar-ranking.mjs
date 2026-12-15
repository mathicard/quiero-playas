// Manda por Telegram la mejor playa hora por hora. Lo corre GitHub Actions dos veces por día.
// Variables de entorno:
//   TELEGRAM_TOKEN    token del bot (de @BotFather)
//   TELEGRAM_CHAT_ID  id del grupo o chat donde publicar
//   SITE_URL          link de la página (opcional)
//   FIREBASE_URL      base de los me gusta (opcional)
//   TURNO             "mañana" (8 a 13 h), "tarde" (15 a 19 h) o "auto" (según la hora)
//   DRY_RUN=1         muestra el mensaje en pantalla y no lo envía
import "../playas.js";

const P = globalThis.PLAYAS;
const { TELEGRAM_TOKEN, TELEGRAM_CHAT_ID, SITE_URL, FIREBASE_URL, DRY_RUN } = process.env;
const TURNOS = { "mañana": { desde: 8, hasta: 13, titulo: "Mañana" }, "tarde": { desde: 15, hasta: 19, titulo: "Tarde" } };

const puntoColor = s => s >= 80 ? "🌟" : s >= 60 ? "🟢" : s >= 40 ? "🟡" : "🔴";
const cielo = (cc, pp) => pp > 40 ? "🌧️" : cc < 30 ? "☀️" : cc < 70 ? "⛅" : "☁️";
const hh = n => String(n).padStart(2, "0");

function elegirTurno(now) {
  const t = (process.env.TURNO || "auto").toLowerCase();
  if (TURNOS[t]) return t;
  return +now.slice(11, 13) < 12 ? "mañana" : "tarde";
}

function fecha(day) {
  const [y, m, d] = day.split("-").map(Number);
  const s = new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("es-UY", { weekday: "long", day: "numeric", month: "numeric", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

async function masVotada(day) {
  if (!FIREBASE_URL) return null;
  try {
    const r = await fetch(FIREBASE_URL.replace(/\/+$/, "") + "/likes/" + day + ".json");
    if (!r.ok) return null;
    const o = (await r.json()) || {};
    const top = Object.entries(o).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0];
    const b = top && P.BEACHES.find(x => x.id === top[0]);
    return b ? `${b.name} (${top[1]} ${top[1] === 1 ? "voto" : "votos"})` : null;
  } catch { return null; }
}

export async function armarMensaje() {
  const now = P.nowLocal(), today = now.slice(0, 10);
  const turno = elegirTurno(now), T = TURNOS[turno];
  const H = (await P.fetchForecast()).filter(h => h.day === today && h.hour >= T.desde && h.hour <= T.hasta);
  if (!H.length) throw new Error("No hay pronóstico para este turno");

  const porHora = H.map(h => ({ h, s: P.rankAt(P.BEACHES, h)[0] }));
  // Mejor opción: la playa con el puntaje promedio más alto en todas las horas del turno
  const promedios = P.BEACHES.map(b => ({ b, avg: Math.round(H.reduce((t, h) => t + P.scoreBeach(b, h).total, 0) / H.length) }))
    .sort((a, b) => b.avg - a.avg);
  const mejor = promedios[0], segunda = promedios[1];

  const lineas = [
    `🏖️ Mejores playas · ${fecha(today)} · ${T.titulo}`,
    "",
    `🏆 Mejor opción: ${mejor.b.name}`,
    `${puntoColor(mejor.avg)} ${mejor.avg} puntos de promedio entre las ${T.desde} y las ${T.hasta} h, ${P.label(mejor.avg).toLowerCase()}`,
    `🥈 Le sigue ${segunda.b.name} con ${segunda.avg}`,
    "",
    `🕗 La mejor playa hora por hora`,
    ...porHora.map(({ h: hora, s }) => ({ h: P.weatherFor(s.b, hora), hour: hora.hour, s })).map(({ h, hour, s }) =>
      `${hh(hour)} h ${puntoColor(s.total)} ${s.b.name} ${s.total} · 💨 ${Math.round(h.ws)} ${P.dirName(h.wd)}` +
      (h.wh != null ? ` · 🌊 ${P.m1(h.wh)} m` : "") +
      ` · ${cielo(h.cc, h.pp)} ${Math.round(h.t)}°`)
  ];

  const lluvia = Math.max(...H.map(h => h.pp));
  if (lluvia > 40) lineas.push("", `🌧️ Ojo: hasta ${lluvia}% de probabilidad de lluvia en este horario`);

  const uv = Math.max(...H.map(h => h.uv));
  if (uv >= 8) lineas.push("", `🧴 Índice UV ${Math.round(uv)}: protector y sombrilla`);

  if (turno === "mañana") {
    const [y, m, d] = today.split("-").map(Number);
    const ayer = await masVotada(new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10));
    if (ayer) lineas.push("", `❤️ La más votada ayer: ${ayer}`);
  } else {
    const hoy = await masVotada(today);
    if (hoy) lineas.push("", `❤️ La más votada hoy: ${hoy}`);
  }

  lineas.push("", "🌟 80+ ideal · 🟢 60+ buena · 🟡 40+ regular · 🔴 mejor otro día");
  if (SITE_URL) lineas.push("", `👉 Más detalle: ${SITE_URL}`);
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
