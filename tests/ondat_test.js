/* Test del modulo «Onda T» 1.8.3 (criteria.js: tMorf, ondaT, tiper-morf, t-neg-ant) – casi SINTETICI, nessun dato di paziente.
   Esecuzione: node tests/ondat_test.js */
const C = require('../criteria.js');
let ok = 0, tot = 0;
const t = (nome, cond) => { tot++; if (cond) ok++; console.log((cond ? '✔' : '✘') + ' ' + nome); };
const ids = r => r.reperti.map(f => f.id);
const base = () => ({ paziente: { sesso: 'M', eta: '60' }, contesto: {}, tecnica: { velocita: '25', guadagno: '10' }, ritmo: { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '70', rr: '857' }, intervalli: { pr: '160', qrs: '90', qt: '400' }, asse: {}, atri: {}, morfologia: {}, leads: {}, extra: {}, pattern: {}, tcl: {}, manual: {}, asseCalc: {}, qtcCalc: {} });
const lead = (r, s, st, t2) => ({ r: String(r), s: String(s), st: String(st), st60: String(st), t: String(t2) });
// T normali: positive in I, II, V3–V6, negativa in aVR
const normali = () => ({ I: lead(6, 1, 0, 2), II: lead(9, 1, 0, 3), III: lead(4, 2, 0, 1), aVR: lead(0, 7, 0, -2), aVL: lead(3, 2, 0, 0.5), aVF: lead(6, 1, 0, 2), V1: lead(1, 8, 0, -0.5), V2: lead(4, 12, 0.5, 5), V3: lead(8, 7, 0.4, 5), V4: lead(14, 3, 0.2, 4), V5: lead(14, 1, 0, 3), V6: lead(11, 0, 0, 2.5) });
// morfologia della T dalla lettura automatica (sym = posizione del picco J–fine T, area in mm·ms, qpp = ampiezza del QRS)
const morf = (L, sym) => { const o = {}; Object.keys(L).forEach(k => { const l = L[k], tt = +l.t, q = Math.abs(+l.r) + Math.abs(+l.s); o[k] = { sym, area: tt * 0.55 * 300, w50: 130, up: 220, down: 80, qpp: q, bif: null }; }); return o; };

