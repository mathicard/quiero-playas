// Lógica compartida entre la página (index.html) y el bot diario (bot/enviar-ranking.mjs).
// Para corregir la orientación o el reparo de una playa para todos, cambiá los valores acá.
(function () {
  const TZ = "America/Montevideo";
  // Puntos de pronóstico: tiempo en tierra y olas mar adentro
  const POINTS = {
    paloma:  { lat: -34.66, lon: -54.16, mlat: -34.72, mlon: -54.15 },
    pedrera: { lat: -34.59, lon: -54.12, mlat: -34.63, mlon: -54.07 },
    // Rocha norte
    polonio: { lat: -34.38, lon: -53.80, mlat: -34.42, mlon: -53.66 },
    diablo: { lat: -34.00, lon: -53.54, mlat: -34.04, mlon: -53.40 },
    // Maldonado
    piriapolis: { lat: -34.85, lon: -55.30, mlat: -34.98, mlon: -55.28 },
    puntaeste: { lat: -34.94, lon: -54.93, mlat: -35.06, mlon: -54.86 },
    barra: { lat: -34.88, lon: -54.75, mlat: -35.00, mlon: -54.72 },
    // Canelones
    costa: { lat: -34.82, lon: -55.93, mlat: -34.93, mlon: -55.93 },
    costaoro: { lat: -34.77, lon: -55.72, mlat: -34.88, mlon: -55.72 },
    costaazul: { lat: -34.77, lon: -55.60, mlat: -34.88, mlon: -55.60 },
    costaeste: { lat: -34.78, lon: -55.45, mlat: -34.89, mlon: -55.45 },
    // Montevideo
    montevideo: { lat: -34.91, lon: -56.12, mlat: -34.99, mlon: -56.10 }
  };

  // face: rumbo hacia el mar en grados (90 = este, 180 = sur, 270 = oeste)
  // shelter: 1 = playa abierta, 0,5 = muy protegida (baja el efecto del viento y las olas)
  const BEACHES = [
    { id: "punta-rubia", lat: -34.58, lon: -54.116, name: "Punta Rubia", face: 130, shelter: 1, zone: "La Pedrera", city: "La Pedrera", point: "pedrera" },
    { id: "el-desplayado", lat: -34.585, lon: -54.118, name: "El Desplayado", face: 125, shelter: 0.8, zone: "La Pedrera", city: "La Pedrera", point: "pedrera" },
    { id: "playa-del-barco", lat: -34.59, lon: -54.12, name: "Playa del Barco", face: 150, shelter: 1, zone: "La Pedrera", city: "La Pedrera", point: "pedrera" },
    { id: "costa-azul", lat: -34.633, lon: -54.133, name: "Costa Azul", face: 140, shelter: 1, zone: "Este" },
    { id: "la-aguada", lat: -34.645, lon: -54.14, name: "La Aguada", face: 150, shelter: 1, zone: "Este" },
    { id: "bahia-grande", lat: -34.657, lon: -54.147, name: "Bahía Grande", face: 110, shelter: 0.7, zone: "Bahía" },
    { id: "bahia-chica", lat: -34.663, lon: -54.149, name: "Bahía Chica", face: 100, shelter: 0.6, zone: "Bahía", lowTide: "con marea baja se llega caminando a la isla La Tuna; preguntá a los guardavidas" },
    { id: "la-batidora", lat: -34.6667, lon: -54.1515, name: "La Batidora", face: 115, shelter: 0.8, zone: "Faro" },
    { id: "playa-del-faro", lat: -34.668, lon: -54.1535, name: "Playa del Faro", face: 165, shelter: 0.6, zone: "Faro", lowTide: "con marea baja quedan piscinas entre las rocas" },
    { id: "la-balconada", lat: -34.665, lon: -54.161, name: "La Balconada", face: 205, shelter: 0.9, zone: "Faro" },
    { id: "el-cabito", lat: -34.662, lon: -54.168, name: "El Cabito", face: 210, shelter: 0.8, zone: "Oeste", lowTide: "con marea baja quedan piscinas entre las rocas" },
    { id: "los-botes", lat: -34.66, lon: -54.175, name: "Los Botes", face: 215, shelter: 1, zone: "Oeste" },
    { id: "anaconda", lat: -34.658, lon: -54.183, name: "Anaconda", face: 200, shelter: 1, zone: "Oeste" },
    { id: "la-serena", lat: -34.655, lon: -54.193, name: "La Serena", face: 190, shelter: 1, zone: "Oeste" }
  ];
  BEACHES.forEach(b => { b.city = b.city || "La Paloma"; });
  const CITIES = ["La Paloma", "La Pedrera"];

  // Otros departamentos (orientación y reparo estimados: corregilos en "Ajustes" si conocés la playa)
  const mk = (dept, city, point, rows) => rows.map(([id, name, face, shelter, lat, lon, extra]) => ({ id, name, face, shelter, lat, lon, zone: city, city, dept, point, ...(extra || {}) }));
  const OTHERS = [
    ...mk("Rocha", "Cabo Polonio", "polonio", [
      ["polonio-sur", "Playa Sur (Cabo Polonio)", 195, 0.9, -34.4060, -53.7880],
      ["polonio-norte", "Playa Norte (Cabo Polonio)", 70, 1, -34.3960, -53.7790]]),
    ...mk("Rocha", "Barra de Valizas", "polonio", [
      ["valizas", "Playa de Valizas", 95, 1, -34.3420, -53.8010]]),
    ...mk("Rocha", "Punta del Diablo", "diablo", [
      ["diablo-pescadores", "Playa de los Pescadores", 60, 0.8, -34.0370, -53.5400],
      ["diablo-rivero", "Playa del Rivero", 100, 0.85, -34.0440, -53.5430],
      ["diablo-viuda", "Playa de la Viuda", 100, 1, -34.0530, -53.5450],
      ["diablo-grande", "Playa Grande (Punta del Diablo)", 100, 1, -34.0700, -53.5500]]),
    ...mk("Rocha", "Santa Teresa", "diablo", [
      ["santa-teresa", "Playa de Santa Teresa", 95, 1, -34.0130, -53.5380]]),
    ...mk("Rocha", "La Coronilla", "diablo", [
      ["la-coronilla", "Playa La Coronilla", 95, 1, -33.8870, -53.5110],
      ["barra-del-chuy", "Barra del Chuy", 100, 1, -33.7400, -53.3700]]),
    ...mk("Maldonado", "Solís y Las Flores", "piriapolis", [
      ["solis", "Balneario Solís", 215, 0.9, -34.7931, -55.3833],
      ["bella-vista", "Playa Bella Vista", 220, 0.9, -34.8040, -55.3600],
      ["las-flores", "Playa Las Flores", 220, 0.9, -34.8150, -55.3300],
      ["playa-verde-mald", "Playa Verde (Maldonado)", 220, 0.9, -34.8264, -55.3139]]),
    ...mk("Maldonado", "Piriápolis", "piriapolis", [
      ["piriapolis-hermosa", "Playa Hermosa", 215, 0.8, -34.8420, -55.3000],
      ["piriapolis-grande", "Playa Grande (Piriápolis)", 200, 0.8, -34.8560, -55.2820],
      ["punta-fria", "Playa Punta Fría", 190, 0.6, -34.8700, -55.2620],
      ["punta-colorada", "Playa Punta Colorada", 195, 0.9, -34.9480, -55.2100]]),
    ...mk("Maldonado", "Punta Ballena", "puntaeste", [
      ["portezuelo", "Playa Portezuelo", 190, 0.9, -34.9080, -55.0270],
      ["punta-ballena", "Playa Punta Ballena", 190, 0.8, -34.9380, -55.0040]]),
    ...mk("Maldonado", "Punta del Este", "puntaeste", [
      ["punta-mansa", "Playa Mansa", 255, 0.7, -34.9560, -54.9610],
      ["punta-brava", "Playa Brava", 110, 1, -34.9510, -54.9360]]),
    ...mk("Maldonado", "La Barra", "barra", [
      ["la-barra", "Playa de La Barra", 130, 1, -34.9090, -54.8780],
      ["montoya", "Playa Montoya", 120, 1, -34.8890, -54.8390],
      ["manantiales", "Playa Manantiales", 120, 1, -34.8760, -54.7970],
      ["bikini", "Playa Bikini", 125, 1, -34.8730, -54.7930]]),
    ...mk("Maldonado", "José Ignacio", "barra", [
      ["ji-brava", "Playa Brava (José Ignacio)", 150, 1, -34.8420, -54.6380],
      ["ji-mansa", "Playa Mansa (José Ignacio)", 225, 0.8, -34.8440, -54.6460],
      ["garzon", "Playa Laguna Garzón", 150, 1, -34.8020, -54.5450]]),
    ...mk("Canelones", "Ciudad de la Costa", "costa", [
      ["shangrila", "Playa Shangrilá", 165, 1, -34.8340, -55.9900],
      ["lagomar", "Playa Lagomar", 165, 1, -34.8250, -55.9400],
      ["solymar", "Playa Solymar", 165, 1, -34.8180, -55.9100]]),
    ...mk("Canelones", "Salinas", "costa", [
      ["neptunia", "Playa Neptunia", 165, 1, -34.8000, -55.8900],
      ["pinamar", "Playa Pinamar", 165, 1, -34.7950, -55.8600],
      ["salinas", "Playa Salinas", 165, 1, -34.7850, -55.8300],
      ["marindia", "Playa Marindia", 165, 1, -34.7800, -55.8050]]),
    ...mk("Canelones", "Atlántida", "costaoro", [
      ["villa-argentina", "Playa Villa Argentina", 165, 1, -34.7780, -55.7850],
      ["atlantida", "Playa Atlántida", 165, 1, -34.7750, -55.7610],
      ["las-toscas", "Playa Las Toscas", 170, 1, -34.7710, -55.7400]]),
    ...mk("Canelones", "Parque del Plata", "costaoro", [
      ["parque-del-plata", "Playa Parque del Plata", 170, 1, -34.7650, -55.7000],
      ["la-floresta", "Playa La Floresta", 175, 1, -34.7640, -55.6750]]),
    ...mk("Canelones", "Costa Azul", "costaazul", [
      ["costa-azul-can", "Playa Costa Azul", 180, 1, -34.7667, -55.6500],
      ["bello-horizonte", "Playa Bello Horizonte", 180, 1, -34.7722, -55.6439],
      ["guazuvira", "Playa Guazuvirá", 185, 1, -34.7622, -55.6389],
      ["santa-lucia-del-este", "Playa Santa Lucía del Este", 190, 1, -34.7750, -55.5350]]),
    ...mk("Canelones", "Cuchilla Alta", "costaeste", [
      ["cuchilla-alta", "Playa Cuchilla Alta", 195, 1, -34.7800, -55.4870],
      ["jaureguiberry", "Playa Jaureguiberry", 200, 1, -34.7930, -55.4000]]),
    ...mk("Montevideo", "Montevideo", "montevideo", [
      ["ramirez", "Playa Ramírez", 170, 1, -34.9180, -56.1700],
      ["pocitos", "Playa Pocitos", 150, 0.9, -34.9130, -56.1500],
      ["buceo", "Playa Buceo", 155, 0.9, -34.9070, -56.1330],
      ["malvin", "Playa Malvín", 165, 1, -34.9040, -56.1100],
      ["playa-verde", "Playa Verde", 170, 1, -34.8950, -56.0800],
      ["carrasco", "Playa Carrasco", 175, 1, -34.8900, -56.0500]])
  ];
  BEACHES.forEach(b => { b.dept = "Rocha"; });
  const ALL_BEACHES = BEACHES.concat(OTHERS);
  const CITIES_BY_DEPT = {};
  ALL_BEACHES.forEach(b => { (CITIES_BY_DEPT[b.dept] = CITIES_BY_DEPT[b.dept] || []); if (!CITIES_BY_DEPT[b.dept].includes(b.city)) CITIES_BY_DEPT[b.dept].push(b.city); });
  CITIES_BY_DEPT.Rocha.sort((a, b) => (a === "La Paloma" ? -1 : b === "La Paloma" ? 1 : 0));
  const DEPTS = ["Rocha", "Maldonado", "Canelones", "Montevideo"];
  const pointsOf = dept => [...new Set(ALL_BEACHES.filter(b => b.dept === dept).map(b => b.point || "paloma"))].sort((a, b) => (a === "paloma" ? -1 : b === "paloma" ? 1 : 0));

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

  // Actividades. Los puntajes son estimaciones con umbrales ajustables (tablas de abajo).
  const ACTIVITIES = [
    { id: "sol", name: "Sol y baño", short: "tomar sol y bañarse" },
    { id: "surf", name: "Surf", short: "surfear" },
    { id: "caminar", name: "Caminar", short: "caminar" },
    { id: "familia", name: "Familia", short: "ir con niños" }
  ];
  // Interpolación lineal por tramos: pts = [[x, puntaje], ...] con x creciente
  const curve = (pts, x) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
    }
    return pts[pts.length - 1][1];
  };
  // Surf: altura de ola en la orilla (m), período (s) y viento efectivo (km/h)
  const SURF_H = [[0.3, 0], [0.6, 45], [1.0, 85], [1.3, 100], [2.0, 100], [2.8, 50], [3.8, 0]];
  const SURF_P = [[4, 0], [6, 30], [8, 65], [10, 90], [12, 100]];
  const SURF_W = [[0, 100], [6, 100], [12, 70], [20, 30], [30, 0]];
  // Caminar: viento efectivo, temperatura del aire, horas hasta la bajamar, ola en la orilla, UV, nubes
  const WALK_W = [[0, 100], [12, 100], [22, 60], [35, 0]];
  const WALK_T = [[8, 0], [14, 40], [19, 85], [22, 100], [26, 100], [30, 50], [35, 0]];
  const WALK_TIDE = [[0, 100], [2, 85], [4, 50], [6, 20]];
  const WALK_WAVE = [[0.5, 100], [1.2, 60], [2.0, 20]];
  const WALK_UV = [[0, 100], [7, 100], [10, 70], [12, 40]];

  // Familia (con niños): poca ola en la orilla, poco viento y agua templada
  const FAM_H = [[0, 100], [0.3, 100], [0.6, 70], [1.0, 25], [1.5, 0]];
  const FAM_W = [[0, 100], [8, 100], [15, 60], [25, 15], [32, 0]];
  const FAM_T = [[16, 0], [20, 60], [23, 100], [30, 100], [34, 50]];

  const windKind = theta => theta > 120 ? "de tierra" : theta >= 60 ? "de costado" : "de frente";
  const hoursToLow = h => (h.tideLows && h.tideLows.length) ? Math.min(...h.tideLows.map(l => Math.abs(h.hour - l))) : null;

  function scoreBeach(b, hour, act = "sol") {
    const h = weatherFor(b, hour);
    // Viento: 0° = viene del mar de frente, 180° = viene de tierra
    const wind = Math.max(h.ws, 0.6 * h.wg);
    const theta = angDiff(h.wd, b.face);
    const expo = (1 + Math.cos(rad(theta))) / 2;
    const kind = windKind(theta);
    const reach = h.wh != null && h.wvd != null ? Math.max(0, Math.cos(rad(angDiff(h.wvd, b.face)))) : null;

    if (act === "surf") {
      if (reach == null) return { b, total: 0, kind, effH: null, act, detail: "sin datos de olas" };
      const effH = h.wh * (0.15 + 0.85 * reach) * b.shelter;       // las playas protegidas casi no reciben mar
      const effW = wind * (0.35 + 0.65 * expo);                    // el viento de tierra casi no molesta
      const hS = curve(SURF_H, effH), pS = h.wp == null ? 50 : curve(SURF_P, h.wp), wS = curve(SURF_W, effW);
      const rain = 1 - 0.3 * clamp((h.pp - 40) / 60, 0, 1);
      const gate = clamp(hS / 50, 0, 1);                           // sin olas suficientes no hay surf, sea cual sea el viento
      const total = Math.round((0.5 * hS + 0.15 * pS + 0.35 * wS) * gate * rain);
      return { b, total, kind, effH, act, detail: "olas ~" + m1(effH) + " m" + (h.wp != null ? " · " + Math.round(h.wp) + " s" : "") + " · viento " + kind };
    }

    if (act === "caminar") {
      const effW = wind * (0.3 + 0.7 * expo * b.shelter);
      const effH = reach == null ? null : h.wh * (0.2 + 0.8 * reach) * b.shelter;
      const lo = hoursToLow(h);
      const wS = curve(WALK_W, effW), tS = curve(WALK_T, h.t);
      const tideS = lo == null ? 60 : curve(WALK_TIDE, lo);
      const waveS = effH == null ? 70 : curve(WALK_WAVE, effH);
      const uvS = curve(WALK_UV, h.uv), cS = h.cc <= 70 ? 100 : 100 - (h.cc - 70);
      const rain = 1 - 0.8 * clamp((h.pp - 15) / 70, 0, 1);
      const total = Math.round((0.30 * wS + 0.25 * tS + 0.20 * tideS + 0.10 * waveS + 0.10 * uvS + 0.05 * cS) * rain);
      return { b, total, kind, effH, act, detail: "viento " + kind + (lo != null && lo <= 2 ? " · marea baja" : "") + (effH != null ? " · olas ~" + m1(effH) + " m" : "") };
    }

    if (act === "familia") {
      const effW = wind * (0.3 + 0.7 * expo * b.shelter);
      const effH = reach == null ? null : h.wh * (0.2 + 0.8 * reach) * b.shelter;
      const hS = effH == null ? 70 : curve(FAM_H, effH), wS = curve(FAM_W, effW), tS = curve(FAM_T, h.t);
      const rain = 1 - 0.7 * clamp((h.pp - 20) / 60, 0, 1);
      const total = Math.round((0.4 * hS + 0.4 * wS + 0.2 * tS) * rain);
      return { b, total, kind, effH, act, detail: "viento " + kind + (effH != null ? " · olas ~" + m1(effH) + " m" : "") };
    }

    const effW = wind * (0.3 + 0.7 * expo * b.shelter);
    const windS = clamp(100 * (WIND_MAX - effW) / (WIND_MAX - WIND_OK), 0, 100);
    // Olas: pegan de frente si vienen desde donde mira la playa; algo siempre entra por refracción
    let waveS = null, effH = null;
    if (reach != null) {
      effH = h.wh * (0.2 + 0.8 * reach) * b.shelter;
      waveS = clamp(100 * (WAVE_MAX - effH) / (WAVE_MAX - WAVE_OK), 0, 100);
    }
    const beachS = waveS == null ? windS : 0.6 * windS + 0.4 * waveS;
    // Temperatura y nubes son iguales para toda la zona: ajustan el puntaje hasta la mitad
    const tempS = clamp(100 * (h.t - T_MIN) / (T_MAX - T_MIN), 0, 100);
    const cloudS = clamp(100 - h.cc, 0, 100);
    const rain = 1 - 0.6 * clamp((h.pp - 20) / 80, 0, 1);
    const total = Math.round(beachS * (0.5 + 0.5 * (tempS + cloudS) / 200) * rain);
    return { b, total, kind, effH, act, detail: "viento " + kind + (effH != null ? " · olas ~" + m1(effH) + " m" : "") };
  }
  const rankAt = (beaches, h, act = "sol") => beaches.map(b => scoreBeach(b, h, act)).sort((x, y) => y.total - x.total);

  // Explicación corta del mejor puesto para surf y caminar (para sol y baño la arma la página)
  function explain(s, hour) {
    const h = weatherFor(s.b, hour), n = s.b.name, wind = Math.round(h.ws);
    if (s.act === "surf") {
      if (s.effH == null) return "No hay datos de olas en este momento, así que no se puede calcular el puntaje de surf.";
      let t = "Olas de " + m1(h.wh) + " m mar adentro; en " + n + " llegan ~" + m1(s.effH) + " m.";
      if (h.wp != null) t += " Período de " + Math.round(h.wp) + " s" + (h.wp < 7 ? " (mar picado, poca fuerza)." : h.wp <= 10 ? " (olas ordenadas)." : " (olas largas y con fuerza).");
      t += " Viento " + s.kind + " de " + wind + " km/h" + (s.kind === "de tierra" ? ": ayuda a limpiar la ola." : s.kind === "de frente" ? ": la desordena." : ": la ensucia un poco.");
      if (s.effH < 0.5) t += " Hay poco oleaje para surfear.";
      if (s.effH > 2.5) t += " Olas grandes: solo con experiencia.";
      return t;
    }
    if (s.act === "caminar") {
      let t = "Viento del " + dirName(h.wd) + " a " + wind + " km/h (" + s.kind + "), " + Math.round(h.t) + "°C";
      t += h.t > 30 ? ": calor, mejor temprano o al atardecer." : h.t < 14 ? ": hace fresco, conviene abrigarse." : ": temperatura agradable.";
      const td = tideText(h);
      if (td) t += " Marea " + td.dir + ", baja a las " + td.lowText + (hoursToLow(h) <= 2 ? ": hay más arena firme." : ".");
      return t;
    }
    if (s.act === "familia") {
      let t = s.effH == null ? "Sin datos de olas." : "Olas de ~" + m1(s.effH) + " m en la orilla" + (s.effH <= 0.4 ? ": agua tranquila para los chicos." : s.effH <= 0.8 ? ": con olitas, conviene estar cerca de los chicos." : ": hay oleaje, no es lo ideal con chicos.");
      t += " Viento " + s.kind + " de " + wind + " km/h" + (wind <= 12 ? ": casi no molesta." : ": levanta arena y enfría.");
      if (h.uv >= 8) t += " UV " + Math.round(h.uv) + ": sombrilla y protector.";
      return t;
    }
    return "";
  }

  // Open-Meteo limita por IP y GitHub comparte IPs entre muchos proyectos: ante un 429 o un error 5xx se reintenta con espera creciente.
  async function getJSON(u) {
    const waits = [3000, 8000, 20000, 40000];
    for (let i = 0; ; i++) {
      let r;
      try { r = await fetch(u); } catch (e) { if (i >= waits.length) throw e; await new Promise(f => setTimeout(f, waits[i])); continue; }
      if (r.ok) return r.json();
      if ((r.status !== 429 && r.status < 500) || i >= waits.length) throw new Error("HTTP " + r.status);
      await new Promise(f => setTimeout(f, waits[i] + Math.random() * 2000));
    }
  }

  // Devuelve las horas de 8 a 20 de hoy y los dos días siguientes, con viento, tiempo y olas.
  // Los campos de primer nivel son de La Paloma; h.pts tiene los datos de cada punto.
  async function fetchPoint(pt, nDays, past = 0) {
    const tz = "&timezone=" + encodeURIComponent(TZ) + "&forecast_days=" + nDays + (past ? "&past_days=" + past : "");
    const wUrl = "https://api.open-meteo.com/v1/forecast?latitude=" + pt.lat + "&longitude=" + pt.lon +
      "&hourly=temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation_probability,uv_index&daily=sunset&wind_speed_unit=kmh" + tz;
    const mUrl = "https://marine-api.open-meteo.com/v1/marine?latitude=" + pt.mlat + "&longitude=" + pt.mlon + "&hourly=wave_height,wave_direction,wave_period,sea_surface_temperature,sea_level_height_msl" + tz;
    const [w, m] = await Promise.allSettled([getJSON(wUrl), getJSON(mUrl)]);
    if (w.status !== "fulfilled") throw w.reason;
    const x = w.value.hourly, mar = {}, out = {};
    if (m.status === "fulfilled" && m.value.hourly) {
      const y = m.value.hourly;
      y.time.forEach((t, i) => {
        mar[t] = {
          wh: y.wave_height?.[i] ?? null, wvd: y.wave_direction?.[i] ?? null, wp: y.wave_period?.[i] ?? null,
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
        wh: mar[t]?.wh ?? null, wvd: mar[t]?.wvd ?? null, wp: mar[t]?.wp ?? null, sst: mar[t]?.sst ?? null, sl: mar[t]?.sl ?? null, slUp: mar[t]?.slUp ?? null,
        sunset: sunset[t.slice(0, 10)] ?? null, tideLows: tide[t.slice(0, 10)] ?? []
      };
    });
    return { times: x.time, byTime: out };
  }

  async function fetchForecast(nDays = 7, past = 0, names = ["paloma", "pedrera"]) {
    const res = await Promise.allSettled(names.map(n => fetchPoint(POINTS[n], nDays, past)));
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

  globalThis.PLAYAS = { TZ, BEACHES, ALL_BEACHES, DEPTS, CITIES_BY_DEPT, pointsOf, CITIES, tideText, POINTS, weatherFor, scoreBeach, rankAt, explain, ACTIVITIES, fetchForecast, nowLocal, dirName, label, m1, angDiff };
})();
