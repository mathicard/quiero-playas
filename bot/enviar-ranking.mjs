// Manda por Telegram la mejor playa hora por hora. Lo corre GitHub Actions tres veces por día.
// Variables de entorno:
//   TELEGRAM_TOKEN    token del bot (de @BotFather)
//   TELEGRAM_CHAT_ID  id del grupo o chat donde publicar
//   SITE_URL          link de la página (opcional)
//   FIREBASE_URL      base de los me gusta (opcional)
//   TURNO             "mañana" (8 a 13 h), "tarde" (15 a 19 h), "aviso" (solo si mañana es ideal) o "auto"
//   DRY_RUN=1         muestra el mensaje en pantalla y no lo envía
import { readFile } from "node:fs/promises";
import "../playas.js";
import { obtenerFuentes } from "./fuentes.mjs";

const P = globalThis.PLAYAS;
const { TELEGRAM_TOKEN, TELEGRAM_CHAT_ID, SITE_URL, FIREBASE_URL, DRY_RUN } = process.env;
const TURNOS = {
  "mañana": { desde: 8, hasta: 13, titulo: "Mañana" },
  "tarde": { desde: 15, hasta: 19, titulo: "Tarde" },
  "aviso": { desde: 8, hasta: 19, titulo: "Aviso" }
};
const IDEAL = 80; // promedio mínimo de mañana para mandar el aviso de la noche

const puntoColor = s => s >= 80 ? "🌟" : s >= 60 ? "🟢" : s >= 40 ? "🟡" : "🔴";
const cielo = (cc, pp) => pp > 40 ? "🌧️" : cc < 30 ? "☀️" : cc < 70 ? "⛅" : "☁️";
const hh = n => String(n).padStart(2, "0");

function elegirTurno(now) {
  const t = (process.env.TURNO || "auto").toLowerCase();
  if (TURNOS[t]) return t;
  const hora = +now.slice(11, 13);
  return hora < 12 ? "mañana" : hora < 18 ? "tarde" : "aviso";
}

