/* Test delle regole 1.6.2–1.7.0 (criteria.js + autoread.js) – casi SINTETICI, nessun dato di paziente.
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

// 16) 1.7.0 – RICHIESTA A: Smith-modified Sgarbossa con valori per derivazione, S «≥» dalla foto e ritmo stimolato
{
  const bbs = () => ({ I: lead(10, 0, -1, -1, -3), II: lead(8, 2, -0.5, -0.5, -2), III: lead(2, 6, 0.5, 0.5, 1), aVR: lead(0, 8, 0.5, 0.5, 2), aVL: lead(8, 1, -0.8, -0.8, -2), aVF: lead(5, 4, 0, 0, 1),
    V1: lead(0.5, 18, 2, 2.5, 4), V2: lead(1, 24, 3, 3.5, 5), V3: lead(2, 20, 2.5, 3, 4), V4: lead(6, 12, 1, 1.5, 2), V5: lead(14, 2, -1.2, -1.2, -3), V6: lead(15, 0, -1.5, -1.5, -3) });
  const mk = () => { const d = base(); d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '72' }; d.intervalli = { pr: '170', qrs: '156', qt: '460' }; d.asse = { gradi: '-20' }; d.morfologia = { qsV1: true, rLargaLat: true }; d.leads = bbs(); return d; };
  let d = mk(); let r = C.analizza(d);
  const sg = r.ctx.sgarb;
  t('Smith-Sgarbossa: tabella per derivazione (ST, R/S, rapporto ST/S, esito) in ctx e nel reperto', sg && sg.righe.length === 12 && sg.righe.find(x => x.l === 'V2').ratio > 0.12 && sg.righe.find(x => x.l === 'V2').ratio < 0.13 && r.reperti.find(f => f.id === 'sgarbossa-neg').tabella.length === 12);
  // S di V2 letta dalla FOTO come valore minimo: ST 6 / S ≥ 14 → rapporto ≤ 0,43 non decidibile
  d = mk(); d.fotoDaVerificare = true; d.leads.V2 = lead(1, 14, 6, 6.5, 6); d.lowConf = { 'leads.V2.s': 'traccia sovrapposta: valore minimo' }; r = C.analizza(d);
  t('S «≥» dalla foto con rapporto non decidibile → «OMI non escludibile – misura ST e S» (omiSosp), mai STEMI-equivalente', ids(r).includes('smith-sgarbossa-inc') && r.reperti.find(f => f.id === 'smith-sgarbossa-inc').tag === 'omiSosp' && !ids(r).includes('smith-sgarbossa'));
  d.leads.V2.sEst = '40'; r = C.analizza(d);
  t('… con S ricostruita dalle branche ≈ 40 mm (rapporto ≈ 0,15) → probabilmente proporzionato, nessun omiSosp', !ids(r).includes('smith-sgarbossa-inc') && !ids(r).includes('smith-sgarbossa') && /probabilmente proporzionato/.test(r.ctx.sgarb.righe.find(x => x.l === 'V2').esito));
  d.leads.V2.sEst = '22'; r = C.analizza(d);
  t('… con S ricostruita ≈ 22 mm (rapporto ≈ 0,27) → «OMI non escludibile» (stima: mai positivo pieno)', ids(r).includes('smith-sgarbossa-inc'));
  d = mk(); d.fotoDaVerificare = true; d.leads.V2 = lead(1, 30, 3, 3.5, 5); d.lowConf = { 'leads.V2.s': 'x' }; r = C.analizza(d);
  t('… S ≥ 30 mm con ST 3 mm (rapporto ≤ 0,10) → negativo certo anche da valore minimo', !ids(r).includes('smith-sgarbossa-inc') && !ids(r).includes('smith-sgarbossa'));
  d = mk(); d.manual = { 'leads.V2.s': true }; d.fotoDaVerificare = true; d.leads.V2 = lead(1, 14, 6, 6.5, 6); d.lowConf = { 'leads.V2.s': 'x' }; r = C.analizza(d);
  t('… S corretta a mano (14 mm, ST 6 → 0,43) → Smith-Sgarbossa POSITIVO', ids(r).includes('smith-sgarbossa'));
  d = mk(); d.morfologia = {}; d.ritmo.pacing = 'ventricolare'; d.leads.V5 = lead(14, 2, 1.5, 1.8, 2); r = C.analizza(d);
  t('Ritmo stimolato dal VD + STE concordante V5 → Smith-Sgarbossa positivo con i dati PERFECT (Dodd 2021)', ids(r).includes('smith-sgarbossa') && r.reperti.find(f => f.id === 'smith-sgarbossa').dettagli.some(x => /PERFECT/.test(x)));
  d = mk(); d.leads.III = lead(1, 5, 1.2, 1.2, 1); r = C.analizza(d);
  t('Barcellona: STD/STE discordante ≥ 1 mm in derivazione con max(R|S) ≤ 6 mm → positivo con la validazione esterna (Lindow 2024)', ids(r).includes('barcelona') && r.reperti.find(f => f.id === 'barcelona').dettagli.some(x => /Lindow/.test(x)));
}
// 17) 1.7.0 – RICHIESTA B: proposte automatiche di Cabrera/Chapman (autoread) – solo BBS/stimolato, risoluzione, Strauss
{
  const L0 = () => { const o = {}; C.LEADS.forEach(k => { o[k] = { R: 8, S: 4, st: 0.5, st60: 0.5, T: 1, qrs: 156, n: 6, notch: { s: { n: 0, of: 6 }, r: { n: 0, of: 6 } } }; }); ['V1', 'V2', 'V3'].forEach(k => { o[k].R = 0.5; o[k].S = 18; o[k].st = 2; }); ['I', 'aVL', 'V5', 'V6'].forEach(k => { o[k].R = 12; o[k].S = 0; o[k].rpt = 70; o[k].rW = 80; }); return o; };
  const run = (mod, extra) => { const A = Object.assign({ ok: true, source: 'foto', quality: { score: 90 }, leads: L0(), glob: { qrs: 156, pr: 170 }, rhythm: { hr: 72, rr: [830, 830, 830, 830], rrMean: 830, rrVar: 0, pPresenti: true, pr: 170, prSpread: 10, lead: 'II' }, machine: {}, prDep: {}, pxOrig: 8 }, extra || {}); mod && mod(A.leads); const d = base(); const setp = (p, v) => { const ks = p.split('.'); let o = d; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; o[ks[ks.length - 1]] = v; }; const out = AU.apply(A, d, setp, { all: true }); d.lowConf = out.lowConf; return d; };
  let d = run(L => { ['V3', 'V4'].forEach(k => { L[k].notch.s = { n: 5, of: 6, dur: 42, lvl: 0.5 }; }); });
  t('BBS + incisura di 42 ms sulla risalita della S in V3–V4 (5/6 battiti) → Cabrera proposto (lowConf con motivazione)', d.pattern.cabrera === true && /V3 42 ms \(5\/6/.test(d.lowConf['pattern.cabrera']));
  d = run(L => { ['V3'].forEach(k => { L[k].notch.s = { n: 5, of: 6, dur: 28, lvl: 0.5 }; }); });
  t('… incisura di 28 ms (≈ 30 ms reali) → nessuna proposta', !d.pattern.cabrera);
  d = run(L => { ['V3'].forEach(k => { L[k].notch.s = { n: 1, of: 6, dur: 50, lvl: 0.5 }; }); });
  t('… incisura in 1 solo battito su 6 → nessuna proposta', !d.pattern.cabrera);
  d = run(L => { ['I', 'V6'].forEach(k => { L[k].notch.r = { n: 6, of: 6, dur: 40, lvl: 0.95 }; }); });
  t('BBS con notch medio-QRS vicino al picco (criterio di Strauss, livello 95%) → NON è un Chapman', !d.pattern.chapman);
  d = run(L => { ['I', 'V6'].forEach(k => { L[k].notch.r = { n: 6, of: 6, dur: 44, lvl: 0.4 }; }); });
  t('Incisura sulla salita della R al 40% in I e V6 → Chapman proposto', d.pattern.chapman === true && d.autoChapman.length === 2);
  d = run(L => { ['V3', 'V4'].forEach(k => { L[k].notch.s = { n: 5, of: 6, dur: 42, lvl: 0.5 }; }); }, { pxOrig: 4.2 });
  t('… foto a 4,2 px/mm → nessuna proposta e motivazione (risoluzione < 6 px/mm)', !d.pattern.cabrera && /4,2 px\/mm/.test(d.autoNotchNV || ''));
  d = run(L => { C.LEADS.forEach(k => { L[k].qrs = 90; }); ['V3', 'V4'].forEach(k => { L[k].notch.s = { n: 5, of: 6, dur: 42, lvl: 0.5 }; }); }, { glob: { qrs: 90, pr: 170 } });
  t('QRS stretto con incisura → mai Cabrera', !d.pattern.cabrera);
  d = run(L => { ['V1', 'V2'].forEach(k => { L[k].R = 6; L[k].S = 2; L[k].Rp = 4; }); L.I.sW = 60; L.I.S = 3; ['V3', 'V4'].forEach(k => { L[k].notch.s = { n: 5, of: 6, dur: 42, lvl: 0.5 }; }); });
  t('BBDx (rsR′ in V1, S larga in I) con incisura → mai Cabrera', !d.pattern.cabrera);
  d = run(L => { ['I', 'II', 'V2'].forEach(k => { L[k].nSpike = 6; }); }, { rhythm: { hr: 70, rr: [857, 857, 857, 857], rrMean: 857, rrVar: 0, pPresenti: false, lead: 'II', paced: ['I', 'II', 'V2'] } });
  t('Spike in ≥ 2 derivazioni con QRS largo → «possibile ritmo stimolato» proposto (ritmo.pacing = ventricolare)', d.ritmo.pacing === 'ventricolare' && /possibile ritmo stimolato/.test(d.lowConf['ritmo.pacing']));
}
// 18) 1.7.0 – RICHIESTA C: diagnosi differenziale STEMI/OMI – ripolarizzazione precoce – pericardite
{
  const mk = (ld, pat) => { const d = base(); d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '80', rr: '750' }; d.intervalli = { pr: '160', qrs: '90', qt: '380' }; d.asse = { gradi: '60' }; d.leads = Object.assign(normali(), ld); d.pattern = pat || {}; return d; };
  const peri = { I: lead(6, 1, 1.2, 1.3, 3), II: lead(9, 1, 1.8, 1.9, 3), III: lead(4, 2, 0.6, 0.6, 1), aVR: lead(0, 7, -1.5, -1.5, -2), aVL: lead(3, 2, 0.3, 0.3, 1), aVF: lead(6, 1, 1.2, 1.2, 2),
    V2: lead(7, 20, 1.5, 1.8, 4), V3: lead(10, 10, 1.6, 1.7, 4), V4: lead(22, 3, 2, 2.1, 4), V5: lead(14, 1, 1.8, 1.9, 3), V6: lead(11, 0, 1.5, 1.5, 2.5) };
  let d = mk(peri, { prDep: true, prAVR: true }); d.autoSTShape = { concavo: ['I', 'II', 'aVF', 'V2', 'V3', 'V4', 'V5', 'V6'] };
  let r = C.analizza(d); let dd = r.reperti.find(f => f.id === 'ddx-ste');
  // 1.7.3 (caso 25, regola approvata da Cimox il 15/12): STE sopra la soglia di voltaggio SENZA segni di occlusione e con
  // segni di pericardite/variante → scheda Infarto «Non conclusivo» (tag omiSosp), nessuna arteria, OMI non escluso
  t('Pericardite (STE diffuso concavo, PR sottoslivellato e PR in aVR, nessuna reciprocità) → DD «pericardite o ripolarizzazione precoce più probabile» con tabella a 3 ipotesi', dd && /^Pericardite o ripolarizzazione precoce più probabile/.test(dd.conclusioneDD) && dd.tabella.length === 3 && dd.tabCols[0] === 'Ipotesi');
  t('… lo STEMI per soli criteri di voltaggio diventa «non conclusivo» (omiSosp), senza arteria colpita, OMI non escluso', r.reperti.some(f => f.id === 'stemi' && f.tag === 'omiSosp' && /senza segni di occlusione/.test(f.titolo)) && !r.reperti.some(f => f.tag === 'omi') && !r.sintesi.arteria && /OMI non escluso/.test(dd.conclusioneDD));
  d = mk(Object.assign({}, peri, { III: lead(4, 2, 2.2, 2.2, 3), II: lead(9, 1, 1.8, 1.9, 3), aVL: lead(3, 2, -1, -1, -1), I: lead(6, 1, -0.4, -0.4, 1) }), { prDep: true });
  r = C.analizza(d); dd = r.reperti.find(f => f.id === 'ddx-ste');
  t('STE inferiore con STD in aVL e STE III > II + PR sottoslivellato → l\'OMI PREVALE (Bischof 2016, Witting 2020)', dd && /^STEMI\/OMI più probabile/.test(dd.conclusioneDD) && dd.tabella[0].esito === 'PREVALE' && dd.tabella[0].valore.includes('STD in aVL'));
  const per = r.reperti.find(f => f.id === 'pericardite' || f.id === 'peric-vs-omi');
  t('… e il reperto di pericardite non è mai «Pattern di pericardite acuta» quando c\'è un OMI', !per || per.titolo !== 'Pattern ECG di pericardite acuta');
  d = mk({ II: lead(12, 0, 1.0, 1.2, 4), aVF: lead(9, 0, 1.0, 1.2, 3), V2: lead(6, 18, 1.8, 2.2, 7), V3: lead(12, 10, 1.8, 2.0, 7), V4: lead(22, 0, 1.2, 1.5, 6), V5: lead(16, 0, 1.0, 1.2, 5), V6: lead(13, 0, 0.8, 1.0, 4) }, { ripolPrecoce: true });
  d.intervalli.qt = '400'; d.ritmo.fc = '60'; d.ritmo.rr = '1000';
  r = C.analizza(d); dd = r.reperti.find(f => f.id === 'ddx-ste');
  t('Ripolarizzazione precoce (onda J inferolaterale, formula IVA negativa, nessuna reciprocità) → DD «ripolarizzazione precoce»', dd && /^Ripolarizzazione precoce/.test(dd.conclusioneDD) && r.reperti.some(f => f.id === 'formula-iva-neg'));
  d = mk({ V2: lead(4, 6, 3, 3.5, 6), V3: lead(4, 4, 3.5, 4, 7), V4: lead(6, 2, 3, 3.5, 6), II: lead(9, 1, -1, -1, -0.5), III: lead(3, 3, -1.2, -1.2, -1), aVF: lead(6, 2, -1, -1, -1) }, { ripolPrecoce: true, prDep: true });
  r = C.analizza(d); dd = r.reperti.find(f => f.id === 'ddx-ste');
  t('STEMI anteriore con reciprocità inferiore: anche con RP e PR indicati → OMI prevale', dd && /^STEMI\/OMI più probabile/.test(dd.conclusioneDD));
  t('… il reperto «ripolarizzazione precoce» dichiara che non spiega lo STE', r.reperti.find(f => f.id === 'rp').dettagli[0].includes('NON spiega'));
  d = mk({ V2: lead(4, 6, 3, 3.5, 6), V3: lead(4, 4, 3.5, 4, 7), V4: lead(6, 2, 3, 3.5, 6) }); d.contesto = { postCCH: true };
  r = C.analizza(d); dd = r.reperti.find(f => f.id === 'ddx-ste');
  t('Post-cardiochirurgia: la DD ricorda la pericardite post-pericardiotomica e l\'occlusione di graft', dd && /post-pericardiotomica/.test(dd.conclusioneDD) && /graft/.test(dd.conclusioneDD));
  d = mk({}); r = C.analizza(d);
  t('ECG normale → nessuna DD dello STE, nessuna pericardite o ripolarizzazione', !ids(r).some(x => /ddx-ste|pericard|^rp$/.test(x)));
  t('La DD non entra nella conclusione (riepilogo, non diagnosi)', !r.sintesi.conclusione.some(c => /Diagnosi differenziale del sopraslivellamento/.test(c)));
  // formula a 4 variabili sopra e sotto il cut-off (Driver 2017: ≥ 18,2)
  d = mk({ V2: lead(3, 7, 2, 2.6, 5), V3: lead(5, 5, 2.4, 3, 6), V4: lead(6, 3, 1.5, 1.8, 5) }); d.intervalli.qt = '420'; d.ritmo.fc = '75'; d.ritmo.rr = '800';
  r = C.analizza(d);
  t('Formula a 4 variabili sopra il cut-off (QRS V2 piccolo, R V4 bassa) → OMI della IVA', ids(r).includes('formula-iva'));
  d = mk({ V2: lead(8, 22, 2, 2.2, 7), V3: lead(12, 10, 2, 2, 7), V4: lead(24, 3, 1.5, 1.5, 6) }); d.intervalli.qt = '380'; d.ritmo.fc = '60'; d.ritmo.rr = '1000';
  r = C.analizza(d);
  t('… sotto il cut-off (voltaggi alti) → favorisce variante normale', ids(r).includes('formula-iva-neg') && !ids(r).includes('formula-iva'));
}
// 19) 1.7.0 – autoread: PR sottoslivellato solo come elemento della DD di uno STE, con P riconosciute
{
  const mkA = (pd, st) => { const L = {}; C.LEADS.forEach(k => { L[k] = { R: 8, S: 2, st: st, st60: st, T: 2, qrs: 90, n: 6 }; }); L.aVR = { R: 0, S: 7, st: -st, st60: -st, T: -2, qrs: 90, n: 6 }; return { ok: true, source: 'foto', quality: { score: 90 }, leads: L, glob: { qrs: 90, pr: 160 }, rhythm: { hr: 80, rr: [750, 750, 750, 750], rrMean: 750, rrVar: 0, pPresenti: true, pr: 160, prSpread: 10, lead: 'II' }, machine: {}, prDep: pd }; };
  const run = A => { const d = base(); const setp = (p, v) => { const ks = p.split('.'); let o = d; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; o[ks[ks.length - 1]] = v; }; AU.apply(A, d, setp, { all: true }); return d; };
  const pd = { II: -0.8, aVF: -0.7, V4: -0.9, V5: -0.8, aVR: 0.7 };
  let d = run(mkA(pd, 1.5));
  t('PR sottoslivellato in II, aVF, V4, V5 con STE diffuso → proposti PR sottoslivellato e PR in aVR', d.pattern.prDep === true && d.pattern.prAVR === true);
  d = run(mkA(pd, 0.2));
  t('… stessi valori senza STE (ECG senza sopraslivellamento) → nessuna proposta (rumore di misura)', !d.pattern.prDep);
  const A2 = mkA(pd, 1.5); A2.rhythm.pPresenti = false; d = run(A2);
  t('… senza onde P riconosciute → nessuna proposta', !d.pattern.prDep);
}
// 1.7.2 – BBS secondo AHA 2009 (caso 24): incompleto solo con QRS stampato/manuale; testo dei criteri di Strauss
{
  const mk = (qrs, sesso) => { const d = base(); d.paziente.sesso = sesso; d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '83' }; d.intervalli = { pr: '180', qrs: String(qrs), qt: '400' }; d.asse = { gradi: '-10' }; d.morfologia = { qsV1: true, rLargaLat: true }; d.leads = normali(); return d; };
  const fnd = (r, id) => r.reperti.find(f => f.id === id);
  let r = C.analizza(mk(116, 'M'));
  t('1.7.2 QS/rS + R larghe, QRS 116 (stampato) → BBS incompleto', ids(r).includes('bbsx-inc') && !ids(r).includes('ivcd'));
  const d2 = mk(116, 'M'); d2.fotoDaVerificare = true; d2.lowConf = { 'intervalli.qrs': 'foto' }; d2.autoMorph = { ilbbb: true, prove: ['QS/rS in V1, V2', 'picco della R ≥ 60 ms senza q in V5, V6', 'QRS 110–119 ms'] };
  r = C.analizza(d2); const nt = fnd(r, 'qrs-limite-foto');
  t('… QRS 116 letto dalla foto → nessun BBS incompleto, nota «con QRS stampato 110–119 ms = BBS incompleto»', !ids(r).includes('bbsx-inc') && !!nt && nt.dettagli.some(x => /incompleto/.test(x)));
  const d3 = mk(136, ''); d3.autoMorph = { lbbb: true, transizione: ['V5', 'V6'], prove: ['QS/rS in V1, V2', 'R larghe a picco tardivo (≥ 55 ms) senza q in I, aVL'] };
  r = C.analizza(d3); let fb = fnd(r, 'bbsx');
  t('… QRS 136, sesso non indicato → BBS completo (AHA), Strauss «solo in una donna», transizione spostata', !!fb && fb.dettagli.some(x => /solo in una donna/.test(x)) && fb.dettagli.some(x => /transizione spostata/.test(x)) && !ids(r).includes('ivcd'));
  r = C.analizza(mk(136, 'M')); fb = fnd(r, 'bbsx');
  t('… uomo → Strauss non soddisfatti (QRS < 140 ms)', !!fb && fb.dettagli.some(x => /non soddisfatti \(QRS < 140/.test(x)));
  r = C.analizza(mk(150, 'M')); fb = fnd(r, 'bbsx');
  t('… QRS 150 senza notch indicato → Strauss «verifica il notch», mai «non soddisfatti»', !!fb && fb.dettagli.some(x => /verifica il notch/.test(x)) && !fb.dettagli.some(x => /non soddisfatti/.test(x)));
}
// 1.7.3 – STE sopra la soglia di STEMI senza segni di occlusione (caso 25: donna 70 a, ripolarizzazione precoce)
{
  const mk = (ld, pat, shape, extra) => { const d = base(); d.paziente.sesso = 'F'; d.paziente.eta = '70'; d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '49', rr: '1202' }; d.intervalli = { pr: '160', qrs: '83', qt: '429' }; d.asse = { gradi: '16' }; d.leads = Object.assign(normali(), ld); d.pattern = pat || {}; d.autoSTShape = { concavo: shape || ['I', 'II', 'V2', 'V3', 'V5'] }; return Object.assign(d, extra || {}); };
  const c25 = { I: lead(8, 0, 1.1, 0.8, 3.3), II: lead(9, 0, 1.3, 0.9, 3.9), III: lead(1, 3, 0, 0, 0.5), aVR: lead(0, 7, -1.3, -0.7, -3), aVL: lead(6, 0, 0.4, 0.3, 1.8), aVF: lead(3, 1, 0.7, 0.5, 2.4),
    V1: lead(1, 7, -0.3, 0, -1), V2: lead(7.6, 5.5, 2.8, 3, 10), V3: lead(15, 2.3, 3, 2.7, 10), V4: lead(19, 0.5, 2.5, 2.3, 10), V5: lead(16, 0, 1.3, 1, 6.3), V6: lead(14, 0, 1, 0.8, 5) };
  const omiTags = r => r.reperti.filter(f => f.tag === 'omi').map(f => f.id);
  let r = C.analizza(mk(c25)); let dd = r.reperti.find(f => f.id === 'ddx-ste'); let st = r.reperti.find(f => f.id === 'stemi');
  t('1.7.3 caso 25 (STE concavo in I, II, V2–V6, solo aVR sottoslivellato, formula IVA negativa) → STEMI declassato a «non conclusivo», nessuna arteria', st && st.tag === 'omiSosp' && !omiTags(r).length && !r.sintesi.arteria && /^Ripolarizzazione precoce \/ variante normale più probabile/.test(dd.conclusioneDD), JSON.stringify(omiTags(r)));
  t('… azione: ECG precedenti, troponina, ECG seriati, ecocardiogramma (mai «rete STEMI»)', st && /troponina hs seriata/.test(st.azione) && !/rete STEMI/i.test(st.azione) && !r.reperti.some(f => /rete STEMI/i.test(f.azione || '')));
  t('… la formula IVA (QT stampato) è negativa e compare tra gli elementi a favore', r.reperti.some(f => f.id === 'formula-iva-neg') && /formula IVA negativa/.test(dd.conclusioneDD));
  const noForm = Object.assign({}, c25, { V4: { st: '2.5', st60: '2.3', t: '10' } });
  r = C.analizza(mk(noForm)); st = r.reperti.find(f => f.id === 'stemi');
  t('… anche senza formula (R di V4 non letta): STE in I e II con 3 territori e nessuna reciprocità → «non conclusivo»', st && st.tag === 'omiSosp');
  r = C.analizza(mk(Object.assign({}, c25, { aVL: lead(6, 0, -0.8, -0.8, -1) })));
  t('… con STD reciproco in aVL → resta STEMI «alto»', omiTags(r).includes('stemi'));
  r = C.analizza(mk(c25, {}, ['I', 'II'], { autoSTShape: { concavo: ['I', 'II'], convesso: ['V2', 'V3'] } }));
  t('… con ST convesso in V2–V3 → resta STEMI «alto»', omiTags(r).includes('stemi'));
  r = C.analizza(mk(Object.assign({}, noForm, { V2: lead(7.6, 5.5, 5.5, 6, 10) })));
  t('… con STE ≥ 5 mm → resta STEMI «alto»', omiTags(r).includes('stemi'));
  r = C.analizza(mk(c25, { distorsioneTerminale: true }));
  t('… con distorsione terminale del QRS → resta «alto»', r.reperti.some(f => f.tag === 'omi'));
  // IVA «wrap-around»: STE V2–V5 + inferiore, I isoelettrica, nessun segno di pericardite/variante → resta «alto»
  const wrap = { I: lead(6, 1, 0.2, 0.2, 2), II: lead(9, 1, 1.5, 1.6, 4), III: lead(5, 1, 1.4, 1.5, 3), aVF: lead(7, 1, 1.5, 1.5, 3), aVR: lead(0, 7, -0.8, -0.8, -2), aVL: lead(3, 2, -0.3, -0.3, 0.5),
    V2: { r: '3', s: '6', st: '3', st60: '3.5', t: '8' }, V3: { r: '5', s: '4', st: '3.5', st60: '4', t: '9' }, V4: { st: '3', st60: '3', t: '8' }, V5: lead(10, 1, 2, 2, 6) };
  r = C.analizza(mk(wrap, {}, ['II', 'aVF', 'V2', 'V3', 'V5']));
  t('… IVA «wrap-around» (STE V2–V5 + II/III/aVF, I isoelettrica, formula non calcolabile) → resta STEMI «alto»', omiTags(r).includes('stemi'));
  // QT dalla FOTO: la formula negativa vicino al cut-off diventa «al limite» (1.9.4: QT calibrato, margine ± 10 ms)
  const dq = mk(Object.assign({}, c25, { V4: lead(12, 0.5, 2.5, 2.3, 10) }), {}, null, { fotoDaVerificare: true, lowConf: { 'intervalli.qt': 'foto' }, manual: {} });
  dq.intervalli.qt = '412';
  r = C.analizza(dq);
  t('… formula con QT dalla foto e R di V4 12 mm: negativa con QTcB misurato ma ≥ 18,2 con + 10 ms → «al limite», non negativa', r.reperti.some(f => f.id === 'formula-iva-lim') && !r.reperti.some(f => f.id === 'formula-iva-neg'));
  dq.intervalli.qt = '385';
  r = C.analizza(dq);
  t('… 1.9.4: con il QT 27 ms più corto la formula resta negativa anche con + 10 ms → «favorisce variante normale»', r.reperti.some(f => f.id === 'formula-iva-neg'));
}
// 1.7.4 – QRS non catturato dalla foto (T più ampia del QRS): niente falsi «bassi voltaggi» (caso 26)
{
  const mk = (foto, man) => { const d = base(); d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '78', rr: '766' }; d.intervalli = { pr: '172', qrs: '89', qt: '389' }; d.asse = { gradi: '46' };
    d.leads = Object.assign(normali(), { V1: lead(1, 3, 0, 0, -1), V2: lead(2, 1, 0.3, 0.5, 4), V3: lead(3, 1, 0.2, 0.3, 4.5), V4: lead(1, 2, 0, 0, 4), V5: lead(1, 1, 0, 0, 3.5), V6: lead(6, 0, 0, 0, 2.5) });
    if (foto) { d.fotoDaVerificare = true; d.lowConf = {}; d.manual = man || {}; } return d; };
  let r = C.analizza(mk(true));
  t('1.7.4 foto: QRS precordiali < 10 mm ma T più ampia del QRS in V2–V5 → nessun «bassi voltaggi», nota «QRS sottostimato»', !ids(r).includes('bassi-volt') && ids(r).includes('qrs-foto-basso') && r.ctx.qrsSosp.indexOf('V4') >= 0);
  r = C.analizza(mk(false));
  t('… stessi valori inseriti a mano (non dalla foto) → «bassi voltaggi (precordiali)» come prima', ids(r).includes('bassi-volt'));
  const d3 = mk(true); d3.leads = Object.assign(normali(), { I: lead(2, 1, 0, 0, 0.5), II: lead(3, 1, 0, 0, 1), III: lead(1, 2, 0, 0, 0.3), aVR: lead(0, 3, 0, 0, -0.5), aVL: lead(1, 1, 0, 0, 0.2), aVF: lead(2, 1, 0, 0, 0.6) });
  r = C.analizza(d3);
  t('… bassi voltaggi periferici veri (T piccole, caso 17) dalla foto → ancora segnalati', ids(r).includes('bassi-volt'));
}
// 1.7.5 – Daily ECG 27: niente OMI posteriore da STD isolato in V4; alterazioni aspecifiche di ST-T; ECG normale / ai limiti
{
  const mk = () => { const d = base(); d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '95', rr: '628' }; d.intervalli = { pr: '189', qrs: '104', qt: '386' }; d.asse = { gradi: '53' }; d.leads = normali(); return d; };
  let d = mk(); let r = C.analizza(d);
  t('1.7.5 ECG normale (ritmo sinusale, nessun reperto) → ultima riga della conclusione «ECG normale»', r.sintesi.classe === 'normale' && r.sintesi.conclusione[r.sintesi.conclusione.length - 1] === 'ECG normale' && !ids(r).includes('st-t-aspec'));
  d = mk(); d.leads.V4 = lead(9, 10, -0.5, -0.5, 1.5); d.fotoDaVerificare = true; d.lowConf = {}; r = C.analizza(d);
  t('… STD −0,5 mm SOLO in V4 dalla foto → nessun OMI posteriore (né «non escludibile»), solo nota «std-iso»', ids(r).includes('std-iso') && !r.reperti.some(f => f.tag === 'omi' || f.tag === 'omiSosp'));
  d.fotoDaVerificare = false; r = C.analizza(d);
  t('… STD −0,5 mm SOLO in V4 inserito a mano → nessun «STEMI-equivalente: OMI posteriore»', !ids(r).includes('stdmax-v14') && ids(r).includes('std-iso'));
  d = mk(); d.leads.V2 = lead(9, 4, -1.5, -1.5, 3); d.leads.V3 = lead(10, 3, -1.5, -1.5, 3); r = C.analizza(d);
  t('… STD orizzontale −1,5 mm in V2–V3 (R prominente, T positive) → OMI posteriore ancora riconosciuto', ids(r).includes('stdmax-v14'));
  d = mk(); d.fotoDaVerificare = true; d.lowConf = {}; d.leads.V3 = lead(5, 12, -0.5, -0.2, 1); d.leads.V4 = lead(9, 10, -0.5, -0.2, 1.5); r = C.analizza(d);
  t('… dalla foto STD del solo punto J −0,5 in V3–V4 che risale a J+60 (−0,2) → nessun OMI posteriore', !r.reperti.some(f => f.tag === 'omi' || f.tag === 'omiSosp'));
  d = mk(); d.leads.I = lead(4, 0.3, -0.2, -0.3, 0.2); d.leads.aVL = lead(1.2, 1.5, 0, 0, 0); d.leads.V5 = lead(13, 3, 0, 0, 1.2); d.leads.V6 = lead(14.5, 0, 0, 0, 1.3); d.leads.II = lead(5.5, 0, 0, 0, 1); d.leads.aVF = lead(3.5, 0, 0, 0, 1); r = C.analizza(d);
  const stt = r.reperti.find(f => f.id === 'st-t-aspec');
  t('… caso 27 (T piatta in I, T/R ≈ 9% in V5–V6) → «Alterazioni aspecifiche della ripolarizzazione» con I, V5, V6 e «ECG ai limiti della norma»', !!stt && /I\b/.test(stt.breve) && /V5/.test(stt.breve) && /V6/.test(stt.breve) && r.sintesi.classe === 'limiti' && r.sintesi.conclusione.indexOf('ECG ai limiti della norma') >= 0);
  t('… nessun bassi voltaggi (II 5,5 mm), nessun OMI', !ids(r).includes('bassi-volt') && !r.reperti.some(f => f.tag === 'omi' || f.tag === 'omiSosp'));
  t('… asse della T (minimi quadrati sulle periferiche) tra +55° e +100° e angolo QRS-T ≤ 45° riportati nel reperto', r.ctx.stTAspec && r.ctx.stTAspec.tAsse >= 55 && r.ctx.stTAspec.tAsse <= 100 && r.ctx.stTAspec.qrsT <= 45);
  d.intervalli.qrs = '150'; d.morfologia = { qsV1: true }; d.autoMorph = null; r = C.analizza(d);
  t('… stesse T con QRS 150 ms → nessuna «alterazione aspecifica» (ST-T secondarie al QRS largo)', !ids(r).includes('st-t-aspec'));
  d = mk(); d.leads.I = lead(4, 0, 0, 0, 0.3); r = C.analizza(d);
  t('… T piatta in UNA sola derivazione → nessuna alterazione aspecifica (ECG normale)', !ids(r).includes('st-t-aspec') && r.sintesi.classe === 'normale');
  d = mk(); ['I', 'II', 'III', 'aVR', 'aVL', 'aVF'].forEach((l, i) => { d.leads[l] = lead(i === 1 ? 4.8 : 3, 0, 0, 0, 1); }); d.leads.aVR = lead(0, 4, 0, 0, -1);
  d.fotoDaVerificare = true; d.lowConf = {}; r = C.analizza(d);
  t('… QRS periferici massimo 4,8 mm dalla foto → «ai limiti», nessun «bassi voltaggi»', !ids(r).includes('bassi-volt') && ids(r).includes('bassi-volt-lim'));
  d.fotoDaVerificare = false; r = C.analizza(d);
  t('… stessi valori inseriti a mano → «bassi voltaggi (periferici)»', ids(r).includes('bassi-volt'));
}
// 1.7.6 – asse dell'onda T e angolo QRS-T frontale (richiesta di Cimox)
{
  const mk = () => { const d = base(); d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '75', rr: '800' }; d.intervalli = { pr: '160', qrs: '90', qt: '380' }; d.leads = normali(); return d; };
  let d = mk(); let r = C.analizza(d);
  // normali(): T 2 mm in I, II, III, aVL, aVF e −2 in aVR → asse ≈ +46° (minimi quadrati)
  t('1.7.6 asse della T calcolato sulle 6 periferiche (T ≈ 2 mm, aVR −2) → nel range normale +15°/+75°, «asse-t» normale', r.misure.asseT >= 15 && r.misure.asseT <= 75 && ids(r).includes('asse-t'));
  t('… angolo QRS-T = |asse QRS − asse T| (≤ 45° → normale)', r.misure.angoloQRST !== undefined && r.misure.angoloQRST === Math.round(Math.abs(r.misure.asse - r.misure.asseT)) && r.misure.angoloQRST <= 45);
  d = mk(); d.asse = { gradi: '53', t: '91' }; r = C.analizza(d);
  t('… asse della T inserito 91° (stampato «Assi P-R-T» del caso 27) → angolo QRS-T 38°, «ai limiti» (T 75°–105°)', r.misure.asseT === 91 && r.misure.angoloQRST === 38 && ids(r).includes('asse-t-lim'));
  d = mk(); d.asse = { gradi: '60', t: '-120' }; r = C.analizza(d);
  t('… asse QRS 60° e T −120° inseriti → angolo 180°, «asse-t-anom» moderato (in conclusione)', r.misure.angoloQRST === 180 && r.reperti.some(f => f.id === 'asse-t-anom' && f.livello === 'moderato'));
  t('… angolo QRS-T > 180° ricondotto a 0–180° (asse 170°, T −170° → 20°)', (() => { const d2 = mk(); d2.asse = { gradi: '170', t: '-170' }; return C.analizza(d2).misure.angoloQRST === 20; })());
  d = mk(); d.fotoDaVerificare = true; d.lowConf = {}; Object.entries({ I: -1.5, II: -2.5, III: -1, aVR: 2, aVL: -0.3, aVF: -1.8 }).forEach(([l, v]) => { d.leads[l].t = String(v); }); r = C.analizza(d);
  t('… T negative nelle periferiche lette dalla foto → asse della T anormale «da verificare», solo informativo', r.reperti.some(f => f.id === 'asse-t-anom' && f.livello === 'info'));
  d = mk(); d.fotoDaVerificare = true; d.lowConf = {}; Object.entries({ I: 1.1, II: 1.5, III: -0.3, aVR: 1.4, aVL: 0.6, aVF: -4 }).forEach(([l, v]) => { d.leads[l].t = String(v); }); r = C.analizza(d);
  t('… T delle periferiche dalla foto incoerenti (caso 26: aVF −4, aVR +1,4; aVR + aVL + aVF ≠ 0) → asse della T non calcolato', r.misure.asseT === undefined && ids(r).includes('asse-t-ind'));
  d = mk(); d.intervalli.qrs = '150'; d.asse = { gradi: '-40', t: '120' }; r = C.analizza(d);
  t('… con QRS 150 ms angolo ampio → «atteso (ripolarizzazione secondaria)», informativo', ids(r).includes('asse-t-sec') && !ids(r).includes('asse-t-anom'));
  d = mk(); ['I', 'II', 'III', 'aVL', 'aVF'].forEach(l => { d.leads[l].t = '0.3'; }); d.leads.aVR.t = '-0.3'; r = C.analizza(d);
  t('… T < 0,8 mm in tutte le periferiche → asse della T indeterminato (nessun valore inventato)', r.misure.asseT === undefined && ids(r).includes('asse-t-ind'));
}
// 1.8.2 – Daily ECG 28: niente «T piatte in aVL, V6» per T di 0,6–0,7 mm lette dalla foto; aVL solo a supporto; QTc ai limiti in conclusione
{
  const mk = () => { const d = base(); d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '61', rr: '988' }; d.intervalli = { pr: '148', qrs: '103', qt: '440' }; d.asse = { gradi: '4' };
    d.leads = Object.assign(normali(), { I: lead(7, 0.3, 0.1, 0.1, 1.2), II: lead(5.7, 1.9, 0.1, 0.1, 1.5), III: lead(0, 2.6, 0, -0.1, 0.3), aVR: lead(1.2, 0.1, -0.1, -0.2, -1.4), aVL: lead(4.9, 0, 0.2, 0, 0.6), aVF: lead(2.5, 2.1, 0.1, 0, 1),
      V4: lead(12, 4.6, -0.1, 0.1, 2.6), V5: lead(8.8, 2.2, -0.2, -0.1, 1.3), V6: lead(6.6, 1.4, -0.2, -0.2, 0.7) });
    d.fotoDaVerificare = true; d.lowConf = {}; return d; };
  let d = mk(); let r = C.analizza(d);
  t('1.8.2 caso 28 dalla foto: T 0,6 mm in aVL (R 4,9) e 0,7 mm in V6 → nessuna «alterazione aspecifica della ripolarizzazione»', !ids(r).includes('st-t-aspec'));
  d = mk(); d.fotoDaVerificare = false; d.leads.V6.t = '0.7'; d.leads.I.t = '0.6'; d.leads.aVL = lead(6, 0, 0, 0, 0.4); r = C.analizza(d);
  const f = r.reperti.find(x => x.id === 'st-t-aspec');
  t('… valori inseriti a mano: T 0,6 in I e 0,7 in V6 → alterazioni aspecifiche (I, V6) con aVL (R 6) citata solo a supporto', !!f && /I, V6, aVL/.test(f.breve));
  d = mk(); d.fotoDaVerificare = false; d.leads.V6.t = '0.7'; d.leads.aVL = lead(6, 0, 0, 0, 0.4); r = C.analizza(d);
  t('… T piatta in V6 + aVL soltanto → aVL non basta come seconda derivazione: nessuna alterazione aspecifica', !ids(r).includes('st-t-aspec'));
  d = mk(); d.lowConf = { 'intervalli.qt': true }; d.intervalli.qt = '455'; r = C.analizza(d);
  t('… QT 455 dalla foto (QTc ≈ 457, soglia 450) → «QTc ai limiti superiori … verifica il QT stampato» nella conclusione e classe «ai limiti»', ids(r).includes('qt-lim') && r.sintesi.conclusione.some(c => /QTc ai limiti superiori/.test(c)) && r.sintesi.classe !== 'normale');
  d.manual = { 'intervalli.qt': true }; d.intervalli.qt = '463'; r = C.analizza(d);
  t('… QT stampato 463 inserito → «QTc prolungato»', ids(r).includes('qt-lungo'));
}
// 1.8.5 (Daily ECG 31, sintetico): STE diffuso diretto verso l'apice (I, II, aVF, V2–V6) con ST sottoslivellato solo in aVR,
// QRS piccolo e QTc lungo → formula IVA positiva ma NON applicabile, scheda «non conclusivo», nessuna arteria
{
  const c31 = { I: lead(4.2, 0, 0.7, 0.7, 1.4), II: lead(5, 0.5, 1.0, 1.0, 1.2), III: lead(1.5, 2.7, 0.3, 0.3, -1.2), aVR: lead(0, 4.9, -1.1, -0.9, -1.5),
    aVL: lead(4.2, 0, 0.2, 0.1, 1.5), aVF: lead(3.7, 1.8, 0.8, 0.8, 0.6), V1: lead(1.6, 9.4, 0.2, 0.9, 4), V2: lead(4, 7.9, 1.9, 2.8, 10.6), V3: lead(9.5, 3, 1.7, 2.3, 7),
    V4: lead(10.5, 0.5, 1.3, 1.3, 3), V5: lead(7.5, 0, 1.2, 1.2, 2.2), V6: lead(6.5, 0, 1.1, 1.1, 2.1) };
  const mk = (ld, shape) => { const d = base(); d.paziente.sesso = 'M'; d.paziente.eta = '40'; d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '73', rr: '813' }; d.intervalli = { pr: '123', qrs: '88', qt: '424' }; d.asse = { gradi: '22' };
    d.leads = Object.assign(normali(), JSON.parse(JSON.stringify(ld))); d.autoSTShape = { concavo: shape || ['I', 'II', 'V2', 'V3', 'V4', 'V5', 'V6'] }; return d; };
  let r = C.analizza(mk(c31));
  t('1.8.5 STE diffuso verso l\'apice + STD solo in aVR, formula IVA positiva → «formula non applicabile», nessuna «formula-iva»', ids(r).includes('formula-iva-fuori') && !ids(r).includes('formula-iva'));
  t('… scheda «non conclusivo» (steVariante), pericardite/RP più probabile, nessuna arteria colpita', !!r.ctx.steVariante && !ids(r).includes('arteria') && r.sintesi.conclusione.some(c => /senza segni di occlusione: pericardite o ripolarizzazione precoce/.test(c)));
  const ff = r.reperti.find(x => x.id === 'formula-iva-fuori');
  t('… il reperto ricorda che l\'OMI della IVA non è escluso (IVA che avvolge l\'apice)', !!ff && ff.dettagli.some(x => /non esclude l'occlusione della IVA/.test(x)));
  const recA = JSON.parse(JSON.stringify(c31)); recA.aVL = lead(4.2, 0, -0.8, -0.8, -0.5); r = C.analizza(mk(recA));
  t('… con STD reciproco in aVL (−0,8 mm) la formula resta un segno di occlusione e lo STEMI prevale', ids(r).includes('formula-iva') && !r.ctx.steVariante);
  const iiiA = JSON.parse(JSON.stringify(c31)); iiiA.III = lead(3, 1, 1.4, 1.4, 1); r = C.analizza(mk(iiiA));
  t('… con STE III > II la formula resta un segno di occlusione', ids(r).includes('formula-iva') && !r.ctx.steVariante);
  const noI = JSON.parse(JSON.stringify(c31)); noI.I = lead(4.2, 0, 0.1, 0.1, 1.4); noI.V5 = lead(7.5, 0, 0.2, 0.2, 2.2); noI.V6 = lead(6.5, 0, 0.1, 0.1, 2.1); r = C.analizza(mk(noI));
  t('… STE solo anteriore/inferiore (nessuno STE in I né in V5–V6): la formula resta valida', ids(r).includes('formula-iva'));
  r = C.analizza(mk(c31, ['I', 'II']));
  t('… con ST convesso (concavo solo in I, II) e convessità in V2–V3: nessun «non conclusivo»', (() => { const d = mk(c31, ['I', 'II']); d.autoSTShape.convesso = ['V2', 'V3']; const r2 = C.analizza(d); return !r2.ctx.steVariante && !ids(r2).includes('formula-iva-fuori'); })());
}
// 1.9.1 – casi sintetici dalla revisione del 28/12 (letture reali a risoluzioni diverse)
{
  // (a) caso 1 a 2200 px: STE diffuso con PR sottoslivellato, III 1,0 mm al punto J ma 0,4 mm a J+60, II 0,9 mm → nessun «favorire OMI»
  const c1 = { I: lead(8.3, 0, 0.3, 0.5, 1.4), II: lead(6.6, 0, 0.9, 0.9, 1.9), III: lead(0, 3.1, 1.0, 0.4, 1), aVR: lead(0, 7, -0.7, -0.6, -1.5), aVL: lead(5.4, 0.3, 0.2, 0.1, 0.6), aVF: lead(2.9, 0, 0.9, 0.7, 1.4),
    V1: lead(0.5, 3.9, 0.1, 0.1, -0.7), V2: lead(7.5, 2.5, 1.9, 2.3, 5), V3: lead(17.8, 2.6, 2.8, 2.8, 6.9), V4: lead(24.8, 1.4, 1.8, 2.1, 4.6), V5: lead(27.2, 0, 1.2, 1.2, 3.3), V6: lead(19.9, 0, 1, 0.9, 2.7) };
  const mk1 = foto => { const d = base(); d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '80', rr: '750' }; d.intervalli = { pr: '190', qrs: '94', qt: '420' }; d.asse = { gradi: '15' };
    d.leads = Object.assign(normali(), JSON.parse(JSON.stringify(c1))); d.pattern = { prDep: true }; d.autoSTShape = { concavo: ['V2', 'V3', 'V5', 'V6'] }; if (foto) { d.fotoDaVerificare = true; d.lowConf = {}; } return d; };
  let r = C.analizza(mk1(true));
  t('1.9.1 caso 1 (foto): III 1,0 / II 0,9 mm con ST60 di III 0,4 → nessun «STE III > II», nessun «favorire OMI», scheda non «alta»', !ids(r).includes('peric-vs-omi') && !r.reperti.some(f => f.tag === 'omi'));
  const d1m = mk1(true); d1m.leads.III = lead(0, 3.1, 1.5, 1.4, 1); r = C.analizza(d1m);
  t('… con III 1,5 mm sostenuto (ST60 1,4) e II 0,9 → «STE III > II» resta un segno di occlusione', r.reperti.some(f => f.tag === 'omi'));
  // (b) caso 14 a 1800 px: BBS, S di V3 25,7 mm che arriva alla riga di V4, R di V4 letta 21,5 mm con ST +1,2 → nessuno Smith-Sgarbossa
  const lb = { I: lead(7.1, 0.1, -0.1, -0.4, -1.5), II: lead(6.7, 5.2, 0.4, 0.4, 1.9), III: lead(1.8, 12.1, 0.7, 0.8, 2.1), aVR: lead(0, 6.6, -0.1, -0.1, -1.3), aVL: lead(9.5, 0.4, -0.4, -0.5, -1.9), aVF: lead(4.6, 9, 0.5, 0.8, 2.1),
    V1: lead(0, 14.2, 1, 1.4, 4.1), V2: lead(1.5, 25.6, 3.2, 4.2, 10.2), V3: lead(4.1, 25.7, 2.5, 3, 7.8), V4: lead(21.5, 2.7, 1.2, 1.2, 3.5), V5: lead(11.6, 0.1, 0.3, 0.3, -1.8), V6: lead(13.4, 0, 0.1, -0.3, -2.2) };
  const mk2 = foto => { const d = base(); d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '72' }; d.intervalli = { pr: '183', qrs: '160', qt: '468' }; d.asse = { gradi: '-28' };
    d.morfologia = { qsV1: true, rLargaLat: true }; d.leads = JSON.parse(JSON.stringify(lb)); if (foto) { d.fotoDaVerificare = true; d.lowConf = {}; } return d; };
  r = C.analizza(mk2(true));
  t('1.9.1 caso 14 (foto): BBS con S di V3 ≥ 15 mm e R di V4 «alta» → nessuno Smith-Sgarbossa/Barcellona positivo', !ids(r).includes('smith-sgarbossa') && !ids(r).includes('barcelona'));
  const d2 = mk2(true); d2.leads.V5 = lead(11.6, 0.1, 1.6, 1.6, 2); d2.leads.V6 = lead(13.4, 0, 1.4, 1.3, 2); r = C.analizza(d2);
  t('… con STE concordante vero in V5–V6 (1,4–1,6 mm) → Smith-Sgarbossa positivo (nessun falso negativo)', ids(r).includes('smith-sgarbossa'));
  // (c) caso 29: bradicardia sinusale 53/min senza altri reperti → «ECG ai limiti della norma»
  const d3 = base(); d3.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '53', rr: '1123' }; d3.intervalli = { pr: '164', qrs: '90', qt: '409' }; d3.asse = { gradi: '25' }; d3.leads = normali();
  r = C.analizza(d3);
  t('1.9.1 caso 29: bradicardia sinusale 53/min senza altri reperti → «ECG ai limiti della norma» (come l\'ELI 280)', r.sintesi.classe === 'limiti' && r.sintesi.conclusione.indexOf('ECG ai limiti della norma') >= 0 && /^Bradicardia sinusale/.test(r.sintesi.conclusione[0]));
  d3.ritmo.fc = '36'; d3.ritmo.rr = '1667'; r = C.analizza(d3);
  t('… bradicardia < 40/min → nessuna classificazione «ai limiti»', r.sintesi.classe === null);
  // (d) Daily ECG 30: asse −32° con onde Q inferiori → EAS non diagnosticabile (anche se R dominante in aVL), nota nella deviazione assiale
  const d4 = base(); d4.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '56', rr: '1062' }; d4.intervalli = { pr: '128', qrs: '104', qt: '461' }; d4.asse = { gradi: '-50' }; d4.morfologia = { qrAVL: true };
  d4.leads = Object.assign(normali(), { II: Object.assign(lead(2, 4, 0, 0, 0.5), { q: '2', qd: '40' }), III: Object.assign(lead(0.5, 6, 0, 0, -1.5), { q: '5', qd: '45' }), aVF: Object.assign(lead(1, 5, 0, 0, -1), { q: '3', qd: '40' }) });
  r = C.analizza(d4);
  const lv4 = LV.stima(r, d4);
  t('1.9.1 Daily ECG 30: onde Q inferiori + asse −50° con qR in aVL → nessun «Emiblocco anteriore sinistro», deviazione assiale con la nota', ids(r).includes('q-pat-auto') && !ids(r).includes('eas') && r.reperti.some(f => f.id === 'asse-sx' && /non diagnosticabile/.test(f.titolo)));
  t('… funzione VS: segno «Deviazione assiale sinistra (… EAS non diagnosticabile)»', lv4.ecg.segni.some(s => s.k === 'asse' && /non diagnosticabile/.test(s.nome)));
  d4.leads = normali(); r = C.analizza(d4);
  t('… senza onde Q inferiori l\'EAS resta diagnosticato', ids(r).includes('eas'));
  // (e) Daily ECG 30: rSr′ in V1 con QRS 104 ms → nota «ritardo di conduzione destro minore», nessun BBDx incompleto
  const d5 = base(); d5.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '56' }; d5.intervalli = { pr: '128', qrs: '104', qt: '461' }; d5.asse = { gradi: '10' }; d5.leads = normali();
  d5.autoRsrV1 = { rp: 2.1, r: 1, s: 3, qrs: 104 }; r = C.analizza(d5);
  t('1.9.1 rSr′ in V1 con QRS 104 → «rSr′ in V1 con QRS stretto» (INFO), nessun BBDx/BBDx incompleto, non in conclusione', ids(r).includes('rsr-v1') && !ids(r).some(x => /^bbdx/.test(x)) && !r.sintesi.conclusione.some(c => /rSr/.test(c)));
  d5.intervalli.qrs = '114'; d5.morfologia = { rsrV1: true }; r = C.analizza(d5);
  t('… con QRS 114 e rSr′ → BBDx incompleto (AHA 2009), nessuna nota «QRS stretto»', ids(r).includes('bbdx-inc') && !ids(r).includes('rsr-v1'));
}
// 1.9.1 (caso 18): screenshot 3×4 SENZA striscia del ritmo – P riconosciute (PR 126, dispersione 40 ms) e RR irregolari da battiti
// tagliati ai bordi delle colonne → nessuna «P spuria» né falsa FA; con una foto 6×2 la stessa lettura resta valutata come FA
{
  const Lr = (R, S, o) => Object.assign({ R, S, Q: 0, st: 0, st60: 0, T: 1.5, qrs: 90, n: 3 }, o || {});
  const mkA = prof => ({ ok: true, source: 'foto', profile: prof, quality: { score: 75 }, leads: { I: Lr(5, 1), II: Lr(8, 1), III: Lr(4, 1.5), aVR: Lr(0, 6, { T: -1.5 }), aVL: Lr(3, 1), aVF: Lr(6, 1), V1: Lr(1, 8), V2: Lr(4, 10), V3: Lr(8, 6), V4: Lr(12, 3), V5: Lr(12, 1), V6: Lr(10, 0.5) },
    glob: { qrs: 90, qt: 350, asse: 50 }, rhythm: { hr: 81, rr: [596, 644, 1134, 616, 830, 744, 1060], rrMean: 746, rrVar: 538, pPresenti: true, pSrc: 'II', pr: 126, prSpread: 40, nP: 6, lead: 'II + aVL + V2 + V5', pvc: 0, esv: 0, ectopic: 0 }, machine: {} });
  const run = A => { const d = base(); const set = (p, v) => { const ks = p.split('.'); let o = d; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; o[ks[ks.length - 1]] = v; }; AU.apply(A, d, set, { all: true }); d.fotoDaVerificare = true; return d; };
  let d = run(mkA('Standard 3×4 senza striscia del ritmo'));
  t('1.9.1 caso 18: screenshot 3×4 senza striscia, P in II con dispersione 40 ms e RR irregolari → nessuna FA, P mantenute', d.ritmo.ondeP !== 'fibrillazione' && !d.autoAF && !d.pSpurie);
  d = run(mkA('Welch Allyn / Hillrom ELI 280 – 6×2 (5 s + 5 s)'));
  t('… la stessa lettura su una foto 6×2 (5 s continui) → «P spurie» e FA proposta come prima (caso 17)', d.ritmo.ondeP === 'fibrillazione' && !!d.pSpurie);
}
// 1.9.3 (Daily ECG 34): bigeminismo ventricolare nelle precordiali e S assente in V3 con ST sotto la soglia → nessuna
// «distorsione terminale» proposta, nessuno STEMI; con ST anteriore alla soglia la distorsione resta proposta
{
  const Lr = (R, S, o) => Object.assign({ R, S, Q: 0, st: 0.3, st60: 0.3, T: 2, qrs: 88, n: 3 }, o || {});
  const mkA = (v2, v3, rh) => ({ ok: true, source: 'foto', profile: 'Welch Allyn / Hillrom ELI 280 – 6×2 (5 s + 5 s)', quality: { score: 85 },
    leads: { I: Lr(5, 0, { st: 0.5, st60: 0.3, T: 1.1 }), II: Lr(10, 0, { st: 0.6, st60: 0.5, T: 3.7 }), III: Lr(6, 0, { T: 3 }), aVR: Lr(0, 7.6, { st: -0.7, st60: -0.4, T: -2.5 }), aVL: Lr(0.5, 1.5, { st: 0, st60: -0.1, T: -1 }), aVF: Lr(8, 0, { st: 0.6, st60: 0.4, T: 3.4 }),
      V1: Lr(0.6, 10.7, { st: 0.5, st60: 0.6, T: 1.8 }), V2: Lr(7, 2.2, v2), V3: Lr(16, 0, v3), V4: Lr(14, 0, { st: 0.8, st60: 0.7, T: 3.5 }), V5: Lr(10, 0, { st: 0.5, st60: 0.5, T: 2.4 }), V6: Lr(5.9, 0, { st: 0.5, st60: 0.2, T: 1.1 }) },
    glob: { qrs: 88, qt: 400, asse: 64 }, rhythm: Object.assign({ hr: 75, rr: [789, 801], rrMean: 795, rrVar: 12, pPresenti: true, pSrc: 'II', pr: 150, prSpread: 20, nP: 6, lead: 'II + V2', pvc: 0, esv: 0, ectopic: 0 }, rh || {}), machine: {} });
  const run = (A, pz) => { const d = base(); if (pz) d.paziente = pz; const set = (p, v) => { const ks = p.split('.'); let o = d; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; o[ks[ks.length - 1]] = v; }; AU.apply(A, d, set, { all: true }); d.fotoDaVerificare = true; return d; };
  const omiF = r => r.reperti.filter(f => f.tag === 'omi' || f.id === 'distorsione');
  let d = run(mkA({ st: 1.3, st60: 1.5, T: 3.8 }, { st: 0.9, st60: 1.0, T: 4.2 }, { pvc: 2, ectopic: 2, bigem: true }), { sesso: '', eta: '' });
  let r = C.analizza(d);
  t('1.9.3 caso 34: S assente in V3 con ST 1 mm (V2 1,5 mm, sotto la soglia) → nessuna distorsione terminale proposta', !d.pattern || !d.pattern.distorsioneTerminale);
  t('… nota informativa «S assente … non è distorsione terminale», nessun reperto OMI', ids(r).includes('distorsione-sub') && r.reperti.find(f => f.id === 'distorsione-sub').livello === 'info' && !omiF(r).length);
  t('… bigeminismo ventricolare riconosciuto → «Ritmo sinusale con complessi prematuri ventricolari frequenti (bigeminismo ventricolare)»', d.ritmo.ev === true && d.ritmo.bigeminismo === true && /frequenti \(bigeminismo ventricolare\)/.test(r.sintesi.conclusione.join(' ')));
  d = run(mkA({ st: 2.4, st60: 2.6, T: 5 }, { st: 2.0, st60: 2.2, T: 6 }), { sesso: 'M', eta: '60' });
  r = C.analizza(d);
  t('… controllo: S assente in V3 con ST 2,2 mm e V2 2,6 mm (alla soglia) → distorsione terminale proposta come prima', d.pattern && d.pattern.distorsioneTerminale === true && ids(r).includes('distorsione'));
  { const A = mkA({ st: 1.1, st60: 2.1, T: 3.8 }, { st: 0.6, st60: 1.3, T: 3.6 }); A.leads.V3.R = 1.9; d = run(A, { sesso: '', eta: '' }); }
  t('… caso 18 (OMI IVA vero): V3 R 1,9 mm senza S con ST60 1,3 (≥ 25% della R) e V2 2,1 mm → distorsione terminale proposta', d.pattern && d.pattern.distorsioneTerminale === true);
  d = run(mkA({ st: 1.2, st60: 1.4, T: 4 }, { st: 1.5, st60: 1.6, T: 4 }), { sesso: 'F', eta: '60' });
  t('… donna: V3 senza S con ST 1,6 mm (soglia femminile 1,5 mm) → proposta', d.pattern && d.pattern.distorsioneTerminale === true);
  d = run(mkA({ st: 1.3, st60: 1.5, T: 3.8 }, { st: 0.9, st60: 1.0, T: 4.2 }, { pvc: 1, ectopic: 1 }));
  r = C.analizza(d);
  t('… 1 extrasistole senza bigeminismo → «occasionali» come prima', /prematuri ventricolari occasionali/.test(r.sintesi.conclusione.join(' ')) && !d.ritmo.bigeminismo);
}
// 1.9.3 (Daily ECG 33): STE sotto soglia solo in V2–V3 → DD dello STE solo informativa, scheda Funzione VS coerente con «ECG normale»
{
  const d = base(); d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '87', rr: '690' }; d.intervalli = { pr: '166', qrs: '85', qt: '371', p: '100' }; d.asse = { gradi: '40' };
  d.leads = normali(); d.leads.V2 = lead(7, 13, 1.0, 1.7, 7); d.leads.V3 = lead(14, 4, 1.2, 1.3, 8.6);
  d.lowConf = { 'asse.gradi': 'asse calcolato dalla foto' };
  const r = C.analizza(d), dd = r.reperti.find(f => f.id === 'ddx-ste');
  t('1.9.3 caso 33: STE 1,7/1,3 mm solo in V2–V3 (uomo 60 anni, soglia 2 mm) → DD dello STE solo informativa', !dd || dd.livello === 'info');
  const lv = LV.stima(r, d);
  t('… scheda Funzione VS non più «ECG non normale» (coerente con la classificazione)', lv.ecg.cat !== 'indeterminata');
  const ax = r.reperti.find(f => /^Asse/.test(f.titolo) && f.dettagli && f.dettagli.some(x => /^Asse QRS/.test(x)));
  t('… asse dalla lettura automatica non etichettato «inserito»', !ax || !ax.dettagli.some(x => /\(inserito\)/.test(x)));
  d.leads.V2 = lead(7, 13, 2.2, 2.6, 7); d.leads.V3 = lead(14, 4, 2.0, 2.3, 8.6);
  const r2 = C.analizza(d), dd2 = r2.reperti.find(f => f.id === 'ddx-ste');
  t('… controllo: STE sopra soglia in V2–V3 → la DD resta un reperto non informativo', !!dd2 && dd2.livello !== 'info');
}
// 1.9.4 (caso 28): formula IVA positiva SOLO entro l'errore del QT letto dalla foto (± 10 ms), Aslanger negativa → «al limite»
{
  const mkF = foto => { const d = base(); d.ritmo = { ondeP: 'sinusali', rapportoPQRS: '1:1', fc: '75', rr: '800' }; d.intervalli = { pr: '160', qrs: '90', qt: '386' }; d.asse = { gradi: '50' };
    d.leads = normali(); d.leads.V2 = lead(4, 12, 1.2, 1.5, 6); d.leads.V3 = lead(8, 6, 1.6, 2.0, 6); d.leads.V4 = lead(14, 3, 0.8, 0.8, 5);
    if (foto) { d.fotoDaVerificare = true; d.lowConf = { 'intervalli.qt': 'QT dalla foto' }; } return d; };
  let r = C.analizza(mkF(true)), fF = r.reperti.find(f => /^formula/.test(f.id));
  t('1.9.4 caso 28: formula 18,4 con QT dalla foto (− 10 ms → negativa), Aslanger negativa → «Formula IVA al limite», nessun «OMI non escludibile»', fF && fF.id === 'formula-iva-lim' && !r.reperti.some(f => f.id === 'formula-iva-inc' || f.id === 'formula-iva'));
  r = C.analizza(mkF(false)); fF = r.reperti.find(f => /^formula/.test(f.id));
  t('… stessi valori con il QT inserito → formula positiva come prima («OMI della IVA sospetta»)', fF && fF.id === 'formula-iva');
}
console.log(ok + '/' + tot);
process.exit(ok === tot ? 0 : 1);
