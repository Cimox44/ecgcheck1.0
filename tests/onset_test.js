/* ECGcheck 1.7.1 – INIZIO DEL QRS, PR E BBS CON 2 DERIVAZIONI LATERALI (caso 23) – segnali SINTETICI, nessun dato reale.
   1) rS con piccola r iniziale (II nel BBS con deviazione assiale sinistra, emiblocco anteriore sinistro): l'inizio del
      QRS deve cadere all'inizio della r, non sul suo apice arrotondato (prima: PR ~50 ms più lungo → falso BAV I).
   2) qR stretto e R pura con P vicina: inizio del QRS invariato (nessuno spostamento dentro la P).
   3) autoread: QS in V1, QRS ≥ 140 ms, R larghe a picco tardivo senza q in I e aVL (V5 piccola, q dubbia in V6) → BBS.
   Esecuzione: node tests/onset_test.js */
const path = require('path'), vm = require('vm'), fs = require('fs');
const ctx = { console, Math, Date, JSON, Float32Array, Float64Array, Uint8Array, Uint8ClampedArray, Int32Array, Array, Object, Set, Map, Number, String, isFinite, isNaN, parseFloat, parseInt, Infinity, NaN, Error, RegExp, Promise, Symbol, Boolean };
ctx.window = ctx; vm.createContext(ctx);
['ecgpdf.js', 'autoread.js', 'culprit.js', 'criteria.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f }));
const S = ctx.ECGPdf.signal, AU = ctx.ECGAuto, C = ctx.ECGCriteria;
let ok = 0, tot = 0;
const t = (nome, cond, info) => { tot++; if (cond) ok++; console.log((cond ? '✔ ' : '✘ ') + nome + (info ? ' [' + info + ']' : '')); };

const DT = 2; // ms per campione (come ecgpdf.js)
// battito: vertici [ms, mm] relativi all'inizio del QRS (t = 0), interpolazione coseno; P a campana; T a campana
function beat(qrsV, p, T) {
  const N = 1000, on0 = 400, s = new Array(N).fill(0);
  const add = (t0, t1, a) => { for (let i = 0; i < N; i++) { const tm = (i - on0) * DT; if (tm >= t0 && tm <= t1) s[i] += a * Math.pow(Math.sin(Math.PI * (tm - t0) / (t1 - t0)), 2); } };
  if (p) add(-p.pr, -p.pr + p.d, p.a);
  if (T) add(T.t0, T.t1, T.a);
  for (let k = 1; k < qrsV.length; k++) {
    const [ta, va] = qrsV[k - 1], [tb, vb] = qrsV[k];
    for (let i = 0; i < N; i++) { const tm = (i - on0) * DT; if (tm >= ta && tm < tb) { const u = (tm - ta) / (tb - ta); s[i] += va + (vb - va) * (1 - Math.cos(Math.PI * u)) / 2; } }
  }
  let c = on0, m = 0; for (let i = on0; i < on0 + 100; i++) if (Math.abs(s[i]) > m) { m = Math.abs(s[i]); c = i; }
  return { s, c, on0 };
}
const onErr = b => { const m = S.measureBeat(b.s, b.c, b.c - 340, b.c + 340, b.s, 0, {}); return m ? (m.on - b.on0) * DT : null; };

// 1) rS con r iniziale 0,6 mm (40 ms) e S di 5 mm; P 0,9 mm di 100 ms, PR 150 ms
{
  const b = beat([[0, 0], [40, 0.6], [62, 0.5], [95, -5], [150, 0]], { pr: 150, d: 100, a: 0.9 }, { t0: 230, t1: 420, a: 1.5 });
  const e = onErr(b);
  t('rS con piccola r iniziale (II nel BBS con asse sinistro): inizio del QRS all\'inizio della r (± 16 ms)', e != null && Math.abs(e) <= 16, 'errore ' + e + ' ms');
}
// 1b) idem con r di 0,4 mm
{
  const b = beat([[0, 0], [36, 0.4], [55, 0.35], [90, -6], [150, 0]], { pr: 160, d: 100, a: 1 }, { t0: 230, t1: 420, a: 1.5 });
  const e = onErr(b);
  t('rS con r iniziale 0,4 mm: inizio del QRS all\'inizio della r (± 16 ms)', e != null && Math.abs(e) <= 16, 'errore ' + e + ' ms');
}
// 2) qR stretto con P vicina (PR 120 ms): inizio invariato, mai dentro la P
{
  const b = beat([[0, 0], [14, -0.8], [40, 9], [70, -1], [90, 0]], { pr: 120, d: 90, a: 1.2 }, { t0: 200, t1: 380, a: 2.5 });
  const e = onErr(b);
  t('qR stretto con PR 120 ms: inizio del QRS entro ± 12 ms, non nella P', e != null && Math.abs(e) <= 12, 'errore ' + e + ' ms');
}
// 2b) R pura senza onde iniziali
{
  const b = beat([[0, 0], [45, 10], [90, 0]], { pr: 160, d: 100, a: 1 }, { t0: 220, t1: 400, a: 2.5 });
  const e = onErr(b);
  t('R pura: inizio del QRS entro ± 12 ms', e != null && Math.abs(e) <= 12, 'errore ' + e + ' ms');
}
// 2c) P che termina 10 ms prima del QRS (PR corto, segmento PR quasi assente): inizio mai dentro la P
{
  const b = beat([[0, 0], [12, -0.6], [38, 8], [68, -1], [88, 0]], { pr: 110, d: 100, a: 1.2 }, { t0: 200, t1: 380, a: 2.5 });
  const e = onErr(b);
  t('P attaccata al QRS (PR 110, segmento PR 10 ms): inizio del QRS entro ± 12 ms, non nella P', e != null && Math.abs(e) <= 12, 'errore ' + e + ' ms');
}
// 2d) rS con piccola r e P vicina (PR 120 ms): inizio della r, non nella P
{
  const b = beat([[0, 0], [38, 0.5], [58, 0.45], [92, -5.5], [150, 0]], { pr: 120, d: 90, a: 1 }, { t0: 230, t1: 420, a: 1.5 });
  const e = onErr(b);
  t('rS con piccola r e PR 120 ms: inizio del QRS all\'inizio della r (± 16 ms), non nella P', e != null && Math.abs(e) <= 16, 'errore ' + e + ' ms');
}
// 3) autoread: BBS con 2 derivazioni laterali tipiche (criteri di Strauss)
{
  const Lr = (R, S2, o) => Object.assign({ R, S: S2, Q: 0, st: 0, st60: 0, T: 1, qrs: 146, n: 6 }, o || {});
  const A = { ok: true, source: 'foto', quality: { score: 90 }, glob: { qrs: 146, qt: 400, asse: -45 },
    leads: { I: Lr(4.6, 0, { rpt: 89, rW: 75 }), aVL: Lr(8.5, 0.2, { Q: 0.3, rpt: 83, rW: 67 }), V5: Lr(2.6, 3.1, { rpt: 52, rW: 44, sW: 40 }), V6: Lr(8, 0, { Q: 0.7, rpt: 70, rW: 58 }),
      V1: Lr(0.3, 10, { rpt: 1, rW: 6, sW: 66 }), V2: Lr(2.4, 8.4, { sW: 60 }), II: Lr(1.6, 4.4), III: Lr(1, 10), aVR: Lr(0, 3.5), aVF: Lr(1.3, 6), V3: Lr(2.8, 10.8), V4: Lr(2.3, 8.8) } };
  const mo = AU.morphology(A, 146);
  t('QS in V1 + QRS 146 + R larghe a picco tardivo in I e aVL (V5 piccola, q 0,7 mm in V6) → BBS', !!(mo && mo.lbbb), mo ? mo.prove.join('; ') : 'nessuna morfologia');
  const mo2 = AU.morphology(Object.assign({}, A, { glob: { qrs: 132 } }), 132);
  t('… con QRS 132 ms (< 140) e solo 2 laterali → nessun BBS automatico (prudenza)', !(mo2 && mo2.lbbb));
  const A3 = JSON.parse(JSON.stringify(A)); A3.leads.V1 = Lr(4, 1, { Rp: 2, rW: 50 });
  const mo3 = AU.morphology(A3, 146);
  t('… con R′ in V1 (BBDx) → mai BBS', !(mo3 && mo3.lbbb));
}
console.log(ok + '/' + tot);
process.exit(ok === tot ? 0 : 1);
