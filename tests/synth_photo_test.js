/* ECGcheck 1.6.2–1.7.0 – FOTO SINTETICHE (nessuna immagine reale, nessun dato di paziente, nessuna dipendenza esterna).
   Genera in memoria tracciati ELI 280 6×2 a 25 mm/s e 10 mm/mV (immagini RGBA) e li legge con la pipeline dell'app
   (ecgphoto.js → autoread.js → criteria.js). Varianti: griglia rosa normale; griglia grigio-scura a bassa saturazione
   (luce fredda, caso 19); testo stampato sopra la griglia in alto e in basso + foglio bianco su un angolo (caso 21);
   voltaggi alti con tracce che si toccano; STEMI inferiore (sicurezza: nessun falso negativo).
   Esecuzione: node tests/synth_photo_test.js   (≈ 1–2 minuti) */
const path = require('path'), fs = require('fs');
// caricamento con new Function (non con vm.createContext): stesso codice, lettura delle foto molto più veloce
const ctx = {}; ctx.window = ctx;
['ecgpdf.js', 'ecgtrace.js', 'ecgphoto.js', 'autoread.js', 'culprit.js', 'criteria.js'].forEach(f => new Function('window', 'module', 'require', fs.readFileSync(path.join(__dirname, '..', f), 'utf8') + '\n//# sourceURL=' + f).call(ctx, ctx, undefined, undefined));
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

/* ---------------- 1.7.0: richieste A, B, C e screenshot a griglia azzurra (generatore tests/synth_lib.js) ---------------- */
const SL = require('./synth_lib.js');
function read2(opt, prof) {
  const res = P.analyzePhoto(SL.render(opt), { profilo: prof || 'auto', velocita: 25, guadagno: 10 });
  const L = {}; Object.keys(res.leads || {}).forEach(k => { L[k] = Object.assign({}, res.leads[k]); });
  const prDep = {}; Object.keys(L).forEach(k => { if (L[k].prDep != null) prDep[k] = L[k].prDep; });
  const A = { ok: res.ok, source: 'foto', leadsUnreliable: res.leadsUnreliable, quality: res.quality, leads: L, glob: res.glob || {}, rhythm: res.rhythm, machine: {}, prDep, pxOrig: res.pxOrig };
  const d = { paziente: {}, contesto: {}, tecnica: {}, ritmo: {}, intervalli: {}, asse: {}, atri: {}, morfologia: {}, leads: {}, extra: {}, pattern: {}, tcl: {}, manual: {}, asseCalc: {}, qtcCalc: {} };
  const setp = (p2, v) => { const ks = p2.split('.'); let o = d; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; o[ks[ks.length - 1]] = v; };
  const out = AU.apply(A, d, setp, { all: true }); d.lowConf = out.lowConf; d.fotoDaVerificare = true;
  return { res, d, r: C.analizza(d) };
}
const NORM2 = () => ({ I: { P: 0.8, R: 6, S: 1, T: 2 }, II: { P: 1.2, R: 10, S: 1, T: 3 }, III: { P: 0.5, R: 5, S: 1.5, T: 1.2 }, aVR: { P: -1, R: 0.5, S: 8, T: -2.5 }, aVL: { P: 0.3, q: 0.5, R: 3, S: 2, T: 0.8 }, aVF: { P: 0.8, R: 7.5, S: 1, T: 2 },
  V1: { P: 0.6, R: 1.5, S: 9, T: -0.5 }, V2: { P: 0.8, R: 4, S: 13, J: 0.5, T: 4 }, V3: { P: 0.8, R: 8, S: 8, J: 0.4, T: 4 }, V4: { P: 0.8, R: 14, S: 4, J: 0.2, T: 4 }, V5: { P: 0.8, R: 14, S: 1.5, T: 3 }, V6: { P: 0.8, R: 11, S: 0.5, T: 2.5 } });
