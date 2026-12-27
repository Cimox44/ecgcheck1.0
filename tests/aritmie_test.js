/* Test del modulo «Aritmie» 1.9.0 (criteria.js: aritmieModulo, valutaTCL/tclAuto, nuove regole) – casi SINTETICI, nessun dato di paziente.
   Esecuzione: node tests/aritmie_test.js */
const C = require('../criteria.js');
let ok = 0, tot = 0;
const t = (nome, cond, info) => { tot++; if (cond) ok++; console.log((cond ? '✔' : '✘') + ' ' + nome + (cond || !info ? '' : ' [' + info + ']')); };
const ids = r => r.reperti.map(f => f.id);
const base = () => ({ paziente: { sesso: 'M', eta: '60' }, contesto: {}, tecnica: { velocita: '25', guadagno: '10' }, ritmo: {}, intervalli: {}, asse: {}, atri: {}, morfologia: {}, leads: {}, extra: {}, pattern: {}, tcl: {}, manual: {} });
const lead = (r, s, st, t2) => ({ r: String(r), s: String(s), st: String(st || 0), st60: String(st || 0), t: String(t2 == null ? 2 : t2) });
const normali = () => ({ I: lead(6, 1), II: lead(9, 1), III: lead(4, 2), aVR: lead(0, 7, 0, -2), aVL: lead(3, 2), aVF: lead(6, 1), V1: lead(1, 8), V2: lead(4, 12), V3: lead(8, 7), V4: lead(14, 4), V5: lead(14, 1.5), V6: lead(11, 0.5) });
const st = (r, id) => (r.aritmie.catalogo.find(c => c.id === id) || {}).stato;
const run = f => { const d = base(); d.leads = normali(); f(d); return C.analizza(d); };

