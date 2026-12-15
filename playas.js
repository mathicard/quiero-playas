// Lógica compartida entre la página (index.html) y el bot diario (bot/enviar-ranking.mjs).
// Para corregir la orientación o el reparo de una playa para todos, cambiá los valores acá.
(function () {
  const TZ = "America/Montevideo";
  // Puntos de pronóstico: tiempo en tierra y olas mar adentro
  const POINTS = {
    paloma:  { lat: -34.66, lon: -54.16, mlat: -34.72, mlon: -54.15 },
    pedrera: { lat: -34.59, lon: -54.12, mlat: -34.63, mlon: -54.07 }
  };

  // face: rumbo hacia el mar en grados (90 = este, 180 = sur, 270 = oeste)
  // shelter: 1 = playa abierta, 0,5 = muy protegida (baja el efecto del viento y las olas)
  const BEACHES = [
    { id: "punta-rubia", name: "Punta Rubia", face: 130, shelter: 1, zone: "La Pedrera", city: "La Pedrera", point: "pedrera" },
    { id: "el-desplayado", name: "El Desplayado", face: 125, shelter: 0.8, zone: "La Pedrera", city: "La Pedrera", point: "pedrera" },
    { id: "playa-del-barco", name: "Playa del Barco", face: 150, shelter: 1, zone: "La Pedrera", city: "La Pedrera", point: "pedrera" },
    { id: "costa-azul", name: "Costa Azul", face: 140, shelter: 1, zone: "Este" },
    { id: "la-aguada", name: "La Aguada", face: 150, shelter: 1, zone: "Este" },
    { id: "bahia-grande", name: "Bahía Grande", face: 110, shelter: 0.7, zone: "Bahía" },
    { id: "bahia-chica", name: "Bahía Chica", face: 100, shelter: 0.6, zone: "Bahía", lowTide: "con marea baja se llega caminando a la isla La Tuna; preguntá a los guardavidas" },
    { id: "playa-del-faro", name: "Playa del Faro", face: 165, shelter: 0.6, zone: "Faro", lowTide: "con marea baja quedan piscinas entre las rocas" },
    { id: "la-balconada", name: "La Balconada", face: 205, shelter: 0.9, zone: "Faro" },
    { id: "el-cabito", name: "El Cabito", face: 210, shelter: 0.8, zone: "Oeste", lowTide: "con marea baja quedan piscinas entre las rocas" },
    { id: "los-botes", name: "Los Botes", face: 215, shelter: 1, zone: "Oeste" },
    { id: "anaconda", name: "Anaconda", face: 200, shelter: 1, zone: "Oeste" },
    { id: "la-serena", name: "La Serena", face: 190, shelter: 1, zone: "Oeste" }
  ];
  BEACHES.forEach(b => { b.city = b.city || "La Paloma"; });
  const CITIES = ["La Paloma", "La Pedrera"];

  const WIND_OK = 8, WIND_MAX = 30;      // km/h de viento efectivo: empieza a molestar / puntaje 0
  const WAVE_OK = 0.4, WAVE_MAX = 1.8;   // metros de ola efectiva: cómoda / puntaje 0
  const T_MIN = 16, T_MAX = 28;          // °C para puntaje 0 y 100

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const rad = d => d * Math.PI / 180;
  const angDiff = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
  const DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"];
  const dirName = d => DIRS[Math.round(((d % 360) + 360) % 360 / 22.5) % 16];
  const m1 = x => x.toFixed(1).replace(".", ",");
  const label = s => s >= 80 ? "Ideal" : s >= 60 ? "Buena" : s >= 40 ? "Regular" : "Mejor otro día";

  // Datos del punto de pronóstico de cada playa (La Paloma si no se indica otro)
  const weatherFor = (b, h) => (h.pts && h.pts[b.point || "paloma"]) || h;

  function scoreBeach(b, hour) {
    const h = weatherFor(b, hour);
    // Viento: 0° = viene del mar de frente, 180° = viene de tierra
    const wind = Math.max(h.ws, 0.6 * h.wg);
    const theta = angDiff(h.wd, b.face);
    const expo = (1 + Math.cos(rad(theta))) / 2;
    const effW = wind * (0.3 + 0.7 * expo * b.shelter);
    const windS = clamp(100 * (WIND_MAX - effW) / (WIND_MAX - WIND_OK), 0, 100);
    // Olas: pegan de frente si vienen desde donde mira la playa; algo siempre entra por refracción
    let waveS = null, effH = null;
    if (h.wh != null && h.wvd != null) {
      const d = angDiff(h.wvd, b.face);
      effH = h.wh * (0.2 + 0.8 * Math.max(0, Math.cos(rad(d)))) * b.shelter;
      waveS = clamp(100 * (WAVE_MAX - effH) / (WAVE_MAX - WAVE_OK), 0, 100);
    }
    const beachS = waveS == null ? windS : 0.6 * windS + 0.4 * waveS;
    // Temperatura y nubes son iguales para toda la zona: ajustan el puntaje hasta la mitad
    const tempS = clamp(100 * (h.t - T_MIN) / (T_MAX - T_MIN), 0, 100);
    const cloudS = clamp(100 - h.cc, 0, 100);
    const rain = 1 - 0.6 * clamp((h.pp - 20) / 80, 0, 1);
    const total = Math.round(beachS * (0.5 + 0.5 * (tempS + cloudS) / 200) * rain);
    const kind = theta > 120 ? "de tierra" : theta >= 60 ? "de costado" : "de frente";
    return { b, total, kind, effH };
  }
  const rankAt = (beaches, h) => beaches.map(b => scoreBeach(b, h)).sort((x, y) => y.total - x.total);

  async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }

  // Devuelve las horas de 8 a 20 de hoy y los dos días siguientes, con viento, tiempo y olas.
  // Los campos de primer nivel son de La Paloma; h.pts tiene los datos de cada punto.
  async function fetchPoint(pt) {
    const tz = "&timezone=" + encodeURIComponent(TZ) + "&forecast_days=3";
    const wUrl = "https://api.open-meteo.com/v1/forecast?latitude=" + pt.lat + "&longitude=" + pt.lon +
      "&hourly=temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation_probability,uv_index&daily=sunset&wind_speed_unit=kmh" + tz;
    const mUrl = "https://marine-api.open-meteo.com/v1/marine?latitude=" + pt.mlat + "&longitude=" + pt.mlon + "&hourly=wave_height,wave_direction,sea_surface_temperature,sea_level_height_msl" + tz;
    const [w, m] = await Promise.allSettled([getJSON(wUrl), getJSON(mUrl)]);
    if (w.status !== "fulfilled") throw w.reason;
    const x = w.value.hourly, mar = {}, out = {};
    if (m.status === "fulfilled" && m.value.hourly) {
      const y = m.value.hourly;
      y.time.forEach((t, i) => {
        mar[t] = {
          wh: y.wave_height?.[i] ?? null, wvd: y.wave_direction?.[i] ?? null,
          sst: y.sea_surface_temperature?.[i] ?? null, sl: y.sea_level_height_msl?.[i] ?? null
        };
        if (mar[t].wh == null || mar[t].wvd == null) { mar[t].wh = null; mar[t].wvd = null; }
      });
    }
    // Marea (aproximada): horas de bajamar (mínimos locales) entre las 6 y las 21 h de cada día
    const tide = {}, keys = Object.keys(mar);
    keys.forEach((t, i) => {
      const sl = mar[t].sl, prev = mar[keys[i - 1]]?.sl, next = mar[keys[i + 1]]?.sl, hr = +t.slice(11, 13);
      if (sl == null || prev == null || next == null || hr < 6 || hr > 21) return;
      if (sl < prev && sl <= next) (tide[t.slice(0, 10)] = tide[t.slice(0, 10)] || []).push(hr);
    });
    const mt = Object.keys(mar);
    mt.forEach((t, i) => { const a = mar[t].sl, b = mar[mt[i + 1]]?.sl; mar[t].slUp = a != null && b != null ? b > a : null; });
    const sunset = {};
    const dd = w.value.daily;
    if (dd && dd.time) dd.time.forEach((d, i) => { if (dd.sunset?.[i]) sunset[d] = dd.sunset[i].slice(11, 16); });
    x.time.forEach((t, i) => {
      out[t] = {
        t: x.temperature_2m[i], cc: x.cloud_cover[i], ws: x.wind_speed_10m[i], wd: x.wind_direction_10m[i],
        wg: x.wind_gusts_10m[i] ?? x.wind_speed_10m[i], pp: x.precipitation_probability[i] ?? 0, uv: x.uv_index[i] ?? 0,
        wh: mar[t]?.wh ?? null, wvd: mar[t]?.wvd ?? null, sst: mar[t]?.sst ?? null, sl: mar[t]?.sl ?? null, slUp: mar[t]?.slUp ?? null,
        sunset: sunset[t.slice(0, 10)] ?? null, tideLows: tide[t.slice(0, 10)] ?? []
      };
    });
    return { times: x.time, byTime: out };
  }

  async function fetchForecast() {
    const names = Object.keys(POINTS);
    const res = await Promise.allSettled(names.map(n => fetchPoint(POINTS[n])));
    if (res[0].status !== "fulfilled") throw res[0].reason;   // sin La Paloma no hay página
    const base = res[0].value;
    return base.times.map(t => {
      const pts = {};
      names.forEach((n, i) => { if (res[i].status === "fulfilled" && res[i].value.byTime[t]) pts[n] = res[i].value.byTime[t]; });
      return { time: t, day: t.slice(0, 10), hour: +t.slice(11, 13), ...base.byTime[t], pts };
    }).filter(h => h.hour >= 8 && h.hour <= 20);
  }

  // Texto corto de la marea para una hora: si sube o baja y a qué hora es la bajamar
  function tideText(h) {
    if (!h.tideLows || !h.tideLows.length || h.slUp == null) return null;
    const lows = h.tideLows;
    return { dir: h.slUp ? "subiendo" : "bajando", lows, lowText: lows.join(" y ") + " h", isLow: lows.some(l => Math.abs(h.hour - l) <= 1) };
  }

  function nowLocal() {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).replace(" ", "T");
  }

  globalThis.PLAYAS = { TZ, BEACHES, CITIES, tideText, POINTS, weatherFor, scoreBeach, rankAt, fetchForecast, nowLocal, dirName, label, m1, angDiff };
})();