const mk2 = mod => { const L = NORM2(); Object.keys(mod || {}).forEach(k => { L[k] = Object.assign({}, L[k], mod[k]); }); return L; };
// BBS sintetico (QRS 150 ms), ST-T discordanti proporzionati
function lbbb(o) {
  o = o || {}; const q = 150, k = o.k || 1;
  const lat = (Rr, j, t) => ({ P: 0.8, v: SL.qrsLbbbLat(Rr, q, true), qrs: q, J: j, st60: j * 1.3, T: t, PR: 170, Pd: 100 });
  const rgt = (r, Sd, j, t) => ({ P: 0.6, v: SL.qrsLbbbRight(r, Sd, q), qrs: q, J: j, st60: j * 1.2, T: t, PR: 170, Pd: 100 });
  const L = { I: lat(9 * k, -0.8, -2), aVL: lat(8 * k, -0.8, -2), V5: lat(12 * k, -1, -3), V6: lat(11 * k, -0.9, -2.5), II: Object.assign(rgt(3, 6, 0.5, 0.8), { P: 1.2 }), III: rgt(0.5, 8, 0.9, 1.5), aVF: rgt(0.5, 6, 0.6, 1.2), aVR: Object.assign(rgt(0.3, 6, 0.4, 1.2), { P: -0.8 }),
    V1: rgt(0.5, 14 * k, 1.5, 3), V2: rgt(0.8, 20 * k, 2.2, 5), V3: rgt(1.2, 18 * k, 2, 5), V4: rgt(4, 10 * k, 0.8, 2) };
  Object.keys(o.mod || {}).forEach(l => { L[l] = Object.assign({}, L[l], o.mod[l]); });
  if (o.noP) Object.keys(L).forEach(l => { L[l].P = 0; });
  return L;
}
const has = (o, id) => o.r.reperti.some(f => f.id === id);
const sgInfo = o => o.r.ctx && o.r.ctx.sgarb ? o.r.ctx.sgarb.righe.filter(x => /^V[1-6]$/.test(x.l)).map(x => x.l + ' ' + x.st + '/' + x.s + ' ' + x.esito.split(' ')[0]).join(', ') : '-';
// A) Smith-modified Sgarbossa automatico
[8, 6].forEach(px => {
  let o = read2({ px, hr: 72, leads: lbbb(), einthoven: true }, 'eli280');
  t('A · BBS con ST discordante proporzionato (' + px + ' px/mm) → BBS riconosciuto, Smith-Sgarbossa e Barcellona negativi', o.d.morfologia.qsV1 && has(o, 'sgarbossa-neg') && !has(o, 'smith-sgarbossa') && !has(o, 'barcelona') && !has(o, 'smith-sgarbossa-inc'), sgInfo(o));
  o = read2({ px, hr: 72, leads: lbbb({ mod: { V5: { J: 1.5, st60: 1.8, T: 2 }, V6: { J: 1.3, st60: 1.5, T: 2 } } }), einthoven: true }, 'eli280');
  t('A · BBS + STE concordante V5–V6 (' + px + ' px/mm) → Smith-Sgarbossa positivo', has(o, 'smith-sgarbossa'), sgInfo(o));
  o = read2({ px, hr: 72, leads: lbbb({ mod: { V2: { J: -1.5, st60: -1.5, T: -1 }, V3: { J: -1.3, st60: -1.3, T: -1 } } }), einthoven: true }, 'eli280');
  t('A · BBS + STD concordante V2–V3 (' + px + ' px/mm) → Smith-Sgarbossa positivo', has(o, 'smith-sgarbossa'), sgInfo(o));
  o = read2({ px, hr: 72, leads: lbbb({ mod: { V2: { J: 6, st60: 6.5, T: 7 }, V3: { J: 5.5, st60: 6, T: 7 } } }), einthoven: true }, 'eli280');
  t('A · BBS + STE discordante eccessivo V2–V3, ST/S ≈ 0,3 (' + px + ' px/mm) → Smith-Sgarbossa positivo', has(o, 'smith-sgarbossa'), sgInfo(o));
  o = read2({ px, hr: 72, leads: lbbb({ k: 1.45 }), einthoven: true }, 'eli280');
  t('A · BBS con S profonde che toccano la riga sottostante, ST proporzionato (' + px + ' px/mm) → nessun falso Smith-Sgarbossa', !has(o, 'smith-sgarbossa') && !has(o, 'barcelona'), sgInfo(o));
  o = read2({ px, hr: 70, leads: lbbb({ noP: true }), einthoven: true, spike: 8, spikeAt: 2 }, 'eli280');
  t('A · ritmo stimolato dal VD con spike (' + px + ' px/mm) → «possibile ritmo stimolato» proposto, spike esclusi, Smith-Sgarbossa negativo', o.d.ritmo.pacing === 'ventricolare' && has(o, 'paced') && has(o, 'sgarbossa-neg') && !has(o, 'smith-sgarbossa'), 'QRS ' + o.d.intervalli.qrs + ' · ' + sgInfo(o));
  o = read2({ px, hr: 70, leads: lbbb({ noP: true, mod: { V5: { P: 0, J: 1.6, st60: 2, T: 2 }, V6: { P: 0, J: 1.4, st60: 1.8, T: 2 } } }), einthoven: true, spike: 8, spikeAt: 2 }, 'eli280');
  t('A · ritmo stimolato + STE concordante V5–V6 (' + px + ' px/mm) → Smith-Sgarbossa positivo', o.d.ritmo.pacing === 'ventricolare' && has(o, 'smith-sgarbossa'), sgInfo(o));
});
{ const o = read2({ px: 8, hr: 70, leads: lbbb(), einthoven: true }, 'eli280'); t('A · BBS senza spike → nessun ritmo stimolato proposto', !o.d.ritmo.pacing); }
// B) Cabrera / Chapman automatici
{
  const q = 150, latUp = Rr => [[0, 0], [q * 0.45, Rr * 0.9], [q * 0.6, Rr], [q * 0.85, Rr * 0.5], [q, null]];
  const cab = (dur, px) => { const L = lbbb(px < 8 ? { k: 0.8 } : {}); ['V3', 'V4'].forEach(k => { L[k] = Object.assign({}, L[k], { v: SL.addNotch(L[k].v, q * 0.66, dur, 0.4) }); }); return read2({ px, hr: 72, leads: L, einthoven: true }, 'eli280'); };
  const chap = (dur, px) => { const L = lbbb(); ['I', 'V6'].forEach(k => { L[k] = Object.assign({}, L[k], { v: SL.addNotch(latUp(k === 'I' ? 9 : 11), q * 0.22, dur, 0.4) }); }); return read2({ px, hr: 72, leads: L, einthoven: true }, 'eli280'); };
  let o = cab(50, 8); t('B · BBS + incisura di 50 ms sulla risalita della S in V3–V4 (8 px/mm) → Cabrera proposto', o.d.pattern.cabrera === true && has(o, 'cabrera'), o.d.lowConf['pattern.cabrera']);
  o = cab(40, 8); t('B · incisura di 40 ms (8 px/mm) → Cabrera proposto', o.d.pattern.cabrera === true, o.d.lowConf['pattern.cabrera']);
  o = cab(50, 6); t('B · incisura di 50 ms (6 px/mm, limite di risoluzione) → Cabrera proposto', o.d.pattern.cabrera === true, o.d.lowConf['pattern.cabrera']);
  o = cab(30, 8); t('B · incisura di 30 ms → nessuna proposta', !o.d.pattern.cabrera);
  o = cab(50, 4); t('B · incisura di 50 ms a 4 px/mm → nessuna proposta (risoluzione insufficiente, motivata)', !o.d.pattern.cabrera && /px\/mm/.test(o.d.autoNotchNV || ''), o.d.autoNotchNV);
  o = chap(50, 8); t('B · incisura di 50 ms sulla salita della R in I e V6 → Chapman proposto (solo informativo)', o.d.pattern.chapman === true && has(o, 'chapman'), o.d.lowConf['pattern.chapman']);
  o = read2({ px: 8, hr: 72, leads: lbbb(), einthoven: true }, 'eli280'); t('B · BBS con notch medio-QRS di Strauss senza incisure → nessun Cabrera né Chapman', !o.d.pattern.cabrera && !o.d.pattern.chapman);
  const nN = mk2({ V3: { R: 8, S: 14, v: SL.addNotch(SL.qrsNarrow(0, 8, 14, 90), 75, 40, 0.4) } });
  o = read2({ px: 8, hr: 72, leads: nN, einthoven: true }, 'eli280'); t('B · QRS stretto con incisura → mai Cabrera', !o.d.pattern.cabrera);
}
// C) diagnosi differenziale STEMI/OMI – ripolarizzazione precoce – pericardite
{
  const peri = mk2({ I: { J: 1.2, st60: 1.3, T: 2.5, prSeg: -0.4, tp: 0.6 }, II: { J: 1.8, st60: 1.9, T: 3, prSeg: -0.9, tp: 0.9 }, V2: { R: 7, S: 20, J: 1.5, st60: 1.8, T: 4, prSeg: -0.6, tp: 0.6 }, V3: { R: 10, S: 10, J: 1.6, st60: 1.7, T: 4, prSeg: -0.7, tp: 0.8 }, V4: { R: 22, J: 2, st60: 2.1, T: 4, prSeg: -0.8, tp: 0.9 }, V5: { J: 1.8, st60: 1.9, T: 3, prSeg: -0.8, tp: 0.9 }, V6: { J: 1.5, st60: 1.5, T: 2.5, prSeg: -0.7, tp: 0.8 } });
  let o = read2({ px: 8, hr: 75, leads: peri, einthoven: true }, 'eli280'); let dd = o.r.reperti.find(f => f.id === 'ddx-ste');
  t('C · pericardite sintetica → PR sottoslivellato e PR in aVR proposti, DD «pericardite più probabile» senza declassare lo STEMI', o.d.pattern.prDep && o.d.pattern.prAVR && dd && /^Pattern di pericardite/.test(dd.conclusioneDD) && o.r.reperti.some(f => f.tag === 'omi'), dd && dd.conclusioneDD.slice(0, 60));
  const er = mk2({ II: { qrs: 84, R: 12, S: 0, J: 1.0, st60: 1.2, T: 4, jw: 2.2 }, I: { R: 7, S: 0, J: 0.3, st60: 0.4, T: 2 }, V2: { R: 6, S: 18, J: 1.8, st60: 2.2, T: 7 }, V3: { R: 12, S: 10, J: 1.8, st60: 2.0, T: 7 }, V4: { qrs: 84, R: 17, S: 0, J: 1.2, st60: 1.5, T: 6, jw: 2.2 }, V5: { qrs: 84, R: 16, S: 0, J: 1.0, st60: 1.2, T: 5, jw: 2.2 }, V6: { qrs: 84, R: 13, S: 0, J: 0.8, st60: 1.0, T: 4, jw: 2 } });
  o = read2({ px: 8, hr: 60, leads: er, einthoven: true }, 'eli280'); dd = o.r.reperti.find(f => f.id === 'ddx-ste');
  t('C · ripolarizzazione precoce sintetica → onda J proposta, DD «ripolarizzazione precoce» (OMI non escluso dai criteri di voltaggio)', o.d.pattern.ripolPrecoce && dd && /^Ripolarizzazione precoce/.test(dd.conclusioneDD), (o.d.autoER || []).join(',') + ' · ' + (dd && dd.conclusioneDD.slice(0, 50)));
  const ant = mk2({ I: { J: 0.5, st60: 0.8, T: 2.5 }, II: { J: -1, st60: -1, T: -0.5 }, V1: { J: 2, st60: 2.5, T: 2, convex: 1 }, V2: { J: 3.5, st60: 4, T: 6, convex: 1.5 }, V3: { J: 4, st60: 4.5, T: 7, convex: 1.5 }, V4: { J: 3, st60: 3.5, T: 6, convex: 1 } });
  o = read2({ px: 8, hr: 75, leads: ant, einthoven: true }, 'eli280'); dd = o.r.reperti.find(f => f.id === 'ddx-ste');
  t('C · STEMI anteriore con reciprocità inferiore → ST convesso proposto, DD «STEMI/OMI prevale»', o.d.pattern.stConvesso && dd && /^STEMI\/OMI più probabile/.test(dd.conclusioneDD) && !o.r.reperti.some(f => f.titolo === 'Pattern ECG di pericardite acuta'));
  const inf = mk2({ I: { R: 4, J: -0.5, st60: -0.6, T: -0.5 }, II: { R: 11, J: 2, st60: 2.5, T: 4, convex: 0.8 } });
  o = read2({ px: 8, hr: 75, leads: inf, einthoven: true }, 'eli280'); dd = o.r.reperti.find(f => f.id === 'ddx-ste');
  t('C · STEMI inferiore con sottoslivellamento reciproco → OMI prevale, nessuna pericardite', o.r.reperti.some(f => f.id === 'stemi') && dd && /^STEMI\/OMI/.test(dd.conclusioneDD) && /STD reciproco/.test(dd.tabella[0].valore) && !o.r.reperti.some(f => f.titolo === 'Pattern ECG di pericardite acuta'), dd ? dd.conclusioneDD.slice(0, 60) + ' · ' + dd.tabella[0].valore.slice(0, 80) : o.r.reperti.map(f => f.id).join(','));
  const sub = mk2({ I: { J: -0.35, st60: -0.35, T: 0.5 }, II: { J: 0.6, st60: 0.8, T: 3.5 } });
  o = read2({ px: 8, hr: 75, leads: sub, einthoven: true }, 'eli280');
  t('C · STE inferiore sotto soglia con STD in aVL → OMI inferiore (Bischof/Smith 2016)', o.r.reperti.some(f => f.id === 'inf-avl' && f.tag === 'omi'));
  o = read2({ px: 8, hr: 75, leads: NORM2(), einthoven: true }, 'eli280');
  t('C · ECG normale sintetico → nessuna DD, pericardite, ripolarizzazione precoce, PR sottoslivellato o Spodick', !o.r.reperti.some(f => /ddx-ste|pericard|^rp$/.test(f.id)) && !o.d.pattern.prDep && !o.d.pattern.spodick && !o.d.pattern.ripolPrecoce);
}
// Screenshot 3×4 + striscia a griglia AZZURRA chiara (3,7 px/mm) in PNG e «JPEG» (croma sottocampionata, blocchi 8×8)
{
  const stemiInf = mk2({ II: { J: 1.4, st60: 1.6, T: 3.5 }, III: { J: 1.8, st60: 2, T: 3 }, aVF: { J: 1.6, st60: 1.8, T: 3 }, aVL: { J: -0.9, st60: -0.9, T: -0.5 }, I: { J: -0.3, st60: -0.3, T: 1 } });
  Object.values(stemiInf).forEach(l => { l.PR = 155; l.Pd = 110; });
  [0, 80, 60].forEach(jq => {
    const o = read2({ px: 3.7, thick: 0.8, layout: '3x4', blue: true, hr: 65, leads: stemiInf, jpeg: jq }, 'auto');
    const pul = (o.res.quality.items || []).find(x => x.nome === 'Taratura');
    t('Screenshot griglia azzurra 3,7 px/mm ' + (jq ? 'JPEG q' + jq : 'PNG') + ' → letto (3×4), passo griglia uguale nei due assi, STE inferiore riconosciuto', o.res.ok && /3×4/.test(o.res.profile) && Math.abs(o.res.pxPerMm / (3.7 * o.res.upscale) - 1) < 0.03 && o.r.reperti.some(f => f.tag === 'omi' || f.tag === 'omiSosp'), 'q ' + o.res.quality.score + ', ' + (pul ? pul.nota : '') + ', ' + o.r.reperti.filter(f => /omi/.test(f.tag)).map(f => f.id).join(','));
  });
}