// 1) ritmo sinusale normale: catalogo completo, albero decisionale, aritmie escluse
let r = run(d => { d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '75', regolarita: 'regolare' }; d.intervalli = { pr: '160', qrs: '90', qt: '380' }; d.asse = { gradi: '45' }; });
t('Ritmo sinusale: modulo presente con 29 voci e 5 passi dell\'albero', r.aritmie && r.aritmie.catalogo.length === 29 && r.aritmie.albero.length === 5);
t('… principale «Ritmo sinusale», TV/FA/flutter/BAV/WPW esclusi', /Ritmo sinusale/.test(r.aritmie.principale) && ['tv', 'fa', 'flutter', 'bav', 'wpw', 'fv', 'flutter-v'].every(k => st(r, k) === 'assente'));
t('… emiblocchi esclusi con asse 45°, nessuna tachicardia a QRS largo', st(r, 'emiblocchi') === 'assente' && !r.aritmie.tcl);
// 2) tachicardia sinusale
r = run(d => { d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '118' }; d.intervalli = { pr: '140', qrs: '88', qt: '320' }; });
t('Tachicardia sinusale 118/min → presente; tachiaritmia SV presente', st(r, 'tachi-sin') === 'presente' && st(r, 'tsv-gen') === 'presente');
// 3) FA e flutter
r = run(d => { d.ritmo = { ondeP: 'fibrillazione', regolarita: 'irregolare', fc: '124' }; d.intervalli = { qrs: '90', qt: '320' }; });
t('FA 124/min → FA presente, flutter escluso, BAV non valutabile', st(r, 'fa') === 'presente' && st(r, 'flutter') === 'assente' && st(r, 'bav') === 'nv');
r = run(d => { d.ritmo = { ondeP: 'flutter', regolarita: 'regolare', fc: '150', fcAtriale: '300' }; d.intervalli = { qrs: '90', qt: '300' }; });
t('Flutter 2:1 → presente', st(r, 'flutter') === 'presente');
// 4) TPSV: TRNAV (pseudo-r′) e TRAV (RP corto)
r = run(d => { d.ritmo = { ondeP: 'assenti', regolarita: 'regolare', fc: '180', pseudoR: true }; d.intervalli = { qrs: '86', qt: '280' }; });
t('TPSV con pseudo-r′ V1 → TPSV presente, TRNAV probabile, TRAV esclusa/nv', st(r, 'tpsv') === 'presente' && st(r, 'avnrt') === 'probabile' && st(r, 'avrt') !== 'probabile');
r = run(d => { d.ritmo = { ondeP: 'retrograde', regolarita: 'regolare', fc: '190', rp: '110' }; d.intervalli = { qrs: '84', pr: '160', qt: '270' }; });
t('TPSV con RP 110 ms < PR → TRAV probabile', st(r, 'avrt') === 'probabile' && st(r, 'avnrt') !== 'probabile');
// 5) tachicardia giunzionale (JET) e ritmo giunzionale
r = run(d => { d.ritmo = { ondeP: 'sinusali', rapportoPQRS: 'dissociazione', fc: '130', fcAtriale: '95' }; d.intervalli = { qrs: '90', qt: '320' }; });
t('QRS stretti 130/min con P dissociate → tachicardia giunzionale (JET)', ids(r).includes('giunz-tachi') && st(r, 'giunz-tachi') === 'presente' && !ids(r).includes('bav3'));
r = run(d => { d.ritmo = { ondeP: 'assenti', regolarita: 'regolare', fc: '48' }; d.intervalli = { qrs: '90', qt: '420' }; });
t('QRS stretti 48/min senza P → ritmo giunzionale presente', st(r, 'giunz') === 'presente');
// 6) BAV
r = run(d => { d.ritmo = { ondeP: 'sinusali', rapportoPQRS: 'piu_p', prPattern: 'progressivo', fc: '60' }; d.intervalli = { pr: '240', qrs: '90', qt: '400' }; });
t('Wenckebach → BAV presente (Mobitz I)', st(r, 'bav') === 'presente' && ids(r).includes('bav2-1'));
r = run(d => { d.ritmo = { ondeP: 'sinusali', rapportoPQRS: 'dissociazione', fc: '38', fcAtriale: '80', ventricolofasica: true }; d.intervalli = { qrs: '140', qt: '480' }; });
t('BAV III con aritmia ventricolofasica → BAV III + aritmia sinusale presente', ids(r).includes('bav3') && ids(r).includes('aritmia-vf') && st(r, 'aritmia-sin') === 'presente');
// 7) extrasistoli atriali, giunzionali, ventricolari; parasistolia
r = run(d => { d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '72', esv: true, esg: true, ev: true, trigeminismo: true, parasistolia: true }; d.intervalli = { pr: '160', qrs: '90', qt: '390' }; });
t('ESA + ESG + EV + parasistolia → tutte presenti', ['esa', 'esg', 'ev', 'parasistolia'].every(k => st(r, k) === 'presente'), ['esa', 'esg', 'ev', 'parasistolia'].map(k => k + ':' + st(r, k)).join(' '));
// 8) aritmie maligne
r = run(d => { d.ritmo = { flutterV: true }; });
t('Flutter ventricolare → reperto critico e voce presente', ids(r).includes('flutter-v') && st(r, 'flutter-v') === 'presente');
r = run(d => { d.ritmo = { fv: true }; });
t('FV → presente', st(r, 'fv') === 'presente');
r = run(d => { d.ritmo = { torsione: true }; d.intervalli = { qt: '560' }; });
t('Torsione di punta → presente', st(r, 'tdp') === 'presente');

