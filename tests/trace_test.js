/* ECGcheck 1.8.0 – FEDELTÀ DELLA TRACCIA su foto SINTETICHE con valori noti (nessuna immagine reale, nessun dato di paziente).
   Il generatore (synth_lib.js) disegna 12 derivazioni 6×2 con ampiezze note; il test confronta R, S, T, ST, assi e intervalli letti
   con quelli disegnati: griglia scura e spessa, traccia chiara e sottile, S profonde e R alte che attraversano le righe vicine,
   T piatte con asse della T noto, BBS con periferiche a basso voltaggio, ritardo aspecifico, prospettiva, testo e quadrato scuro.
   Esecuzione: node tests/trace_test.js (≈ 1–2 minuti) */
const path = require('path'), fs = require('fs');
const ctx = {}; ctx.window = ctx;
['ecgpdf.js', 'ecgtrace.js', 'ecgphoto.js', 'autoread.js', 'culprit.js', 'criteria.js'].forEach(f => new Function('window', 'module', 'require', fs.readFileSync(path.join(__dirname, '..', f), 'utf8') + '\n//# sourceURL=' + f).call(ctx, ctx, undefined, undefined));
const P = ctx.ECGPhoto, AU = ctx.ECGAuto, C = ctx.ECGCriteria, SL = require('./synth_lib.js');
let ok = 0, tot = 0;
const t = (n, c, i) => { tot++; if (c) ok++; console.log((c ? '✔ ' : '✘ ') + n + (i ? ' [' + i + ']' : '')); };
const read = (img, prof) => {
  const res = P.analyzePhoto(img, { profilo: prof || 'eli280', velocita: 25, guadagno: 10 }), L = {}, prDep = {};
  Object.keys(res.leads || {}).forEach(k => { L[k] = Object.assign({}, res.leads[k]); if (L[k].prDep != null) prDep[k] = L[k].prDep; });
  const A = { ok: res.ok, source: 'foto', leadsUnreliable: res.leadsUnreliable, quality: res.quality, leads: L, glob: res.glob || {}, rhythm: res.rhythm, machine: {}, prDep, pxOrig: res.pxOrig };
  const d = { paziente: {}, contesto: {}, tecnica: {}, ritmo: {}, intervalli: {}, asse: {}, atri: {}, morfologia: {}, leads: {}, extra: {}, pattern: {}, tcl: {}, manual: {}, asseCalc: {}, qtcCalc: {} };
  const setp = (p, v) => { const ks = p.split('.'); let o = d; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; o[ks[ks.length - 1]] = v; };
  const out = AU.apply(A, d, setp, { all: true }); d.lowConf = out.lowConf; d.fotoDaVerificare = true;
  return { res, d, r: C.analizza(d) };
};
/* degradazioni: griglia scura e spessa (le linee da 5 mm quasi scure come la traccia), macchia scura, testo, prospettiva */
function darkGrid(im, px, mg) { // ridisegna SOTTO la traccia linee da 5 mm scure e larghe
  const { width: W, height: H, data: D } = im, g = [118, 78, 84], x0 = mg * px, y0 = mg * px, w = Math.max(2, Math.round(px * 0.3));
  for (let y = y0; y < H - y0; y++) for (let x = x0; x < W - x0; x++) { const a = Math.round((x - x0) % (5 * px)), b = Math.round((y - y0) % (5 * px)); if (a >= w && b >= w) continue; const i = (y * W + x) * 4; if (D[i] + D[i + 1] + D[i + 2] < 330) continue; for (let k = 0; k < 3; k++) D[i + k] = Math.min(D[i + k], g[k]); }
  return im;
}
function blob(im, px) { // quadrato scuro e testo sotto l'ultima riga
  const { width: W, height: H, data: D } = im, R = (x0, y0, x1, y1, c) => { for (let y = y0 | 0; y < y1; y++) for (let x = x0 | 0; x < x1; x++) if (x >= 0 && y >= 0 && x < W && y < H) { const i = (y * W + x) * 4; D[i] = c; D[i + 1] = c; D[i + 2] = c; } };
  R(28 * px, H - 16 * px, 36 * px, H - 10 * px, 45); for (let k = 0; k < 40; k++) if (k % 7) R((60 + k * 2.6) * px, H - 14 * px, (61.4 + k * 2.6) * px, H - 11.5 * px, 60); return im;
}
function persp(im, k) { // prospettiva: il lato destro è più piccolo di k
  const { width: W, height: H, data: D } = im, O = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = 1 - k * x / W, sy = H / 2 + (y - H / 2) / s, sx = x, j = (y * W + x) * 4, y0 = Math.floor(sy), f = sy - y0; for (let c = 0; c < 4; c++) { const p = yy => yy < 0 || yy >= H ? 90 : D[(yy * W + Math.round(sx)) * 4 + c]; O[j + c] = p(y0) * (1 - f) + p(y0 + 1) * f; } }
  return { width: W, height: H, data: O };
}
const RS = (R, S, x) => Object.assign({ P: 0.8, R, S, T: 2.5 }, x || {});
// ampiezza vera nelle periferiche derivate (Einthoven): R/S dai valori disegnati in I e II (stessi istanti di R e S)
const limb = (I, II) => ({ I, II, III: { R: II.R - I.R, S: (II.S || 0) - (I.S || 0) }, aVF: { R: II.R - I.R / 2, S: (II.S || 0) - (I.S || 0) / 2 }, aVL: { R: I.R - II.R / 2, S: (I.S || 0) - (II.S || 0) / 2 } });
const errs = (o, L, ks, q) => ks.map(k => { const v = o.res.leads[k] && o.res.leads[k][q]; return v == null ? Infinity : Math.abs(v - (L[k][q] || 0)); });
const okAmp = (o, L, ks, q, tol) => errs(o, L, ks, q).every((e, i) => e <= Math.max(tol || 1.5, 0.1 * (L[ks[i]][q] || 0)));
const val = (o, ks, q) => ks.map(k => k + ' ' + (o.res.leads[k] && o.res.leads[k][q] != null ? o.res.leads[k][q].toFixed(1) : 'n.l.')).join(', ');
const omi = o => o.r.reperti.filter(f => f.tag === 'omi' || f.tag === 'omiSosp' || f.tag === 'nstemi').map(f => f.id).join(',');
const V6 = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
{ // 1) griglia da 5 mm scura e spessa, S di V2–V4 profonde, R di V3–V6 alte: nessuna onda tagliata
  const L = Object.assign(limb(RS(6, 1), RS(10, 1)), { V1: RS(1.5, 12, { T: 0.5 }), V2: RS(4, 24, { T: 4, J: 0.5 }), V3: RS(12, 18, { T: 4, J: 0.4 }), V4: RS(22, 10, { T: 4 }), V5: RS(23, 3, { T: 3 }), V6: RS(16, 1, { T: 2.5 }) });
  const o = read(darkGrid(SL.render({ px: 8, hr: 78, leads: L, einthoven: true }), 8, 10));
  t('Griglia scura e spessa: 6 righe, FC 78 ± 3', o.res.rows === 6 && Math.abs(o.r.misure.fc - 78) <= 3, 'FC ' + Math.round(o.r.misure.fc) + ', traccia ' + (o.res.traceInfo || {}).usata);
  t('… S di V1–V4 complete (12, 24, 18, 10 mm)', okAmp(o, L, ['V1', 'V2', 'V3', 'V4'], 'S'), val(o, V6, 'S'));
  t('… R di V3–V6 complete (12, 22, 23, 16 mm)', okAmp(o, L, ['V3', 'V4', 'V5', 'V6'], 'R'), val(o, V6, 'R'));
  t('… nessun STEMI/OMI, ST in ≥ 10/12, nessun basso voltaggio', !omi(o) && o.r.sintesi.nLette >= 10 && !o.r.reperti.some(f => f.id === 'bassi-volt'), 'ST ' + o.r.sintesi.nLette + '/12 ' + omi(o));
}
{ // 2) traccia chiara e sottile, I a basso voltaggio, T piatte con asse della T noto (T: I 0,2 e II 1,5 mm → asse ≈ 84°)
  // 1.8.2: T piatte di V4–V5 portate a 0,3 e 0,25 mm (dalla foto «piatta» solo se |T| < 0,5 mm, errore di lettura)
  const L = Object.assign(limb(RS(3.5, 0.5, { T: 0.2 }), RS(9, 0.5, { T: 1.5 })), { V1: RS(1, 9, { T: -0.5 }), V2: RS(3, 13, { T: 2 }), V3: RS(6, 12, { T: 1.5 }), V4: RS(8.5, 8, { T: 0.3 }), V5: RS(13, 3, { T: 0.25 }), V6: RS(14.5, 0.5, { T: 0.7 }) });
  const ax = Math.round(Math.atan2((2 * 1.5 - 0.2) / Math.sqrt(3), 0.2) * 180 / Math.PI);
  const o = read(blob(SL.render({ px: 8, hr: 95, leads: L, einthoven: true, ink: [96, 92, 104], thick: 0.7 }), 8));
  t('Traccia chiara e sottile + quadrato scuro e testo sotto l\'ultima riga: 6 righe, FC 95 ± 4', o.res.rows === 6 && Math.abs(o.r.misure.fc - 95) <= 4, 'FC ' + Math.round(o.r.misure.fc));
  t('… R e S precordiali complete', okAmp(o, L, V6, 'R') && okAmp(o, L, V6, 'S'), 'R ' + val(o, V6, 'R') + ' · S ' + val(o, V6, 'S'));
  t('… asse della T entro ± 15° da ' + ax + '°', o.r.misure.asseT != null && Math.abs(o.r.misure.asseT - ax) <= 15, 'asse T ' + o.r.misure.asseT);
  t('… T piatte → ST-T aspecifiche, nessuna OMI posteriore né STEMI', o.r.reperti.some(f => f.id === 'st-t-aspec') && !omi(o), o.r.sintesi.conclusione.join(' · '));
}
{ // 3) BBS (QRS 140) con periferiche a basso voltaggio e S di V2–V3 profonde
  const q = 140, lat = (R, j, tt) => ({ P: 0.8, v: SL.qrsLbbbLat(R, q, true), qrs: q, R, S: 0, J: j, st60: j * 1.3, T: tt, PR: 175 }), rgt = (r, S, j, tt) => ({ P: 0.6, v: SL.qrsLbbbRight(r, S, q), qrs: q, R: r, S, J: j, st60: j * 1.2, T: tt, PR: 175 });
  const L = { I: lat(3, -0.4, -0.8), II: Object.assign(rgt(2.5, 1.5, 0.2, 0.8), { P: 1.2 }), V1: rgt(0.4, 13, 1.4, 3), V2: rgt(0.7, 23, 2.4, 5), V3: rgt(1, 18, 2, 5), V4: rgt(3, 11, 1, 2), V5: lat(6, -0.5, -1.2), V6: lat(7, -0.6, -1.5), III: {}, aVF: {}, aVL: {}, aVR: {} };
  const o = read(darkGrid(SL.render({ px: 8, hr: 84, leads: L, einthoven: true }), 8, 10));
  t('BBS con basso voltaggio periferico: BBS completo, nessun falso Sgarbossa/Barcellona', o.r.ctx.bbsx === true || o.r.reperti.some(f => f.id === 'bbsx') && !o.r.reperti.some(f => /^(smith-sgarbossa|barcelona)$/.test(f.id)), 'QRS ' + o.r.misure.qrs + ' · ' + o.r.reperti.map(f => f.id).join(' '));
  t('… S di V1–V4 complete (13, 23, 18, 11 mm)', okAmp(o, L, ['V1', 'V2', 'V3', 'V4'], 'S'), val(o, V6, 'S'));
  t('… nessun STEMI/OMI', !omi(o), omi(o));
}
{ // 4) ritardo aspecifico (QRS 125, q laterali, r in V1): mai BBS
  const q = 126, v = (a, R, S) => [[0, 0], [q * 0.1, -a], [q * 0.35, R], [q * 0.6, R * 0.35], [q * 0.78, -S], [q, null]];
  const mk = (a, R, S, T) => ({ P: 0.9, v: v(a, R, S), qrs: q, R, S, q: a, T, PR: 165 });
  const L = { I: mk(1.5, 5, 0.5, 1.5), II: mk(1, 7, 1, 2), V1: { P: 0.6, v: [[0, 0], [q * 0.3, 3], [q * 0.7, -9], [q, null]], qrs: q, R: 3, S: 9, T: 0.5, PR: 165 }, V2: { P: 0.6, v: [[0, 0], [q * 0.3, 6], [q * 0.7, -13], [q, null]], qrs: q, R: 6, S: 13, T: 3, PR: 165 }, V3: mk(0, 10, 9, 3), V4: mk(1, 14, 4, 3), V5: mk(1.5, 12, 2, 2.5), V6: mk(1.5, 10, 1, 2), III: {}, aVF: {}, aVL: {}, aVR: {} };
  const o = read(SL.render({ px: 8, hr: 70, leads: L, einthoven: true }));
  t('Ritardo aspecifico con q laterali: mai BBS né BBDx, nessun STEMI/OMI', !o.r.reperti.some(f => /^(bbsx|bbdx)$/.test(f.id)) && !omi(o), 'QRS ' + o.r.misure.qrs + ' · ' + o.r.reperti.map(f => f.id).join(' '));
}
{ // 5) prospettiva 4% + S profonde
  const L = Object.assign(limb(RS(6, 1), RS(10, 1)), { V1: RS(1.5, 12, { T: 0.5 }), V2: RS(4, 20, { T: 4, J: 0.5 }), V3: RS(9, 9, { T: 4, J: 0.4 }), V4: RS(20, 4, { T: 4 }), V5: RS(20, 2, { T: 3 }), V6: RS(15, 1, { T: 2.5 }) });
  const o = read(persp(SL.render({ px: 9, hr: 72, leads: L, einthoven: true }), 0.04));
  t('Prospettiva 4%: 6 righe, FC 72 ± 3, S di V1–V4 e R di V1–V6 esatte (la S di V2 e la R di V3 si affiancano: mai raddoppiate)', o.res.rows === 6 && Math.abs(o.r.misure.fc - 72) <= 3 && okAmp(o, L, ['V1', 'V2', 'V3', 'V4'], 'S') && okAmp(o, L, V6, 'R'), 'S ' + val(o, V6, 'S') + ' · R ' + val(o, V6, 'R'));
  t('… nessun STEMI/OMI', !omi(o), omi(o));
}
console.log(ok + '/' + tot); process.exit(ok === tot ? 0 : 1);
