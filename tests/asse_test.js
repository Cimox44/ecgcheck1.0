/* Test del calcolatore manuale dell'asse (asse.js, 1.7.7) – casi SINTETICI. Esecuzione: node tests/asse_test.js */
const AX = require('../asse.js');
let ok = 0, tot = 0;
const t = (nome, cond) => { tot++; if (cond) ok++; console.log((cond ? '✔' : '✘') + ' ' + nome); };
const rqs = o => { const v = {}; Object.keys(o).forEach(l => { v[l] = { r: String(o[l][0]), q: String(o[l][1] || 0), s: String(o[l][2] || 0) }; }); return v; };
// vettore ideale a +60° (ampiezza 10): netto = k·10·cos(60 − angolo)
const ideal = (deg, amp) => { const A = { I: 0, II: 60, III: 120, aVR: -150, aVL: -30, aVF: 90 }, out = {}; Object.keys(A).forEach(l => { const k = /^aV/.test(l) ? Math.sqrt(3) / 2 : 1; out[l] = { net: String(Math.round(k * amp * Math.cos((deg - A[l]) * Math.PI / 180) * 10) / 10) }; }); return out; };
[60, -45, 120, -150, 0, 90].forEach(deg => {
  const R = AX.calcola('qrs', 'netto', ideal(deg, 10));
  t('vettore ideale a ' + deg + '° → minimi quadrati, I/aVF e isodifasica entro 3°', Math.abs(R.ls - deg) <= 3 && Math.abs(R.iavf - deg) <= 3 && R.coer.ok);
});
let R = AX.calcola('qrs', 'rqs', rqs({ I: [4.2, 0, 0], II: [5.5], III: [2.5], aVR: [0, 0, 4.7], aVL: [1.2, 0, 1.5], aVF: [3.5] }));
t('esempio guidato (caso 27): netti I +4,2 … aVL −0,3 → asse ≈ +55° (normale)', Math.abs(R.asse - 55) <= 5 && R.classe.lv === 'normale');
t('… isodifasica aVL → +60°; quadranti I+/aVF+ → 0°/+90°', R.iso.lead === 'aVL' && R.iso.axis === 60 && R.quad.range[0] === 0 && R.quad.range[1] === 90);
t('… Einthoven entro la tolleranza, Goldberger (−1,5 mm) oltre', R.coer.checks[0].ok && !R.coer.checks[1].ok);
t('R − Q − S: QS (R 0, S 8) → −8; rSR′ sommata in R; Q e S con segno meno trattate come valori assoluti', AX.netto('qrs', 'rqs', { r: '0', s: '8' }) === -8 && AX.netto('qrs', 'rqs', { r: '7', q: '-1', s: '-2' }) === 4);
R = AX.calcola('qrs', 'rqs', rqs({ I: [8, 0, 1], II: [1, 0, 6], III: [0, 0, 9], aVL: [9, 1, 0], aVF: [0, 0, 7], aVR: [0, 0, 4] }));
t('EAS: I +, aVF −, II − → quadranti «deviazione assiale sinistra» e asse −45°/−90°', R.quad.range[1] === -30 && R.asse <= -45 && R.asse >= -90 && /marcata/.test(R.classe.nome));
R = AX.calcola('qrs', 'netto', { I: { net: '0.2' }, II: { net: '-0.3' }, III: { net: '0.4' }, aVR: { net: '0.1' }, aVL: { net: '-0.2' }, aVF: { net: '0.3' } });
t('tutti i netti < 1 mm → asse indeterminato (nessun valore inventato)', R.asse === null && R.indeterminato);
R = AX.calcola('qrs', 'netto', { I: { net: '-6' }, II: { net: '2' }, III: { net: '8' }, aVR: { net: '2' }, aVL: { net: '-7' }, aVF: { net: '5' } });
t('I negativa con aVR positiva → avviso «asse estremo o inversione dei cavi delle braccia»', R.coer.checks.some(c => c.avviso && /inversione/.test(c.txt)));
t('asse T: 91° → «ai limiti» (Kors), 50° normale, 150° anormale', AX.classifica('t', 91).lv === 'moderato' && AX.classifica('t', 50).lv === 'normale' && AX.classifica('t', 150).lv === 'alto');
t('asse P: 60° normale, −30° fuori range (ritmo atriale basso/giunzionale)', AX.classifica('p', 60).lv === 'normale' && AX.classifica('p', -30).lv === 'alto');
t('angolo QRS-T: 53° e 91° → 38°; 170° e −170° → 20°', AX.angoloQRST(53, 91) === 38 && AX.angoloQRST(170, -170) === 20);
R = AX.calcola('t', null, { I: { a: '0.2' }, II: { a: '1' }, III: { a: '0.9' }, aVR: { a: '-0.6' }, aVL: { a: '-0.4' }, aVF: { a: '1' } });
t('asse T da ampiezze con segno (T piatta in I, positiva inferiore) → circa +80°/+95°', R.asse >= 75 && R.asse <= 100);
R = AX.calcola('qrs', 'netto', { I: { net: '5' }, aVF: { net: '5' } });
t('solo I e aVF (+5 e +5 mm) → metodo I/aVF ≈ +49° (aVF con guadagno √3/2), 2 derivazioni', R.iavf === 49 && R.n === 2);
console.log(ok + '/' + tot);