// 9) TACHICARDIA A QRS LARGO con criteri AUTOMATICI (d.autoQRS)
const tvLeads = () => ({ I: lead(2, 8), II: lead(1, 9), III: lead(1, 8), aVR: lead(9, 1, 0, -2), aVL: lead(5, 2), aVF: lead(1, 9), V1: lead(12, 0.3), V2: lead(13, 0.5), V3: lead(12, 1), V4: lead(10, 2), V5: lead(4, 9), V6: lead(1, 10) });
const tvAuto = () => ({ I: { iPol: -1 }, II: { ttfp: 62, iPol: -1, rpt: 62 }, aVR: { iPol: 1, iDur: null, ttfp: 58, vi: 3, vt: 2 }, V1: { iPol: 1, rs: null }, V2: { iPol: 1 }, V3: { iPol: 1, rs: null }, V4: { iPol: 1, rs: 120 }, V5: { iPol: 1, rs: 110 }, V6: { iPol: -1 } });
r = run(d => { d.ritmo = { ondeP: 'assenti', regolarita: 'regolare', fc: '170' }; d.intervalli = { qrs: '170', qt: '360' }; d.asse = { gradi: '-120' }; d.leads = tvLeads(); d.autoQRS = tvAuto(); });
t('TCL: R iniziale aVR, RWPT II 62 ms, RS 120 ms, asse −120° (auto) → «tv», VT score ≥ 3', ids(r).includes('tv') && r.aritmie.tcl && r.aritmie.tcl.esito === 'TV' && r.aritmie.tcl.vs >= 3, r.aritmie.tcl && r.aritmie.tcl.vs);
t('… Vereckei passo 1, Pava, Basilea (II e aVR > 40 ms) tutti «TV»; criteri marcati «auto»', ['Vereckei', 'Pava', 'Basilea'].every(n => r.aritmie.tcl.alg.find(a => a.nome.indexOf(n) === 0).esito === 'TV') && r.aritmie.tcl.criteri.inizR_aVR.src === 'auto');
t('… TV probabile nel catalogo, morfologia tipo BBDx', st(r, 'tv') === 'probabile' && r.aritmie.tcl.tipo === 'BBDx');
// 10) TCL tipo BBDx «da aberranza»: RS breve, rsR′, aVR senza R iniziale, RWPT corto → criteri di TV negativi
const svtLeads = () => ({ I: lead(6, 3), II: lead(8, 2), III: lead(4, 2), aVR: lead(1, 8, 0, -2), aVL: lead(3, 2), aVF: lead(6, 1), V1: lead(3, 1, 0, -1), V2: lead(4, 6), V3: lead(6, 5), V4: lead(10, 3), V5: lead(12, 2), V6: lead(11, 2) });
const svtAuto = () => ({ II: { ttfp: 30, iPol: 1 }, aVR: { iPol: -1, iDur: 25, ttfp: 28, vi: 3, vt: 1.2, nDesc: false }, V1: { iPol: 1, iDur: 20, iAmp: 1 }, V2: { iPol: 1, iDur: 25, rs: 50 }, V3: { iPol: 1, rs: 55 }, V4: { iPol: 1, rs: 50 }, V5: { iPol: 1, rs: 45 }, V6: { iPol: 1, rs: 40 } });
r = run(d => { d.ritmo = { ondeP: 'assenti', regolarita: 'regolare', fc: '165' }; d.intervalli = { qrs: '130', qt: '330' }; d.asse = { gradi: '60' }; d.leads = svtLeads(); d.autoQRS = svtAuto(); });
t('TCL tipo aberranza (RS ≤ 55 ms, aVR q 25 ms, vi/vt 2,5, RWPT 30 ms) → nessuna «tv», reperto «tcl»', !ids(r).includes('tv') && ids(r).includes('tcl'), r.aritmie.tcl && r.aritmie.tcl.alg.map(a => a.nome.slice(0, 8) + ':' + a.esito).join(' '));
t('… Brugada «n.c.» (dissociazione non valutabile dalla foto), Vereckei/Pava/Basilea «TSV»', r.aritmie.tcl.alg[0].esito === 'nv' && ['Vereckei', 'Pava', 'Basilea'].every(n => r.aritmie.tcl.alg.find(a => a.nome.indexOf(n) === 0).esito === 'TSV'));
t('… V1 rsR′ (r iniziale piccola): nessun punto «R iniziale in V1», VT score 0 → «TSV»', r.aritmie.tcl.criteri.v1InitR.v === false && r.aritmie.tcl.vs === 0);
t('… safety: titolo/azione «in dubbio trattare come TV»', r.reperti.find(f => f.id === 'tcl').dettagli.some(x => /trattare come TV/.test(x)));
// 11) il criterio tolto a mano prevale sul valore automatico
r = run(d => { d.ritmo = { ondeP: 'assenti', regolarita: 'regolare', fc: '170' }; d.intervalli = { qrs: '170', qt: '360' }; d.asse = { gradi: '-120' }; d.leads = tvLeads(); d.autoQRS = tvAuto();
  d.tcl = { inizR_aVR: false }; d.manual = { 'tcl.inizR_aVR': true }; });
