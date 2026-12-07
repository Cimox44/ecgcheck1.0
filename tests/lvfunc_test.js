/* Test del modulo «Funzione ventricolare» (lvfunc.js) – casi sintetici, nessun dato di paziente.
   Esecuzione: node tests/lvfunc_test.js */
const LV = require('../lvfunc.js');
const F = (id, cat, livello, extra) => Object.assign({ id, cat, livello, titolo: id }, extra || {});
const base = (reperti, misure, nLette) => ({ reperti, misure: Object.assign({ qrs: 90, fc: 72 }, misure || {}), sintesi: { nLette: nLette == null ? 12 : nLette } });
const sin = F('sinusale', 'Ritmo', 'normale');
const casi = [
  ['ECG normale → improbabile', base([sin, F('asse-n', 'Asse', 'normale')]), {}, 'improbabile'],
  ['BBS → possibile', base([sin, F('bbsx', 'Disturbi di conduzione', 'alto')], { qrs: 150 }), {}, 'possibile'],
  ['FA → possibile', base([F('fa-rvr', 'Ritmo', 'alto')]), {}, 'possibile'],
  ['Onde Q → possibile', base([sin, F('q-pat-auto', 'Infarto miocardico / OMI', 'alto')]), {}, 'possibile'],
  ['IVS → possibile', base([sin, F('ivs', 'Atri e ventricoli (ingrandimento / ipertrofia)', 'moderato')]), {}, 'possibile'],
  ['EAS → possibile', base([sin, F('eas', 'Disturbi di conduzione', 'moderato')]), {}, 'possibile'],
  ['OMI in atto → possibile', base([sin, F('stemi', 'Infarto miocardico / OMI', 'critico', { tag: 'omi' })]), {}, 'possibile'],
  ['QRS 128 senza blocco classificato → possibile', base([sin], { qrs: 128 }), {}, 'possibile'],
  ['Ritardo aspecifico QRS 112 ms → indeterminata (non è un blocco di branca)', base([sin, F('ivcd', 'Disturbi di conduzione', 'moderato')], { qrs: 112 }), {}, 'indeterminata'],
  ['BAV I isolato → indeterminata', base([sin, F('bav1', 'Disturbi di conduzione', 'moderato')]), {}, 'indeterminata'],
  ['8/12 derivazioni → non valutabile', base([sin], {}, 8), {}, 'nv'],
  ['Ritmo non classificato → non valutabile', base([F('ritmo-nc', 'Ritmo', 'moderato')]), {}, 'nv'],
  ['Pacemaker → non valutabile', base([F('paced', 'Ritmo', 'moderato')]), {}, 'nv'],
  ['IVS solo informativa (valori minimi dalla foto) → possibile (prudenza)', base([sin, F('ivs', 'Atri e ventricoli (ingrandimento / ipertrofia)', 'info')]), {}, 'possibile'],
  ['1.6.2 QRS largo con morfologia da definire → possibile (blocco/disturbo di conduzione)', base([sin, F('qrs-largo-morf', 'Disturbi di conduzione', 'moderato')], { qrs: 160 }), {}, 'possibile']
];
let ok = 0;
// 1.6.2: «Ritmo a QRS largo — onde P da definire» non deve diventare «Aritmia ventricolare»
{
  const r = LV.stima(base([F('qrs-largo', 'Ritmo', 'alto')], { qrs: 164 }), {});
  const pass = r.ecg.segni.every(s => s.k !== 'tv') && r.ecg.segni.some(s => s.k === 'qrs');
  if (pass) ok++; console.log((pass ? '✔' : '✘') + ' Ritmo a QRS largo (P da definire) → segno «QRS 164 ms», non «aritmia ventricolare»');
}
{
  const r = LV.stima(base([sin, F('bifasc', 'Disturbi di conduzione', 'alto'), F('bbdx', 'Disturbi di conduzione', 'moderato')], { qrs: 164 }), {});
  const pass = r.ecg.cat === 'possibile' && r.ecg.segni.some(s => s.k === 'bb') && r.ecg.segni.every(s => s.k !== 'tv');
  if (pass) ok++; console.log((pass ? '✔' : '✘') + ' Blocco bifascicolare → possibile, segno «blocco di branca»');
}
casi.forEach(([nome, res, d, atteso]) => { const r = LV.stima(res, d); const pass = r.ecg.cat === atteso; if (pass) ok++; console.log((pass ? '✔' : '✘') + ' ' + nome + ' → ' + r.ecg.cat); });
// FEVS da eco (ESC 2026: cut-off unico al 50%)
[[35, 'ridotta'], [45, 'ridotta'], [49, 'ridotta'], [50, 'conservata'], [62, 'conservata']].forEach(([fe, cat]) => { const r = LV.stima(base([sin]), { fevs: String(fe) }); const pass = r.eco && r.eco.cat === cat; if (pass) ok++; console.log((pass ? '✔' : '✘') + ' FEVS ' + fe + '% → ' + (r.eco && r.eco.cat)); });
const tot = casi.length + 5 + 2;
console.log(ok + '/' + tot);
process.exit(ok === tot ? 0 : 1);