// 1) T normale
{
  const d = base(); d.leads = normali(); d.autoT = morf(d.leads, 0.76);
  const r = C.analizza(d), o = r.ondaT;
  t('T positive in I, II, V3–V6, negativa in aVR, asimmetriche → «T normale»', o && o.classe === 'normale');
  t('… tabella per derivazione con 12 righe, aVR «negativa (normale)», aVL «T variabile»', o.per.length === 12 && /normale/.test(o.per.find(p => p.l === 'aVR').stato) && /variabile/.test(o.per.find(p => p.l === 'aVL').stato));
  t('… reperto informativo «onda-t» di livello normale, nessuna voce in conclusione', ids(r).includes('onda-t') && r.reperti.find(f => f.id === 'onda-t').livello === 'normale' && !r.sintesi.conclusione.some(c => /Onda T/.test(c)));
  t('… «ECG normale» invariato', r.sintesi.classe === 'normale');
}
// 2) Variante normale: T alte in V2–V3 ma asimmetriche e proporzionate al QRS (Daily ECG 29) + TV1 > TV6
{
  const d = base(); d.paziente = { eta: '' }; d.leads = normali(); d.leads.V1 = lead(1.5, 9, 0.3, 2.5); d.leads.V2 = lead(4, 17, 1.2, 11); d.leads.V3 = lead(12, 14, 0.9, 7.5); d.leads.V6 = lead(7, 0.5, 0, 1.1);
  d.autoT = morf(d.leads, 0.74);
  const r = C.analizza(d), o = r.ondaT;
  t('T 11 mm in V2 e 7,5 mm in V3 asimmetriche (picco 74%), T/QRS 0,5 → «Variante normale»', o.classe === 'variante');
  t('… nessuna T iperacute (né per ampiezza né per morfologia)', !ids(r).includes('tiper-morf') && !ids(r).includes('tiper-auto'));
  t('… segno «TV1 > TV6» (perdita del bilanciamento precordiale)', o.segni.some(s => /bilanciamento precordiale/.test(s)));
  t('… sesso non indicato: avviso sul limite femminile (10 mm)', o.segni.some(s => /limite per una donna/.test(s)));
  d.paziente = { sesso: 'M', eta: '60' };
  t('… con sesso maschile l\'avviso sul limite femminile sparisce', !C.analizza(d).ondaT.segni.some(s => /limite per una donna/.test(s)));
}
// 3) T iperacute dalla morfologia: voluminose (T/QRS ≥ 0,75, area/QRS ≥ 80 ms) e simmetriche in V2–V3
{
  const d = base(); d.leads = normali(); d.leads.V2 = lead(2, 4, 0.5, 5); d.leads.V3 = lead(3, 3, 0.5, 5);
  d.autoT = morf(d.leads, 0.55);
  const r = C.analizza(d), o = r.ondaT;
  t('T 5 mm con QRS 6 mm (T/QRS 0,83, sotto la soglia di ampiezza 1,0 della regola precedente), simmetriche (picco 55%) in V2–V3 → «tiper-morf» e classe «T iperacute»', ids(r).includes('tiper-morf') && o.classe === 'iperacute');
  t('… reperto di livello alto con tag omiSosp (scheda Infarto non «basso»)', (() => { const f = r.reperti.find(x => x.id === 'tiper-morf'); return f.livello === 'alto' && f.tag === 'omiSosp'; })());
  t('… derivazioni V2 e V3 marcate «iperacuta?» nella tabella', ['V2', 'V3'].every(l => /iperacuta/.test(o.per.find(p => p.l === l).stato)));
  d.autoT = morf(d.leads, 0.80);
  const r2 = C.analizza(d);
  t('… stesse T ma ASIMMETRICHE (picco 80%) → nessuna T iperacute', !ids(r2).includes('tiper-morf') && r2.ondaT.classe !== 'iperacute');
  d.autoT = morf(d.leads, 0.55); d.intervalli.qrs = '130';
  t('… con QRS 130 ms (fuori dalla validazione) → nessuna «tiper-morf»', !ids(C.analizza(d)).includes('tiper-morf'));
  d.intervalli.qrs = '90'; d.fotoDaVerificare = true; d.autoT = morf(d.leads, 0.70);
  t('… dalla foto picco al 70% (tolleranza ≤ 72% per la fine della T stimata con la tangente) → «tiper-morf»', ids(C.analizza(d)).includes('tiper-morf'));
  d.fotoDaVerificare = false;
  t('… dal PDF/valori inseriti picco al 70% (> 67%) → nessuna «tiper-morf»', !ids(C.analizza(d)).includes('tiper-morf'));
}
// 4) Una sola derivazione voluminosa e simmetrica → nessuna T iperacute (serve una coppia contigua)
{
  const d = base(); d.leads = normali(); d.leads.V3 = lead(3, 3, 0.5, 5); d.autoT = morf(d.leads, 0.55);
  const r = C.analizza(d);
  t('Solo V3 voluminosa e simmetrica → nessuna «tiper-morf», segno «solo in V3»', !ids(r).includes('tiper-morf') && r.ondaT.segni.some(s => /solo in V3/.test(s)));
}
// 5) Alterazioni aspecifiche (T piatte in I, V5, V6)
{
  const d = base(); d.leads = normali(); d.leads.I = lead(6, 1, 0, 0.3); d.leads.V5 = lead(14, 1, 0, 0.4); d.leads.V6 = lead(11, 0, 0, 0.2); d.autoT = morf(d.leads, 0.76);
  const r = C.analizza(d);
  t('T piatte in I, V5, V6 senza causa specifica → «Alterazioni aspecifiche della T»', r.ondaT.classe === 'aspecifiche' && ids(r).includes('st-t-aspec'));
  t('… derivazioni marcate «piatta»', ['I', 'V5', 'V6'].every(l => r.ondaT.per.find(p => p.l === l).stato === 'piatta'));
}
// 6) T patologiche: inversione T con R prominente (IV UDMI)
{
  const d = base(); d.leads = normali(); ['I', 'V4', 'V5', 'V6'].forEach(l => { d.leads[l].t = '-3'; }); d.autoT = morf(d.leads, 0.5);
  const r = C.analizza(d);
  t('T −3 mm in I, V4–V6 con R prominente → «t-inv» e «T patologiche»', ids(r).includes('t-inv') && r.ondaT.classe === 'patologiche');
  t('… nessuna «alterazione aspecifica» (causa specifica)', !ids(r).includes('st-t-aspec'));
  ['V4', 'V5'].forEach(l => { d.leads[l].t = '-11'; });
  t('… T −11 mm → «negativa gigante» e DD (cardiomiopatia ipertrofica apicale, evento cerebrale)', (() => { const o = C.analizza(d).ondaT; return /gigante/.test(o.per.find(p => p.l === 'V4').stato) && o.spiegazione.some(s => /ipertrofica apicale/.test(s)); })());
}
// 7) T negative anteriori con QRS rS (V2–V3): non coperte dall'inversione T «con R prominente»
{
  const d = base(); d.leads = normali(); d.leads.V2 = lead(2, 10, 0, -2.5); d.leads.V3 = lead(3, 8, 0, -2); d.autoT = morf(d.leads, 0.6);
  const r = C.analizza(d);
  t('T −2,5/−2 mm in V2–V3 con rS → «t-neg-ant» (moderato) e «T patologiche»', ids(r).includes('t-neg-ant') && r.reperti.find(f => f.id === 't-neg-ant').livello === 'moderato' && r.ondaT.classe === 'patologiche');
  t('… niente «ECG normale»', r.sintesi.classe !== 'normale');
  d.paziente = { sesso: 'F', eta: '14' };
  const r2 = C.analizza(d);
  t('… a 14 anni (T negative V1–V3 sotto i 16 anni) → pattern giovanile: nessuna «t-neg-ant», «Variante normale»', !ids(r2).includes('t-neg-ant') && r2.ondaT.classe === 'variante');
  d.paziente = { sesso: 'M', eta: '60' }; d.leads.V2.t = '-1.5'; d.leads.V3.t = '0.5';
  t('… T negativa solo in V2 → nessuna «t-neg-ant» (ammessa)', !ids(C.analizza(d)).includes('t-neg-ant'));
}
// 8) Alterazioni secondarie: blocco di branca destra
{
  const d = base(); d.intervalli.qrs = '150'; d.morfologia = { rsrV1: true, sLarga: true }; d.leads = normali(); d.leads.V1 = lead(9, 1, -0.5, -2); d.leads.V2 = lead(8, 4, -0.5, -1.5); d.autoT = morf(d.leads, 0.7);
  const r = C.analizza(d);
  t('BBDx (QRS 150) → «Alterazioni secondarie della T»', r.ondaT.classe === 'secondarie');
  t('… T di V1 «discordante al QRS (secondaria, attesa)»', /discordante/.test(r.ondaT.per.find(p => p.l === 'V1').stato));
}
// 9) Non valutabile: T lette in meno di 8 derivazioni
{
  const d = base(); d.leads = { I: lead(6, 1, 0, 2), II: lead(9, 1, 0, 3), V5: lead(14, 1, 0, 3) };
  const r = C.analizza(d);
  t('3/12 derivazioni con la T → «Onda T non valutabile»', r.ondaT.classe === 'nv');
}
// 10) Con un infarto in scheda: la classe della T non lo esclude (avviso)
{
  const d = base(); d.leads = normali(); ['II', 'III', 'aVF'].forEach(l => { d.leads[l].st = '2.5'; d.leads[l].st60 = '2.5'; }); d.leads.aVL.st = '-1'; d.leads.aVL.st60 = '-1'; d.autoT = morf(d.leads, 0.76);
  const r = C.analizza(d);
  t('STEMI inferiore con T normali → avviso «NON esclude un\'occlusione» nei segni della T', r.ondaT.segni.some(s => /NON esclude/.test(s)));
}
// 11) 1.8.4 (Daily ECG 30): IM inferiore pregresso – T negative nel territorio delle Q, estensione posteriore, niente pericardite
{
  const d = base(); d.fotoDaVerificare = true; d.ritmo.fc = '56'; d.ritmo.rr = '1070';
  d.leads = normali(); d.leads.II = { r: '2', s: '3', q: '2.8', qd: '42', st: '0.5', st60: '0.5', t: '1' }; d.leads.III = { r: '0', s: '5.7', qd: '117', st: '0', st60: '0', t: '-1.5' }; d.leads.aVF = { r: '0', s: '4.3', qd: '118', st: '0.3', st60: '0.3', t: '-0.8' };
  d.leads.I = lead(7.7, 0, 0.8, 2); d.leads.aVL = lead(7.5, 0, 0.5, 2); d.leads.V2 = lead(8, 0.7, 1.8, 6.6); d.leads.V3 = lead(21, 2.6, 1.7, 6.7); d.leads.V4 = lead(22, 1.9, 1.5, 5.4); d.leads.V5 = lead(10.5, 1.6, 0.5, 0.7); d.leads.V6 = lead(6.7, 0.6, 0.6, 0.8);
  d.autoT = morf(d.leads, 0.76);
  d.pattern.spodick = true; d.autoSpodick = ['I', 'II', 'V5'];
  const r = C.analizza(d), o = r.ondaT;
  t('Q/QS in II, III, aVF con T −1,5/−0,8 in III/aVF → Onda T «T patologiche» (T negative nel territorio delle onde Q)', o.classe === 'patologiche' && /territorio delle onde Q/.test(o.titolo));
  t('… III e aVF marcate «negativa nel territorio delle onde Q» (non «ammessa»)', ['III', 'aVF'].every(l => /territorio delle onde Q/.test(o.per.find(p => p.l === l).stato)));
  t('… R/S ≥ 1 in V2 con T positiva → «possibile estensione posteriore» nel reperto delle Q', /estensione posteriore/.test((r.reperti.find(f => f.id === 'q-pat-auto') || {}).titolo || ''));
  t('… segno di Spodick solo proposto dalla foto con STE < 1 mm (< 2 mm in V2–V3) → nessun «Pattern ECG di pericardite acuta»', !ids(r).includes('pericardite') && ids(r).includes('ste-diffuso-lieve'));
  d.manual = { 'pattern.spodick': true };
  t('… lo stesso segno di Spodick CONFERMATO a mano → pattern di pericardite valutato come prima', ids(C.analizza(d)).includes('pericardite'));
}
// 12) 1.9.2 – Daily ECG 32 (sintetico): T negative in II, III, aVF con QRS inferiori qR/rS (asse ~0°), asse T −64°
{
  const c32 = () => { const L = normali(); L.I = lead(3.2, 0, 0.1, 0.9); L.II = lead(3.8, 1.5, 0.4, -1.3); L.III = lead(1, 3.5, 0.4, -2.1); L.aVR = lead(0, 3.5, -0.4, 0); L.aVL = lead(3.3, 0.1, -0.1, 1.7); L.aVF = lead(2.8, 3, 0.4, -1.9); return L; };
  let d = base(); d.leads = c32(); d.asse = { gradi: '-4' }; let r = C.analizza(d), o = r.ondaT;
  t('1.9.2 · T negative II −1,3, III −2,1, aVF −1,9 con aVF rS → «t-neg-inf», classe «T patologiche»', ids(r).includes('t-neg-inf') && o.classe === 'patologiche');
  t('… III e aVF «negativa (territorio inferiore…)» invece di «variabile», titolo con asse della T anormale', /territorio inferiore/.test(o.per.find(p => p.l === 'aVF').stato) && /territorio inferiore/.test(o.per.find(p => p.l === 'III').stato) && /asse della T -\d+°/.test(r.reperti.find(f => f.id === 't-neg-inf').titolo));
  t('… nessun doppione «t-inv» e nessuna «st-t-aspec»', !ids(r).includes('t-inv') && !ids(r).includes('st-t-aspec'));
  d = base(); d.leads = c32(); d.leads.II = lead(3.8, 1.5, 0, 1.2); r = C.analizza(d);
  t('… T negative solo in III e aVF con QRS negativo (II positiva) → nessuna «t-neg-inf» (T variabili)', !ids(r).includes('t-neg-inf'));
  d = base(); d.leads = c32(); d.morfologia = { rsrV1: true, sLarga: true }; d.intervalli.qrs = '140'; r = C.analizza(d);
  t('… con BBDx/QRS ≥ 120 ms → nessuna «t-neg-inf» (T secondarie)', !ids(r).includes('t-neg-inf'));
}
// 1.9.5 (Daily ECG 35): T alte rispetto a un QRS piccolo in V2–V3 ma ASIMMETRICHE → la regola di ampiezza non le conta
{
  const c35 = () => { const L = normali(); L.V2 = lead(2.9, 3.4, 2, 6.4); L.V3 = lead(7.4, 0.8, 3.7, 12); return L; };
  let d = base(); d.leads = c35(); d.autoT = morf(d.leads, 0.76); d.fotoDaVerificare = true; let r = C.analizza(d);
  t('1.9.5 · V2 T 6,4/QRS 6,3 e V3 T 12/QRS 8,2 asimmetriche (picco 76%) dalla foto → nessuna «tiper-auto», reperto informativo «tiper-asim»', !ids(r).includes('tiper-auto') && ids(r).includes('tiper-asim') && r.reperti.find(f => f.id === 'tiper-asim').livello === 'info');
  d = base(); d.leads = c35(); d.autoT = morf(d.leads, 0.60); d.fotoDaVerificare = true; r = C.analizza(d);
  t('… stesse ampiezze ma SIMMETRICHE (picco 60%) → «T iperacute» (ampiezza o morfologia)', ids(r).includes('tiper-auto') || ids(r).includes('tiper-morf'));
  d = base(); d.leads = c35(); r = C.analizza(d);
  t('… valori inseriti a mano senza morfologia → regola di ampiezza invariata («tiper-auto»)', ids(r).includes('tiper-auto') && !ids(r).includes('tiper-asim'));
}
console.log(ok + '/' + tot);
process.exit(ok === tot ? 0 : 1);
