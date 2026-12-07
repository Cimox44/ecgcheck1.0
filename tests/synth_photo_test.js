/* ECGcheck 1.6.2 – FOTO SINTETICHE (nessuna immagine reale, nessun dato di paziente, nessuna dipendenza esterna).
   Genera in memoria tracciati ELI 280 6×2 a 25 mm/s e 10 mm/mV (immagini RGBA) e li legge con la pipeline dell'app
   (ecgphoto.js → autoread.js → criteria.js). Varianti: griglia rosa normale; griglia grigio-scura a bassa saturazione
   (luce fredda, caso 19); testo stampato sopra la griglia in alto e in basso + foglio bianco su un angolo (caso 21);
   voltaggi alti con tracce che si toccano; STEMI inferiore (sicurezza: nessun falso negativo).
   Esecuzione: node tests/synth_photo_test.js   (≈ 1–2 minuti) */
const path = require('path'), vm = require('vm'), fs = require('fs');
const ctx = { console, Math, Date, JSON, Float32Array, Float64Array, Uint8Array, Uint8ClampedArray, Int32Array, Uint16Array, Int16Array, Uint32Array, Array, Object, Set, Map, Number, String, isFinite, isNaN, parseFloat, parseInt, Infinity, NaN, RegExp, Error, Promise };
ctx.window = ctx; vm.createContext(ctx);
['ecgpdf.js', 'ecgphoto.js', 'autoread.js', 'culprit.js', 'criteria.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f }));
const P = ctx.ECGPhoto, AU = ctx.ECGAuto, C = ctx.ECGCriteria;

const PX = 8; // px/mm
const LEADS6x2 = [['I', 'V1'], ['II', 'V2'], ['III', 'V3'], ['aVR', 'V4'], ['aVL', 'V5'], ['aVF', 'V6']];
// battito per derivazione: [P, q, R, S, ST(J), T] in mm (10 mm/mV)
const NORM = { I: [0.8, 0, 6, 1, 0, 2], II: [1.2, 0, 10, 1, 0, 3], III: [0.6, 0, 5, 1.5, 0, 1.2], aVR: [-1, 0, 0.5, 8, 0, -2.5], aVL: [0.3, 0.5, 3, 2, 0, 0.8], aVF: [0.9, 0, 7.5, 1, 0, 2],
  V1: [0.6, 0, 1.5, 9, 0, -0.5], V2: [0.8, 0, 4, 13, 0.5, 4], V3: [0.8, 0, 8, 8, 0.4, 4], V4: [0.8, 0, 14, 4, 0.2, 4], V5: [0.8, 0, 14, 1.5, 0, 3], V6: [0.8, 0, 11, 0.5, 0, 2.5] };
const gauss = (t, c, w) => Math.exp(-0.5 * ((t - c) / w) * ((t - c) / w));
// segnale (mm) al tempo t (s) per un battito con QRS che inizia a t0
function beatVal(b, t, t0, qrsMs) {
  const [Pa, q, R, S, J, T] = b, d = (t - t0) * 1000, Q = qrsMs || 90;
  let v = Pa * gauss(d, -110, 22); // P (PR ≈ 160 ms)
  // QRS: q (0–15%), R (15–50%), S (50–85%), ritorno a J (85–100%)
  const f = d / Q;
  if (f >= 0 && f < 0.15) v += -q * Math.sin(Math.PI * f / 0.15);
  else if (f >= 0.15 && f < 0.5) { const u = (f - 0.15) / 0.35; v += u < 0.5 ? (R + q * 0) * (u / 0.5) : R * (1 - (u - 0.5) / 0.5) + 0; }
  else if (f >= 0.5 && f < 0.85) { const u = (f - 0.5) / 0.35; v += u < 0.5 ? -S * (u / 0.5) : -S * (1 - (u - 0.5) / 0.5) + J * ((u - 0.5) / 0.5); }
  else if (f >= 0.85 && d < Q + 280) { v += J * Math.max(0, 1 - Math.max(0, d - Q - 60) / 220); }
  v += T * gauss(d, Q + 200, 50); // T
  return v;
}
function render(opt) {
  const W = Math.round(290 * PX), H = Math.round(190 * PX);
  const img = new Uint8ClampedArray(W * H * 4);
  const pap = opt.dark ? [207, 211, 220] : [252, 228, 226], thin = opt.dark ? [182, 180, 188] : [244, 190, 190], thick = opt.dark ? [124, 113, 119] : [228, 120, 126];
  const set = (x, y, c, a) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; for (let k = 0; k < 3; k++) img[i + k] = img[i + k] * (1 - a) + c[k] * a; img[i + 3] = 255; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; img[i] = pap[0]; img[i + 1] = pap[1]; img[i + 2] = pap[2]; img[i + 3] = 255; }
  const gx0 = 10 * PX, gy0 = 10 * PX, gx1 = W - 10 * PX, gy1 = H - 10 * PX;
  for (let mm = 0; gx0 + mm * PX <= gx1; mm++) { const x = gx0 + mm * PX, tk = mm % 5 === 0; for (let y = gy0; y <= gy1; y++) { set(x, y, tk ? thick : thin, 1); if (tk && opt.dark) set(x + 1, y, thick, 0.8); if (tk) set(x - 1, y, thick, opt.dark ? 0.8 : 0.4); } }
  for (let mm = 0; gy0 + mm * PX <= gy1; mm++) { const y = gy0 + mm * PX, tk = mm % 5 === 0; for (let x = gx0; x <= gx1; x++) { set(x, y, tk ? thick : thin, 1); if (tk && opt.dark) set(x, y + 1, thick, 0.8); if (tk) set(x, y - 1, thick, opt.dark ? 0.8 : 0.4); } }
  const ink = [35, 35, 40];
  const dot = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const d = Math.hypot(dx, dy); if (d <= r + 0.5) set(x + dx, y + dy, ink, Math.min(1, r + 0.5 - d + 0.3)); } };
  const line = (x0, y0, x1, y1, r) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2)); for (let i = 0; i <= n; i++) dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, r); };
  const rr = 60 / opt.hr, base0 = gy0 + 30 * PX, step = 25 * PX, x0 = gx0 + 10 * PX;
  LEADS6x2.forEach((pair, ri) => {
    const yb = base0 + ri * step;
    // impulso di taratura 10 mm
    line(x0 - 8 * PX, yb, x0 - 6 * PX, yb, 1); line(x0 - 6 * PX, yb, x0 - 6 * PX, yb - 10 * PX, 1); line(x0 - 6 * PX, yb - 10 * PX, x0 - 1 * PX, yb - 10 * PX, 1); line(x0 - 1 * PX, yb - 10 * PX, x0 - 1 * PX, yb, 1); line(x0 - 1 * PX, yb, x0, yb, 1);
    pair.forEach((nm, ci) => {
      const b = (opt.leads && opt.leads[nm]) || NORM[nm];
      let px = null, py = null;
      for (let k = 0; k <= 125 * PX; k++) {
        const t = ci * 5 + k / PX / 25;
        let v = 0; for (let j = -1; j < 14; j++) v += beatVal(b, t, 0.35 + j * rr, opt.qrs);
        const x = x0 + ci * 125 * PX + k, y = yb - v * PX;
        if (px !== null) line(px, py, x, y, 1); px = x; py = y;
      }
    });
  });
  // testo stampato sopra la griglia (testata e piè di pagina) + foglio bianco su un angolo (caso 21)
  if (opt.text) {
    const glyphs = (yTop, x0t, x1t, seed) => { let s = seed; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280; for (let x = x0t; x < x1t; x += 2.6 * PX) { if (rnd() < 0.18) continue; const h = 3 * PX; const kind = Math.floor(rnd() * 4); line(x, yTop, x, yTop + h, 1); if (kind === 0) line(x, yTop, x + 1.6 * PX, yTop, 1); if (kind === 1) line(x, yTop + h, x + 1.6 * PX, yTop + h, 1); if (kind === 2) line(x + 1.6 * PX, yTop, x + 1.6 * PX, yTop + h, 1); if (kind === 3) line(x, yTop + h / 2, x + 1.6 * PX, yTop + h / 2, 1); } };
    glyphs(gy0 + 2 * PX, gx0 + 60 * PX, gx0 + 110 * PX, 7); glyphs(gy0 + 7 * PX, gx0 + 60 * PX, gx0 + 110 * PX, 11); glyphs(gy0 + 12 * PX, gx0 + 60 * PX, gx0 + 110 * PX, 13);
    glyphs(base0 + 5 * step + 11 * PX, gx0 + 2 * PX, gx1 - 30 * PX, 17);
    for (let y = 0; y < gy0 + 16 * PX; y++) for (let x = 0; x < 55 * PX; x++) set(x, y, [246, 246, 248], 1);
  }
  return { width: W, height: H, data: img };
}
function read(opt, prof) {
  const res = P.analyzePhoto(render(opt), { profilo: prof || 'eli280', velocita: 25, guadagno: 10 });
  const L = {}; Object.keys(res.leads || {}).forEach(k => { const l = res.leads[k]; L[k] = Object.assign({}, l); });
  const A = { ok: res.ok, source: 'foto', leadsUnreliable: res.leadsUnreliable, quality: res.quality, leads: L, glob: res.glob || {}, rhythm: res.rhythm, machine: {}, prDep: {} };
  const d = { paziente: {}, contesto: {}, tecnica: {}, ritmo: {}, intervalli: {}, asse: {}, atri: {}, morfologia: {}, leads: {}, extra: {}, pattern: {}, tcl: {}, manual: {}, asseCalc: {}, qtcCalc: {} };
  const setp = (p, v) => { const ks = p.split('.'); let o = d; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; o[ks[ks.length - 1]] = v; };
  const out = AU.apply(A, d, setp, { all: true }); d.lowConf = out.lowConf; d.fotoDaVerificare = true;
  return { res, d, r: C.analizza(d) };
}
// SYNTH_DUMP=file.rgba node tests/synth_photo_test.js [dark|text|hv] → salva solo l'immagine (controllo visivo)
if (process.env.SYNTH_DUMP) { const v = process.argv[2] || ''; const im = render({ hr: 75, dark: v === 'dark', text: v === 'text' }); fs.writeFileSync(process.env.SYNTH_DUMP, Buffer.from(im.data.buffer)); console.log(im.width, im.height); process.exit(0); }
let ok = 0, tot = 0;
const t = (nome, cond, info) => { tot++; if (cond) ok++; console.log((cond ? '✔' : '✘') + ' ' + nome + (info ? ' [' + info + ']' : '')); };
const ids = r => r.reperti.map(f => f.id);
const info = o => 'righe ' + o.res.rows + ', FC ' + Math.round(o.r.misure.fc) + ', PR ' + o.r.misure.pr + ', asse ' + o.r.misure.asse + ', ST ' + o.r.sintesi.nLette + '/12, ' + o.r.sintesi.ritmo;
const sano = (nome, o) => {
  t(nome + ': 6 righe, FC 75 ± 4', o.res.rows === 6 && Math.abs(o.r.misure.fc - 75) <= 4, info(o));
  t(nome + ': ritmo sinusale, nessuna falsa tachicardia/flutter/QT corto', /^Ritmo sinusale/.test(o.r.sintesi.ritmo) && !ids(o.r).some(x => /^(tachi|flutter|sqts|fa)/.test(x)));
  t(nome + ': asse normale (±30° da +60°)', o.r.misure.asse != null && Math.abs(o.r.misure.asse - 60) <= 30, 'asse ' + o.r.misure.asse);
  t(nome + ': nessun STEMI/OMI, ST letto in ≥ 9/12', !o.r.reperti.some(f => f.tag === 'omi' || f.tag === 'omiSosp') && o.r.sintesi.nLette >= 9, 'ST ' + o.r.sintesi.nLette + '/12');
};
sano('Griglia rosa', read({ hr: 75 }));
sano('Griglia grigio-scura (luce fredda)', read({ hr: 75, dark: true }));
const tx = read({ hr: 75, text: true });
sano('Testo stampato sopra la griglia + foglio sull\'angolo', tx);
const txa = read({ hr: 75, text: true }, 'auto');
t('… in Automatico: formato 6×2 riconosciuto', /6×2/.test(txa.res.profile) && txa.res.rows === 6, txa.res.profile);
// voltaggi alti (R/S che raggiungono la riga vicina)
const hv = Object.assign({}, NORM, { V1: [0.6, 0, 1.5, 20, 0.5, 1], V2: [0.8, 0, 4, 26, 1, 5], V3: [0.8, 0, 10, 18, 0.8, 5], V4: [0.8, 0, 24, 6, 0.4, 5], V5: [0.8, 0, 22, 2, 0, 4], V6: [0.8, 0, 18, 1, 0, 3] });
const ohv = read({ hr: 75, leads: hv });
t('Voltaggi alti: 6 righe, FC 75 ± 4, nessun STEMI/OMI', ohv.res.rows === 6 && Math.abs(ohv.r.misure.fc - 75) <= 4 && !ohv.r.reperti.some(f => f.tag === 'omi'), info(ohv));
// STEMI inferiore (sicurezza)
const st = Object.assign({}, NORM, { II: [1.2, 0, 9, 1, 2.5, 4], III: [0.6, 0, 6, 1, 3, 4], aVF: [0.9, 0, 7.5, 1, 2.8, 4], aVL: [0.3, 0.5, 3, 2, -1.5, -1], I: [0.8, 0, 6, 1, -0.5, 1] });
const ost = read({ hr: 75, leads: st });
t('STEMI inferiore sintetico (STE 2,5–3 mm II, III, aVF) → riconosciuto', ost.r.reperti.some(f => f.tag === 'omi'), info(ost) + ' · ' + ost.r.reperti.filter(f => f.tag === 'omi').map(f => f.id).join(','));
console.log(ok + '/' + tot);
process.exit(ok === tot ? 0 : 1);
