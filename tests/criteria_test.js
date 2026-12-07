/* Test delle regole 1.6.2–1.6.3 (criteria.js + autoread.js) – casi SINTETICI, nessun dato di paziente.
   Esecuzione: node tests/criteria_test.js */
const C = require('../criteria.js');
const AU = require('../autoread.js');
const LV = require('../lvfunc.js');
let ok = 0, tot = 0;
const t = (nome, cond) => { tot++; if (cond) ok++; console.log((cond ? '✔' : '✘') + ' ' + nome); };
const ids = r => r.reperti.map(f => f.id);
const base = () => ({ paziente: { sesso: 'M', eta: '60' }, contesto: {}, tecnica: { velocita: '25', guadagno: '10' }, ritmo: {}, intervalli: {}, asse: {}, atri: {}, morfologia: {}, leads: {}, extra: {}, pattern: {}, tcl: {}, manual: {}, asseCalc: {}, qtcCalc: {} });
const lead = (r, s, st, st60, t2) => ({ r: String(r), s: String(s), st: String(st), st60: String(st60 == null ? st : st60), t: String(t2 == null ? 2 : t2) });
const normali = () => ({ I: lead(6, 1, 0.2), II: lead(9, 1, 0.3), III: lead(4, 2, 0.1), aVR: lead(0, 7, -0.2, -0.2, -2), aVL: lead(3, 2, 0), aVF: lead(6, 1, 0.2), V1: lead(1, 8, 0.3), V2: lead(4, 12, 0.8), V3: lead(8, 7, 0.6), V4: lead(14, 3, 0.4), V5: lead(14, 1, 0.2), V6: lead(11, 0, 0.1) });