// PDF VETTORIALE SINTETICO (estrazione dei tracciati come la produce pdf.js: griglia a 1 mm, 12 tracce 6×2, etichette):
// stesso motore di misura delle foto (ecgpdf.js) – richieste A e B senza i limiti di risoluzione della foto
{
  const PT = 72 / 25.4, D = ctx.ECGPdf;
  const pdfEx = (leads, opt) => {
    opt = opt || {}; const paths = [], texts = [];
    for (let mm = 0; mm <= 280; mm++) paths.push({ pts: [[20 + mm * PT, 20], [20 + mm * PT, 20 + 190 * PT]], color: [240, 150, 150] });
    for (let mm = 0; mm <= 190; mm++) paths.push({ pts: [[20, 20 + mm * PT], [20 + 280 * PT, 20 + mm * PT]], color: [240, 150, 150] });
    const rows = [['I', 'V1'], ['II', 'V2'], ['III', 'V3'], ['aVR', 'V4'], ['aVL', 'V5'], ['aVF', 'V6']], hr = opt.hr || 72, rr = 60000 / hr;
    const beats = []; for (let t = 350; t < 10400; t += rr) beats.push(t);
    rows.forEach((row, ri) => row.forEach((nm, ci) => {
      const yb = 20 + (30 + ri * 25) * PT, x0 = 20 + (15 + ci * 125) * PT, L = leads[nm] || {}, pts = [];
      for (let ms = 0; ms <= 5000; ms += 2) {
        const t = ci * 5000 + ms; let v = 0;
        beats.forEach(b => { const d = t - b; if (d > -400 && d < rr + 200) v += SL.beat(L, d, rr); });
        if (opt.spike && beats.some(b => Math.abs(t - (b - 2)) < 1)) v += opt.spike * ({ III: 0, aVR: -1, aVL: 0.5, aVF: 0.5 }[nm] != null ? { III: 0, aVR: -1, aVL: 0.5, aVF: 0.5 }[nm] : 1);
        pts.push([x0 + ms / 1000 * 25 * PT, yb - v * PT]);
      }
      paths.push({ pts, color: [20, 20, 30] });
      texts.push({ str: nm, x: x0 + 1 * PT, y: yb - 12 * PT });
    }));
    return { paths, texts };
  };
  const readPdf = (leads, opt) => {
    const res = D.analyzeExtracted(pdfEx(leads, opt), { profilo: 'eli280', velocita: 25, guadagno: 10 });
    const L = {}; Object.keys(res.leads || {}).forEach(k => { L[k] = Object.assign({}, res.leads[k]); });
    const A = { ok: res.ok, source: 'pdf', leadsUnreliable: res.leadsUnreliable, quality: res.quality, leads: L, glob: res.glob || {}, rhythm: res.rhythm, machine: res.machine || {}, prDep: {} };
    const d = { paziente: {}, contesto: {}, tecnica: {}, ritmo: {}, intervalli: {}, asse: {}, atri: {}, morfologia: {}, leads: {}, extra: {}, pattern: {}, tcl: {}, manual: {}, asseCalc: {}, qtcCalc: {} };
    const setp = (p2, v) => { const ks = p2.split('.'); let o = d; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; o[ks[ks.length - 1]] = v; };
    const out = AU.apply(A, d, setp, { all: true }); d.lowConf = out.lowConf;
    return { res, d, r: C.analizza(d) };
  };
  const lbE = (o) => { const L = lbbb(o); L.III = L.III; return L; };
  let o = readPdf(lbE());
  t('PDF · BBS con ST discordante proporzionato → Smith-Sgarbossa negativo', o.res.ok && o.d.morfologia.qsV1 && has(o, 'sgarbossa-neg') && !has(o, 'smith-sgarbossa'), 'QRS ' + o.d.intervalli.qrs + ' · ' + sgInfo(o));
  o = readPdf(lbE({ mod: { V2: { J: 6, st60: 6.5, T: 7 }, V3: { J: 5.5, st60: 6, T: 7 } } }));
  t('PDF · BBS + STE discordante eccessivo V2–V3 → Smith-Sgarbossa positivo', has(o, 'smith-sgarbossa'), sgInfo(o));
  o = readPdf(lbE({ noP: true }), { spike: 8 });
  t('PDF · ritmo stimolato con spike → «possibile ritmo stimolato», Smith-Sgarbossa negativo', o.d.ritmo.pacing === 'ventricolare' && has(o, 'sgarbossa-neg'), 'QRS ' + o.d.intervalli.qrs + ' · ' + sgInfo(o));
  const q = 150, L = lbE(); ['V3', 'V4'].forEach(k => { L[k] = Object.assign({}, L[k], { v: SL.addNotch(L[k].v, q * 0.66, 40, 0.4) }); });
  o = readPdf(L);
  t('PDF · BBS + incisura di 40 ms sulla risalita della S in V3–V4 → Cabrera proposto (PDF: nessun limite di risoluzione)', o.d.pattern.cabrera === true, o.d.lowConf['pattern.cabrera']);
  const L3 = lbE(); ['V3', 'V4'].forEach(k => { L3[k] = Object.assign({}, L3[k], { v: SL.addNotch(L3[k].v, q * 0.66, 30, 0.4) }); });
  o = readPdf(L3); t('PDF · incisura di 30 ms → nessun Cabrera', !o.d.pattern.cabrera);
}
/* ---------------- 1.8.5 (Daily ECG 31): extrasistole ventricolare come ULTIMO battito della colonna ---------------- */
{
  const pvcL = { I: { v: [[0, 0], [35, -8], [110, -1], [140, null]], qrs: 140, J: 1, st60: 1.5, T: 3 }, II: { v: [[0, 0], [40, 5], [140, null]], qrs: 140, J: -0.5, T: -1.5 },
    III: { v: [[0, 0], [40, 10], [110, 2], [140, null]], qrs: 140, J: -1, T: -2.5 }, aVR: { v: [[0, 0], [35, 7], [140, null]], qrs: 140, J: -0.5, T: -1 },
    aVL: { v: [[0, 0], [35, -9], [140, null]], qrs: 140, J: 1, T: 2.5 }, aVF: { v: [[0, 0], [40, 8], [140, null]], qrs: 140, J: -0.8, T: -2 } };
  const ev = o => o.d.ritmo && o.d.ritmo.ev;
  let o = read2({ px: 8, hr: 73, phase: -500, leads: mk2(), pvc: { idx: 6, pre: 450, leads: pvcL } }, 'eli280');
  t('1.8.5 · extrasistole ventricolare ultimo battito della colonna delle periferiche (0,5 s dalla fine) → riconosciuta', !!ev(o) && /extrasistol|prematuri ventricolari/i.test(o.r.sintesi.ritmo || ''), info(o));
  t('… FC dei battiti di base invariata (73 ± 4)', Math.abs(o.r.misure.fc - 73) <= 4, info(o));
  o = read2({ px: 8, hr: 73, phase: -500, leads: mk2(), pvc: { idx: 6, pre: 450, leads: {} } }, 'eli280');
  t('… battito prematuro a fine colonna con QRS uguale ai battiti di base → nessuna extrasistole ventricolare dichiarata', !ev(o), info(o));
  o = read2({ px: 8, hr: 73, phase: -500, leads: mk2() }, 'eli280');
  t('… senza battito prematuro → nessuna extrasistole', !ev(o) && !has(o, 'extrasistoli'), info(o));
}
/* ---------------- 1.9.3 (Daily ECG 34): bigeminismo ventricolare nella colonna delle precordiali ---------------- */
{
  const W = (v, J, T) => ({ v, qrs: v[v.length - 1][0], J, T });
  const pvcP = { V1: W([[0, 0], [40, 9], [110, 1], [140, null]], -1, -3), V2: W([[0, 0], [40, 16], [110, 2], [140, null]], -1, -3), V3: W([[0, 0], [40, 16], [110, 2], [140, null]], -0.8, -2),
    V4: W([[0, 0], [40, 9], [110, 1], [140, null]], -0.5, -1.5), V5: W([[0, 0], [35, -6], [110, -1], [140, null]], 0.5, 1.5), V6: W([[0, 0], [35, -7], [110, -1], [140, null]], 0.5, 2) };
  let o = read2({ px: 8, hr: 60, phase: -150, leads: mk2(), pvc: { idx: [6, 8], pre: 450, leads: pvcP } }, 'eli280');
  t('1.9.3 · bigeminismo ventricolare nelle precordiali (N–EV–N–EV–N, accoppiamento 450 ms) → extrasistoli e bigeminismo riconosciuti', !!(o.d.ritmo && o.d.ritmo.ev && o.d.ritmo.bigeminismo) && /bigeminismo/.test(o.r.sintesi.conclusione.join(' ')), info(o));
  t('… FC del ritmo sinusale di base (60 ± 4), nessuno STEMI/OMI né distorsione terminale', Math.abs(o.r.misure.fc - 60) <= 4 && !o.r.reperti.some(f => f.tag === 'omi' || f.id === 'distorsione'), info(o));
  o = read2({ px: 8, hr: 60, phase: -150, leads: mk2(), pvc: { idx: [6, 8], pre: 450, leads: {} } }, 'eli280');
  t('… battiti prematuri alternati con QRS UGUALE ai sinusali → nessun bigeminismo ventricolare', !(o.d.ritmo && o.d.ritmo.bigeminismo) && !(o.d.ritmo && o.d.ritmo.ev), info(o));
}
/* ---------------- 1.9.4 (Daily ECG 34): extrasistole ventricolare larga «debole» in I, II, aVR, aVF ---------------- */
{
  const W = (v, J, T) => ({ v, qrs: v[v.length - 1][0], J, T });
  const lim = { I: W([[0, 0], [40, -3], [140, null]], 0, 1), II: W([[0, 0], [40, 7], [90, 3], [140, null]], -0.3, -1.5), aVR: W([[0, 0], [40, -2.5], [140, null]], 0.2, 0.3), aVF: W([[0, 0], [40, 7.5], [140, null]], -0.4, -1.8),
    III: W([[0, 0], [40, 10], [110, 2], [140, null]], -1, -2.5), aVL: W([[0, 0], [35, -9], [140, null]], 1, 2.5) };
  let o = read2({ px: 8, hr: 75, phase: -150, leads: mk2(), pvc: { idx: 3, pre: 560, leads: lim } }, 'eli280');
  t('1.9.4 · extrasistole larga a metà colonna, forte solo in III e aVL (pendenza bassa in I, II, aVR, aVF) → riconosciuta', !!(o.d.ritmo && o.d.ritmo.ev), info(o));
  t('… FC dei battiti di base invariata (75 ± 4)', Math.abs(o.r.misure.fc - 75) <= 4, info(o));
}
/* ---------------- 1.9.5 (Daily ECG 35): extrasistole ventricolare INTERPOLATA nelle periferiche ---------------- */
{
  const W = (v, J, T) => ({ v, qrs: v[v.length - 1][0], J, T });
  const lim = { I: W([[0, 0], [40, -3], [140, null]], 0, 1), II: W([[0, 0], [40, 7], [90, 3], [140, null]], -0.3, -1.5), aVR: W([[0, 0], [40, -2.5], [140, null]], 0.2, 0.3), aVF: W([[0, 0], [40, 7.5], [140, null]], -0.4, -1.8),
    III: W([[0, 0], [40, 10], [110, 2], [140, null]], -1, -2.5), aVL: W([[0, 0], [35, -9], [140, null]], 1, 2.5) };
  let o = read2({ px: 8, hr: 63, phase: -150, leads: mk2(), pvc: { idx: 3, pre: 580, interp: 180, leads: lim } }, 'eli280');
  const fEs = o.r.reperti.find(f => f.id === 'extrasistoli');
  t('1.9.5 · extrasistole ventricolare interpolata (accoppiamento 580 ms, nessuna pausa, PR successivo +180 ms) → riconosciuta', !!(o.d.ritmo && o.d.ritmo.ev) && !!(o.d.autoEct && o.d.autoEct.interp), info(o));
  t('… FC sinusale invariata (63 ± 4) e reperto con la nota «Interpolata»', Math.abs(o.r.misure.fc - 63) <= 4 && !!fEs && fEs.dettagli.some(x => /Interpolata/.test(x)), info(o));
  o = read2({ px: 8, hr: 63, phase: -150, leads: mk2(), pvc: { idx: 3, pre: 580, interp: 180, leads: {} } }, 'eli280');
  t('… battito interpolato con QRS UGUALE ai sinusali → nessuna extrasistole ventricolare dichiarata', !(o.d.ritmo && o.d.ritmo.ev), info(o));
}
/* ---------------- 1.9.0 (modulo «Aritmie»): tachicardia a QRS largo sintetica ---------------- */
{
  const W = (v, T) => ({ v, qrs: v[v.length - 1][0], P: 0, pAbsent: true, T, tPeak: 200, tW: 30 });
  const VT = { I: W([[0, 0], [70, -3], [150, null]], 1.5), II: W([[0, 0], [65, -4], [150, null]], 2),
    V1: W([[0, 0], [70, 12], [150, null]], -3), V2: W([[0, 0], [70, 13], [150, null]], -3), V3: W([[0, 0], [60, 11], [120, 3], [150, null]], -2),
    V4: W([[0, 0], [50, 9], [115, -3], [150, null]], -1), V5: W([[0, 0], [40, 4], [112, -8], [150, null]], 1), V6: W([[0, 0], [70, -10], [150, null]], 2.5) };
  let o = read2({ px: 8, hr: 150, leads: VT, einthoven: true }, 'eli280');
  const T = o.r.aritmie && o.r.aritmie.tcl;
  // a 150/min la T del battito precedente può essere letta come P: l'app deve comunque dare l'allarme (TV o «verifica le P»)
  // con la diagnosi differenziale TV/TSV calcolata
  t('1.9.0 · TV sintetica 150/min (BBDx-simile, asse superiore, RS > 100 ms) → «TV» o allarme «verifica le P», criteri automatici calcolati', o.r.reperti.some(f => f.id === 'tv' || f.id === 'tcl-p') && T && T.auto && T.alg.filter(a => a.esito === 'TV').length >= 3, info(o) + ' ' + (T ? T.alg.map(a => a.esito).join('/') : '-'));
  t('… catalogo: TV «probabile» o «possibile»', ['probabile', 'possibile'].indexOf((o.r.aritmie.catalogo.find(c => c.id === 'tv') || {}).stato) >= 0);
  if (o.r.reperti.some(f => f.id === 'tv')) t('… con «TV»: ST/onde Q/blocchi di branca non riportati', !o.r.reperti.some(f => ['stemi', 'bbdx', 'q-pat-auto', 'arteria'].indexOf(f.id) >= 0));
  o = read2({ px: 8, hr: 185, leads: VT, einthoven: true }, 'eli280');
  t('… TV sintetica 185/min: mai «tachicardia sinusale» senza allarme (TV o avviso «verifica le P»)', o.r.reperti.some(f => f.id === 'tv' || f.id === 'tcl-p'), info(o));
  if (o.r.reperti.some(f => f.id === 'tv')) t('… con «TV» (185/min): ST/onde Q/blocchi di branca non riportati, «tcl-nv» presente', !o.r.reperti.some(f => ['stemi', 'bbdx', 'q-pat-auto', 'arteria'].indexOf(f.id) >= 0) && o.r.reperti.some(f => f.id === 'tcl-nv'), o.r.reperti.map(f => f.id).join(' '));
  const B = (v, P, T2) => ({ v, qrs: v[v.length - 1][0], P, PR: 150, T: T2, tPeak: 200, tW: 45 });
  const ST = { I: B([[0, 0], [35, 6], [70, 1], [120, -2], [130, null]], 0.8, 1.5), II: B([[0, 0], [40, 9], [75, 1], [120, -1.5], [130, null]], 1.2, 2.5),
    V1: B([[0, 0], [25, 2], [50, -4], [95, 8], [130, null]], 0.6, -1.5), V2: B([[0, 0], [25, 3], [55, -6], [100, 7], [130, null]], 0.8, -0.5), V3: B([[0, 0], [35, 6], [65, -5], [105, 4], [130, null]], 0.8, 2),
    V4: B([[0, 0], [40, 12], [80, -3], [130, null]], 0.8, 3), V5: B([[0, 0], [40, 13], [85, -2.5], [130, null]], 0.8, 2.5), V6: B([[0, 0], [40, 10], [85, -2], [130, null]], 0.8, 2) };
  o = read2({ px: 8, hr: 115, leads: ST, einthoven: true }, 'eli280');
  t('… tachicardia SINUSALE 115/min con BBDx sintetico → «Tachicardia sinusale», nessuna «TV»', o.r.reperti.some(f => f.id === 'tachi-sin') && !o.r.reperti.some(f => f.id === 'tv'), info(o));
}
console.log(ok + '/' + tot);
process.exit(ok === tot ? 0 : 1);