function fecha(day) {
  const [y, m, d] = day.split("-").map(Number);
  const s = new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("es-UY", { weekday: "long", day: "numeric", month: "numeric", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
const sumarDias = (day, n) => { const [y, m, d] = day.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

async function masVotada(day) {
  if (!FIREBASE_URL) return null;
  try {
    const r = await fetch(FIREBASE_URL.replace(/\/+$/, "") + "/likes/" + day + ".json");
    if (!r.ok) return null;
    const o = (await r.json()) || {};
    const top = Object.entries(o).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0];
    const b = top && P.ALL_BEACHES.find(x => x.id === top[0]);
    return b ? `${b.name} (${top[1]} ${top[1] === 1 ? "voto" : "votos"})` : null;
  } catch { return null; }
}

// Puntaje promedio de cada playa en un grupo de horas, de mayor a menor
const promedios = H => P.BEACHES.map(b => ({ b, avg: Math.round(H.reduce((t, h) => t + P.scoreBeach(b, h).total, 0) / H.length) }))
  .sort((a, b) => b.avg - a.avg);

// Dirección promedio del viento (promedio de vectores) y velocidad promedio
function vientoMedio(H) {
  let x = 0, y = 0, v = 0;
  for (const h of H) { x += Math.sin(h.wd * Math.PI / 180); y += Math.cos(h.wd * Math.PI / 180); v += h.ws; }
  return { dir: (Math.atan2(x, y) * 180 / Math.PI + 360) % 360, vel: v / H.length };
}

function lineaDatosDelDia(h) {
  const partes = [];
  if (h.sst != null) partes.push(`🌡️ Agua ${Math.round(h.sst)}°`);
  if (h.sunset) partes.push(`🌅 Puesta de sol ${h.sunset}`);
  if (h.tideLows && h.tideLows.length) partes.push(`↕️ Marea baja cerca de las ${h.tideLows.join(" y ")} h (aprox.)`);
  return partes.join(" · ");
}

// Avisos oficiales (INUMET y Ministerio de Ambiente) para poner al principio del mensaje
function lineasAvisos(f) {
  if (!f) return [];
  const l = [];
  for (const a of f.inumet?.advertencias || [])
    l.push(`⚠️ Advertencia de INUMET para Rocha${a.nivel ? " (" + a.nivel + ")" : ""}: ${a.fenomeno || "hay una advertencia vigente"}`);
  for (const c of f.cianobacterias || [])
    l.push(`🦠 Cianobacterias (${c.fecha}): ${c.titulo}`);
  return l.length ? [...l, ""] : [];
}
// Texto del pronóstico oficial de INUMET para un día y una parte del día (0 = mañana, 1 = tarde y noche)
function lineaInumet(f, dia, parte) {
  const d = (f?.inumet?.pronostico || []).find(x => x.dia === dia);
  const x = d?.partes?.[parte] || d?.partes?.[0];
  if (!x) return null;
  const t = [x.cielo, x.evolucion].filter(Boolean).join(". ");
  return `🏛️ INUMET, zona Este: ${t}.${x.viento ? " Viento: " + x.viento + "." : ""}`;
}

// Resumen del día: el que escribió la IA para hoy (data/resumen.json) o, si no hay, uno armado con las reglas de siempre
async function resumenDelDia(H, mejor, today) {
  try {
    const r = JSON.parse(await readFile(new URL("../data/resumen.json", import.meta.url), "utf8"));
    if (r.fecha === today && r.texto) return r.texto;
  } catch {}
  const n = Math.min(3, H.length);
  let i0 = 0, best = -1;
  for (let i = 0; i + n <= H.length; i++) {
    const v = H.slice(i, i + n).reduce((t, h) => t + P.scoreBeach(mejor.b, h).total, 0);
    if (v > best) { best = v; i0 = i; }
  }
  const ws = H.map(h => P.weatherFor(mejor.b, h));
  const min = k => Math.round(Math.min(...ws.map(o => o[k]))), max = k => Math.round(Math.max(...ws.map(o => o[k])));
  const vm = vientoMedio(ws), cc = Math.round(ws.reduce((t, o) => t + o.cc, 0) / ws.length);
  let t = `Lo mejor es ${mejor.b.name} entre las ${H[i0].hour} y las ${H[i0 + n - 1].hour + 1} h (${mejor.avg} puntos, ${P.label(mejor.avg).toLowerCase()}). ` +
    `Se esperan ${min("t")}° a ${max("t")}°, viento del ${P.dirName(vm.dir)} de ${min("ws")}${min("ws") === max("ws") ? "" : " a " + max("ws")} km/h y ${cc}% de nubes.`;
  const av = [];
  if (max("pp") > 40) av.push(`puede llover (hasta ${max("pp")}%)`);
  if (max("uv") >= 8) av.push("el sol pega fuerte, usá protector");
  if (max("ws") >= 30) av.push("hay rachas de viento fuerte");
  return av.length ? t + " Ojo: " + av.join("; ") + "." : t;
}

// Mejor playa de cada uno de los otros departamentos en el mismo tramo horario (si falla la consulta, se omite)
async function otrosDepartamentos(today, T) {
  try {
    const deptos = P.DEPTS.filter(d => d !== "Rocha");
    const nombres = [...new Set(deptos.flatMap(d => P.pointsOf(d)))];
    const f = await P.fetchForecast(2, 0, nombres);
    const H = f.filter(h => h.day === today && h.hour >= T.desde && h.hour <= T.hasta);
    if (!H.length) return [];
    const out = [];
    for (const d of deptos) {
      const bs = P.ALL_BEACHES.filter(b => b.dept === d);
      const mejor = bs.map(b => ({ b, avg: Math.round(H.reduce((t, h) => t + P.scoreBeach(b, h).total, 0) / H.length) })).sort((a, b) => b.avg - a.avg)[0];
      out.push(`${puntoColor(mejor.avg)} ${d}: ${mejor.b.name} (${mejor.avg})`);
    }
    return out;
  } catch (e) { console.error("Otros departamentos:", e.message); return []; }
}

async function mensajeTurno(todas, today, turno, f) {
  const T = TURNOS[turno];
  const H = todas.filter(h => h.day === today && h.hour >= T.desde && h.hour <= T.hasta);
  if (!H.length) throw new Error("No hay pronóstico para este turno");

  const mejor = promedios(H)[0];
  const lineas = [
    `🏖️ Recomendación de playa · ${fecha(today)} · ${T.titulo}`,
    "",
    ...lineasAvisos(f),
    `🏆 ${mejor.b.name} ${puntoColor(mejor.avg)} ${mejor.avg}`,
    "",
    await resumenDelDia(H, mejor, today)
  ];

  // Cambio de viento entre la mañana y la tarde
  if (turno === "mañana") {
    const tarde = todas.filter(h => h.day === today && h.hour >= 15 && h.hour <= 19);
    if (tarde.length) {
      const vm = vientoMedio(H), vt = vientoMedio(tarde);
      const mejorTarde = promedios(tarde)[0];
      if (P.angDiff(vm.dir, vt.dir) >= 60 && vt.vel >= 12 && mejorTarde.b.id !== mejor.b.id)
        lineas.push("", `🔄 A la tarde el viento rota al ${P.dirName(vt.dir)}: después de las 15 h conviene ${mejorTarde.b.name} (${mejorTarde.avg})`);
    }
  }

  const datos = lineaDatosDelDia(H[0]);
  if (datos) lineas.push("", datos);
  const otros = await otrosDepartamentos(today, T);
  if (otros.length) lineas.push("", "🌎 La mejor en otros departamentos:", ...otros);
  const ofi = lineaInumet(f, "hoy", turno === "mañana" ? 0 : 1);
  if (ofi) lineas.push("", ofi);

  const votada = turno === "mañana" ? await masVotada(sumarDias(today, -1)) : await masVotada(today);
  if (votada) lineas.push("", `❤️ La más votada ${turno === "mañana" ? "ayer" : "hoy"}: ${votada}`);

  if (SITE_URL) lineas.push("", `👉 Por más detalles de playas visitá: ${SITE_URL}`);
  return lineas.join("\n");
}

// Aviso de la noche: solo si mañana pinta un día ideal
async function mensajeAviso(todas, today, f) {
  const manana = sumarDias(today, 1);
  const H = todas.filter(h => h.day === manana && h.hour >= 8 && h.hour <= 19);
  if (H.length < 3) return null;
  const prom = promedios(H), mejor = prom[0];
  if (mejor.avg < IDEAL) return null;
  // Mejor tramo de 3 horas seguidas para esa playa
  let i0 = 0, best = -1;
  for (let i = 0; i + 2 < H.length; i++) {
    const v = H.slice(i, i + 3).reduce((t, h) => t + P.scoreBeach(mejor.b, h).total, 0);
    if (v > best) { best = v; i0 = i; }
  }
  const h = P.weatherFor(mejor.b, H[i0 + 1]);
  const lineas = [
    `✨ Mañana pinta un día ideal de playa`,
    "",
    `🏆 ${mejor.b.name}: ${mejor.avg} puntos de promedio entre las 8 y las 19 h`,
    `⏰ Lo mejor, entre las ${H[i0].hour} y las ${H[i0 + 2].hour + 1} h`,
    `💨 ${Math.round(h.ws)} km/h ${P.dirName(h.wd)}` + (h.wh != null ? ` · 🌊 ${P.m1(h.wh)} m` : "") + ` · ${cielo(h.cc, h.pp)} ${Math.round(h.t)}°`,
    `🥈 También ${prom[1].b.name} (${prom[1].avg}) y ${prom[2].b.name} (${prom[2].avg})`
  ];
  const ofi = lineaInumet(f, "mañana", 0);
  if (ofi) lineas.push("", ofi);
  const av = lineasAvisos(f);
  if (av.length) lineas.push("", ...av.slice(0, -1));
  if (SITE_URL) lineas.push("", `👉 Por más detalles de playas visitá: ${SITE_URL}`);
  return lineas.join("\n");
}

export async function armarMensaje() {
  const now = P.nowLocal(), today = now.slice(0, 10);
  const turno = elegirTurno(now);
  const [todas, f] = await Promise.all([P.fetchForecast(3), obtenerFuentes().catch(() => null)]);
  return turno === "aviso" ? mensajeAviso(todas, today, f) : mensajeTurno(todas, today, turno, f);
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
if (!texto) { console.log("Mañana no pinta un día ideal: no se manda aviso."); process.exit(0); }
console.log(texto);
if (DRY_RUN === "1") process.exit(0);
if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) { console.error("Faltan TELEGRAM_TOKEN o TELEGRAM_CHAT_ID"); process.exit(1); }
await enviar(texto);
console.log("Mensaje enviado.");