// 1) BBDx + EAS = blocco bifascicolare
{
  const d = base(); d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '77', rr: '780' }; d.intervalli = { pr: '183', qrs: '164', qt: '493' }; d.asse = { gradi: '-68' };
  d.morfologia = { rsrV1: true, sLarga: true, qrAVL: true }; d.leads = normali();
  const r = C.analizza(d);
  t('BBDx + EAS (QRS 164, asse −68°, qR aVL) → «Blocco bifascicolare (BBDx + EAS)»', ids(r).includes('bifasc') && ids(r).includes('bbdx') && ids(r).includes('eas'));
  t('… nessun «ritardo aspecifico», deviazione assiale non ripetuta in conclusione', !ids(r).includes('ivcd') && !r.sintesi.conclusione.some(c => /^Deviazione assiale/.test(c)));
  t('… QT modificato di Bogossian (QT − 0,485 × QRS)', Math.round(r.misure.qtModificato) === Math.round(493 - 0.485 * 164));
  const lv = LV.stima(r, d);
  t('… funzione VS: segno «blocco di branca», mai «aritmia ventricolare»', lv.ecg.segni.some(s => s.k === 'bb') && lv.ecg.segni.every(s => s.k !== 'tv'));
}
// 2) QRS largo letto dalla FOTO senza morfologia leggibile → «morfologia da definire», non «ritardo aspecifico»
{
  const d = base(); d.fotoDaVerificare = true; d.lowConf = { 'intervalli.qrs': 'QRS dalla foto' }; d.autoMorphLetta = false;
  d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '75' }; d.intervalli = { qrs: '160', qt: '450' }; d.leads = normali();
  const r = C.analizza(d);
  t('QRS 160 dalla foto, morfologia non letta → «QRS largo: morfologia da definire»', ids(r).includes('qrs-largo-morf') && !ids(r).includes('ivcd'));
  d.autoMorphLetta = true;
  t('… con morfologia letta e non tipica → ritardo aspecifico', ids(C.analizza(d)).includes('ivcd'));
  d.lowConf = {}; d.autoMorphLetta = false; d.fotoDaVerificare = false;
  t('… QRS inserito a mano (non foto) → ritardo aspecifico come prima', ids(C.analizza(d)).includes('ivcd'));
}
// 3) QRS 111–119 dalla foto → nessun falso ritardo di conduzione
{
  const d = base(); d.fotoDaVerificare = true; d.lowConf = { 'intervalli.qrs': 'x' }; d.ritmo = { ondeP: 'sinusali', fc: '61' }; d.intervalli = { qrs: '113', qt: '414' }; d.leads = normali();
  const r = C.analizza(d);
  t('QRS 113 dalla foto → nessun «ritardo aspecifico» (solo nota)', !ids(r).includes('ivcd') && ids(r).includes('qrs-limite-foto'));
}
// 4) QT corto letto dalla foto → nessuna diagnosi di QT corto
{
  const d = base(); d.fotoDaVerificare = true; d.lowConf = { 'intervalli.qt': 'x' }; d.ritmo = { ondeP: 'sinusali', fc: '95', rr: '630' }; d.intervalli = { qrs: '100', qt: '261' }; d.leads = normali();
  const r = C.analizza(d);
  t('QT 261 dalla foto a 95/min → nessun «QT corto», solo invito a misurarlo', !ids(r).includes('sqts') && !ids(r).includes('sqts-forte') && ids(r).includes('qt-corto-foto'));
  d.lowConf = {}; d.fotoDaVerificare = false;
  t('… QT 261 inserito a mano → sospetta sindrome del QT corto (regola invariata)', ids(C.analizza(d)).some(x => /^sqts/.test(x)));
}
// 5) Lettura della foto di qualità bassa: niente «flutter» proposto per una FC 140–160
{
  const d = base(); d.fotoDaVerificare = true; d.autoConf = { livello: 'insufficiente', ritmo: 'insufficiente', q: 40, unrel: true }; d.ritmo = { fc: '151', regolarita: 'regolare' }; d.intervalli = { qrs: '90' };
  const r = C.analizza(d);
  t('FC 151 da foto di qualità 40 → nessun flutter proposto', !/flutter/i.test(r.sintesi.ritmo));
  d.autoConf = { livello: 'media', ritmo: 'bassa', q: 80 };
  t('… con qualità buona resta il dubbio di flutter 2:1', /flutter/i.test(C.analizza(d).sintesi.ritmo));
}
// 6) QRS largo regolare, FC normale, P non riconosciute dalla foto → ritmo sinusale probabile con disturbo di conduzione
{
  const d = base(); d.fotoDaVerificare = true; d.autoConf = { livello: 'bassa', ritmo: 'bassa', q: 80 }; d.ritmo = { fc: '77', regolarita: 'regolare' }; d.intervalli = { qrs: '160' };
  const r = C.analizza(d);
  t('QRS 160, FC 77 regolare, P non lette → «più probabile ritmo sinusale con disturbo di conduzione»', /ritmo sinusale con disturbo di conduzione/.test(r.sintesi.ritmo) && !ids(r).includes('qrs-largo'));
}
// 7) STE lieve diffuso (0,5–0,9 mm) senza PR sottoslivellato → nessuna pericardite, nessun «favorire OMI»
{
  const d = base(); d.ritmo = { ondeP: 'sinusali', fc: '61' }; d.intervalli = { qrs: '100', qt: '400' };
  const L = normali(); ['I', 'II', 'III', 'aVF', 'V4', 'V5', 'V6'].forEach(k => { L[k].st = '0.7'; L[k].st60 = '0.6'; }); L.aVL.st = '-0.5'; L.aVL.st60 = '-0.5'; d.leads = L;
  const r = C.analizza(d);
  t('STE 0,7 mm diffuso + aVL −0,5 → nessun «Pattern di pericardite» né «favorire OMI»', !ids(r).includes('pericardite') && !ids(r).includes('peric-vs-omi') && ids(r).includes('ste-diffuso-lieve'));
}
// 8) Extrasistoli nella riga del ritmo
{
  const d = base(); d.ritmo = { ondeP: 'sinusali', fc: '77', ev: true }; d.autoEct = { pvc: 2, esv: 0 }; d.intervalli = { qrs: '90' }; d.leads = normali();
  const r = C.analizza(d);
  t('Extrasistoli ventricolari → «Ritmo sinusale con complessi prematuri ventricolari occasionali»', /^Ritmo sinusale con complessi prematuri ventricolari occasionali/.test(r.sintesi.conclusione[0]));
}
// 9) autoread: morfologia BBDx con R dominante in V1 (R′ non separabile) e EAS dalla lettura automatica
{
  const Lr = (R, S, o) => Object.assign({ R, S, Q: 0, st: 0, st60: 0, T: 1, qrs: 160, n: 5 }, o || {});
  const A = { ok: true, source: 'foto', quality: { score: 85 }, leads: { V1: Lr(9, 0.5, { rW: 60 }), V2: Lr(7, 7), I: Lr(6, 2, { sW: 45 }), aVL: Lr(12, 0.5, { sW: 42 }), V5: Lr(5, 7, { sW: 45 }), V6: Lr(4.5, 7.8, { sW: 60 }), II: Lr(5, 7.5), III: Lr(4.9, 7.9), aVF: Lr(5.4, 8.5), aVR: Lr(5.8, 0.4), V3: Lr(5, 4), V4: Lr(5, 4) },
    glob: { qrs: 160, qt: 460, asse: -60 }, rhythm: { hr: 77, rr: [780, 775, 790, 770], rrMean: 780, rrVar: 20, pPresenti: true, pr: 183, prSpread: 20, lead: 'II + V2', pvc: 2, esv: 0, ectopic: 2 }, machine: {} };
  const d = base(); const set = (p, v) => { const ks = p.split('.'); let o = d; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; o[ks[ks.length - 1]] = v; };
  AU.apply(A, d, set, { all: true }); d.fotoDaVerificare = true;
  t('autoread: R dominante in V1 + S larghe laterali → morfologia BBDx proposta', d.morfologia.rsrV1 === true && d.morfologia.sLarga === true);
  t('autoread: R dominante in aVL + rS in II/III/aVF → qR aVL (EAS) proposto', d.morfologia.qrAVL === true);
  t('autoread: extrasistoli ventricolari → ritmo.ev', d.ritmo.ev === true);
  const r = C.analizza(d);
  t('… referto: blocco bifascicolare (BBDx + EAS) con extrasistoli', ids(r).includes('bifasc') && /extrasistol|prematuri/.test(r.sintesi.conclusione[0]));
}
// 10) SICUREZZA (falsi negativi): STEMI inferiore evidente e STE dalla foto con R variabili restano riconosciuti
{
  const d = base(); d.ritmo = { ondeP: 'sinusali', fc: '95' }; d.intervalli = { qrs: '100', qt: '370' };
  const L = normali(); L.II.st = '2'; L.II.st60 = '2.5'; L.III.st = '3'; L.III.st60 = '3.5'; L.aVF.st = '2.5'; L.aVF.st60 = '3'; L.aVL.st = '-1.5'; L.aVL.st60 = '-1.5'; L.I.st = '-0.5'; d.leads = L;
  const r = C.analizza(d);
  t('STEMI inferiore (STE II, III, aVF 2–3 mm, STD aVL) → STEMI', ids(r).includes('stemi') && r.reperti.some(f => f.tag === 'omi'));
  const Lr = (R, S, o) => Object.assign({ R, S, Q: 0, st: 0, st60: 0, T: 1, qrs: 90, n: 5 }, o || {});
  const mk = (st, st60) => ({ ok: true, source: 'foto', quality: { score: 85 }, leads: { I: Lr(5, 1), II: Lr(9, 1, { st, st60, rVar: true, rLim: true }), III: Lr(5, 1, { st, st60, rVar: true }), aVF: Lr(7, 1, { st, st60 }), aVR: Lr(0, 6), aVL: Lr(3, 2), V1: Lr(1, 8), V2: Lr(4, 10), V3: Lr(8, 6), V4: Lr(12, 3), V5: Lr(12, 1), V6: Lr(10, 0) }, glob: { qrs: 90 }, rhythm: null, machine: {} });
  const run = A => { const dd = base(); const set = (p, v) => { const ks = p.split('.'); let o = dd; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; o[ks[ks.length - 1]] = v; }; return AU.apply(A, dd, set, { all: true }); };
  t('autoread: STE 2 mm con J+60 2,5 mm e R variabili → ST applicato (nessun falso negativo)', run(mk(2, 2.5)).stEsclusi.indexOf('II') < 0);
  t('autoread: J 1,5 mm che scende a 0,5 mm a J+60 con R variabili → ST non applicato (J sulla fine della R)', run(mk(1.5, 0.5)).stEsclusi.indexOf('II') >= 0);
}
// 11) STE inferiore < 1 mm con aVL −0,5 dalla FOTO → non escludibile (non ALTO); con valori a mano → OMI inferiore
{
  const d = base(); d.ritmo = { ondeP: 'sinusali', fc: '61' }; d.intervalli = { qrs: '100', qt: '390' };
  const L = normali(); L.II.st = '0.8'; L.III.st = '0.6'; L.aVF.st = '0.8'; L.aVL.st = '-0.5'; L.aVL.st60 = '-0.5'; d.leads = L;
  d.fotoDaVerificare = true;
  const r = C.analizza(d);
  t('STE inferiore 0,6–0,8 + aVL −0,5 dalla foto → «OMI inferiore non escludibile» (non OMI)', ids(r).includes('inf-avl-lim') && !r.reperti.some(f => f.tag === 'omi'));
  d.fotoDaVerificare = false;
  t('… stessi valori inseriti a mano → OMI inferiore sospetta (regola invariata)', ids(C.analizza(d)).includes('inf-avl'));
}
// 12) EAS: la q di I/aVL letta dalla foto non è un IM laterale
{
  const d = base(); d.fotoDaVerificare = true; d.ritmo = { ondeP: 'sinusali', fc: '75' }; d.intervalli = { qrs: '100', qt: '400' }; d.asse = { gradi: '-60' }; d.morfologia = { qrAVL: true };
  const L = normali(); L.I = Object.assign(L.I, { q: '1.2', qd: '32', r: '6' }); L.aVL = Object.assign(L.aVL, { q: '3', qd: '34', r: '9', s: '0.5' }); L.II = lead(4, 8, 0); L.III = lead(3, 9, 0); L.aVF = lead(3, 8, 0); d.leads = L;
  const r = C.analizza(d);
  t('EAS (asse −60°, qR aVL): q di I/aVL dalla foto non dà «IM laterale»', ids(r).includes('eas') && !r.reperti.some(f => /laterale alta/.test(f.titolo) && /^q-pat/.test(f.id)));
}
// 13) 1.6.3: PR e durata della P dalla foto (Daily ECG del 07/12: P riconosciute, PR «—» con qualità 60–69, P mai proposta)
{
  const Lr = (R, S) => ({ R, S, Q: 0, st: 0, st60: 0, T: 2, qrs: 100, n: 4 });
  const leads = { I: Lr(5, 1), II: Lr(9, 1), III: Lr(4, 2), aVR: Lr(0, 6), aVL: Lr(3, 2), aVF: Lr(6, 1), V1: Lr(1, 8), V2: Lr(4, 10), V3: Lr(8, 6), V4: Lr(12, 3), V5: Lr(12, 1), V6: Lr(9, 0.5) };
  const mk = (q, pr, pDur, spread) => ({ ok: true, source: 'foto', quality: { score: q }, leads, glob: { qrs: 100, qt: 390, pr, p: pDur, asse: 50 },
    rhythm: { hr: 65, rr: [920, 918, 915, 921], rrMean: 918, rrVar: 6, pPresenti: true, pr, prSpread: spread, pDur, nP: 4, lead: 'II' }, machine: {} });
  const run = A => { const dd = base(); const set = (p, v) => { const ks = p.split('.'); let o = dd; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; o[ks[ks.length - 1]] = v; }; AU.apply(A, dd, set, { all: true }); return dd; };
  let dd = run(mk(60, 168, 126, 28));
  t('1.6.3 foto qualità 60, PR 168 coerente → PR proposto', dd.intervalli.pr === '168');
  t('… durata P 126 ms dalla foto → NON usata per i criteri, mostrata «≈»', dd.intervalli.p == null && dd.autoMisFoto && dd.autoMisFoto.p === 126);
  dd.fotoDaVerificare = true; t('… nessun «blocco interatriale» / anomalia atriale sinistra', !C.analizza(dd).reperti.some(f => /bia-|lae|atriale sinistra/i.test(f.id + ' ' + f.titolo)));
  dd = run(mk(60, 240, 100, 28));
  t('foto qualità 60, PR 240 → PR NON proposto (niente BAV I con qualità < 70), mostrato «≈»', dd.intervalli.pr == null && dd.autoMisFoto && dd.autoMisFoto.pr === 240);
  t('… durata P 100 ms → proposta', dd.intervalli.p === '100');
  dd = run(mk(75, 240, 100, 28));
  t('foto qualità 75, PR 240 → PR proposto (regola invariata)', dd.intervalli.pr === '240');
  dd = run(mk(45, 168, 100, 28));
  t('foto qualità 45 → né PR né P proposti', dd.intervalli.pr == null && dd.intervalli.p == null);
}
// 14) 1.6.3: derivazioni con la lesione esportate per i pannelli della schermata iniziale
{
  const d = base(); d.ritmo = { ondeP: 'sinusali', fc: '95' }; d.intervalli = { qrs: '100', qt: '370' };
  const L = normali(); L.II.st = '2'; L.III.st = '3'; L.aVF.st = '2.5'; L.aVL.st = '-1.5'; L.aVL.st60 = '-1.5'; d.leads = L;
  const r = C.analizza(d);
  t('ctx.lesione: STE II, III, aVF e STD aVL; ctx.stv/st60v presenti', ['II', 'III', 'aVF'].every(l => r.ctx.lesione.ste.includes(l)) && r.ctx.lesione.std.includes('aVL') && r.ctx.stv.III === 3 && r.ctx.st60v.aVL === -1.5);
}
// 15) 1.6.4: modulo BBS / ritmo stimolato – occlusione acuta (Sgarbossa-Smith) e cicatrice (Cabrera, Chapman)
{
  // BBS con ST discordante proporzionato (Smith-Sgarbossa negativo)
  const bbs = () => ({ I: lead(10, 0, -1, -1, -3), II: lead(8, 2, -0.5, -0.5, -2), III: lead(2, 6, 0.5, 0.5, 1), aVR: lead(0, 8, 0.5, 0.5, 2), aVL: lead(8, 1, -0.8, -0.8, -2), aVF: lead(5, 4, 0, 0, 1),
    V1: lead(0.5, 18, 2, 2.5, 4), V2: lead(1, 24, 3, 3.5, 5), V3: lead(2, 20, 2.5, 3, 4), V4: lead(6, 12, 1, 1.5, 2), V5: lead(14, 2, -1.2, -1.2, -3), V6: lead(15, 0, -1.5, -1.5, -3) });
  const mk = () => { const d = base(); d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '72' }; d.intervalli = { pr: '170', qrs: '156', qt: '460' }; d.asse = { gradi: '-20' }; d.morfologia = { qsV1: true, rLargaLat: true }; d.leads = bbs(); return d; };
  let d = mk(); let r = C.analizza(d);
  const mod = r.reperti.find(f => f.id === 'modulo-bb');
  t('1.6.4 BBS senza segni → riepilogo «modulo-bb» con i due binari, nessuna cicatrice, Sgarbossa negativo', ids(r).includes('bbsx') && mod && /Occlusione acuta/.test(mod.dettagli[0]) && /negativi/.test(mod.dettagli[0]) && /Cabrera/.test(mod.dettagli[1]) && !ids(r).includes('cabrera') && !ids(r).includes('smith-sgarbossa'));
  t('… il riepilogo è informativo (non in conclusione)', mod.livello === 'info' && !r.sintesi.conclusione.some(c => /binari|valutate separatamente/.test(c)));
  d = mk(); d.pattern.cabrera = true; r = C.analizza(d);
  const cab = r.reperti.find(f => f.id === 'cabrera');
  t('BBS + Cabrera → «Segno di Cabrera: cicatrice probabile», livello moderato, in conclusione', cab && cab.livello === 'moderato' && r.sintesi.conclusione.some(c => /Cabrera/.test(c)));
  t('… NON è un OMI: nessun tag omi, scheda infarto invariata, sens. 27% nel BBS', !cab.tag && r.sintesi.omi !== 'positivo' && cab.dettagli.some(x => /27%/.test(x)) && cab.dettagli.some(x => /NON è un segno di occlusione/.test(x)));
  d = mk(); d.pattern.cabrera = true; d.leads.V5 = lead(14, 2, 1.5, 1.5, 3); r = C.analizza(d);
  t('BBS + Cabrera + STE concordante in V5 → Smith-Sgarbossa positivo e Cabrera che lo richiama', ids(r).includes('smith-sgarbossa') && r.reperti.find(f => f.id === 'cabrera').dettagli.some(x => /POSITIVO/.test(x)) && r.sintesi.omi === 'positivo');
  // ritmo stimolato dal VD
  d = mk(); d.morfologia = {}; d.ritmo = { pacing: 'ventricolare', fc: '70' }; d.pattern = { cabrera: true, chapman: true }; r = C.analizza(d);
  const cc = r.reperti.find(f => f.id === 'cabrera-chapman');
  t('Stimolazione VD + Cabrera + Chapman → «Cicatrice probabile» con sens. 77,7% / spec. 82,2%', cc && cc.livello === 'moderato' && cc.dettagli.some(x => /77,7%/.test(x) && /82,2%/.test(x)) && /stimolato/.test(cc.titolo));
  d.pattern = { cabrera: true }; r = C.analizza(d);
  t('Stimolazione VD + solo Cabrera → spec. 97%, OR 9,9 (Tzeis 2014)', r.reperti.find(f => f.id === 'cabrera').dettagli.some(x => /97%/.test(x) && /9,9/.test(x)));
  d.pattern = { chapman: true }; r = C.analizza(d);
  t('Solo Chapman → informativo, «poco specifico da solo»', r.reperti.find(f => f.id === 'chapman').livello === 'info');
  d.ritmo.pacing = 'biventricolare'; d.pattern = { cabrera: true }; r = C.analizza(d);
  t('Stimolazione biventricolare → Cabrera non validato, nessuna cicatrice dichiarata', ids(r).includes('cabrera-biv') && !ids(r).includes('cabrera'));
  // QRS stretto
  d = base(); d.ritmo = { ondeP: 'sinusali', fc: '70' }; d.intervalli = { qrs: '90', qt: '400' }; d.leads = normali(); d.pattern = { cabrera: true }; r = C.analizza(d);
  t('QRS stretto + Cabrera spuntato → «non applicabile», nessuna cicatrice', ids(r).includes('cabrera-na') && !ids(r).includes('cabrera') && !ids(r).includes('modulo-bb'));
  // post-cardiochirurgia, frammentazione nuova
  d = mk(); d.contesto = { postCCH: true }; d.pattern = { qrsNuovoBB: true, cabrera: true }; r = C.analizza(d);
  const nu = r.reperti.find(f => f.id === 'qrs-nuovo-bb');
  t('Post-CCH + frammentazione NUOVA con BBS → livello alto, IM correlato a procedura (V UDMI), sens. 67%', nu && nu.livello === 'alto' && nu.dettagli.some(x => /V UDMI/.test(x)) && nu.dettagli.some(x => /67%/.test(x)) && !nu.tag);
  t('… e la nota post-CCH nel segno di Cabrera', r.reperti.find(f => f.id === 'cabrera').dettagli.some(x => /preoperatorio/.test(x)));
}
console.log(ok + '/' + tot);
process.exit(ok === tot ? 0 : 1);
