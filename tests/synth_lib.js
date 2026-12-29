/* ECGcheck 1.7.0 – GENERATORE DI ECG SINTETICI per i test (nessuna immagine reale, nessun dato di paziente).
   Usato da tests/synth_photo_test.js (richieste A, B, C e screenshot a griglia azzurra in PNG/JPEG). */
/* Generatore di ECG SINTETICI (nessun dato reale): battiti parametrici per derivazione, griglia rosa / azzurra,
   formato 6×2 o 3×4 + striscia del ritmo, risoluzione e spessore della traccia variabili, degradazione tipo JPEG.
   Battito: P (onset a −PR ms dall'inizio del QRS, durata Pd, forma sin^1.5), segmento PR (prSeg mm), QRS a vertici
   [[t ms, mm], ...] (0 = inizio QRS), J e ST60, T, TP inclinato (spodick), spike di stimolazione. */
const gaussW = (x) => Math.exp(-0.5 * x * x);
function qrsNarrow(q, R, S, ms) { ms = ms || 90; const v = [[0, 0]]; if (q) v.push([ms * 0.12, -q]); v.push([ms * 0.42, R]); if (S) v.push([ms * 0.72, -S]); v.push([ms, null]); return v; }
// BBS laterale (I, aVL, V6): R larga e monofasica con plateau/notch medio (criterio di Strauss)
function qrsLbbbLat(R, ms, strauss) { ms = ms || 150; const v = [[0, 0], [ms * 0.25, R * 0.75]]; if (strauss) { v.push([ms * 0.4, R * 0.95], [ms * 0.5, R * 0.8], [ms * 0.62, R]); } else v.push([ms * 0.55, R]); v.push([ms * 0.85, R * 0.5], [ms, null]); return v; }
// BBS destro (V1–V3): r piccola + S profonda e larga
function qrsLbbbRight(r, S, ms) { ms = ms || 150; return [[0, 0], [ms * 0.12, r], [ms * 0.22, -S * 0.6], [ms * 0.45, -S], [ms * 0.75, -S * 0.55], [ms, null]]; }
// inserisce un'incisura (cambio di pendenza / inversione locale) di durata durMs e profondità depth (mm, verso
// opposto alla pendenza) centrata in tC ms
function addNotch(v, tC, durMs, depth) {
  // incisura a PLATEAU di durata durMs (la branca si ferma al livello del centro, con un piccolo avvallamento di
  // «depth» mm, poi riprende): la branca prima e dopo diventa più ripida per raggiungere gli stessi punti
  const val = t => { for (let i = 0; i < v.length - 1; i++) { const a = v[i], b = v[i + 1]; if (t >= a[0] && t <= b[0]) { const bv = b[1] == null ? 0 : b[1]; return a[1] + (bv - a[1]) * (t - a[0]) / Math.max(1e-6, b[0] - a[0]); } } return 0; };
  const t0 = tC - durMs / 2, t1 = tC + durMs / 2, tA = t0 - durMs * 0.3, tB = t1 + durMs * 0.3;
  const yA = val(tA), yB = val(tB), ym = val(tC), sl = Math.sign(yB - yA) || 1;
  const out = v.filter(p => p[0] < tA || p[0] > tB);
  out.push([tA, yA], [t0, ym], [tC, ym - sl * (depth || 0.3)], [t1, ym], [tB, yB]);
  return out.sort((a, b) => a[0] - b[0]);
}
function interpQRS(v, t, J) { for (let i = 0; i < v.length - 1; i++) { const a = v[i], b = v[i + 1]; if (t >= a[0] && t <= b[0]) { const bv = b[1] == null ? J : b[1]; return a[1] + (bv - a[1]) * (t - a[0]) / Math.max(1e-6, b[0] - a[0]); } } return J; }
// valore (mm) al tempo d (ms) dall'inizio del QRS
function beat(L, d, rrMs) {
  const PR = L.PR == null ? 160 : L.PR, Pd = L.Pd == null ? 100 : L.Pd, Pa = L.P == null ? 1 : L.P;
  const qrs = L.qrs || 90, v = L.v || qrsNarrow(L.q || 0, L.R == null ? 8 : L.R, L.S || 0, qrs), J = L.J || 0, st60 = L.st60 == null ? J : L.st60, T = L.T == null ? 2.5 : L.T;
  const qEnd = v[v.length - 1][0];
  let y = 0;
  // P: forma sin^1.5 tra −PR e −PR + Pd
  const pt = (d + PR) / Pd;
  if (L.pAbsent !== true && pt >= 0 && pt <= 1) y += Pa * Math.pow(Math.sin(Math.PI * pt), 1.5);
  // segmento PR (Ta): dalla fine della P all'inizio del QRS, raccordato
  if (L.prSeg && d > -PR + Pd * 0.5 && d < 0) { const u = (d - (-PR + Pd * 0.5)) / (PR - Pd * 0.5); y += L.prSeg * Math.min(1, u * 3) * Math.min(1, (0 - d) / 8 + 0.3); }
  if (d >= 0 && d <= qEnd) y += interpQRS(v, d, J);
  else if (d > qEnd) {
    const e = d - qEnd;
    // ST: J → ST60 (lineare), poi raccordo con la T
    let st = e <= 60 ? J + (st60 - J) * e / 60 : st60 * Math.max(0, 1 - (e - 60) / 160);
    if (L.convex && e <= 140) st += L.convex * Math.sin(Math.PI * Math.min(1, e / 140));
    y += st;
    if (L.jw && e <= 40) y += L.jw * gaussW((e - 10) / 6); // onda J (notch) all'inizio dello ST
    const tc = L.tPeak || 210, tw = L.tW || 55; y += T * gaussW((e - (tc - 60)) / tw);
  }
  // TP discendente (Spodick): rampa lineare dalla fine della T alla P successiva
  // TP discendente (Spodick): sale a +tp tra 250 e 380 ms (coda della T) e scende linearmente a 0 all'inizio della P
  if (L.tp) { const pOn = rrMs - PR; if (d > 250 && d <= 380) y += L.tp * (d - 250) / 130; else if (d > 380 && d < pOn) y += L.tp * (1 - (d - 380) / Math.max(60, pOn - 380)); }
  return y;
}
function render(opt) {
  const PX = opt.px || 8, layout = opt.layout || '6x2', dark = opt.dark, blue = opt.blue;
  const rowsL = layout === '3x4' ? [['I', 'aVR', 'V1', 'V4'], ['II', 'aVL', 'V2', 'V5'], ['III', 'aVF', 'V3', 'V6'], ['II*']] : [['I', 'V1'], ['II', 'V2'], ['III', 'V3'], ['aVR', 'V4'], ['aVL', 'V5'], ['aVF', 'V6']];
  const colMs = layout === '3x4' ? 2500 : 5000, nCols = rowsL[0].length;
  const stepMm = layout === '3x4' ? 28 : 25, topMm = layout === '3x4' ? 18 : 30;
  const Wmm = layout === '3x4' ? 258 : 290, Hmm = layout === '3x4' ? 128 : 190;
  const W = Math.round(Wmm * PX), H = Math.round(Hmm * PX);
  const img = new Uint8ClampedArray(W * H * 4);
  const pap = blue ? [236, 243, 251] : dark ? [207, 211, 220] : [252, 228, 226], thin = blue ? [214, 228, 246] : dark ? [182, 180, 188] : [244, 190, 190], thick = blue ? [178, 202, 236] : dark ? [124, 113, 119] : [228, 120, 126];
  const set = (x, y, c, a) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; for (let k = 0; k < 3; k++) img[i + k] = img[i + k] * (1 - a) + c[k] * a; img[i + 3] = 255; };
  for (let i = 0; i < W * H; i++) { img[i * 4] = pap[0]; img[i * 4 + 1] = pap[1]; img[i * 4 + 2] = pap[2]; img[i * 4 + 3] = 255; }
  const mg = layout === '3x4' ? 2 : 10, gx0 = mg * PX, gy0 = mg * PX, gx1 = W - mg * PX, gy1 = H - mg * PX;
  const gl = Math.max(1, Math.round(PX / 8));
  for (let mm = 0; gx0 + mm * PX <= gx1; mm++) { const x = gx0 + mm * PX, tk = mm % 5 === 0; for (let y = gy0; y <= gy1; y++) for (let k = 0; k < gl; k++) set(x + k, y, tk ? thick : thin, 1); }
  for (let mm = 0; gy0 + mm * PX <= gy1; mm++) { const y = gy0 + mm * PX, tk = mm % 5 === 0; for (let x = gx0; x <= gx1; x++) for (let k = 0; k < gl; k++) set(x, y + k, tk ? thick : thin, 1); }
  const ink = opt.ink || [30, 30, 38], r0 = opt.thick == null ? Math.max(0.6, PX / 8) : opt.thick; // raggio del tratto in px
  const dot = (x, y, r) => { const R = Math.ceil(r + 1); for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const xx = Math.floor(x) + dx, yy = Math.floor(y) + dy; const d = Math.hypot(xx + 0.5 - x, yy + 0.5 - y); const a = Math.max(0, Math.min(1, r + 0.5 - d)); if (a > 0) { const i = (yy * W + xx) * 4; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; for (let k = 0; k < 3; k++) img[i + k] = Math.min(img[i + k], img[i + k] * (1 - a) + ink[k] * a); } } };
  const line = (x0, y0, x1, y1, r) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3)); for (let i = 0; i <= n; i++) dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, r); };
  const hr = opt.hr || 75, rr = 60000 / hr, x0 = gx0 + (layout === '3x4' ? 8 : 10) * PX;
  const beats = []; { let t = 350 + (opt.phase || 0); const jit = opt.rrJitter || 0; let s = 7; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280; while (t < 10500) { beats.push(t); t += rr * (1 + (opt.af ? (rnd() - 0.5) * 0.5 : jit ? Math.sin(beats.length * 1.3) * jit : 0)); } }
  // 1.8.5: extrasistole ventricolare (opt.pvc = { idx, pre, leads }): il battito sinusale idx è sostituito da un battito
  // prematuro (pre ms dopo il precedente) con QRS/T propri e senza P; il battito successivo resta → pausa compensatoria
  const pvcT = new Set();
  // 1.9.3: idx può essere un elenco (bigeminismo: battiti prematuri alternati ai sinusali)
  // 1.9.5: extrasistole INTERPOLATA (opt.pvc.interp = allungamento del PR in ms): battito prematuro AGGIUNTO tra due sinusali,
  // la P sinusale successiva resta in orario e conduce con PR allungato (conduzione retrograda occulta) → nessuna pausa
  const prX = new Map();
  if (opt.pvc && opt.pvc.interp != null) { const ix = opt.pvc.idx; if (beats[ix] != null && ix > 0) { const tP = beats[ix - 1] + opt.pvc.pre, nb = beats[ix] + opt.pvc.interp; beats.splice(ix, 1, tP, nb); pvcT.add(tP); prX.set(nb, opt.pvc.interp); } }
  else if (opt.pvc) [].concat(opt.pvc.idx).forEach(ix => { if (beats[ix] != null && ix > 0) { const tP = beats[ix - 1] + opt.pvc.pre; beats[ix] = tP; pvcT.add(tP); } });
  const beatL = (LL, nmX, b) => pvcT.has(b) ? Object.assign({}, LL, { P: 0, pAbsent: true, prSeg: 0 }, (opt.pvc.leads || {})[nmX] || {}) : prX.has(b) ? Object.assign({}, LL, { PR: (LL.PR == null ? 160 : LL.PR) + prX.get(b) }) : LL;
  rowsL.forEach((row, ri) => {
    const yb = gy0 + (topMm + ri * stepMm) * PX;
    if (opt.pulse !== false) { const c = r0; line(x0 - 8 * PX, yb, x0 - 6 * PX, yb, c); line(x0 - 6 * PX, yb, x0 - 6 * PX, yb - 10 * PX, c); line(x0 - 6 * PX, yb - 10 * PX, x0 - 1 * PX, yb - 10 * PX, c); line(x0 - 1 * PX, yb - 10 * PX, x0 - 1 * PX, yb, c); line(x0 - 1 * PX, yb, x0, yb, c); }
    row.forEach((nm0, ci) => {
      const nm = nm0.replace('*', ''), full = nm0.endsWith('*');
      const L = (opt.leads && opt.leads[nm]) || {};
      const tA = full ? 0 : ci * colMs, tB = full ? 10000 : (ci + 1) * colMs;
      let px = null, py = null;
      const nS = Math.round((tB - tA) / 1000 * 25 * PX);
      for (let k = 0; k <= nS; k++) {
        const t = tA + k / PX / 25 * 1000;
        const vb = (LL, nmX) => { let a = 0; beats.forEach(b => { const d = t - b; if (d > -400 && d < rr + 200) a += beat(beatL(LL, nmX || nm, b), d, rr); }); return a; };
        let v;
        // derivazioni periferiche coerenti con Einthoven/Goldberger (opt.einthoven): III, aVR, aVL, aVF da I e II
        if (opt.einthoven && ['III', 'aVR', 'aVL', 'aVF'].includes(nm)) { const a = vb(opt.leads.I || {}, 'I'), b2 = vb(opt.leads.II || {}, 'II'); v = nm === 'III' ? b2 - a : nm === 'aVR' ? -(a + b2) / 2 : nm === 'aVL' ? a - b2 / 2 : b2 - a / 2; }
        else v = vb(L);
        if (opt.spike && beats.some(b => Math.abs(t - (b - (opt.spikeAt || 2))) < 0.5 * 1000 / 25 / PX)) { const f = opt.einthoven ? ({ III: 0, aVR: -1, aVL: 0.5, aVF: 0.5 })[nm] : undefined; v += opt.spike * (f != null ? f : (L.spikeSign || 1)); }
        if (opt.noise) v += (Math.sin(t * 0.37) + Math.sin(t * 1.13)) * opt.noise;
        const x = x0 + (full ? 0 : ci * colMs / 1000 * 25 * PX) + k, y = yb - v * PX;
        if (px !== null) line(px, py, x, y, r0); px = x; py = y;
      }
    });
  });
  const out = { width: W, height: H, data: img, beats };
  return opt.jpeg ? jpegLike(out, opt.jpeg) : out;
}
// degradazione tipo JPEG: YCbCr, croma sottocampionata 2×2 e sfocata, quantizzazione a blocchi 8×8 della luminanza
function jpegLike(im, q) {
  const { width: W, height: H, data } = im, n = W * H; const Y = new Float32Array(n), Cb = new Float32Array(n), Cr = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]; Y[i] = 0.299 * r + 0.587 * g + 0.114 * b; Cb[i] = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b; Cr[i] = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b; }
  const sub = C => { const o = new Float32Array(n); for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { let s = 0, c = 0; for (let dy = -1; dy <= 2; dy++) for (let dx = -1; dx <= 2; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && xx >= 0 && yy < H && xx < W) { s += C[yy * W + xx]; c++; } } const m = s / c; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) if (y + dy < H && x + dx < W) o[(y + dy) * W + x + dx] = 128 + (m - 128) * (q < 70 ? 0.85 : 0.92); } return o; };
  const cb = sub(Cb), cr = sub(Cr);
  const step = q >= 90 ? 2 : q >= 75 ? 4 : 7; // quantizzazione della media dei blocchi 8×8 (effetto a blocchi)
  for (let by = 0; by < H; by += 8) for (let bx = 0; bx < W; bx += 8) { let s = 0, c = 0; for (let y = by; y < Math.min(H, by + 8); y++) for (let x = bx; x < Math.min(W, bx + 8); x++) { s += Y[y * W + x]; c++; } const m = s / c, mq = Math.round(m / step) * step; for (let y = by; y < Math.min(H, by + 8); y++) for (let x = bx; x < Math.min(W, bx + 8); x++) Y[y * W + x] += (mq - m); }
  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) { const y = Y[i], u = cb[i] - 128, v = cr[i] - 128; out[i * 4] = y + 1.402 * v; out[i * 4 + 1] = y - 0.344136 * u - 0.714136 * v; out[i * 4 + 2] = y + 1.772 * u; out[i * 4 + 3] = 255; }
  return { width: W, height: H, data: out, beats: im.beats };
}
module.exports = { render, qrsNarrow, qrsLbbbLat, qrsLbbbRight, addNotch, beat };