t('Criterio «R iniziale aVR» tolto a mano → valore manuale (assente) nel calcolo', r.aritmie.tcl.criteri.inizR_aVR.v === false && r.aritmie.tcl.criteri.inizR_aVR.src === 'manuale');
// 12) morfologia di TV fascicolare e del tratto di efflusso
const fasLeads = () => ({ I: lead(6, 1), II: lead(1, 8), III: lead(1, 10), aVR: lead(1, 5), aVL: lead(7, 1), aVF: lead(1, 9), V1: lead(9, 0.3), V2: lead(8, 2), V3: lead(6, 6), V4: lead(4, 9), V5: lead(3, 10), V6: lead(2, 9) });
r = run(d => { d.ritmo = { ondeP: 'assenti', regolarita: 'regolare', fc: '160' }; d.intervalli = { qrs: '135', qt: '330' }; d.asse = { gradi: '-60' }; d.leads = fasLeads(); d.autoQRS = { V1: { iPol: 1 }, V6: { iPol: 1, rs: 70 }, II: { ttfp: 35 }, aVR: { iPol: -1, ttfp: 30 } }; });
t('BBDx + asse −60°, QRS 135 → morfologia di TV fascicolare proposta (voce 20 «possibile»)', r.aritmie.tcl && r.aritmie.tcl.sotto && r.aritmie.tcl.sotto.id === 'fascicolare' && st(r, 'tv-idio') === 'possibile');
const rvotLeads = () => ({ I: lead(2, 1), II: lead(12, 0.5), III: lead(11, 0.5), aVR: lead(0.5, 7), aVL: lead(1, 5), aVF: lead(12, 0.5), V1: lead(1, 12), V2: lead(2, 13), V3: lead(5, 9), V4: lead(10, 4), V5: lead(12, 1), V6: lead(11, 0.5) });
r = run(d => { d.ritmo = { ondeP: 'assenti', regolarita: 'regolare', fc: '180' }; d.intervalli = { qrs: '150', qt: '320' }; d.asse = { gradi: '90' }; d.leads = rvotLeads(); d.autoQRS = { V1: { iPol: 1, iDur: 35 }, V6: { iPol: 1 } }; });
t('BBS + asse 90° → morfologia di TV del tratto di efflusso destro (transizione V4)', r.aritmie.tcl && r.aritmie.tcl.sotto && r.aritmie.tcl.sotto.id === 'efflusso' && /V4/.test(r.aritmie.tcl.sotto.titolo));
// 13) TCL con pre-eccitazione nota → TRAV antidromica possibile
r = run(d => { d.ritmo = { ondeP: 'assenti', regolarita: 'regolare', fc: '200', ondaDelta: true }; d.intervalli = { qrs: '150', qt: '300' }; d.leads = svtLeads(); d.autoQRS = svtAuto(); });
t('TCL con onda delta nota → TRAV antidromica / pre-eccitazione «possibile»', st(r, 'avrt') === 'possibile' && st(r, 'preecc') === 'possibile');
// 14) blocchi di branca, emiblocchi, WPW, pacemaker, Brugada, varianti
r = run(d => { d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '70' }; d.intervalli = { pr: '170', qrs: '150', qt: '440' }; d.asse = { gradi: '-60' }; d.morfologia = { rsrV1: true, sLarga: true, qrAVL: true }; });
t('BBDx + EAS → blocchi di branca e emiblocchi presenti', st(r, 'bb') === 'presente' && st(r, 'emiblocchi') === 'presente');
r = run(d => { d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '70', ondaDelta: true }; d.intervalli = { pr: '100', qrs: '120', qt: '400' }; });
t('PR 100 + onda delta → WPW presente', st(r, 'wpw') === 'presente');
r = run(d => { d.ritmo = { pacing: 'ventricolare', fc: '70' }; d.intervalli = { qrs: '160', qt: '440' }; });
t('Ritmo stimolato → pacemaker presente', st(r, 'paced') === 'presente');
r = run(d => { d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '58', aritmiaSinusale: true }; d.intervalli = { pr: '210', qrs: '90', qt: '420' }; });
t('Aritmia sinusale + BAV I → varianti normali presenti', st(r, 'varianti') === 'presente' && st(r, 'aritmia-sin') === 'presente');
// 15) RIVA nella voce «altro»
r = run(d => { d.ritmo = { ondeP: 'assenti', regolarita: 'regolare', fc: '80' }; d.intervalli = { qrs: '150', qt: '420' }; });
t('QRS larghi 80/min senza P → RIVA in «altre aritmie»', st(r, 'altro') === 'presente' && ids(r).includes('riva'));

console.log(ok + '/' + tot);
process.exit(ok === tot ? 0 : 1);
