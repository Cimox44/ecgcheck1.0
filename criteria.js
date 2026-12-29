/* =====================================================================
   ECGcheck — Motore dei criteri ECG (rule-based, letteratura validata)
   Strumento DIDATTICO / di supporto. NON è un dispositivo medico.
   Ogni regola riporta la fonte. Revisione programmata settimanale.
   ===================================================================== */
(function (root) {
  'use strict';

  const META = {
    app: 'ECGcheck',
    version: '1.9.5',
    criteriaVersion: '2026.12.29a',
    lastReview: '2026-12-28',
    nextReview: '2027-01-04',
    riferimenti: [
      'Brugada P et al. Circulation 1991;83:1649; Vereckei A et al. Heart Rhythm 2008;5:89; Pava LF et al. Heart Rhythm 2010;7:922; Jastrzębski M et al. Europace 2016;18:578; Moccetti F et al. JACC Clin Electrophysiol 2022;8:831 (diagnosi differenziale della tachicardia a QRS largo, modulo «Aritmie» 1.9.0)',
      'Brugada J et al. 2019 ESC Guidelines SVT (Eur Heart J 2020;41:655); Zeppenfeld K et al. 2022 ESC Guidelines VA/SCD (Eur Heart J 2022;43:3997); Soar J et al. ERC 2025 ALS (modulo «Aritmie» 1.9.0)',
      'Driver BE, Khalil A, Henry T, Kazmi F, Adil A, Smith SW. A new 4-variable formula to differentiate normal variant ST segment elevation in V2-V4 (early repolarization) from subtle left anterior descending coronary occlusion – Adding QRS amplitude of V2 improves the model. J Electrocardiol 2017;50:561-569 (ambito: occlusione subdola della IVA vs variante normale con STE in V2–V4; 1.8.5: non applicata allo STE diffuso diretto verso l\'apice)',
      'Meyers HP, Simančík F, Herman R et al., Smith SW. Hyperacute T waves are specific for occlusion myocardial infarction, even without diagnostic ST-segment elevation. JACC Adv 2025;4:102120 (definizione oggettiva delle T iperacute: area della T / ampiezza del QRS + simmetria; modulo «Onda T» 1.8.3)',
      'Koechlin L et al. Hyperacute T wave in the early diagnosis of acute myocardial infarction. Ann Emerg Med 2023;82:194-202 (la sola ampiezza della T non è utile)',
      'Sharma S, Drezner JA et al. International recommendations for electrocardiographic interpretation in athletes. Eur Heart J 2018;39:1466-1480; IC25 International Summit 2025 (T negative normali e patologiche)',
      'Mansouri MH et al. Positive T wave in lead V1 and TV1 > TV6 pattern in predicting significant coronary artery disease. ARYA Atheroscler 2021 (perdita del bilanciamento precordiale della T)',
      'Surawicz B et al. AHA/ACCF/HRS Recommendations Part III: intraventricular conduction disturbances. Circulation 2009;119:e235-e240 (BBDx, EAS, blocco bifascicolare, ritardo aspecifico QRS > 110 ms)',
      'Glikson M et al. 2021 ESC Guidelines on cardiac pacing and cardiac resynchronization therapy. Eur Heart J 2021;42:3427-3520 (blocco bifascicolare, sincope)',
      'Hancock EW et al. AHA/ACCF/HRS Recommendations Part V: ECG changes associated with cardiac chamber hypertrophy. Circulation 2009;119:e251-e261 (IVS con EAS/BBDx)',
      'Gertsch M, Theler A, Foglia E. ECG detection of LVH in the presence of left anterior fascicular block. Am J Cardiol 1988;61:1098-1101; Ravi S et al. Ann Noninvasive Electrocardiol 2013;18:21-28 (doi:10.1111/anec.12029): SIII + (R+S) max precordiale ≥ 30 mm',
      'Bogossian H et al. New formula for evaluation of the QT interval in patients with left bundle branch block. Heart Rhythm 2014;11:2273-2277 (QT modificato = QT − 0,485 × QRS)',
      'Davie AP et al. Value of the electrocardiogram in identifying heart failure due to left ventricular systolic dysfunction. BMJ 1996;312:222 (doi:10.1136/bmj.312.7025.222)',
      'Heart 2004;90:755-759 (doi:10.1136/hrt.2002.006460): valore predittivo negativo dell\'ECG normale per FE < 50% e ≤ 40%',
      'Nielsen OW et al. Risk assessment of left ventricular systolic dysfunction in primary care. BMJ 2000;320:220-224',
      'Zimetbaum PJ, Josephson ME. Use of the electrocardiogram in acute myocardial infarction. N Engl J Med 2003;348:933-940 (localizzazione dell\'arteria colpita)',
      'Fiol M et al. ECG algorithm based on ups and downs of ST in assessment of a culprit artery in evolving inferior AMI. Am J Cardiol 2004;94:709-714',
      'Almansori M, Armstrong PW, Fu Y, Kaul P. ECG identification of the culprit artery in inferior STEMI. Can J Cardiol 2010;26:293-296 (STE III > II: Se 86%, Sp 52%; STD in I: Se 84%, Sp 60%)',
      'Engelen DJ et al. Value of the ECG in localizing the occlusion site in the LAD in acute anterior MI. J Am Coll Cardiol 1999;34:389-395',
      'Lee DH, Walsh B, Smith SW. Terminal QRS distortion is present in anterior MI but absent in early repolarization. Am J Emerg Med 2016;34:2182-2185 (specificità 100% vs ripolarizzazione precoce)',
      'Durant E, Singh A. ST elevation in I, aVL, V2 («South African flag»): occlusione della 1ª diagonale. Am J Emerg Med 2015',
      'Kligfield P et al. AHA/ACCF/HRS Recommendations for the standardization and interpretation of the ECG, Part I. Circulation 2007;115:1306-1324 (battito mediano/rappresentativo)',
      'Meyers HP, Smith SW et al. Hyperacute T waves are specific for occlusion MI even without diagnostic ST elevation. JACC Adv 2025, doi:10.1016/j.jacadv.2025.102120 (T iperacute: specificità 98,4%, sensibilità 20,7%; soglie per derivazione non pubblicate)',
      'Hyperacute T wave in the early diagnosis of AMI. Ann Emerg Med 2023;82:194-202, doi:10.1016/j.annemergmed.2022.12.003 (la sola ampiezza della T non è diagnostica)',
      'Rautaharju PM et al. AHA/ACCF/HRS Recommendations Part IV: ST segment, T and U waves, QT. Circulation 2009;119:e241-e250',
      'Mills NL, Newby LK, Zaman S et al. Fifth Universal Definition of Myocardial Infarction (2026). ESC/ACC/AHA/WHF. Eur Heart J 2026;47:5911-5958 (online 28/08/2026), doi:10.1093/eurheartj/ehag101',
      'Thygesen K et al. Fourth Universal Definition of Myocardial Infarction (2018). Eur Heart J 2019;40:237-269 (soglie ECG di STE, invariate nella V UDMI 2026)',
      'Argula RG et al. Correlation between 12-lead ECG QRS voltage abnormalities and pericardial tamponade in malignant effusion. Clin Cardiol 2015;38:139-144, doi:10.1002/clc.22370 (bassi voltaggi: sens. 56%, spec. 74%)',
      'Ellenbroek DFJ et al. Diagnostic accuracy of echocardiography for tamponade after cardiac surgery. Eur J Cardiothorac Surg 2022;62:ezab468 (prime 24 h: sens. 37%, spec. 92%)',
      'Tavares CAM et al. Usefulness of ECG criteria to rule out LVH in older individuals with true LBBB. BMC Cardiovasc Disord 2021, doi:10.1186/s12872-021-02332-8 (nessun criterio con VPN > 80%: con BBS l\'IVS si valuta con l\'ecocardiogramma)',
      'Stenhede E et al. Digitizing Paper ECGs at Scale. arXiv 2510.19590; Karbasi R et al. Deep Learning-Based Digitization of Overlapping ECG Images. arXiv 2506.10617 (tracce sovrapposte: percorso di costo minimo per colonna, criterio usato in ecgtrace.js)',
      'Byrne RA et al. 2023 ESC Guidelines for the management of acute coronary syndromes. Eur Heart J 2023;44:3720-3826',
      '2025 ACC/AHA/ACEP/NAEMSP/SCAI Guideline for the Management of Acute Coronary Syndromes',
      'Kontos MC et al. 2022 ACC Expert Consensus Decision Pathway on Acute Chest Pain in the ED (STEMI-equivalenti). JACC 2022',
      'Meyers HP et al. ST-depression maximal in V1–V4 is specific for OMI. J Am Heart Assoc 2021;10:e022866',
      'Smith SW et al. Smith-modified Sgarbossa rule. Ann Emerg Med 2012;60:766-776; Meyers HP et al. Am Heart J 2015;170:1255-1264',
      'Di Marco A et al. BARCELONA algorithm in LBBB. J Am Heart Assoc 2020;9:e015573',
      'Cabrera E, Friedland C. La onda de activación ventricular en el bloqueo de rama izquierda con infarto: un nuevo signo electrocardiográfico. Arch Inst Cardiol Mex 1953;23:441-460 (segno di Cabrera)',
      'The diagnosis of myocardial infarction in the presence of left bundle branch block. Cardiol Clin 1987;5:393-401 (BBS: Cabrera sens. 27%, 47% anterosettale; modifiche seriali di QRS/ST sens. 67%)',
      'Electrocardiographic appearance of old myocardial infarction in paced patients. Pacing Clin Electrophysiol 2002;25:1061-1065 (stimolazione apicale VD: Cabrera + Chapman sens. 77,7%, spec. 82,2%)',
      'Tzeis S et al. Electrocardiographic identification of prior myocardial infarction during right ventricular pacing – effect of septal versus apical pacing. Int J Cardiol 2014;177:977-981 (Cabrera: sens. 23,6%, spec. 97%, OR 9,9)',
      'Herweg B, Marcus MB, Barold SS. Diagnosis of myocardial infarction and ischemia in the setting of bundle branch block and cardiac pacing. Herzschrittmacherther Elektrophysiol 2016;27:307-322',
      'Driver BE et al. 4-variable formula LAD occlusion vs normal variant STE. J Electrocardiol 2017;50:561-569',
      'Aslanger E et al. Simplified formula subtle anterior MI. Am J Cardiol 2018;122:1303-1309',
      'Aslanger E et al. A new ECG pattern indicating inferior MI (Aslanger pattern). J Electrocardiol 2020;61:41-46',
      'de Winter RJ et al. A new ECG sign of proximal LAD occlusion. N Engl J Med 2008;359:2071-2073',
      'Bischof JE, Smith SW et al. ST depression in aVL differentiates inferior STEMI from pericarditis. Am J Emerg Med 2016',
      'Kosuge M et al. Simple and accurate ECG criteria to differentiate takotsubo from anterior AMI. JACC 2010;55:2514-2516',
      'Schulz-Menger J, Collini V et al. 2025 ESC Guidelines for the management of myocarditis and pericarditis. Eur Heart J 2025;46:3952-4041 (pericardite: presentazione tipica + ≥ 2 tra sfregamento, ECG, PCR, versamento, infiammazione alla RM)',
      'Witting MD et al. Evaluation of Spodick\'s sign and other ECG findings as indicators of STEMI and pericarditis. J Emerg Med 2020 (Spodick 29% vs 5%; STD fuori da V1/aVR OR 31, STE III > II OR 21, assenza di PR sottoslivellato OR 12)',
      'Porela P et al. PR depression is useful in the differential diagnosis of myopericarditis and STEMI. Ann Noninvasive Electrocardiol 2012;17:141-145 (sens. 88%, spec. 78%)',
      'Ginzton LE, Laks MM. The differential diagnosis of acute pericarditis from the normal variant: new ECG criteria. Circulation 1982;65:1004-1009 (ST/T in V6 ≥ 0,25)',
      'Lee DH, Walsh B, Smith SW. Terminal QRS distortion is present in anterior MI but absent in early repolarization. Am J Emerg Med 2016;34:2182-2185',
      'Dodd KW et al. ECG diagnosis of acute coronary occlusion MI in ventricular paced rhythm using the modified Sgarbossa criteria (PERFECT). Ann Emerg Med 2021;78:517-529 (sens. 81% vs 56%; spec. 96%/84%)',
      'Lindow T et al. External validation of the Barcelona algorithm and modified Sgarbossa criteria in LBBB or ventricular pacing. Int J Cardiol 2024;395:131569',
      'Théraulaz D et al. ECG signs of old MI in paced patients. J Electrocardiol 2007;40:496-503',
      'Das MK et al. Fragmented wide QRS on a 12-lead ECG: a sign of myocardial scar. Circ Arrhythm Electrophysiol 2008;1:258-268',
      'Kligfield P et al. Recommendations for the standardization and interpretation of the ECG, Part I. Heart Rhythm 2007;4:394-412 (spike di stimolazione < 0,5 ms)',
      'Reyna MA et al. Digitization and classification of ECG images: the George B. Moody PhysioNet Challenge 2024. Computing in Cardiology 2024',
      'Macfarlane PW et al. The Early Repolarization Pattern: consensus paper. JACC 2015;66:470-477',
      'Zeppenfeld K et al. 2022 ESC Guidelines ventricular arrhythmias and prevention of SCD. Eur Heart J 2022;43:3997-4126',
      'Glikson M et al. 2021 ESC Guidelines on cardiac pacing and CRT. Eur Heart J 2021;42:3427-3520',
      'Kusumoto FM et al. 2018 ACC/AHA/HRS Guideline on bradycardia and cardiac conduction delay. Circulation 2019;140:e382-e482',
      'Brugada J et al. 2019 ESC Guidelines for the management of supraventricular tachycardia. Eur Heart J 2020;41:655-720',
      'Van Gelder IC et al. 2024 ESC Guidelines for the management of atrial fibrillation. Eur Heart J 2024;45:3314-3414',
      'Surawicz B et al. AHA/ACCF/HRS Recommendations for the standardization and interpretation of the ECG, parts III–VI. JACC 2009',
      'Strauss DG et al. Defining left bundle branch block in the era of CRT. Am J Cardiol 2011;107:927-934',
      'Peguero JG, Lo Presti S et al. ECG criteria for the diagnosis of LVH. JACC 2017;69:1694-1703',
      'Hancock EW et al. AHA/ACCF/HRS Recommendations for the standardization and interpretation of the ECG. Part V: chamber hypertrophy. Circulation 2009;119:e251-e261',
      'Armstrong EJ et al. Electrocardiographic criteria for STEMI in patients with left ventricular hypertrophy. Am J Cardiol 2012;110:977-983',
      'Brugada P et al. A new approach to the differential diagnosis of a regular tachycardia with a wide QRS. Circulation 1991;83:1649-1659',
      'Vereckei A et al. New algorithm using only lead aVR for WCT. Heart Rhythm 2008;5:89-98',
      'Moccetti F et al. The Basel algorithm for WCT. JACC Clin Electrophysiol 2022;8:831-839',
      'Pava LF et al. R-wave peak time at DII for VT. Heart Rhythm 2010;7:922-926',
      'Bayés de Luna A et al. Interatrial blocks: consensus report. J Electrocardiol 2012;45:445-451',
      'Corrado D et al. Padua criteria for arrhythmogenic cardiomyopathy. Int J Cardiol 2020;319:106-114',
      'Sagie A et al. Framingham QT correction formula. Am J Cardiol 1992;70:797-801',
      'Køber L, Adamo M et al. 2026 ESC Guidelines for the management of heart failure. Eur Heart J 2026, doi:10.1093/eurheartj/ehag100',
      'Nademanee K, Wilde AAM et al. Contemporary perspectives on J-wave syndromes: an expert consensus statement (APHRS/JHRS). J Arrhythm 2026;42:e70284, doi:10.1002/joa3.70284',
      'European Resuscitation Council Guidelines 2025 (Executive Summary; Special Circumstances – iperkaliemia). Resuscitation 2025'
    ]
  };

  const LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
  const LIMB = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF'];
  const PREC = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
  const CONTIG = [['I', 'aVL'], ['II', 'aVF'], ['III', 'aVF'], ['II', 'III'],
    ['V1', 'V2'], ['V2', 'V3'], ['V3', 'V4'], ['V4', 'V5'], ['V5', 'V6']];
  const TERR = {
    inferiore: ['II', 'III', 'aVF'],
    laterale: ['I', 'aVL', 'V5', 'V6'],
    anteriore: ['V1', 'V2', 'V3', 'V4']
  };
  const LIV = { CRIT: 'critico', ALTO: 'alto', MOD: 'moderato', NORM: 'normale', INFO: 'info' };
  const ORDINE_LIV = { critico: 0, alto: 1, moderato: 2, normale: 3, info: 4 };
  const CAT = {
    RITMO: 'Ritmo',
    OMI: 'Infarto miocardico / OMI',
    COND: 'Disturbi di conduzione',
    ASSE: 'Asse',
    CAMERE: 'Atri e ventricoli (ingrandimento / ipertrofia)',
    RIPOL: 'Ripolarizzazione e pattern speciali',
    QT: 'QT',
    FVS: 'Funzione ventricolare sinistra',
    CONTESTO: 'Contesto clinico',
    QUALITA: 'Qualità dei dati'
  };

  /* ---------- utility ---------- */
  function n(v) {
    if (v === '' || v === null || v === undefined || v === false) return null;
    if (v === true) return null;
    const x = Number(String(v).replace(',', '.'));
    return Number.isFinite(x) ? x : null;
  }
  function L(d, l) { return (d.leads && d.leads[l]) || {}; }
  function st(d, l) { return n(L(d, l).st); }
  function amp(d, l, k) { return n(L(d, l)[k]); }
  /* 1.9.1 (caso 1 a 2200 px: ST di III 1,0 mm al punto J ma 0,4 mm a J+60, II 0,9 mm → «STE III > II» e quindi «STE diffuso: elementi
     CONTRO la pericardite – favorire OMI», STEMI «alto»; alle altre risoluzioni III non era letto). «STE III > II» (Witting 2020, OR 21
     per STEMI; Almansori 2010) descrive un sopraslivellamento del tratto ST, non un punto J isolato: dalla FOTO (errore di lettura
     ± 0,2–0,3 mm) conta solo se III supera II di almeno 0,2 mm e lo ST di III resta ≥ 0,5 mm anche a J+60 (caso 10: III 1,2 / J+60 0,8 contro II 1,0 → valido). Con ST inseriti
     o corretti a mano vale la regola semplice. */
  function steIIIgtII(d, min) {
    const a = st(d, 'III'), b = st(d, 'II'); min = min == null ? 0.5 : min;
    if (a === null || b === null || !(a > b) || a < min) return false;
    const man = d.manual || {};
    if (!d.fotoDaVerificare || man['leads.III.st'] || man['leads.II.st']) return true;
    const a60 = n(L(d, 'III').st60);
    return a - b >= 0.2 - 1e-9 && (a60 === null || a60 >= 0.5);
  }
  function qrsAmp(d, l) {
    const r = amp(d, l, 'r'), s = amp(d, l, 's');
    if (r === null && s === null) return null;
    return (r || 0) + (s || 0);
  }
  function stats(a) {
    if (!a || !a.length) return null;
    const media = a.reduce((x, y) => x + y, 0) / a.length;
    const sd = Math.sqrt(a.reduce((x, y) => x + (y - media) * (y - media), 0) / a.length);
    return { media, sd, min: Math.min.apply(null, a), max: Math.max.apply(null, a), n: a.length };
  }
  function r0(x) { return x === null || x === undefined ? null : Math.round(x); }
  function f1(x) { return x === null || x === undefined ? '—' : (Math.round(x * 10) / 10).toString().replace('.', ','); }
  /* 1.8.3 – MODULO «ONDA T»: misure della T di una derivazione. Ampiezza dalla tabella delle derivazioni (anche corretta a mano),
     morfologia dalla lettura automatica (d.autoT, autoread.js ← ecgpdf.measureBeat): sym = posizione del picco nell'intervallo
     J–fine T, area (mm·ms), w50 = durata sopra metà ampiezza (ms), bif = bifasica, qpp = ampiezza totale del QRS (mm).
     iper = criteri OPERATIVI di T voluminosa e simmetrica (struttura di Meyers/Smith 2025; soglie non pubblicate → TMORF). */
  const TMORF = { tLimb: 2, tPrec: 3, rat: 0.75, mag: 80, sym: 0.67, symFoto: 0.72 };
  function tMorf(d, l) {
    const t = amp(d, l, 't'); if (t === null) return null;
    const a = (d.autoT || {})[l] || {}, r = amp(d, l, 'r'), s = amp(d, l, 's');
    const qrs = a.qpp != null && a.qpp > 0 ? a.qpp : (r !== null || s !== null ? Math.abs(r || 0) + Math.abs(s || 0) : null);
    const rat = qrs !== null && qrs >= 1 ? t / qrs : null;
    const mag = a.area != null && qrs !== null && qrs >= 1 ? a.area / qrs : null;
    const sym = a.sym != null ? a.sym : null;
    const prec = /^V/.test(l);
    const iper = l !== 'aVR' && l !== 'V1' && t >= (prec ? TMORF.tPrec : TMORF.tLimb) && rat !== null && rat >= TMORF.rat && mag !== null && mag >= TMORF.mag &&
      sym !== null && sym <= (d.fotoDaVerificare ? TMORF.symFoto : TMORF.sym) && (a.up == null || a.up >= 40) && (a.down == null || a.down >= 40) && !a.bif;
    return { t, r, s, qrs, rat, mag, sym, w50: a.w50 != null ? a.w50 : null, bif: a.bif || null, iper };
  }
  function f2(x) { return x === null || x === undefined ? '—' : (Math.round(x * 100) / 100).toString().replace('.', ','); }

  function Findings() { this.list = []; }
  Findings.prototype.add = function (cat, id, titolo, livello, dettagli, rif, azione, tag) {
    if (this.has(id)) return;
    const f = { cat, id, titolo, livello, dettagli: dettagli || [], rif: rif || '', azione: azione || '', tag: tag || '' }; this.list.push(f); return f;
  };
  Findings.prototype.has = function (id) { return this.list.some(f => f.id === id); };

  /* =====================================================================
     1. MISURE
     ===================================================================== */
  function misure(d) {
    const r = d.ritmo || {}, iv = d.intervalli || {}, a = d.atri || {};
    const m = {};
    const rrList = (r.rrList || []).map(n).filter(x => x && x > 0);
    const ppList = (r.ppList || []).map(n).filter(x => x && x > 0);
    m.rrStats = stats(rrList);
    m.ppStats = stats(ppList);

    let rr = n(r.rr);
    if (!rr && m.rrStats) rr = m.rrStats.media;
    let fc = n(r.fc);
    if (!fc && rr) fc = 60000 / rr;
    if (!rr && fc) rr = 60000 / fc;
    m.rr = rr; m.fc = fc;

    let pp = n(r.pp);
    if (!pp && m.ppStats) pp = m.ppStats.media;
    m.pp = pp;
    m.fcAtriale = n(r.fcAtriale) || (pp ? 60000 / pp : null);
    // 1.3.4: PP < 170 ms (FC atriale > 350/min) non è fisiologico nemmeno nel flutter: marker P errati
    // (es. inizio e fine della STESSA P invece di P consecutive) → valore scartato e segnalato
    if ((pp && pp < 170) || (m.fcAtriale && m.fcAtriale > 350)) { m.ppErrato = { pp, fa: m.fcAtriale }; m.pp = null; m.fcAtriale = null; m.ppVar = null; }

    m.p = n(iv.p); m.pr = n(iv.pr); m.qrs = n(iv.qrs); m.qt = n(iv.qt);

    if (m.qt && rr) {
      const s = rr / 1000;
      m.qtcBazett = m.qt / Math.sqrt(s);
      m.qtcFridericia = m.qt / Math.cbrt(s);
      m.qtcFramingham = m.qt + 154 * (1 - s);
      m.qtcHodges = m.qt + 1.75 * (fc - 60);
      m.qtc = m.qtcFramingham;
      if (m.qrs && m.qrs >= 120) {
        m.qtModificato = m.qt - 0.485 * m.qrs; // 1.6.2: QT modificato di Bogossian (QT − 0,485 × QRS; Bogossian H et al. Heart Rhythm 2014;11:2273, nato per il BBS; qui applicato come approssimazione a ogni QRS ≥ 120 ms)
        m.qtcModificato = m.qtModificato + 154 * (1 - s);
      }
    }

    const ag = n((d.asse || {}).gradi);
    // 1.9.3 (Daily ECG 33): l'asse proposto dalla lettura automatica (foto/PDF) non è un valore «inserito»
    if (ag !== null) { m.asse = ag; m.asseFonte = d.lowConf && d.lowConf['asse.gradi'] ? 'dalla lettura automatica del tracciato' : 'inserito'; }
    else if (d.asseNonProposto && d.fotoDaVerificare && !Object.keys(d.asseCalc || {}).some(k => n(d.asseCalc[k]) !== null)) {
      // 1.5.7: QRS periferici molto piccoli letti dalla foto → asse non calcolato (instabile), come «asse indeterminato»
      m.asseFonte = 'non determinabile dalla foto (QRS periferici piccoli o incerti)';
    } else {
      // 1.3.0: asse esassiale ai minimi quadrati sulle periferiche disponibili (QRS netto R − Q − S;
      // guadagno √3/2 delle aumentate), con eventuali QRS netti sovrascritti nel calcolatore dell'asse
      const ANGd = { I: 0, II: 60, III: 120, aVR: -150, aVL: -30, aVF: 90 }, ov = d.asseCalc || {};
      let sxx = 0, sxy = 0, syy = 0, bx = 0, by = 0, nl = 0;
      Object.keys(ANGd).forEach(l => {
        let v = n(ov[l]);
        if (v === null) { const r = amp(d, l, 'r'), s = amp(d, l, 's'), q = amp(d, l, 'q'); if (r === null && s === null) return; v = (r || 0) - Math.abs(q || 0) - Math.abs(s || 0); }
        const t = ANGd[l] * Math.PI / 180, k = /^aV/.test(l) ? Math.sqrt(3) / 2 : 1, cx = k * Math.cos(t), cy = k * Math.sin(t);
        sxx += cx * cx; sxy += cx * cy; syy += cy * cy; bx += v * cx; by += v * cy; nl++;
      });
      const det = sxx * syy - sxy * sxy;
      if (nl >= 3 && Math.abs(det) > 1e-9) {
        const ax = (bx * syy - by * sxy) / det, ay = (by * sxx - bx * sxy) / det;
        if (Math.hypot(ax, ay) > 0.05) { m.asse = Math.round(Math.atan2(ay, ax) * 180 / Math.PI); m.asseFonte = 'calcolato (minimi quadrati, ' + nl + ' derivazioni periferiche)'; }
      }
      const rI = amp(d, 'I', 'r'), sI = amp(d, 'I', 's'), rF = amp(d, 'aVF', 'r'), sF = amp(d, 'aVF', 's');
      if (m.asse === undefined && [rI, sI, rF, sF].some(x => x !== null)) {
        const nI = (rI || 0) - (sI || 0), nF = (rF || 0) - (sF || 0);
        if (nI !== 0 || nF !== 0) {
          m.asse = Math.round(Math.atan2(2 * nF, Math.sqrt(3) * nI) * 180 / Math.PI);
          m.asseFonte = 'calcolato da QRS netto in I e aVF';
        }
      }
    }

    /* 1.7.6 – ASSE DELL'ONDA T e ANGOLO QRS-T FRONTALE (richiesta di Cimox, caso 27). Asse della T inserito (stampato
       dall'elettrocardiografo «Assi P-R-T» o letto dal PDF) oppure calcolato come l'asse del QRS: vettore esassiale ai
       minimi quadrati sulle ampiezze della T nelle 6 periferiche (guadagno √3/2 delle aumentate). Con T piccole in tutte
       le periferiche (vettore < 0,5 mm) l'asse è indeterminato. Angolo QRS-T frontale = |asse QRS − asse T|, e
       360° − angolo se > 180° (0–180°; Chua KC et al. J Cardiovasc Electrophysiol 2016; MESA, Walsh 2013). */
    const at = n((d.asse || {}).t);
    if (at !== null) { m.asseT = at > 180 ? at - 360 : at; m.asseTFonte = 'inserito'; }
    else {
      const ANGt = { I: 0, II: 60, III: 120, aVR: -150, aVL: -30, aVF: 90 };
      let sxx = 0, sxy = 0, syy = 0, bx = 0, by = 0, nl = 0, maxT = 0;
      Object.keys(ANGt).forEach(l => {
        const v = amp(d, l, 't'); if (v === null) return;
        const t = ANGt[l] * Math.PI / 180, k = /^aV/.test(l) ? Math.sqrt(3) / 2 : 1, cx = k * Math.cos(t), cy = k * Math.sin(t);
        sxx += cx * cx; sxy += cx * cy; syy += cy * cy; bx += v * cx; by += v * cy; nl++; maxT = Math.max(maxT, Math.abs(v));
      });
      const det = sxx * syy - sxy * sxy;
      // T lette dalla FOTO: controllo di coerenza delle periferiche (Einthoven II = I + III; Goldberger aVR + aVL + aVF = 0)
      // – una T misurata male (traccia tagliata, battito spurio) dà un asse falso (caso 26, copia della chat: aVF −4 mm)
      const tv = l => amp(d, l, 't'), tolT = Math.max(0.8, 0.3 * maxT);
      const incoer = d.fotoDaVerificare && ((tv('I') !== null && tv('II') !== null && tv('III') !== null && Math.abs(tv('II') - tv('I') - tv('III')) > tolT) ||
        (tv('aVR') !== null && tv('aVL') !== null && tv('aVF') !== null && Math.abs(tv('aVR') + tv('aVL') + tv('aVF')) > tolT));
      if (incoer) m.asseTFonte = 'indeterminato: T delle periferiche lette dalla foto incoerenti (Einthoven/Goldberger)';
      else if (nl >= 3 && Math.abs(det) > 1e-9) {
        const ax = (bx * syy - by * sxy) / det, ay = (by * sxx - bx * sxy) / det, mag = Math.hypot(ax, ay);
        if (mag >= 0.5 && maxT >= 0.8) { m.asseT = Math.round(Math.atan2(ay, ax) * 180 / Math.PI); m.asseTMag = mag; m.asseTFonte = 'calcolato (minimi quadrati sulle T di ' + nl + ' periferiche)'; }
        else m.asseTFonte = 'indeterminato: T piccole in tutte le periferiche';
      }
    }
    if (m.asseT !== undefined && m.asse !== undefined && m.asse !== null) {
      let a = Math.abs(m.asse - m.asseT) % 360; if (a > 180) a = 360 - a;
      m.angoloQRST = Math.round(a);
    }

    if (m.rrStats && rrList.length >= 3) {
      const s = m.rrStats;
      m.rrVar = s.max - s.min;
      m.regolaritaAuto = (s.max - s.min) > Math.max(120, 0.15 * s.media) ? 'irregolare' : 'regolare';
    }
    if (m.ppStats && ppList.length >= 3 && !m.ppErrato) m.ppVar = m.ppStats.max - m.ppStats.min;

    // coerenza: con conduzione 1:1 la frequenza atriale deve coincidere con quella ventricolare
    if (m.fcAtriale && m.fc && r.rapportoPQRS === '1:1' && Math.abs(m.fcAtriale - m.fc) > 0.25 * m.fc) m.ppIncoerente = true;

    const dep = n(a.ptfDepth), dur = n(a.ptfDur);
    if (dep !== null && dur !== null) m.ptfv1 = Math.abs(dep) * dur / 1000; // mm·s
    m.qtMm = m.qt ? m.qt / (1000 / (n((d.tecnica || {}).velocita) || 25)) : null;
    return m;
  }

  /* =====================================================================
     2. RITMO
     ===================================================================== */
  function analizzaRitmo(d, m, F, ctx) {
    const r = d.ritmo || {};
    const hr = m.fc;
    const qrs = m.qrs;
    const wide = qrs !== null && qrs >= 120;
    const P = r.ondeP || '';
    const reg = r.regolarita || m.regolaritaAuto || '';
    const rap = r.rapportoPQRS || '';
    ctx.wide = wide;

    if (r.fv) {
      ctx.ritmo = 'fv';
      F.add(CAT.RITMO, 'fv', 'Fibrillazione ventricolare', LIV.CRIT,
        ['Attività elettrica caotica senza QRS identificabili.'],
        'ERC 2025; ESC 2022 VA', 'Arresto cardiaco: defibrillazione immediata secondo algoritmo ALS.', 'arresto');
      return;
    }
    // 1.9.0 (modulo «Aritmie»): flutter ventricolare – onda sinusoidale regolare ~250–350/min senza distinzione QRS/ST/T
    if (r.flutterV) {
      ctx.ritmo = 'flutter-v';
      F.add(CAT.RITMO, 'flutter-v', 'Flutter ventricolare', LIV.CRIT,
        ['Oscillazioni regolari, ampie e sinusoidali (frequenza ≈ 250–350/min) senza distinzione tra QRS, segmento ST e onda T; nessuna onda P.',
          'Transizione frequente verso la fibrillazione ventricolare; emodinamicamente equivale a un arresto cardiaco.'],
        'ERC 2025 ALS; Zeppenfeld K et al. ESC 2022 VA', 'Arresto cardiaco: defibrillazione immediata secondo l\'algoritmo ALS (ritmo defibrillabile).', 'arresto');
      return;
    }
    if (r.torsione) {
      ctx.ritmo = 'tdp';
      F.add(CAT.RITMO, 'tdp', 'Tachicardia ventricolare polimorfa / torsione di punta', LIV.CRIT,
        ['QRS polimorfi con rotazione dell\'asse attorno alla linea isoelettrica.',
          m.qtc ? 'QTc (Framingham) ' + r0(m.qtc) + ' ms.' : 'Valuta il QT dei battiti sinusali.'],
        'ESC 2022 VA', 'Magnesio solfato EV, correzione K+ e Mg2+, sospendere farmaci che allungano il QT; defibrillazione se instabile.');
      return;
    }
    if (m.ppErrato) {
      F.add(CAT.QUALITA, 'pp-errato', 'Intervallo PP non plausibile (scartato)', LIV.MOD,
        [(m.ppErrato.pp ? 'PP ' + r0(m.ppErrato.pp) + ' ms' : 'Frequenza atriale inserita') + (m.ppErrato.fa ? ' (FC atriale ' + r0(m.ppErrato.fa) + '/min)' : '') + ': sotto 170 ms (oltre 350/min) non è fisiologico, nemmeno nel flutter.',
          'Probabile marcatura dell\'inizio e della fine della stessa P: il PP si misura tra l\'inizio di due onde P CONSECUTIVE (una per battito). Correggi nella scheda Ritmo o rifai «Marca P».'], '');
    }
    if (hr === null) {
      F.add(CAT.QUALITA, 'no-fc', 'Frequenza cardiaca non disponibile', LIV.INFO,
        ['Misura almeno un intervallo RR (calibro) o inserisci la FC.']);
    }

    // Pacemaker
    if (['ventricolare', 'bicamerale', 'biventricolare'].includes(r.pacing)) {
      ctx.ritmo = 'paced'; ctx.paced = true;
      F.add(CAT.RITMO, 'paced', 'Ritmo da pacemaker (stimolazione ' + r.pacing + ')', LIV.MOD,
        ['Spike di stimolazione seguiti da QRS stimolato' + (hr ? ', FC ' + r0(hr) + '/min' : '') + '.',
          r.pacing === 'biventricolare' ? 'Stimolazione BiV: Sgarbossa non validato.' : 'Ischemia: applicare Sgarbossa / Smith-modified Sgarbossa (STEMI-equivalente per ACC 2022).'],
        'ESC 2021 Pacing; ACC 2022 ECDP');
      if (r.pmNoCattura) F.add(CAT.RITMO, 'pm-cattura', 'Pacemaker: perdita di cattura', LIV.CRIT,
        ['Spike non seguiti da depolarizzazione.'], 'ESC 2021 Pacing', 'Verificare soglia, elettrolita, dislocazione elettrocatetere; pacing temporaneo/epicardico se dipendente.');
      if (r.pmNoSensing) F.add(CAT.RITMO, 'pm-sensing', 'Pacemaker: undersensing', LIV.ALTO,
        ['Spike che cadono indipendentemente dall\'attività intrinseca (rischio R-su-T).'], 'ESC 2021 Pacing', 'Controllo del dispositivo / riprogrammazione sensibilità.');
      return;
    }
    if (r.pacing === 'atriale') {
      F.add(CAT.RITMO, 'paced-a', 'Stimolazione atriale (AAI/DDD con conduzione spontanea)', LIV.MOD,
        ['Spike atriali seguiti da onda P e QRS condotto.'], 'ESC 2021 Pacing');
      ctx.pacingAtriale = true;
    }

    // Fibrillazione atriale
    if (P === 'fibrillazione' || (P === 'assenti' && reg === 'irregolare' && !wide) || (P === 'assenti' && reg === 'irregolare' && wide && hr && hr <= 200)) {
      ctx.ritmo = 'fa';
      if (wide && hr && hr > 200 && (r.ondaDelta || r.qrsVariabili)) {
        F.add(CAT.RITMO, 'fa-wpw', 'Fibrillazione atriale pre-eccitata (WPW)', LIV.CRIT,
          ['Ritmo irregolarmente irregolare, QRS larghi e variabili, FC > 200/min.'],
          'ESC 2019 SVT; ESC 2024 FA',
          'EVITARE bloccanti del nodo AV (adenosina, beta-bloccanti, Ca-antagonisti, digossina, amiodarone EV). Cardioversione elettrica se instabile; procainamide/ibutilide se stabile.');
        return;
      }
      if (reg === 'regolare' && hr && hr < 60) {
        F.add(CAT.RITMO, 'fa-bav', 'FA con risposta ventricolare REGOLARE e lenta', LIV.CRIT,
          ['In FA la risposta regolare lenta suggerisce BAV completo con ritmo di scappamento.',
            'Considerare tossicità digitalica.'], 'ESC 2024 FA; ACC/AHA/HRS 2018',
          'Dosare digossinemia, K+; valutare pacing.');
        return;
      }
      let t = 'Fibrillazione atriale', id = 'fa';
      if (hr && hr > 100) { t = 'Fibrillazione atriale a risposta ventricolare rapida'; id = 'fa-rvr'; }
      else if (hr && hr < 60) { t = 'Fibrillazione atriale a bassa risposta ventricolare'; id = 'fa-slow'; }
      F.add(CAT.RITMO, id, t, LIV.ALTO,
        (d.autoAF && !(d.manual || {})['ritmo.ondeP'] ? ['Proposta dalla lettura automatica: RR irregolarmente irregolari ' + r0(d.autoAF.min) + '–' + r0(d.autoAF.max) + ' ms su ' + d.autoAF.n + ' intervalli (RMSSD normalizzato ' + String(d.autoAF.nrmssd).replace('.', ',') + ', ' + d.autoAF.pnn50 + '% delle differenze successive > 50 ms), nessuna onda P organizzata. Verifica la linea di base (onde f) e l\'assenza di P; DD: flutter a conduzione variabile, tachicardia atriale multifocale, extrasistolia frequente, aritmia sinusale marcata con P non viste.'] : []).concat(['Assenza di onde P organizzate, linea di base fibrillatoria, RR irregolarmente irregolari' + (hr ? ', FC media ' + r0(hr) + '/min' : '') + '.',
          'Obiettivo controllo frequenza iniziale (lenient): FC a riposo < 110/min (ESC 2024).']),
        'ESC 2024 FA', 'Valutare stabilità emodinamica, CHA2DS2-VA, anticoagulazione; nel post-cardiochirurgia FA post-operatoria (POAF) frequente.');
      if (hr && hr >= 150) F.add(CAT.RITMO, 'fa-150', 'Risposta ventricolare ≥ 150/min', LIV.CRIT, ['Rischio di instabilità emodinamica.'], 'ESC 2024 FA', 'Cardioversione elettrica sincronizzata se instabile.');
      return;
    }

    // Flutter atriale
    if (P === 'flutter') {
      ctx.ritmo = 'flutter';
      const cond = (m.fcAtriale && hr) ? Math.round(m.fcAtriale / hr) : null;
      let t = 'Flutter atriale', id = 'flutter';
      if (hr && hr > 100) { t = 'Flutter atriale a risposta ventricolare rapida'; id = 'flutter-rvr'; }
      else if (hr && hr < 60) { t = 'Flutter atriale a bassa risposta ventricolare'; id = 'flutter-slow'; }
      F.add(CAT.RITMO, id, t, LIV.ALTO,
        ['Onde F a "dente di sega" (tipico: negative in II, III, aVF; positive in V1)' + (m.fcAtriale ? ', frequenza atriale ' + r0(m.fcAtriale) + '/min' : '') + '.',
          cond ? 'Conduzione AV stimata ' + cond + ':1' + (reg === 'irregolare' ? ' (variabile)' : '') + '.' : 'Una FC regolare ~150/min deve far sospettare flutter 2:1.'],
        'ESC 2019 SVT; ESC 2024 FA', 'Stessa gestione antitrombotica della FA.');
      if (cond === 1) F.add(CAT.RITMO, 'flutter-11', 'Flutter con conduzione 1:1', LIV.CRIT, ['Frequenza ventricolare = atriale: rischio di collasso emodinamico.'], 'ESC 2019 SVT', 'Cardioversione elettrica sincronizzata.');
      return;
    }

    // Tachicardia atriale multifocale / pacemaker migrante
    if (P === 'multiformi') {
      ctx.ritmo = 'mat';
      if (hr && hr > 100) F.add(CAT.RITMO, 'mat', 'Tachicardia atriale multifocale', LIV.ALTO,
        ['≥ 3 morfologie di onda P, PR variabile, ritmo irregolare, FC > 100/min.'],
        'ESC 2019 SVT', 'Trattare la causa (BPCO, ipossiemia, ipoMg, teofillina).');
      else F.add(CAT.RITMO, 'wap', 'Pacemaker atriale migrante', LIV.MOD,
        ['≥ 3 morfologie di onda P con FC ≤ 100/min.'], 'AHA/ACCF/HRS 2009');
      return;
    }

    // 1.9.0: tachicardia giunzionale (JET) – QRS stretti > 100/min con P dissociate (o retrograde con conduzione VA variabile):
    // automatismo della giunzione; nel post-cardiochirurgia (soprattutto pediatrico) è la tachiaritmia giunzionale tipica
    if (!wide && hr && hr > 100 && rap === 'dissociazione') {
      ctx.ritmo = 'giunz-tachi';
      F.add(CAT.RITMO, 'giunz-tachi', 'Tachicardia giunzionale (ectopica/focale, JET)', LIV.ALTO,
        ['QRS stretti (uguali a quelli del ritmo di base), FC ' + r0(hr) + '/min, onde P dissociate (frequenza atriale ' + (m.fcAtriale ? r0(m.fcAtriale) + '/min, ' : '') + 'inferiore alla ventricolare) o retrograde: dissociazione AV senza blocco.',
          'Cause: post-cardiochirurgia (prime 24–72 h), tossicità digitalica, miocardite, ischemia, catecolamine. DD: TRNAV (P retrograde 1:1), tachicardia atriale con BAV.'],
        'Brugada J et al. ESC 2019 SVT', 'Ridurre catecolamine, correggere Mg2+/K+, ipotermia moderata, amiodarone; pacing atriale a frequenza superiore per ripristinare la sincronia AV (post-cardiochirurgia).');
      return;
    }

    // Tachicardia a QRS largo
    const sinus1to1 = P === 'sinusali' && (rap === '1:1' || rap === '');
    if (wide && hr && hr > 100 && !sinus1to1 && P !== 'ectopiche') {
      ctx.ritmo = 'tcl';
      tachicardiaQRSlargo(d, m, F, ctx);
      return;
    }

    // 1.9.0 (modulo «Aritmie», sicurezza): tachicardia a QRS largo con P lette AUTOMATICAMENTE prima di ogni QRS. A frequenze
    // elevate la T del battito precedente cade dove ci si aspetta la P (TV sintetica a 170/min letta «tachicardia sinusale»):
    // la diagnosi di tachicardia sinusale con disturbo di conduzione resta, ma la diagnosi differenziale con la TV viene
    // calcolata e mostrata, con l'avviso di verificare che le P siano vere
    if (P === 'sinusali' && wide && hr && hr > 100 && !(d.manual || {})['ritmo.ondeP'] && (d.lowConf || {})['ritmo.ondeP']) {
      const T = valutaTCL(d, m, ctx); T.pAuto = true; ctx.tclInfo = T;
      const nTV = T.alg.filter(a => a.esito === 'TV').length;
      F.add(CAT.RITMO, 'tcl-p', 'Tachicardia a QRS largo con onde P lette dalla foto: verifica che siano P vere (non la T precedente)' + (nTV ? ' – ' + nTV + ' algoritm' + (nTV > 1 ? 'i' : 'o') + ' TV/TSV positiv' + (nTV > 1 ? 'i' : 'o') + ' per TV' : ''), LIV.ALTO,
        ['FC ' + r0(hr) + '/min, QRS ' + r0(m.qrs) + ' ms: se ogni QRS è preceduto da una P sinusale con PR costante si tratta di tachicardia sinusale con disturbo di conduzione intraventricolare.',
          'A frequenze elevate la T del battito precedente può simulare una P: cerca P dissociate, battiti di cattura/fusione, confronta con l\'ECG in ritmo sinusale.',
          'Diagnosi differenziale automatica TV/TSV: ' + T.alg.map(a => a.nome.replace(/ \(.*/, '') + ' ' + (a.esito === 'TV' ? 'TV' : a.esito === 'TSV' ? 'TSV' : 'n.c.')).join(', ') + ' (i criteri morfologici sono validati nelle tachicardie, non nel ritmo sinusale con blocco di branca).'],
        'Zeppenfeld K et al. ESC 2022 VA; Brugada J et al. ESC 2019 SVT', 'In caso di dubbio trattare come TV (ESC 2022).');
    }

    // Ritmi sinusali
    if (P === 'sinusali') {
      ctx.ritmo = 'sinusale';
      if (hr !== null) {
        if (hr < 60) {
          F.add(CAT.RITMO, 'bradi-sin', 'Bradicardia sinusale', hr < 40 ? LIV.ALTO : LIV.MOD,
            ['Onde P sinusali (positive in I, II, aVF; negative in aVR), FC ' + r0(hr) + '/min.',
              'Per le linee guida ACC/AHA/HRS 2018 la bradicardia clinicamente rilevante è < 50/min.'],
            'AHA/ACCF/HRS 2009; ACC/AHA/HRS 2018');
        } else if (hr <= 100) {
          F.add(CAT.RITMO, 'sinusale', 'Ritmo sinusale', LIV.NORM, ['FC ' + r0(hr) + '/min, onde P sinusali.'], 'AHA/ACCF/HRS 2009');
        } else {
          F.add(CAT.RITMO, 'tachi-sin', 'Tachicardia sinusale', hr > 150 ? LIV.ALTO : LIV.MOD,
            ['FC ' + r0(hr) + '/min con onde P sinusali.', hr > 150 ? 'FC > 150/min con P "sinusali": escludere tachicardia atriale o flutter 2:1.' : 'Ricercare la causa (dolore, ipovolemia, febbre, anemia, sepsi, EP, tamponamento).'],
            'AHA/ACCF/HRS 2009');
        }
      }
      if (m.ppIncoerente) {
        F.add(CAT.QUALITA, 'pp-incoerente', 'Intervallo PP incoerente con la frequenza cardiaca', LIV.MOD,
          ['FC atriale ' + r0(m.fcAtriale) + '/min con FC ventricolare ' + r0(m.fc) + '/min e conduzione 1:1: i marker P o il valore PP sono errati (o residui di un tracciato precedente).',
            'Aritmia sinusale e frequenza atriale non valutate. Ricontrolla i marker P nella scheda ECG.'], '');
      } else if ((m.ppVar && m.ppVar > 120) || r.aritmiaSinusale) {
        F.add(CAT.RITMO, 'aritmia-sin', 'Aritmia sinusale', LIV.NORM,
          ['Variazione dei cicli PP' + (m.ppVar ? ' di ' + r0(m.ppVar) + ' ms' : '') + ' (> 120 ms o > 10%).'], 'AHA/ACCF/HRS 2009');
      }
      return;
    }

    // Ritmo atriale ectopico / tachicardia atriale
    if (P === 'ectopiche') {
      ctx.ritmo = 'atriale';
      if (hr && hr > 100) F.add(CAT.RITMO, 'ta', 'Tachicardia atriale focale', LIV.ALTO,
        ['Onde P a morfologia non sinusale prima di ogni QRS, FC ' + r0(hr) + '/min (tachicardia a RP lungo).'],
        'ESC 2019 SVT', 'DD: TRNAV atipica, PJRT. Manovre vagali/adenosina a scopo diagnostico.');
      else F.add(CAT.RITMO, 'ectopico', 'Ritmo atriale ectopico', LIV.MOD,
        ['Onde P non sinusali (es. negative in II, III, aVF) condotte 1:1' + (hr ? ', FC ' + r0(hr) + '/min' : '') + '.'], 'AHA/ACCF/HRS 2009');
      return;
    }

    // P assenti o retrograde
    if (P === 'assenti' || P === 'retrograde') {
      if (!wide) {
        ctx.ritmo = 'giunzionale';
        if (hr === null) return;
        if (hr > 100) {
          ctx.ritmo = 'tsv';
          const rp = n(r.rp);
          let tipo = 'Meccanismo non determinabile senza analisi di P.';
          ctx.tsvTipo = null;
          if (P === 'assenti') { tipo = 'P non visibili (nascoste nel QRS) o pseudo-r′ in V1 / pseudo-S in inferiori: tipico della TRNAV (rientro nodale tipico).'; ctx.tsvTipo = 'avnrt'; }
          if (r.pseudoR) { tipo = 'Pseudo-r′ in V1 e/o pseudo-S in II, III, aVF (P retrograda alla fine del QRS, RP < 70 ms): TRNAV tipica (slow-fast) – specificità elevata.'; ctx.tsvTipo = 'avnrt'; }
          if (rp !== null && P === 'retrograde') {
            if (rp < 70) { tipo = 'RP < 70 ms: favorisce TRNAV tipica (slow-fast).'; ctx.tsvTipo = 'avnrt'; }
            else if (m.pr !== null && rp < m.pr) { tipo = 'RP ≥ 70 ms e RP < PR (RP corto): favorisce TRAV ortodromica (via accessoria).'; ctx.tsvTipo = 'avrt'; }
            else { tipo = 'RP > PR (RP lungo): DD tachicardia atriale, TRNAV atipica, PJRT.'; ctx.tsvTipo = 'rp-lungo'; }
          }
          if (reg === 'regolare' && hr >= 140 && hr <= 160) tipo += ' FC ~150/min: escludere flutter 2:1.';
          F.add(CAT.RITMO, 'tsv', 'Tachicardia sopraventricolare (parossistica)', LIV.ALTO,
            ['Tachicardia regolare a QRS stretto, FC ' + r0(hr) + '/min.', tipo],
            'ESC 2019 SVT', 'Manovre vagali (Valsalva modificata), poi adenosina EV; cardioversione se instabile.');
        } else if (hr < 40) {
          F.add(CAT.RITMO, 'giunz-bradi', 'Bradicardia giunzionale (sospetta)', LIV.CRIT,
            ['QRS stretti senza onde P precedenti, FC ' + r0(hr) + '/min (< 40).'],
            'ACC/AHA/HRS 2018', 'Valutare farmaci (beta-bloccanti, digossina, amiodarone), K+, ischemia; pacing se sintomatico.');
        } else if (hr <= 60) {
          F.add(CAT.RITMO, 'giunz', 'Ritmo giunzionale di scappamento (sospetto)', LIV.ALTO,
            ['QRS stretti, P assenti o retrograde, FC ' + r0(hr) + '/min (40–60).'], 'AHA/ACCF/HRS 2009');
        } else {
          F.add(CAT.RITMO, 'giunz-acc', 'Ritmo giunzionale accelerato (sospetto)', LIV.ALTO,
            ['QRS stretti, P assenti o retrograde, FC ' + r0(hr) + '/min (61–100).',
              'Cause: tossicità digitalica, post-cardiochirurgia, miocardite, ischemia inferiore.'], 'AHA/ACCF/HRS 2009');
        }
        return;
      }
      // QRS largo senza P, FC ≤ 100
      ctx.ritmo = 'ventricolare';
      if (hr === null) {
        F.add(CAT.RITMO, 'qrs-largo', 'Ritmo a QRS largo', LIV.CRIT, ['QRS ≥ 120 ms senza onde P identificabili.'], 'AHA/ACCF/HRS 2009');
      } else if (hr < 40) {
        F.add(CAT.RITMO, 'idiov', 'Ritmo idioventricolare', LIV.CRIT,
          ['QRS larghi, P assenti/dissociate, FC ' + r0(hr) + '/min (< 40): scappamento ventricolare.'],
          'ACC/AHA/HRS 2018', 'Non sopprimere il ritmo di scappamento; pacing temporaneo.');
      } else {
        F.add(CAT.RITMO, 'riva', 'Ritmo idioventricolare accelerato (RIVA)', LIV.ALTO,
          ['QRS larghi, FC ' + r0(hr) + '/min (40–100/120).', 'Frequente dopo riperfusione coronarica; in genere benigno e autolimitato.'],
          'AHA/ACCF/HRS 2009');
      }
      return;
    }

    // 1.6.2 (caso 20: ritmo sinusale con BBDx + EAS letto «Ritmo a QRS largo — onde P da definire»): con lettura
    // automatica, ritmo regolare e FC ≤ 100/min senza P riconosciute dalla foto si propone la diagnosi più probabile
    // (ritmo sinusale con disturbo di conduzione) con la diagnosi differenziale, come per il QRS stretto
    const autoNoP = !P && d.autoConf && (d.autoConf.ritmo === 'bassa' || d.autoConf.ritmo === 'insufficiente') && !(d.manual || {})['ritmo.regolarita'];
    if (wide && hr !== null && !(autoNoP && reg !== 'irregolare' && hr <= 100)) {
      F.add(CAT.RITMO, 'qrs-largo', 'Ritmo a QRS largo — onde P da definire', LIV.ALTO,
        ['QRS ≥ 120 ms' + (hr ? ', FC ' + r0(hr) + '/min' : '') + '. Indica le onde P (sinusali, assenti, dissociate…) per classificare il ritmo.',
          'Con P sinusali condotte 1:1 si tratta di ritmo sinusale con disturbo di conduzione intraventricolare.'], 'AHA/ACCF/HRS 2009');
    } else if (!P && hr !== null && d.autoConf && (d.autoConf.ritmo === 'bassa' || d.autoConf.ritmo === 'insufficiente') && !(d.manual || {})['ritmo.regolarita']) {
      // 1.5.0 (sicurezza): ritmo letto automaticamente con affidabilità bassa (onde P non riconosciute, battiti
      // persi o in più): nessuna classificazione automatica (foto 9: falso «irregolarmente irregolare»)
      ctx.ritmo = 'nc';
      // 1.5.7 (richiesta di Cimox: «non voglio più vedere ritmo non classificato»): titolo descrittivo con ciò che è
      // stato letto (regolarità, QRS, FC) e ciò che manca (onde P), invece di una formula generica
      const qrsTxt = m.qrs !== null ? (m.qrs >= 120 ? 'a QRS largo' : 'a QRS stretto') : '';
      // 1.5.8: sempre una DIAGNOSI PIÙ PROBABILE con la diagnosi differenziale (richiesta di Cimox 29/11)
      const wideNc = m.qrs !== null && m.qrs >= 120;
      // 1.6.2 (caso 21: «flutter 2:1 da escludere» con FC 151 contata sul testo stampato): con lettura della foto di
      // qualità < 60 o derivazioni non assegnabili il flutter non viene proposto (la FC stessa è da verificare)
      const lowQ = !!(d.autoConf && (d.autoConf.unrel || (d.autoConf.q != null && d.autoConf.q < 60) || d.autoConf.livello === 'insufficiente'));
      const prob = reg === 'irregolare'
        ? (wideNc ? 'FA o flutter a conduzione variabile con QRS largo (DD: extrasistoli ventricolari frequenti, TA multifocale)' : 'più probabile FA o flutter/tachicardia atriale a conduzione variabile (DD: TA multifocale, extrasistoli frequenti, aritmia sinusale marcata)')
        : hr >= 140 && hr <= 160 && !wideNc && !lowQ ? 'tachicardia regolare: flutter atriale 2:1 da escludere (onde F nascoste nella T/QRS), tachicardia sinusale o TPSV'
        : hr > 100 && lowQ && !wideNc ? 'tachicardia regolare (FC dalla foto di qualità bassa: contala sul tracciato), più probabile tachicardia sinusale; DD: tachicardia atriale, TPSV'
        : hr > 100 ? (wideNc ? 'tachicardia regolare a QRS largo: considerare TV fino a prova contraria (DD: TSV con aberranza)' : 'più probabile tachicardia sinusale (P nella T precedente?); DD: tachicardia atriale, flutter 2:1, TPSV')
        : hr < 60 ? (wideNc ? 'più probabile bradicardia sinusale con disturbo di conduzione intraventricolare (P non riconosciute dalla foto); DD: ritmo giunzionale o idioventricolare, BAV 2:1 con P nascoste' : 'più probabile bradicardia sinusale (P non riconosciute dalla foto); DD: ritmo giunzionale, BAV 2:1 con P nascoste')
        : wideNc ? 'più probabile ritmo sinusale con disturbo di conduzione intraventricolare (P non riconosciute dalla foto: cercale prima del QRS in II e V1); DD: ritmo giunzionale con blocco di branca, ritmo idioventricolare accelerato'
        : 'più probabile ritmo sinusale (P non riconosciute dalla foto); DD: ritmo atriale ectopico o giunzionale';
      ctx.ritmoNcIrr = reg === 'irregolare';
      F.add(CAT.RITMO, 'ritmo-nc', ('Ritmo ' + (reg === 'irregolare' ? 'irregolare' : reg === 'regolare' ? 'regolare' : '') + (qrsTxt ? ' ' + qrsTxt : '')).replace(/ +/g, ' ').trim() + ', FC ' + r0(hr) + '/min: ' + prob + ' – onde P da verificare', LIV.MOD,
        ['FC ' + r0(hr) + '/min dalla lettura automatica.' + (m.rrStats && m.rrStats.n > 2 ? ' RR ' + r0(m.rrStats.min) + '–' + r0(m.rrStats.max) + ' ms' + (reg === 'irregolare' ? ': variabili (battito perso/in più nella lettura? oppure FA/extrasistoli)' : '') + '.' : ''),
          'Indica le onde P (sinusali, assenti, flutter…) e la regolarità nella scheda Ritmo, oppure usa «Marca R / Marca P»: il referto si aggiorna subito.'], 'AHA/ACCF/HRS 2009');
    } else if (!P && reg === 'irregolare' && hr !== null) {
      ctx.ritmo = 'irregolare';
      F.add(CAT.RITMO, 'irr-nop', 'Ritmo irregolarmente irregolare — onde P da definire', LIV.ALTO,
        ['RR irregolari' + (m.rrVar ? ' (variabilità ' + r0(m.rrVar) + ' ms)' : '') + ', FC ' + r0(hr) + '/min, onde P non identificate.',
          'Senza onde P organizzate è compatibile con fibrillazione atriale; DD: flutter a conduzione variabile, tachicardia atriale multifocale, extrasistolia frequente.'],
        'ESC 2024 FA', 'Specifica la morfologia delle onde P nella scheda Ritmo per la classificazione definitiva.');
    } else if (!P) {
      F.add(CAT.QUALITA, 'no-p', 'Morfologia delle onde P non specificata', LIV.INFO, ['Indica le onde P per classificare il ritmo.']);
    }
  }

  /* ---------- Tachicardia a QRS largo: Brugada, Vereckei, Basel, Pava ---------- */
  /* 1.9.0 (modulo «Aritmie», richiesta di Cimox del 27/12): criteri CALCOLATI DALLA LETTURA AUTOMATICA (d.autoQRS, ecgpdf.js
     measureBeat) per gli algoritmi validati della tachicardia a QRS largo; un criterio spuntato/tolto a mano nella scheda
     Ritmo (d.manual['tcl.…']) prevale sempre sul valore automatico. Valori null = non valutabile dalla lettura.
       • Brugada P et al., Circulation 1991;83:1649 (4 passi; sens 98,7%, spec 96,5% nell'originale, più bassa nelle validazioni)
       • Vereckei A et al., Heart Rhythm 2008;5:89 (algoritmo aVR, 4 passi; accuratezza 91,5% nell'originale)
       • Pava LF et al., Heart Rhythm 2010;7:922 (R-wave peak time in II ≥ 50 ms: sens 93%, spec 99%)
       • Jastrzębski M et al., Europace 2016;18:578 (VT score: ≥ 3 punti spec 99,6%, ≥ 4 punti spec 100%)
       • Moccetti F et al., JACC Clin Electrophysiol 2022;8:831 (Basilea: ≥ 2 su 3 → TV; validazione sens 93%, spec 90%)
       • Wellens HJJ 1978 (QRS > 140 ms tipo BBDx, > 160 ms tipo BBS; asse −90°/±180°); Zeppenfeld K et al., ESC 2022 VA
     Le misure dalla foto hanno un errore di ± 10–20 ms: i criteri temporali vicini alla soglia sono segnalati come «al limite». */
  function tclAuto(d) {
    const A = d.autoQRS || {}, out = {};
    const has = l => !!A[l];
    const Rr = l => amp(d, l, 'r') || 0, Ss = l => amp(d, l, 's') || 0;
    const lim = (v, t) => v !== null && Math.abs(v - t) <= 10 ? ' (al limite: errore di lettura ± 10 ms)' : '';
    const precL = PREC.filter(has);
    if (precL.length >= 5) {
      const rsL = precL.filter(l => A[l].rs !== null && Rr(l) >= 1 && Ss(l) >= 1);
      out.assenzaRS = { v: rsL.length === 0, val: rsL.length ? 'complessi RS in ' + rsL.join(', ') : 'nessun complesso RS in ' + precL.join(', ') };
      if (rsL.length) { const mxL = rsL.reduce((a, b) => A[b].rs > A[a].rs ? b : a); out.rs100 = { v: A[mxL].rs > 100, val: 'intervallo RS massimo ' + r0(A[mxL].rs) + ' ms in ' + mxL + lim(A[mxL].rs, 100) }; }
      if (precL.length === 6) {
        const pos = l => Rr(l) >= 3 && Ss(l) < Math.max(1, 0.2 * Rr(l)), neg = l => Rr(l) < 1 && Ss(l) >= 3;
        const cP = PREC.every(pos), cN = PREC.every(neg);
        out.concordanza = { v: cP || cN, val: cP ? 'concordanza POSITIVA (R monofasiche V1–V6)' : cN ? 'concordanza NEGATIVA (QS V1–V6)' : 'assente' };
      }
    }
    if (has('aVR')) {
      const a = A.aVR, r = Rr('aVR'), s = Ss('aVR');
      const iR = a.iAmp === null || a.iAmp === undefined || a.iAmp >= 0.8 * r; // la deflessione iniziale è la R (non una piccola r seguita da R′)
      out.inizR_aVR = { v: a.iPol > 0 && r >= 1 && r >= s && iR, val: a.iPol > 0 ? (r >= s ? 'R iniziale dominante (' + f1(r) + ' mm)' : 'r iniziale piccola (' + f1(r) + ' mm) seguita da S') : 'inizio negativo (q/Q/QS)' };
      if (a.iDur !== null) out.rq40_aVR = { v: a.iDur > 40, val: (a.iPol > 0 ? 'r' : 'q') + ' iniziale ' + r0(a.iDur) + ' ms' + lim(a.iDur, 40) };
      if (s > r) out.notch_aVR = { v: !!a.nDesc, val: a.nDesc ? 'incisura sulla branca discendente' : 'branca discendente senza incisura' };
      if (a.vi !== null && a.vt !== null && a.vt > 0.1) out.vivt = { v: a.vi / a.vt <= 1, val: 'vi ' + f1(a.vi) + ' / vt ' + f1(a.vt) + ' mm = ' + f1(a.vi / a.vt) };
      if (a.ttfp !== null) out.ttfpAVR = { v: a.ttfp > 40, val: r0(a.ttfp) + ' ms' + lim(a.ttfp, 40) };
    }
    if (has('II') && A.II.ttfp !== null) { const t = A.II.ttfp; out.ttfpII = { v: t > 40, val: r0(t) + ' ms' + lim(t, 40) }; out.rwptII = { v: t >= 50, val: r0(t) + ' ms' + lim(t, 50) }; }
    if (has('V1')) {
      const a = A.V1, r = Rr('V1'), s = Ss('V1');
      const iR = a.iAmp === null || a.iAmp === undefined || a.iAmp >= 0.8 * r;
      out.v1InitR = { v: a.iPol > 0 && r >= 1 && r >= s && iR, val: a.iPol > 0 ? (r >= s && iR ? 'R iniziale (' + f1(r) + ' mm)' : r >= s ? 'r iniziale piccola seguita da R′ (rsR′)' : 'r iniziale piccola') : 'inizio negativo' };
      if (s > r) out.notchSV1 = { v: !!a.nDesc, val: a.nDesc ? 'S incisa' : 'S senza incisura' };
    }
    const r40 = ['V1', 'V2'].filter(l => has(l) && A[l].iPol > 0 && A[l].iDur !== null && A[l].iDur > 40);
    if (has('V1') || has('V2')) out.r40V12 = { v: r40.length > 0, val: r40.length ? 'r iniziale > 40 ms in ' + r40.join(', ') : 'r iniziale ≤ 40 ms o assente' };
    // passo 4 di Brugada: criteri morfologici in V1–V2 E in V6
    if (has('V1') && has('V6')) {
      const tipoBBD = Rr('V1') > Ss('V1');
      let v12 = false, v6 = false, tv12 = '', tv6 = '';
      if (tipoBBD) {
        const a = A.V1; const rsr = a.iPol > 0 && a.iAmp !== null && a.iAmp !== undefined && a.iAmp < 0.8 * Rr('V1'); const mono = Ss('V1') < 0.5 && !rsr, qR = a.iPol < 0 && Rr('V1') >= 3;
        v12 = mono || qR; tv12 = mono ? 'R monofasica in V1' : qR ? 'qR in V1' : 'rsR′ tipico (TSV)';
        const rs6 = Rr('V6') < Ss('V6'), qs6 = Rr('V6') < 1 && Ss('V6') >= 1; v6 = rs6 || qs6; tv6 = qs6 ? 'QS in V6' : rs6 ? 'R/S < 1 in V6' : 'R/S ≥ 1 in V6 (TSV)';
      } else {
        const L12 = ['V1', 'V2'].filter(has); const rL = L12.find(l => A[l].iPol > 0 && A[l].iDur !== null && A[l].iDur > 30), rsL = L12.find(l => A[l].rs !== null && A[l].rs > 60), nL = L12.find(l => A[l].nDesc);
        v12 = !!(rL || rsL || nL); tv12 = rL ? 'r > 30 ms in ' + rL : rsL ? 'inizio QRS–nadir S > 60 ms in ' + rsL : nL ? 'S incisa in ' + nL : 'r stretta, discesa rapida della S (TSV)';
        const a6 = A.V6; const qR6 = a6.iPol < 0 && Rr('V6') >= 1, qs6 = Rr('V6') < 1 && Ss('V6') >= 1; v6 = qR6 || qs6; tv6 = qR6 ? 'qR in V6' : qs6 ? 'QS in V6' : 'R senza q in V6 (TSV)';
      }
      out.morfTV = { v: v12 && v6, val: (tipoBBD ? 'tipo BBDx: ' : 'tipo BBS: ') + tv12 + ' · ' + tv6 };
      out.tipo = tipoBBD ? 'BBDx' : 'BBS';
    }
    return out;
  }

  function valutaTCL(d, m, ctx) {
    const man = d.manual || {}, w = d.tcl || {}, c = d.contesto || {};
    const au = tclAuto(d);
    const K = (k, lab) => { const mn = !!man['tcl.' + k]; if (mn) return { k, lab, v: !!w[k], src: 'manuale', val: w[k] ? 'presente (inserito a mano)' : 'assente (tolto a mano)' };
      if (au[k]) return { k, lab, v: au[k].v, src: 'auto', val: au[k].val };
      if (w[k]) return { k, lab, v: true, src: 'manuale', val: 'presente (inserito a mano)' };
      return { k, lab, v: null, src: '—', val: k === 'dissociazione' || k === 'catture' ? 'non valutabile dalla foto (cerca P dissociate, battiti di cattura/fusione)' : 'non valutabile dalla lettura' }; };
    const cr = {
      assenzaRS: K('assenzaRS', 'Assenza di complessi RS in V1–V6'), rs100: K('rs100', 'Intervallo inizio R → nadir S > 100 ms'), dissociazione: K('dissociazione', 'Dissociazione AV'),
      morfTV: K('morfTV', 'Criteri morfologici di TV in V1–V2 e V6'), inizR_aVR: K('inizR_aVR', 'aVR: R iniziale'), rq40_aVR: K('rq40_aVR', 'aVR: r o q iniziale > 40 ms'),
      notch_aVR: K('notch_aVR', 'aVR: incisura sulla discesa di un QRS negativo'), vivt: K('vivt', 'aVR: vi/vt ≤ 1'), rwptII: K('rwptII', 'II: R-wave peak time ≥ 50 ms'),
      ttfpII: K('ttfpII', 'II: tempo al primo picco > 40 ms'), ttfpAVR: K('ttfpAVR', 'aVR: tempo al primo picco > 40 ms'), v1InitR: K('v1InitR', 'V1: R iniziale'),
      r40V12: K('r40V12', 'V1/V2: r iniziale > 40 ms'), notchSV1: K('notchSV1', 'V1: S incisa'), concordanza: K('concordanza', 'Concordanza precordiale'),
      catture: K('catture', 'Battiti di cattura / fusione'), asseNW: K('asseNW', 'Asse nord-ovest (−90° / ±180°)')
    };
    const asse = m.asse;
    if (!man['tcl.asseNW'] && !w.asseNW && asse !== undefined && asse !== null) cr.asseNW = { k: 'asseNW', lab: cr.asseNW.lab, v: asse < -90 || asse > 180 || asse <= -150, src: 'auto', val: 'asse ' + r0(asse) + '°' };
    const tipo = (au.tipo) || (amp(d, 'V1', 'r') !== null && amp(d, 'V1', 's') !== null ? (amp(d, 'V1', 'r') > amp(d, 'V1', 's') ? 'BBDx' : 'BBS') : null);
    const qrs = m.qrs;
    const wel = qrs !== null && tipo ? { v: tipo === 'BBDx' ? qrs > 140 : qrs > 160, val: 'QRS ' + r0(qrs) + ' ms, morfologia tipo ' + tipo + ' (soglia ' + (tipo === 'BBDx' ? 140 : 160) + ' ms)' } : null;
    // algoritmi a passi: il primo passo positivo = TV; tutti negativi = TSV; un passo non valutabile prima di un esito → non conclusivo
    const passi = (nome, ks, ref) => { const st = []; let esito = 'TSV', nv = false;
      for (const k of ks) { const x = cr[k]; st.push(x); if (x.v === true) { esito = 'TV'; break; } if (x.v === null) nv = true; }
      if (esito === 'TSV' && nv) esito = 'nv';
      return { nome, esito, passi: st, ref }; };
    const alg = [];
    alg.push(passi('Brugada 1991 (precordiali, 4 passi)', ['assenzaRS', 'rs100', 'dissociazione', 'morfTV'], 'Brugada P, Circulation 1991;83:1649 – sens 98,7%, spec 96,5% (originale); nelle validazioni esterne accuratezza ~75–85%'));
    alg.push(passi('Vereckei 2008 (aVR, 4 passi)', ['inizR_aVR', 'rq40_aVR', 'notch_aVR', 'vivt'], 'Vereckei A, Heart Rhythm 2008;5:89 – accuratezza 91,5% (originale), 65–80% nelle validazioni'));
    alg.push({ nome: 'Pava 2010 (R-wave peak time in II)', esito: cr.rwptII.v === null ? 'nv' : cr.rwptII.v ? 'TV' : 'TSV', passi: [cr.rwptII], ref: 'Pava LF, Heart Rhythm 2010;7:922 – sens 93%, spec 99% (originale)' });
    const clin = !!(c.imaPregresso || c.scompenso || c.device);
    const bN = (clin ? 1 : 0) + (cr.ttfpII.v ? 1 : 0) + (cr.ttfpAVR.v ? 1 : 0), bNv = (cr.ttfpII.v === null ? 1 : 0) + (cr.ttfpAVR.v === null ? 1 : 0);
    alg.push({ nome: 'Basilea 2022 (clinica + II + aVR)', esito: bN >= 2 ? 'TV' : bN + bNv >= 2 ? 'nv' : 'TSV', punti: bN + '/3', passi: [{ k: 'clin', lab: 'Clinica ad alto rischio (IMA pregresso, scompenso/FE < 35%, ICD/CRT)', v: clin, src: 'contesto', val: clin ? 'presente' : 'non indicata (scheda Paziente)' }, cr.ttfpII, cr.ttfpAVR], ref: 'Moccetti F, JACC Clin EP 2022;8:831 – sens 93%, spec 90% (validazione)' });
    const vsI = [['v1InitR', 1], ['r40V12', 1], ['notchSV1', 1], ['inizR_aVR', 1], ['rwptII', 1], ['assenzaRS', 1], ['dissociazione', 2]];
    let vs = 0, vsNv = 0; vsI.forEach(([k, p]) => { if (cr[k].v === true) vs += p; else if (cr[k].v === null) vsNv += p; });
    // VT score: ≥ 2 punti → TV (spec 88%); 1 punto = TV possibile (sens 93%, spec 63%) → non conclusivo; 0 → criteri di TV assenti
    alg.push({ nome: 'VT score 2016 (7 criteri, 0–8 punti)', esito: vs >= 2 ? 'TV' : vs === 1 || vsNv >= 3 ? 'nv' : 'TSV', punti: vs + ' punt' + (vs === 1 ? 'o (TV possibile: spec 63%)' : 'i') + (vsNv ? ' (+ fino a ' + vsNv + ' non valutabili)' : ''), passi: vsI.map(([k, p]) => Object.assign({}, cr[k], { lab: cr[k].lab + ' (' + p + ' punt' + (p > 1 ? 'i' : 'o') + ')' })), ref: 'Jastrzębski M, Europace 2016;18:578 – ≥ 1 sens 93%, spec 63%; ≥ 3 spec 99,6%; ≥ 4 spec 100%' });
    const extra = [cr.concordanza, cr.catture, cr.asseNW].concat(wel ? [{ k: 'wellens', lab: 'Durata del QRS (Wellens)', v: wel.v, src: 'auto', val: wel.val }] : []);
    const tvAlg = alg.filter(a => a.esito === 'TV'), tsvAlg = alg.filter(a => a.esito === 'TSV');
    const tvExtra = extra.filter(x => x.v === true && x.k !== 'wellens');
    // morfologie di TV idiopatica (cuore strutturalmente normale)
    let sotto = null;
    if (tipo === 'BBDx' && qrs !== null && qrs <= 145 && asse !== null && asse !== undefined && (asse < -30 || asse > 90)) {
      const rsMin = PREC.map(l => (d.autoQRS || {})[l]).filter(a => a && a.rs !== null).map(a => a.rs);
      const rsTxt = rsMin.length ? ' Intervallo RS minimo ' + r0(Math.min.apply(null, rsMin)) + ' ms (tipico 60–80 ms).' : '';
      sotto = { id: 'fascicolare', titolo: 'Morfologia compatibile con TV FASCICOLARE sinistra (idiopatica, verapamil-sensibile): BBDx + ' + (asse < -30 ? 'deviazione assiale sinistra (fascicolo posteriore, ~90% dei casi)' : 'deviazione assiale destra (fascicolo anteriore)') + ', QRS ' + r0(qrs) + ' ms (≤ 140–145)',
        dettagli: ['Tipica del giovane con cuore strutturalmente normale; risponde al verapamil.' + rsTxt, 'DD principale: TSV con BBDx + emiblocco (aberranza): l\'ECG in ritmo sinusale e la dissociazione AV sono decisivi.'], ref: 'Zeppenfeld K, ESC 2022 VA; Cronin EM, HRS/EHRA 2019 (ablazione TV)' };
    } else if (tipo === 'BBS' && asse !== null && asse !== undefined && asse >= 60 && asse <= 120) {
      const tr = PREC.find(l => amp(d, l, 'r') !== null && amp(d, l, 's') !== null && amp(d, l, 'r') >= amp(d, l, 's'));
      const lvot = tr && ['V1', 'V2'].indexOf(tr) >= 0;
      sotto = { id: 'efflusso', titolo: 'Morfologia compatibile con TV IDIOPATICA del tratto di efflusso (' + (lvot ? 'sinistro/cuspidi aortiche: transizione ≤ V2' : 'destro, RVOT' + (tr ? ': transizione in ' + tr : '')) + '): BBS con asse inferiore (' + r0(asse) + '°)',
        dettagli: ['Forma più frequente di TV idiopatica (adenosina-sensibile); spesso salve ripetitive/extrasistoli con la stessa morfologia.', 'DD: TSV con BBS, cardiomiopatia aritmogena del VD (onde epsilon, T negative V1–V3, QRS ≥ 120 in I): l\'imaging è necessario.'], ref: 'Zeppenfeld K, ESC 2022 VA; Cronin EM, HRS/EHRA 2019' };
    }
    const vsTxt = vs >= 4 ? 'VT score ' + vs + ' (≥ 4: specificità 100%)' : vs >= 3 ? 'VT score ' + vs + ' (≥ 3: specificità 99,6%)' : null;
    let esito, titolo;
    if (tvAlg.length || tvExtra.length) { esito = 'TV'; titolo = vsTxt ? 'Tachicardia ventricolare – ' + vsTxt : 'Tachicardia ventricolare (monomorfa) probabile'; }
    else if (tsvAlg.length >= 3) { esito = 'TSV'; titolo = 'Tachicardia a QRS largo: criteri di TV assenti (TSV con aberranza o pre-eccitazione possibile) – in dubbio trattare come TV'; }
    else { esito = 'nv'; titolo = 'Tachicardia a QRS largo — meccanismo da definire'; }
    return { esito, titolo, tipo, alg, extra, criteri: cr, vs, sotto, clin, auto: Object.keys(au).length > 0 };
  }

  function tachicardiaQRSlargo(d, m, F, ctx) {
    const T = valutaTCL(d, m, ctx); ctx.tcl = T;
    const head = 'Tachicardia a QRS largo' + (m.fc ? ', FC ' + r0(m.fc) + '/min' : '') + (m.qrs ? ', QRS ' + r0(m.qrs) + ' ms' : '') + (T.tipo ? ', morfologia tipo ' + T.tipo : '') + '.';
    const algTxt = T.alg.map(a => a.nome + ': ' + (a.esito === 'TV' ? 'TV' : a.esito === 'TSV' ? 'TSV' : 'non conclusivo') + (a.punti ? ' (' + a.punti + ')' : '') + (a.esito === 'TV' ? ' — ' + a.passi.filter(x => x.v).map(x => x.lab + (x.src === 'auto' ? ' [auto: ' + x.val + ']' : '')).join('; ') : ''));
    const ex = T.extra.filter(x => x.v === true).map(x => 'Positivo — ' + x.lab + (x.val ? ' (' + x.val + ')' : ''));
    const safe = 'In caso di dubbio trattare come TV (ESC 2022); con cardiopatia strutturale/IMA pregresso la TV è la causa più probabile (~80%). Le misure automatiche dalla foto vanno confermate sul tracciato (scheda Ritmo → «Tachicardia a QRS largo»).';
    if (T.esito === 'TV') {
      F.add(CAT.RITMO, 'tv', T.titolo, LIV.CRIT, [head].concat(algTxt, ex, T.sotto ? [T.sotto.titolo + '.'].concat(T.sotto.dettagli) : [], [safe]),
        'Brugada 1991; Vereckei 2008; Pava 2010; Jastrzębski 2016; Moccetti 2022; Zeppenfeld K et al. ESC 2022 VA',
        'Instabile: cardioversione elettrica sincronizzata. Stabile: cardioversione o procainamide/amiodarone. Mai verapamil (salvo TV fascicolare accertata).');
    } else {
      F.add(CAT.RITMO, 'tcl', T.titolo, LIV.CRIT, [head].concat(algTxt, ex, [d.ritmo && d.ritmo.ondaDelta ? 'Onda delta nota: considerare TRAV ANTIDROMICA o FA/flutter pre-eccitati (evitare bloccanti del nodo AV).' : 'DD: TSV con blocco di branca preesistente o funzionale (aberranza), TSV pre-eccitata (TRAV antidromica, tachicardia di Mahaim), ritmo stimolato, iperkaliemia, farmaci di classe IC.', safe]),
        'ESC 2022 VA; ESC 2019 SVT; Brugada 1991; Vereckei 2008; Jastrzębski 2016; Moccetti 2022',
        'In caso di dubbio trattare come TV (ESC 2022). Mai verapamil in una tachicardia a QRS largo di origine non accertata.');
    }
  }

  /* =====================================================================
     3. CONDUZIONE SENO-ATRIALE E ATRIO-VENTRICOLARE
     ===================================================================== */
  function analizzaSAeAV(d, m, F, ctx) {
    const r = d.ritmo || {};
    const pausa = n(r.pausaMax);
    const tipoPausa = r.pausaTipo || '';

    if (tipoPausa === 'accorciamento_pp') {
      F.add(CAT.COND, 'bsa1', 'Blocco seno-atriale di II grado tipo I (Wenckebach SA)', LIV.MOD,
        ['Progressivo accorciamento dei PP seguito da pausa < 2 × PP.'], 'AHA/ACCF/HRS 2009; ACC/AHA/HRS 2018');
    } else if (tipoPausa === 'multiplo_pp') {
      F.add(CAT.COND, 'bsa2', 'Blocco seno-atriale di II grado tipo II', LIV.ALTO,
        ['Pausa' + (pausa ? ' di ' + r0(pausa) + ' ms' : '') + ' pari a un multiplo esatto del ciclo PP di base.'], 'ACC/AHA/HRS 2018');
    } else if (tipoPausa === 'non_multiplo' || (pausa && pausa >= 2000 && ctx.ritmo === 'sinusale')) {
      F.add(CAT.COND, 'arresto-sin', 'Pausa / arresto sinusale', pausa && pausa >= 3000 ? LIV.CRIT : LIV.ALTO,
        ['Pausa' + (pausa ? ' di ' + r0(pausa) + ' ms' : '') + ' non multipla del PP di base.',
          'Pause ≥ 3 s in veglia sono considerate patologiche.'], 'ACC/AHA/HRS 2018; ESC 2021 Pacing',
        'Correlare con sintomi; escludere farmaci; valutare pacing.');
    }
    if (pausa && pausa >= 5000 && ctx.ritmo === 'fa') {
      F.add(CAT.COND, 'fa-pausa', 'Pausa ≥ 5 s in fibrillazione atriale', LIV.CRIT, ['Pausa di ' + r0(pausa) + ' ms.'], 'ESC 2021 Pacing', 'Valutare indicazione a pacing.');
    }
    if (r.bradiTachi) {
      F.add(CAT.COND, 'mns', 'Malattia del nodo del seno (sindrome bradi-tachi)', LIV.ALTO,
        ['Alternanza di bradiaritmie sinusali e tachiaritmie atriali.'], 'ESC 2021 Pacing');
    }

    // 1.9.0: aritmia sinusale ventricolofasica – nei BAV di II/III grado i cicli PP che contengono un QRS sono più brevi di quelli
    // senza QRS (effetto della gittata sul nodo del seno via barocettori): fenomeno benigno, non un blocco seno-atriale
    if (r.ventricolofasica) F.add(CAT.RITMO, 'aritmia-vf', 'Aritmia sinusale ventricolofasica', LIV.INFO,
      ['Nei blocchi AV di II/III grado il ciclo PP che contiene un QRS è più breve (≥ 20–40 ms) del ciclo PP senza QRS.', 'Fenomeno fisiologico (riflesso barocettivo): non va interpretato come blocco seno-atriale o battiti atriali prematuri.'],
      'Surawicz B et al. AHA/ACCF/HRS 2009 (parte II)');
    // AV
    if (['fa', 'flutter', 'paced', 'tcl', 'tv', 'fv', 'tdp', 'tsv', 'mat', 'flutter-v', 'giunz-tachi'].includes(ctx.ritmo)) return;
    const rap = r.rapportoPQRS || '';
    const prPat = r.prPattern || '';

    if (rap === 'dissociazione') {
      const fa = m.fcAtriale, fv = m.fc;
      if (fa && fv && fa > fv) {
        const sc = ctx.wide ? 'scappamento ventricolare (QRS larghi: sede infranodale)' : 'scappamento giunzionale (QRS stretti: sede spesso nodale)';
        F.add(CAT.COND, 'bav3', 'Blocco AV di III grado (completo)', LIV.CRIT,
          ['Onde P e QRS indipendenti, frequenza atriale ' + r0(fa) + '/min > ventricolare ' + r0(fv) + '/min.', 'Ritmo di ' + sc + '.'],
          'ACC/AHA/HRS 2018; ESC 2021 Pacing',
          'Pacing transcutaneo/temporaneo (epicardico se disponibile nel post-cardiochirurgia); atropina spesso inefficace nei blocchi infranodali.');
        ctx.bav = 3;
      } else {
        F.add(CAT.COND, 'dissociazione', 'Dissociazione AV (senza blocco)', LIV.ALTO,
          ['Frequenza ventricolare ≥ atriale: dissociazione per competizione (RIVA, ritmo giunzionale accelerato, TV), non blocco AV.'],
          'AHA/ACCF/HRS 2009');
      }
      return;
    }

    if (prPat === 'progressivo') {
      F.add(CAT.COND, 'bav2-1', 'Blocco AV di II grado tipo Mobitz I (Wenckebach)', LIV.MOD,
        ['Progressivo allungamento del PR fino a un\'onda P non condotta; il PR dopo la pausa è il più breve.'],
        'ACC/AHA/HRS 2018', 'Generalmente nodale; frequente in IMA inferiore e con farmaci cronotropi negativi.');
      ctx.bav = 2;
    } else if (prPat === 'costante_con_blocco') {
      F.add(CAT.COND, 'bav2-2', 'Blocco AV di II grado tipo Mobitz II', LIV.CRIT,
        ['PR costante con improvvisa onda P non condotta.', 'Sede infranodale (His-Purkinje): rischio di progressione a BAV completo.'],
        'ACC/AHA/HRS 2018; ESC 2021 Pacing', 'Indicazione a pacing (classe I) indipendentemente dai sintomi se non reversibile.');
      ctx.bav = 2;
    } else if (prPat === '2:1') {
      F.add(CAT.COND, 'bav21', 'Blocco AV 2:1 (II grado, tipo non classificabile)', LIV.CRIT,
        ['Una P condotta e una bloccata.', ctx.wide ? 'QRS largo: più probabile sede infranodale.' : 'QRS stretto con PR lungo: più probabile sede nodale.'],
        'ACC/AHA/HRS 2018', 'Atropina/sforzo migliorano la conduzione nel blocco nodale e la peggiorano nell\'infranodale.');
      ctx.bav = 2;
    } else if (prPat === 'alto_grado') {
      F.add(CAT.COND, 'bav-avanzato', 'Blocco AV avanzato / di alto grado', LIV.CRIT,
        ['≥ 2 onde P consecutive non condotte con conduzione AV parzialmente preservata.'],
        'ACC/AHA/HRS 2018; ESC 2021 Pacing', 'Pacing temporaneo se instabile; indicazione a pacing definitivo.');
      ctx.bav = 2;
    }

    if (m.pr !== null && ['sinusale', 'atriale', undefined].includes(ctx.ritmo) && !ctx.pacingAtriale) {
      // 1.8.0: errore medio del PR letto dalla foto ≈ 12 ms (21 tracciati con PR stampato): entro 15 ms sopra 200 ms (casi 14 e 15:
      // 184 e 192 stampati, letti 201–211) o entro 15 ms sotto 120 ms (caso 21: 121 stampato, letto 108–114) solo una nota
      const prF = d.fotoDaVerificare && d.lowConf && d.lowConf['intervalli.pr'] && !(d.manual || {})['intervalli.pr'];
      // caso 11 (PR 190 stampato, 223 letto con durata P 146 ms scartata): se l'inizio della P è letto troppo presto anche il PR è
      // sovrastimato della stessa quota → nota fino a 230 ms, nessun BAV
      const pLungaF = prF && /non usata per i criteri/.test((d.lowConf || {})['intervalli.p'] || '');
      if (prF && !r.ondaDelta && ((m.pr > 200 && m.pr <= (pLungaF ? 230 : 215)) || (m.pr < 120 && m.pr >= 105))) {
        F.add(CAT.QUALITA, 'pr-lim', 'PR ai limiti ' + (m.pr > 200 ? 'superiori' : 'inferiori') + ' della norma (' + r0(m.pr) + ' ms letti dalla foto)', LIV.INFO,
          ['Soglie: < 120 ms PR corto, > 200 ms BAV di I grado. Il valore cade entro l\'errore di lettura della foto (± 10–15 ms' + (pLungaF && m.pr > 215 ? '; qui l\'inizio della P è letto troppo presto: durata P non attendibile' : '') + '): nessuna diagnosi. Per decidere usa il PR stampato o misuralo con lo strumento «PR».'], 'AHA/ACCF/HRS 2009');
      } else if (m.pr > 200) {
        // 1.5.4: PR dalla foto (non verificato) appena sopra 200 ms: l'errore di lettura è ~±20 ms → «al limite, verifica»
        const prFoto = d.fotoDaVerificare && d.lowConf && d.lowConf['intervalli.pr'] && !(d.manual || {})['intervalli.pr'];
        const limite = prFoto && m.pr <= 225;
        const fb = F.add(CAT.COND, 'bav1', 'Blocco AV di I grado' + (limite ? ' possibile (PR ' + r0(m.pr) + ' ms al limite: verifica)' : ''), m.pr > 300 ? LIV.ALTO : LIV.MOD,
          ['PR ' + r0(m.pr) + ' ms (> 200 ms).', m.pr > 300 ? 'PR > 300 ms: possibile "pseudo-pacemaker syndrome".' : 'Ogni P è condotta.'].concat(limite ? ['PR letto dalla foto, errore tipico ± 20 ms: misuralo con lo strumento «PR» (dall\'inizio della P all\'inizio del QRS nella derivazione in cui il QRS inizia prima) o confrontalo con il PR stampato.'] : []),
          'AHA/ACCF/HRS 2009; ACC/AHA/HRS 2018');
        if (!limite) fb.breve = 'PR ' + r0(m.pr) + ' ms';
        ctx.bav1 = true;
      } else if (m.pr < 120) {
        if (r.ondaDelta) {
          F.add(CAT.COND, 'wpw', 'Pre-eccitazione ventricolare (pattern Wolff-Parkinson-White)', LIV.ALTO,
            ['PR ' + r0(m.pr) + ' ms (< 120), onda delta, QRS allargato con alterazioni secondarie di ST-T.',
              'Pattern WPW se asintomatico; sindrome WPW se associata a tachiaritmie.'],
            'ESC 2019 SVT', 'In caso di FA pre-eccitata evitare bloccanti del nodo AV. Valutare stratificazione del rischio (EPS).');
          ctx.wpw = true;
        } else {
          F.add(CAT.COND, 'pr-corto', 'PR corto senza onda delta', LIV.INFO,
            ['PR ' + r0(m.pr) + ' ms: conduzione nodale accelerata, ritmo atriale basso o variante normale.'], 'AHA/ACCF/HRS 2009').breve = 'PR ' + r0(m.pr) + ' ms';
        }
      }
    }
  }

  /* =====================================================================
     4. CONDUZIONE INTRAVENTRICOLARE e ASSE
     ===================================================================== */
  function analizzaIV(d, m, F, ctx) {
    const mo = d.morfologia || {};
    const qrs = m.qrs;
    const sesso = (d.paziente || {}).sesso;
    if (ctx.paced || ctx.wpw) return;
    if (qrs === null) {
      F.add(CAT.QUALITA, 'no-qrs', 'Durata del QRS non disponibile', LIV.INFO, ['Necessaria per blocchi di branca e TV.']);
      return;
    }
    let rbbb = false, lbbb = false;
    // QRS letto dalla foto e non confermato (tende a superare di 5–10 ms quello stampato): vedi 1.6.2 più sotto
    const man = d.manual || {}, lc = d.lowConf || {};
    const qrsFoto = !!(d.fotoDaVerificare && lc['intervalli.qrs'] && !man['intervalli.qrs']);
    const morfMan = Object.keys(man).some(k => /^morfologia\./.test(k));

    if (mo.rsrV1 && qrs >= 120 && mo.sLarga) {
      rbbb = true;
      F.add(CAT.COND, 'bbdx', 'Blocco di branca destra completo', LIV.MOD,
        ['QRS ' + r0(qrs) + ' ms (≥ 120), rsR′ in V1–V2, S larga in I e V6.', 'ST-T discordante in V1–V3 atteso; sottoslivellamento ST in V1–V3 sproporzionato o concordante = sospetta ischemia posteriore.'],
        'AHA/ACCF/HRS 2009');
      // 1.6.2: ripolarizzazione secondaria del BBDx nella conclusione (come la lettura stampata «alterazioni ST-T»)
      F.add(CAT.RIPOL, 'ripol-sec-bbd', 'Alterazioni secondarie della ripolarizzazione (da BBDx)', LIV.INFO,
        ['Nel BBDx ST e T sono attesi DISCORDANTI rispetto alla parte terminale del QRS (R′): ST lievemente sottoslivellato e T negativa in V1–V3, T positiva dove la S terminale è larga (I, aVL, V5–V6).',
          'Sono sospetti per ischemia: sopraslivellamento ST in V1–V3, sottoslivellamento ST sproporzionato o T negative oltre V3 / nelle derivazioni laterali.'],
        'AHA/ACCF/HRS 2009 (parti III e IV)');
    } else if (mo.rsrV1 && qrs >= 110 && qrs < 120) {
      F.add(CAT.COND, 'bbdx-inc', 'Blocco di branca destra incompleto', LIV.MOD,
        ['QRS ' + r0(qrs) + ' ms (110–119) con morfologia rsR′ in V1.'], 'AHA/ACCF/HRS 2009');
    }

    const strauss = mo.qsV1 && mo.notchLat && qrs >= (sesso === 'F' ? 130 : 140);
    const aha = mo.qsV1 && (mo.notchLat || mo.rLargaLat) && qrs >= 120;
    // 1.7.2 (caso 24, QRS 136): i criteri «stretti» di Strauss (Am J Cardiol 2011;107:927) sono descritti per quello che
    // dicono – soglia 140 ms uomo / 130 ms donna + notch/slurring medio-QRS in ≥ 2 derivazioni – senza dichiararli «non
    // soddisfatti» quando manca solo un dato (sesso o notch non indicati); servono soprattutto per la scelta della CRT
    const straussTxt = () => {
      const thr = sesso === 'F' ? 130 : 140;
      if (strauss) return 'Soddisfa anche i criteri «stretti» di Strauss (QRS ≥ ' + thr + ' ms + notch medio-QRS in ≥ 2 derivazioni): "BBS vero", predittore di risposta alla CRT.';
      if (qrs < 130) return 'Criteri AHA/ACCF/HRS 2009; criteri «stretti» di Strauss non soddisfatti (QRS < 130 ms donna / 140 ms uomo), rilevanti soprattutto per la CRT.';
      if (qrs < 140 && sesso !== 'F' && sesso !== 'M') return 'Criteri AHA/ACCF/HRS 2009. Criteri «stretti» di Strauss: con QRS ' + r0(qrs) + ' ms soddisfatti solo in una donna (soglia 130 ms; uomo 140 ms) con notch medio-QRS in ≥ 2 derivazioni – indica il sesso.';
      if (qrs < thr) return 'Criteri AHA/ACCF/HRS 2009; criteri «stretti» di Strauss non soddisfatti (QRS < ' + thr + ' ms nell\'uomo), rilevanti soprattutto per la CRT.';
      return 'Criteri AHA/ACCF/HRS 2009. Criteri «stretti» di Strauss: QRS sufficiente (≥ ' + thr + ' ms); verifica il notch/slurring medio-QRS in ≥ 2 tra I, aVL, V1, V2, V5, V6 (spunta in Morfologia).';
    };
    if (strauss || aha) {
      lbbb = true;
      const fbb = F.add(CAT.COND, 'bbsx', 'Blocco di branca sinistra completo', LIV.ALTO,
        ['QRS ' + r0(qrs) + ' ms (≥ 120, AHA/ACCF/HRS 2009), QS/rS in V1, R larghe con notch/slurring senza q in ' + (d.autoMorph && d.autoMorph.lbbb && d.autoMorph.lat ? d.autoMorph.lat.join(', ') : 'I, aVL, V5–V6') + '.',
          straussTxt(),
          (d.autoMorph && d.autoMorph.transizione ? 'RS senza q in ' + d.autoMorph.transizione.join(', ') + ': transizione spostata a sinistra, ammessa dai criteri AHA (il picco della R in V5–V6 può risultare < 60 ms; la firma laterale del BBS è in I e aVL). Utile registrare V7–V8 e valutare la dilatazione del VS all\'ecocardiogramma.' : ''),
          'Il BBS nuovo da solo NON è più uno STEMI-equivalente (ACC 2022): applicare Sgarbossa / Smith / Barcellona.'].filter(Boolean),
        'AHA/ACCF/HRS 2009; Strauss 2011; ACC 2022 ECDP; ESC 2023 ACS');
      fbb.breve = 'QRS ' + r0(qrs) + ' ms, ' + (d.autoMorph && d.autoMorph.lbbb && d.autoMorph.prove ? d.autoMorph.prove.join(', ') : 'QS/rS in V1–V2, R larghe senza q in I, aVL, V5–V6') + (strauss ? ', criteri di Strauss' : '');
      // 1.5.3: referto immediato della ripolarizzazione secondaria (richiesta di Cimox: «Alterazioni della
      // ripolarizzazione da disturbo della conduzione»); lo ST resta valutato con Sgarbossa/Smith/Barcellona
      F.add(CAT.RIPOL, 'ripol-sec-bbs', 'Alterazioni secondarie della ripolarizzazione (da BBS)', LIV.INFO,
        ['Nel BBS ST e T sono attesi DISCORDANTI rispetto al QRS: sopraslivellamento ST con T positiva in V1–V3 (QRS negativo), sottoslivellamento ST con T negativa in I, aVL, V5–V6 (QRS positivo).',
          'Sono patologici (sospetta ischemia): ST CONCORDANTE (sopra ≥ 1 mm dove il QRS è positivo; sotto ≥ 1 mm in V1–V3) oppure ST discordante sproporzionato (STE/S ≥ 25%, Smith) → vedi il modulo OMI (Sgarbossa / Smith / Barcellona).'],
        'AHA/ACCF/HRS 2009 (parte IV); Sgarbossa NEJM 1996; Smith Ann Emerg Med 2012');
    } else if (mo.qsV1 && qrs >= 110 && qrs < 120 && !qrsFoto) {
      // 1.7.2: con il QRS letto dalla foto (non confermato) il BBS incompleto non viene proposto (nota più sotto)
      F.add(CAT.COND, 'bbsx-inc', 'Blocco di branca sinistra incompleto', LIV.ALTO,
        ['QRS ' + r0(qrs) + ' ms (110–119) con morfologia BBS-simile' + (d.autoMorph && d.autoMorph.ilbbb ? ' (' + d.autoMorph.prove.join('; ') + ')' : '') + '.',
          'Criteri AHA/ACCF/HRS 2009: QRS 110–119 ms, picco della R > 60 ms in V4, V5, V6, assenza di q in I, V5, V6 (spesso con aspetto da ipertrofia ventricolare sinistra).'], 'AHA/ACCF/HRS 2009');
    }

    // 1.6.2 – QRS e morfologia dalla FOTO (segnalazioni di Cimox: caso 20 BBDx + EAS letto «ritardo aspecifico»; QRS 110–115
    // dalla foto con 107 stampato → falso ritardo). (1) QRS ≥ 120 ms con morfologia NON letta dalla foto → «QRS largo:
    // morfologia da definire» (il ritardo aspecifico richiede una morfologia letta e non tipica); (2) QRS 111–119 ms letto
    // dalla foto (tende a sovrastimare di 5–10 ms) → nessun ritardo di conduzione, solo una nota
    if (!rbbb && !lbbb && qrs > 110 && !F.has('bbdx-inc') && !F.has('bbsx-inc') && !['tcl', 'tv', 'ventricolare'].includes(ctx.ritmo)) {
      if (qrsFoto && qrs < 120) {
        F.add(CAT.QUALITA, 'qrs-limite-foto', 'QRS ' + r0(qrs) + ' ms letto dalla foto (al limite)', LIV.INFO,
          ['La durata del QRS letta dalla foto tende a superare di 5–10 ms quella misurata dall\'elettrocardiografo (bordi della traccia, media dei battiti): con valori 111–119 ms non viene proposto un ritardo di conduzione.', 'Confronta con il QRS stampato (inseriscilo nelle «Misure stampate»): > 110 ms = ritardo di conduzione intraventricolare aspecifico (AHA/ACCF/HRS 2009).',
            mo.qsV1 ? 'Morfologia BBS-simile ' + (d.autoMorph && d.autoMorph.ilbbb ? 'letta (' + d.autoMorph.prove.slice(0, 2).join('; ') + ')' : 'indicata') + ': con QRS stampato 110–119 ms = blocco di branca sinistra incompleto; ≥ 120 ms = completo (AHA/ACCF/HRS 2009).' : ''].filter(Boolean),
          'AHA/ACCF/HRS 2009 (parte III)');
      } else if (qrsFoto && !morfMan && !d.autoMorphLetta) {
        F.add(CAT.COND, 'qrs-largo-morf', 'QRS largo (' + r0(qrs) + ' ms): morfologia da definire (BBDx, BBS o aspecifico)', LIV.MOD,
          ['QRS ≥ 120 ms letto dalla foto, ma la morfologia di V1 e delle derivazioni laterali non è leggibile in modo affidabile (tracce sovrapposte o voltaggi alti).',
            'Indica la morfologia nella pagina Derivazioni/Modifica: rsR′/qR in V1 con S larga in I e V6 = BBDx; QS/rS in V1 con R larghe senza q in I, aVL, V5–V6 = BBS; altrimenti ritardo aspecifico.'],
          'AHA/ACCF/HRS 2009 (parte III)');
      } else F.add(CAT.COND, 'ivcd', 'Ritardo di conduzione intraventricolare aspecifico', LIV.MOD,
        ['QRS ' + r0(qrs) + ' ms (> 110) senza morfologia tipica di blocco di branca.', 'Considerare iperkaliemia, farmaci bloccanti i canali del Na+, cardiomiopatia.'],
        'AHA/ACCF/HRS 2009');
    }
    ctx.rbbb = rbbb; ctx.lbbb = lbbb;
    // 1.9.1 (Daily ECG 30): rSr′ in V1 con QRS < 110 ms dalla lettura automatica → ritardo di conduzione destro minore / variante normale
    if (!rbbb && !lbbb && d.autoRsrV1 && !F.has('bbdx-inc') && (qrs === null || qrs < 110) && !(d.manual || {})['morfologia.rsrV1']) {
      const a = d.autoRsrV1;
      F.add(CAT.COND, 'rsr-v1', 'rSr′ in V1 con QRS stretto: ritardo di conduzione destro minore / variante normale', LIV.INFO,
        ['R′ ' + f1(a.rp) + ' mm dopo S ' + f1(a.s) + ' mm (r iniziale ' + f1(a.r) + ' mm) con QRS ' + (qrs !== null ? r0(qrs) : a.qrs) + ' ms: NON è un blocco di branca destra incompleto, che richiede QRS 110–119 ms (AHA/ACCF/HRS 2009).',
          'Frequente nei soggetti sani (≈ 2–3%), negli atleti e con petto escavato; DD: elettrodi V1–V2 posizionati troppo in alto (r′ con P negativa in V1), IVD o sovraccarico destro (R′ alta, asse destro), Brugada tipo 2 (r′ ampia «a sella» con ST sopraslivellato ≥ 0,5 mm), estensione posteriore di un IM (R larga in V1–V2).',
          'Valore letto dalla foto: verifica la morfologia di V1 sul tracciato.'],
        'Surawicz B et al. AHA/ACCF/HRS 2009 parte III (Circulation 2009;119:e235); Baranchuk A et al. Brugada 2012 (r′ di V1–V2)');
    }

    // Emiblocchi
    const asse = m.asse;
    let lafb = false, lpfb = false;
    if (asse !== undefined && asse !== null) {
      if (asse <= -45 && asse >= -90 && mo.qrAVL && !lbbb) {
        lafb = true;
        F.add(CAT.COND, 'eas', 'Emiblocco anteriore sinistro', LIV.NORM,
          ['Asse ' + asse + '° (tra −45° e −90°), qR in aVL, rS in II, III, aVF.'].concat(d.autoLAFB && !(d.manual || {})['morfologia.qrAVL'] ? ['Morfologia letta dalla foto: R dominante in aVL e rS in II, III, aVF (la piccola q iniziale di aVL non è misurabile dalla foto).'] : []), 'AHA/ACCF/HRS 2009');
      }
      if (asse >= 90 && asse <= 180 && mo.rsIaVL && mo.qrIIIaVF && !lbbb && !ctx.rvhProbabile) {
        lpfb = true;
        F.add(CAT.COND, 'eps', 'Emiblocco posteriore sinistro', LIV.ALTO,
          ['Asse ' + asse + '° (+90°/+180°), rS in I e aVL, qR in III e aVF.', 'Diagnosi di esclusione: escludere IVD, cuore verticale, IM laterale estesa.'],
          'AHA/ACCF/HRS 2009');
      }
    }
    ctx.lafb = lafb; ctx.lpfb = lpfb;
    if (rbbb && (lafb || lpfb)) {
      const nome = 'Blocco bifascicolare (BBDx + ' + (lafb ? 'EAS' : 'EPS') + ')';
      if (ctx.bav1) {
        F.add(CAT.COND, 'bifasc-bav1', nome + ' con BAV di I grado', LIV.CRIT,
          ['Corrisponde al "blocco trifascicolare (BBDx + ' + (lafb ? 'LAFB' : 'LPFB') + ' + BAV1)" dell\'elenco PMcardio.',
            'Le linee guida ESC 2021 sconsigliano il termine "trifascicolare" (il BAV I può essere nodale).'],
          'ESC 2021 Pacing; ACC/AHA/HRS 2018', 'In presenza di sincope: studio elettrofisiologico (HV ≥ 70 ms) o pacing.');
      } else {
        F.add(CAT.COND, 'bifasc', nome, LIV.ALTO, ['Conduzione affidata a un solo fascicolo.'], 'ESC 2021 Pacing; ACC/AHA/HRS 2018');
      }
    }
    if (mo.bbAlternante) {
      F.add(CAT.COND, 'bb-alternante', 'Blocco di branca alternante (vero blocco trifascicolare)', LIV.CRIT,
        ['Alternanza BBDx / BBSx su tracciati successivi.'], 'ESC 2021 Pacing', 'Indicazione a pacing (classe I).');
    }
  }

  function analizzaAsse(d, m, F, ctx) {
    const a = m.asse;
    if (a === undefined || a === null) return;
    const det = ['Asse QRS ' + a + '° (' + m.asseFonte + ').'];
    // 1.9.1 (Daily ECG 30: IM inferiore pregresso con asse −32°): con onde Q patologiche inferiori l'emiblocco anteriore sinistro NON è
    // diagnosticabile – le Q da necrosi inferiore spostano da sole l'asse a sinistra (AHA/ACCF/HRS 2009 parte III: i criteri dell'EAS
    // valgono in assenza di IM inferiore; Elizari MV et al. Circulation 2007;115:1154)
    const qInf = !!(ctx && (ctx.qPat || []).some(t => /inferiore/.test(t.nome)));
    if (qInf && F.has('eas') && !F.has('bifasc') && !F.has('bifasc-bav1')) { F.list = F.list.filter(f => f.id !== 'eas'); ctx.easNonDiagn = true; }
    if (qInf && a < -30 && a >= -90) det.push('Onde Q patologiche inferiori: la deviazione assiale sinistra può essere dovuta alla necrosi inferiore; l\'emiblocco anteriore sinistro non è diagnosticabile con IM inferiore (AHA/ACCF/HRS 2009 parte III; Elizari 2007).');
    if (a >= -30 && a <= 90) F.add(CAT.ASSE, 'asse-n', 'Asse normale', LIV.NORM, det, 'AHA/ACCF/HRS 2009');
    // 1.6.2: con emiblocco anteriore sinistro riconosciuto la deviazione assiale è spiegata (non ripetuta in conclusione)
    else if (a < -30 && a >= -90) F.add(CAT.ASSE, 'asse-sx', 'Deviazione assiale sinistra' + (F.has('eas') ? ' (da emiblocco anteriore sinistro)' : qInf ? ' (onde Q inferiori: emiblocco anteriore sinistro non diagnosticabile)' : ''), F.has('eas') ? LIV.INFO : LIV.ALTO, det.concat(['Cause: EAS, IVS, IM inferiore, pre-eccitazione.']), 'AHA/ACCF/HRS 2009');
    else if (a > 90 && a <= 180) F.add(CAT.ASSE, 'asse-dx', 'Deviazione assiale destra', LIV.ALTO, det.concat(['Cause: IVD, EPS, EP acuta, IM laterale, BPCO, destrocardia/inversione elettrodi.']), 'AHA/ACCF/HRS 2009');
    else F.add(CAT.ASSE, 'asse-estremo', 'Deviazione assiale estrema (asse "nord-ovest")', LIV.CRIT, det.concat(['Fortemente suggestiva di TV se QRS largo; escludere inversione degli elettrodi.']), 'AHA/ACCF/HRS 2009');
  }

  /* =====================================================================
     5. ATRI E VENTRICOLI
     ===================================================================== */
  /* 1.5.4 – ONDE Q PATOLOGICHE AUTOMATICHE (segnalazioni di Cimox: casi 11, 13, 16 con IM pregresso non visto).
     IV Definizione Universale di IMA (Thygesen 2018), manifestazioni ECG di IM pregresso (in assenza di BBS,
     pre-eccitazione, ritmo stimolato):
       • qualunque Q > 20 ms o complesso QS in V2–V3;
       • Q ≥ 30 ms e ≥ 1 mm, o QS, in I, II, aVL, aVF, V4–V6 in ≥ 2 derivazioni contigue (I–aVL; V1–V6; II–III–aVF);
       • R ≥ 40 ms in V1–V2 con R/S ≥ 1 e T positiva concordante (equivalente posteriore) – dalla 1.8.4 segnalato come «possibile
         estensione posteriore» (R/S ≥ 1 in V1 o V2 con T positiva) quando c'è un IM inferiore o laterale (Daily ECG 30).
     Prudenza: si richiedono sempre ≥ 2 derivazioni contigue (QS isolato in V1–V2 o Q isolata in III = varianti
     normali); con valori letti dalla foto il reperto è «da verificare». Durata della Q: campo qd (ms). */
  function analizzaQ(d, m, F, ctx) {
    if (ctx.lbbb || ctx.paced || ctx.wpw) return;
    const lc = d.lowConf || {}, man = d.manual || {};
    const val = (l, k) => { const v = n(L(d, l)[k]); return v === null ? null : Math.abs(v); };
    const info = l => {
      const r = val(l, 'r'), s = val(l, 's'), q = val(l, 'q'), qd = val(l, 'qd');
      // QS: nessuna R; dalla foto la S può non essere proposta (variabile tra i battiti) ma la durata del QS sì
      const qs = r !== null && r <= 0.2 && ((s !== null && s >= 1) || (q === null && qd !== null && qd >= 40));
      // dalla FOTO (valori non verificati) specificità aggiuntiva: Q ≥ 1/3 della R oppure ≥ 40 ms (q settali/
      // inferiori strette davanti a R alte = normali; caso 6: q 1,1–1,8 mm / 30–35 ms con R 6–7 mm, nessun IM)
      const fotoQ = d.fotoDaVerificare && !man['leads.' + l + '.q'] && !man['leads.' + l + '.qd'];
      const qOkFoto = !fotoQ || (q !== null && ((r !== null && r > 0 ? q / r >= 1 / 3 : true) || (qd !== null && qd >= 40)));
      return { l, r, s, q, qd, qs, qOkFoto };
    };
    const qual = {}, det = [];
    LEADS.forEach(l => {
      const x = info(l);
      if (l === 'V1' || l === 'aVR') return;
      // 1.6.2 (caso 20 a 3200 px: falso «IM laterale alto» con BBDx + EAS): nell'emiblocco anteriore sinistro la q iniziale
      // di I e aVL fa parte del quadro (qR in aVL); dalla foto non si usa per l'IM pregresso se non ≥ 40 ms
      if (ctx.lafb && (l === 'I' || l === 'aVL') && !x.qs && !(x.qd !== null && x.qd >= 40 && !(d.fotoDaVerificare && !man['leads.' + l + '.qd']))) return;
      if (l === 'V2' || l === 'V3') {
        if (x.qs || (x.q !== null && x.q >= 0.5 && x.qd !== null && x.qd > 20 && x.qOkFoto)) { qual[l] = x; }
      } else if (x.qs || (x.q !== null && x.q >= 1 && x.qd !== null && x.qd >= 30 && x.qOkFoto)) {
        qual[l] = x;
      }
    });
    const groups = [
      { nome: 'inferiore', leads: ['II', 'III', 'aVF'], ok: q => q.filter(l => l !== 'III').length >= 1 && q.length >= 2 },
      { nome: 'laterale alta', leads: ['I', 'aVL'], ok: q => q.length >= 2 },
      { nome: 'anteriore', leads: ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'], ok: q => { const idx = q.map(l => ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'].indexOf(l)).sort(); for (let i = 1; i < idx.length; i++) if (idx[i] - idx[i - 1] === 1) return true; return false; } }
    ];
    const terr = [];
    groups.forEach(g => {
      const q = g.leads.filter(l => qual[l]);
      if (!g.ok(q)) return;
      let nome = g.nome;
      if (g.nome === 'anteriore') { const v = q.map(l => +l.slice(1)); const mx = Math.max.apply(null, v), mi = Math.min.apply(null, v); nome = mx >= 5 && mi <= 4 ? 'anteriore estesa / antero-laterale' : mi >= 5 ? 'laterale (V5–V6)' : mi <= 2 ? 'antero-settale' : 'anteriore'; }
      terr.push({ nome, q });
    });
    if (!terr.length) return;
    const desc = l => { const x = qual[l]; return l + (x.qs ? ' QS' + (x.s !== null ? ' (S ' + f1(x.s) + ' mm' + (x.qd !== null ? ', ' + r0(x.qd) + ' ms' : '') + ')' : '') : ' Q ' + f1(x.q) + ' mm' + (x.qd !== null ? ' / ' + r0(x.qd) + ' ms' : '') + (x.r !== null ? ', R ' + f1(x.r) + ' mm' : '')); };
    const leadsAll = [].concat.apply([], terr.map(t => t.q));
    const daFoto = d.fotoDaVerificare && leadsAll.some(l => !man['leads.' + l + '.q'] && !man['leads.' + l + '.r']);
    // 1.8.4 (Daily ECG 30, ELI 280 «infarto inferiore, estensione posteriore [R prominente in V1/V2]»): con IM inferiore o laterale,
    // R/S ≥ 1 in V1 o V2 con T positiva concordante, QRS < 120 ms, senza BBDx/WPW → possibile estensione posteriore (IV UDMI 2018:
    // IM posteriore pregresso = R ≥ 40 ms in V1–V2 e R/S ≥ 1 con T positiva concordante in assenza di disturbi di conduzione)
    const rsPost = l => { const r = amp(d, l, 'r'), s2 = amp(d, l, 's'), t2 = amp(d, l, 't'); return r !== null && r >= 3 && r >= (s2 || 0) && t2 !== null && t2 > 0 ? l + ' R ' + f1(r) + '/S ' + f1(s2 || 0) + ' mm, T +' + f1(t2) : null; };
    const postL = terr.some(t => /inferiore|laterale/.test(t.nome)) && !ctx.rbbb && !ctx.wpw && !(m.qrs !== null && m.qrs >= 120) ? ['V1', 'V2'].map(rsPost).filter(Boolean) : [];
    const titolo = 'Onde Q patologiche' + ' – ' + terr.map(t => t.nome + ' (' + t.q.join(', ') + ')').join('; ') + (postL.length ? ' con possibile estensione posteriore (R prominente in ' + postL.map(x => x.split(' ')[0]).join('/') + ')' : '') + ': necrosi, IM pregresso a epoca non determinabile (o in evoluzione se c\'è STE nello stesso territorio)' + (daFoto ? ' – da verificare' : '');
    const f = F.add(CAT.OMI, 'q-pat-auto', titolo, LIV.MOD,
      (daFoto ? ['DA VERIFICARE: Q/QS letti automaticamente dalla foto (una piccola r iniziale può non essere vista). Controlla in ' + leadsAll.join(', ') + ' con lo strumento «Onda Q» (profondità e durata).'] : []).concat([
        'Misure: ' + leadsAll.map(desc).join('; ') + '.',
        'Criteri IV UDMI: Q > 20 ms o QS in V2–V3; Q ≥ 30 ms e ≥ 1 mm (o QS) in ≥ 2 derivazioni contigue (I–aVL; V1–V6; II–III–aVF).',
        (() => { const cl = leadsAll.filter(l => { const x = qual[l]; return x.qs || (x.qd !== null && x.qd >= 40) || (x.r !== null && x.r > 0 && x.q !== null && x.q >= 0.25 * x.r); }); return 'Criterio classico ripreso dalla V UDMI 2026 (Q ≥ 40 ms e/o profondità ≥ 25% della R in 2 derivazioni contigue; correla meglio con la necrosi transmurale alla RM): ' + (cl.length >= 2 ? 'soddisfatto in ' + cl.join(', ') : 'NON soddisfatto in ≥ 2 derivazioni' + (cl.length ? ' (solo ' + cl[0] + ')' : '') + ' → Q meno specifiche') + '.'; })(),
        'Diagnosi differenziale (pseudo-infarto): IVS / cardiomiopatia ipertrofica (Q settali profonde e strette), BBS e pre-eccitazione (esclusi qui), cardiomiopatia dilatativa/infiltrativa, BPCO e posizione verticale (QS V1–V3), errato posizionamento degli elettrodi precordiali (troppo alti), pneumotorace sinistro, embolia polmonare acuta (QIII isolata). Nel post-cardiochirurgia: nuova Q dopo CABG/valvola = possibile IM perioperatorio (V UDMI: IM correlato a procedura) → confronto con l\'ECG preoperatorio, troponina, eco (nuova acinesia).',
        'Se le Q sono NUOVE rispetto agli ECG precedenti con sintomi o troponina elevata: infarto recente/in evoluzione → valutazione cardiologica urgente.'
      ]).concat(postL.length ? ['Possibile ESTENSIONE POSTERIORE: ' + postL.join('; ') + '. IV UDMI 2018: IM posteriore pregresso = R ≥ 40 ms in V1–V2 e R/S ≥ 1 con T positiva concordante, senza disturbi di conduzione (equivalente speculare della Q posteriore). DD: transizione precoce (variante normale), ipertrofia ventricolare destra, BBDx, WPW, cardiomiopatia ipertrofica, elettrodi precordiali mal posizionati. Conferma: V7–V9 (onde Q) ed ecocardiogramma (acinesia della parete inferolaterale).'] : []), 'Thygesen K et al. IV Definizione Universale di IMA, Eur Heart J 2019;40:237 (Circulation 2018); V Definizione Universale 2026',
      'Confronta con ECG precedenti; ecocardiogramma per acinesia/assottigliamento parietale nel territorio corrispondente.');
    ctx.qPat = terr;
  }

  /* 1.5.4 – PANNELLO IPERTROFIA (richiesta di Cimox 27/11: «lettura automatica dell'ipertrofia destra e sinistra con
     gli ultimi criteri validati e descrizione dei criteri utilizzati»). Elenca OGNI criterio con valore misurato,
     soglia ed esito (positivo / negativo / non misurabile), sia per l'IVS sia per l'IVD; con BBS usa i criteri
     specifici per BBS. «≥» = valore minimo (tracce sovrapposte sulla foto). */
  function ipertrofiaPannello(d, m, F, ctx) {
    if (!Object.keys(d.leads || {}).length || ctx.paced || ctx.wpw) return;
    const sesso = (d.paziente || {}).sesso;
    const lc = d.lowConf || {}, man = d.manual || {};
    const lim = (l, k) => !man['leads.' + l + '.' + k] && /sovrapposta|minimo/.test(lc['leads.' + l + '.' + k] || '');
    const v = (l, k) => amp(d, l, k);
    const fm = (x, isMin) => x === null ? 'n.m.' : (isMin ? '≥ ' : '') + f1(x) + ' mm';
    const righe = [];
    const riga = (nome, valore, soglia, esito, fonte) => righe.push({ nome, valore, soglia, esito, fonte });
    const sum = (parts) => { if (parts.some(p => p[0] === null)) return [null, false]; return [parts.reduce((a, p) => a + p[0], 0), parts.some(p => p[1])]; };
    const es = (val, ok, isMin) => val === null ? 'non misurabile' : ok ? 'POSITIVO' : isMin ? 'negativo (valore minimo: verifica)' : 'negativo';
    const SV1 = [v('V1', 's'), lim('V1', 's')], SV2 = [v('V2', 's'), lim('V2', 's')], SV3 = [v('V3', 's'), lim('V3', 's')], SV4 = [v('V4', 's'), lim('V4', 's')];
    const RV5 = [v('V5', 'r'), lim('V5', 'r')], RV6 = [v('V6', 'r'), lim('V6', 'r')], RaVL = [v('aVL', 'r'), lim('aVL', 'r')], RV1 = [v('V1', 'r'), lim('V1', 'r')];
    const SV5 = [v('V5', 's'), lim('V5', 's')], SV6 = [v('V6', 's'), lim('V6', 's')];
    const RV56 = RV5[0] === null && RV6[0] === null ? [null, false] : (RV5[0] || 0) >= (RV6[0] || 0) ? RV5 : RV6;
    if (ctx.lbbb) {
      { const [x, mn] = sum([SV2, RV6]); riga('SV2 + RV6 (Klein 1984, specifico per BBS)', fm(x, mn), '> 45 mm', es(x, x !== null && x > 45, mn), 'Klein, Am Heart J 1984'); }
      { const [x, mn] = sum([SV1[0] !== null ? SV1 : SV2, RV56]); riga('Sokolow-Lyon SV1 + RV5/V6 (soglia per BBS)', fm(x, mn), '≥ 30 mm', es(x, x !== null && x >= 30, mn), 'Burgos, Arq Bras Cardiol 2017 (spec. 88%)'); }
      riga('R in aVL (soglia per BBS)', fm(RaVL[0], RaVL[1]), '≥ 11 mm', es(RaVL[0], RaVL[0] !== null && RaVL[0] >= 11, RaVL[1]), 'Burgos 2017 (spec. 97%)');
      const laa = m.ptfv1 !== undefined ? m.ptfv1 >= 0.04 : null;
      riga('Anomalia atriale sinistra (PTFV1) ± QRS > 155 ms', laa === null ? 'PTFV1 n.m.; QRS ' + (m.qrs !== null ? r0(m.qrs) + ' ms' : 'n.m.') : 'PTFV1 ' + f2(m.ptfv1) + ' mm·s; QRS ' + (m.qrs !== null ? r0(m.qrs) : '—') + ' ms', 'PTFV1 ≥ 0,04 mm·s', laa === null ? 'non misurabile' : laa ? 'POSITIVO' : 'negativo', 'Mehta, Am J Cardiol 2000');
      riga('Criteri di IVD', '—', '—', 'non applicabili con BBS', 'AHA/ACCF/HRS 2009');
    } else {
      { const [x, mn] = sum([SV1, RV56]); riga('Sokolow-Lyon SV1 + RV5/V6', fm(x, mn), '≥ 35 mm', es(x, x !== null && x >= 35, mn), 'Sokolow-Lyon 1949; AHA/ACCF/HRS 2009'); }
      const cs = sesso === 'F' ? 20 : 28;
      { const [x, mn] = sum([RaVL, SV3]); riga('Cornell RaVL + SV3', fm(x, mn), '> ' + cs + ' mm (' + (sesso === 'F' ? 'donna' : 'uomo') + ')', es(x, x !== null && x > cs, mn), 'Casale 1985');
        const cp = x !== null && m.qrs !== null ? (x + (sesso === 'F' ? 6 : 0)) * m.qrs : null;
        riga('Prodotto di Cornell', cp === null ? 'n.m.' : (mn ? '≥ ' : '') + r0(cp) + ' mm·ms', '≥ 2440 mm·ms', es(cp, cp !== null && cp >= 2440, mn), 'Molloy 1992'); }
      riga('R in aVL', fm(RaVL[0], RaVL[1]), '> 11 mm', es(RaVL[0], RaVL[0] !== null && RaVL[0] > 11, RaVL[1]), 'AHA/ACCF/HRS 2009');
      { let deep = null, dl = null, dm = false; LEADS.forEach(l => { const x = v(l, 's'); if (x !== null && (deep === null || x > deep)) { deep = x; dl = l; dm = lim(l, 's'); } });
        const pl = deep !== null && SV4[0] !== null ? (dl === 'V4' ? 2 * SV4[0] : deep + SV4[0]) : null; const ps = sesso === 'F' ? 23 : 28;
        riga('Peguero-Lo Presti S più profonda' + (dl ? ' (' + dl + ')' : '') + ' + SV4', fm(pl, dm || SV4[1]), '≥ ' + ps + ' mm', es(pl, pl !== null && pl >= ps, dm || SV4[1]), 'Peguero, JACC 2017'); }
      riga('Pattern «strain» (ST-T secondario laterale)', ctx.strain ? 'presente' : 'assente', '—', ctx.strain ? 'POSITIVO (supporto)' : 'negativo', 'AHA/ACCF/HRS 2009');
      // IVD
      if (!ctx.rbbb) {
        riga('IVD: R in V1', fm(RV1[0], RV1[1]), '≥ 7 mm', es(RV1[0], RV1[0] !== null && RV1[0] >= 7, RV1[1]), 'AHA/ACCF/HRS 2009');
        const rs = RV1[0] !== null && SV1[0] ? RV1[0] / SV1[0] : null;
        riga('IVD: R/S in V1', rs === null ? 'n.m.' : f1(rs), '> 1 (QRS < 120 ms)', rs === null ? 'non misurabile' : rs > 1 && (m.qrs === null || m.qrs < 120) ? 'POSITIVO' : 'negativo', 'AHA/ACCF/HRS 2009');
        const S56 = SV5[0] === null && SV6[0] === null ? [null, false] : (SV5[0] || 0) >= (SV6[0] || 0) ? SV5 : SV6;
        riga('IVD: S in V5 o V6', fm(S56[0], S56[1]), '≥ 7 mm', es(S56[0], S56[0] !== null && S56[0] >= 7, S56[1]), 'AHA/ACCF/HRS 2009');
        { const [x, mn] = sum([RV1, S56]); riga('IVD: RV1 + SV5/V6 (Sokolow-Lyon destro)', fm(x, mn), '> 10,5 mm', es(x, x !== null && x > 10.5, mn), 'Sokolow-Lyon 1949'); }
        riga('IVD: asse', m.asse !== null && m.asse !== undefined ? r0(m.asse) + '°' : 'n.m.', '≥ +110°', m.asse === null || m.asse === undefined ? 'non misurabile' : m.asse >= 110 && m.asse <= 180 ? 'POSITIVO' : 'negativo', 'AHA/ACCF/HRS 2009');
      } else {
        const rp = RV1[0];
        riga('IVD con BBDx: R′ in V1', fm(rp, RV1[1]), '> 15 mm', es(rp, rp !== null && rp > 15, RV1[1]), 'AHA/ACCF/HRS 2009');
        riga('IVD con BBDx: asse', m.asse !== null && m.asse !== undefined ? r0(m.asse) + '°' : 'n.m.', '≥ +110°', m.asse === null || m.asse === undefined ? 'non misurabile' : m.asse >= 110 && m.asse <= 180 ? 'POSITIVO' : 'negativo', 'AHA/ACCF/HRS 2009');
      }
    }
    const pos = righe.filter(r => /^POSITIVO/.test(r.esito)).length, nm = righe.filter(r => r.esito === 'non misurabile').length;
    const f = F.add(CAT.CAMERE, 'ipertrofia-pannello', 'Ipertrofia ventricolare: criteri valutati (' + pos + ' positivi, ' + nm + ' non misurabili)', LIV.INFO,
      righe.map(r => r.nome + ': ' + r.valore + ' (soglia ' + r.soglia + ') → ' + r.esito + ' [' + r.fonte + ']').concat([
        'Sensibilità dei criteri ECG di voltaggio bassa (~20–50%), specificità alta (~85–95%): criteri negativi NON escludono l\'ipertrofia; la conferma è ecocardiografica.',
        d.fotoDaVerificare ? 'Ampiezze lette dalla foto: le S profonde e le R alte che toccano la riga vicina sono valori minimi («≥»); misurale con lo strumento «Onda R/S» e il pannello si ricalcola.' : '']).filter(Boolean),
      'Hancock EW et al. AHA/ACCF/HRS 2009 (parte V); Peguero JG et al. JACC 2017;69:1694; Klein 1984; Mehta 2000; Burgos 2017');
    f.tabella = righe;
  }

  function analizzaCamere(d, m, F, ctx) {
    const a = d.atri || {};
    const sesso = (d.paziente || {}).sesso;
    const eta = n((d.paziente || {}).eta);
    // Atri
    if (!['fa', 'flutter'].includes(ctx.ritmo)) {
      const pII = n(a.pAmpII), pV1 = n(a.pAmpV1);
      if ((pII !== null && pII > 2.5) || (pV1 !== null && pV1 > 1.5)) {
        F.add(CAT.CAMERE, 'iad', 'Ingrandimento atriale destro (P "polmonare")', LIV.MOD,
          [(pII !== null ? 'P in II ' + f1(pII) + ' mm (> 2,5). ' : '') + (pV1 !== null ? 'Componente positiva di P in V1 ' + f1(pV1) + ' mm (> 1,5).' : '')],
          'AHA/ACCF/HRS 2009');
      }
      const lae = [];
      if (m.p !== null && m.p > 160) F.add(CAT.QUALITA, 'p-insolita', 'Durata dell\'onda P insolita (' + r0(m.p) + ' ms)', LIV.INFO,
        ['Valori > 160 ms sono rari: verificare la misura (inizio/fine della P) prima di diagnosticare anomalia atriale o blocco interatriale.'], '');
      if (m.p !== null && m.p >= 120) lae.push('durata P ' + r0(m.p) + ' ms (≥ 120)');
      if (m.ptfv1 !== undefined && m.ptfv1 >= 0.04) lae.push('PTFV1 ' + f2(m.ptfv1) + ' mm·s (≥ 0,04)');
      if (a.pNotch) lae.push('P bifida in II ("P mitrale")');
      if (lae.length) {
        F.add(CAT.CAMERE, 'ias', 'Ingrandimento atriale sinistro / anomalia atriale sinistra', LIV.MOD, ['Criteri: ' + lae.join('; ') + '.'], 'AHA/ACCF/HRS 2009');
      }
      if (m.p !== null && m.p >= 120) {
        if (a.pBifInf) F.add(CAT.CAMERE, 'bia-avanzato', 'Blocco interatriale avanzato (sindrome di Bayés)', LIV.ALTO,
          ['P ≥ 120 ms con morfologia bifasica (+/−) in II, III, aVF.', 'Associato a FA e ictus cardioembolico.'], 'Bayés de Luna 2012 (consenso ISHNE)');
        else F.add(CAT.CAMERE, 'bia-parziale', 'Blocco interatriale parziale', LIV.MOD, ['P ≥ 120 ms senza componente negativa terminale in inferiori.'], 'Bayés de Luna 2012');
      }
    }

    // IVS
    // 1.5.3 (segnalazione di Cimox 27/11: BBS con probabile IVS non segnalata): con BBS i criteri di voltaggio
    // classici perdono specificità, ma alcuni criteri restano utili per «includere» l'IVS (alta specificità, bassa
    // sensibilità): SV2 + RV6 > 45 mm (Klein 1984), Sokolow-Lyon ≥ 30 mm (spec. 88%) e RaVL ≥ 11 mm (spec. 97%)
    // (Burgos 2017, ipertesi con BBS, eco come riferimento), anomalia atriale sinistra (PTFV1 ≥ 0,04 mm·s) e
    // QRS > 155 ms (Mehta 2000: AAS sens. ~80%, spec. ~90%). L'IVS all'eco è presente in ~2/3 dei pazienti con BBS.
    if (ctx.lbbb && !ctx.paced && !ctx.wpw) {
      const SV1 = amp(d, 'V1', 's'), SV2 = amp(d, 'V2', 's'), SV3b = amp(d, 'V3', 's'), RV5 = amp(d, 'V5', 'r'), RV6 = amp(d, 'V6', 'r'), RaVL = amp(d, 'aVL', 'r');
      const crit = [], mis = [];
      if (SV2 !== null && RV6 !== null) { const v = SV2 + RV6; mis.push('SV2 + RV6 = ' + f1(v) + ' mm'); if (v > 45) crit.push('SV2 + RV6 = ' + f1(v) + ' mm (> 45, Klein 1984)'); }
      const sv = SV1 !== null ? SV1 : SV2;
      if (sv !== null && (RV5 !== null || RV6 !== null)) { const v = sv + Math.max(RV5 || 0, RV6 || 0); mis.push('Sokolow-Lyon ' + f1(v) + ' mm' + (SV1 === null ? ' (con SV2)' : '')); if (v >= 30) crit.push('Sokolow-Lyon ' + (SV1 === null ? '(SV2 + RV5/V6) ' : '') + '= ' + f1(v) + ' mm (≥ 30 con BBS, specificità ~88%)'); }
      if (RaVL !== null) { mis.push('RaVL ' + f1(RaVL) + ' mm'); if (RaVL >= 11) crit.push('R in aVL = ' + f1(RaVL) + ' mm (≥ 11, specificità ~97%)'); }
      if (SV3b !== null) mis.push('SV3 ' + f1(SV3b) + ' mm');
      const laa = m.ptfv1 !== undefined && m.ptfv1 >= 0.04;
      if (laa) crit.push('anomalia atriale sinistra (PTFV1 ' + f2(m.ptfv1) + ' mm·s ≥ 0,04)' + (m.qrs !== null && m.qrs > 155 ? ' con QRS ' + r0(m.qrs) + ' ms (> 155)' : '') + ' (Mehta 2000)');
      else if (m.qrs !== null && m.qrs > 155) mis.push('QRS ' + r0(m.qrs) + ' ms (> 155: associato a IVS se c\'è anomalia atriale sinistra – misura la P in V1)');
      const daVer = d.fotoDaVerificare;
      const fonte = 'Klein RC et al. Am Heart J 1984; Mehta A et al. Am J Cardiol 2000;85:354; Burgos PFM et al. Arq Bras Cardiol 2017;108:47; Hancock EW et al. AHA/ACCF/HRS 2009 (parte V)';
      if (crit.length) {
        ctx.lvh = true;
        F.add(CAT.CAMERE, 'ivs-bbs', 'Ipertrofia ventricolare sinistra probabile (criteri specifici per BBS)' + (daVer ? ' – da verificare' : ''), daVer ? LIV.INFO : LIV.MOD,
          (daVer ? ['DA VERIFICARE: ampiezze lette dalla foto. Misura S in V1–V3 e R in V5, V6, aVL con lo strumento «Onda R/S» e conferma.'] : []).concat(['Criteri positivi: ' + crit.join('; ') + '.',
            'Con BBS i criteri di voltaggio hanno specificità alta ma sensibilità bassa (13–22% per Sokolow): un criterio positivo rende probabile l\'IVS.',
            'L\'IVS è presente all\'eco in circa 2 pazienti su 3 con BBS (ipertesi).']), fonte, 'Confermare con ecocardiogramma (massa VS, FEVS, dissincronia).');
      } else if ((d.extra || {}).sSovrapposte && d.extra.sSovrapposte.length && daVer) {
        F.add(CAT.CAMERE, 'ivs-bbs-poss', 'Ipertrofia ventricolare sinistra possibile con BBS – S profonde da misurare', LIV.MOD,
          ['Le S di ' + d.extra.sSovrapposte.join(', ') + ' sono così profonde da toccare/attraversare la riga sottostante del foglio (ampiezza sottostimata dalla lettura automatica).',
            'Misura SV2 (e SV1, SV3) e RV6 con lo strumento «Onda R/S»: SV2 + RV6 > 45 mm (Klein 1984) o Sokolow ≥ 30 mm rendono probabile l\'IVS con BBS.',
            mis.length ? 'Valori letti (minimi): ' + mis.join('; ') + '.' : ''].filter(Boolean), fonte, 'Confermare con ecocardiogramma.');
      } else if (Object.keys(d.leads || {}).length) {
        F.add(CAT.CAMERE, 'ivs-bbs-neg', 'IVS con BBS: criteri specifici non soddisfatti – non esclusa', LIV.INFO,
          [(mis.length ? 'Misure: ' + mis.join('; ') + '. ' : '') + 'Soglie con BBS: SV2 + RV6 > 45 mm; Sokolow ≥ 30 mm; RaVL ≥ 11 mm; anomalia atriale sinistra (± QRS > 155 ms).',
            'Sensibilità bassa: criteri negativi NON escludono l\'IVS (presente all\'eco in ~2/3 dei BBS). Se il dubbio clinico c\'è (ipertensione, valvulopatia aortica, voltaggi alti a vista) → ecocardiogramma.',
            daVer ? 'Ampiezze lette dalla foto: le S profonde in V2–V3 e le R alte possono essere sottostimate (tracce sovrapposte) → misurale con lo strumento «Onda R/S».' : ''].filter(Boolean), fonte);
      }
    } else if (ctx.paced || ctx.wpw) {
      if (Object.keys(d.leads || {}).length) F.add(CAT.CAMERE, 'ivs-nv', 'Criteri di voltaggio per IVS non applicabili', LIV.INFO, ['Non validati in presenza di ritmo stimolato o pre-eccitazione.'], 'AHA/ACCF/HRS 2009');
    } else {
      const SV1 = amp(d, 'V1', 's'), RV5 = amp(d, 'V5', 'r'), RV6 = amp(d, 'V6', 'r');
      const RaVL = amp(d, 'aVL', 'r'), SV3 = amp(d, 'V3', 's'), SV4 = amp(d, 'V4', 's');
      const crit = [];
      if (SV1 !== null && (RV5 !== null || RV6 !== null)) {
        const v = SV1 + Math.max(RV5 || 0, RV6 || 0);
        if (v >= 35) crit.push('Sokolow-Lyon SV1 + RV5/V6 = ' + f1(v) + ' mm (≥ 35)');
      }
      if (RaVL !== null && SV3 !== null) {
        const cv = RaVL + SV3;
        const sog = sesso === 'F' ? 20 : 28;
        if (cv > sog) crit.push('Cornell RaVL + SV3 = ' + f1(cv) + ' mm (> ' + sog + ')');
        if (m.qrs) {
          const cp = (cv + (sesso === 'F' ? 6 : 0)) * m.qrs;
          if (cp >= 2440) crit.push('Prodotto di Cornell = ' + r0(cp) + ' mm·ms (≥ 2440)');
        }
      }
      if (RaVL !== null && RaVL > 11) crit.push('R in aVL = ' + f1(RaVL) + ' mm (> 11)' + (ctx.lafb ? ' – poco specifico con EAS (la R di aVL aumenta per il solo emiblocco)' : ''));
      // 1.6.2 – EMIBLOCCO ANTERIORE SINISTRO: criterio di Gertsch (S in III + massimo R+S precordiale ≥ 30 mm uomini,
      // ≥ 28 mm donne; AHA/ACCF/HRS 2009 parte V; Gertsch M et al. Am J Cardiol 1988; Ravi S et al. Ann Noninvasive
      // Electrocardiol 2013;18:21)
      if (ctx.lafb) {
        const SIII = amp(d, 'III', 's'); let mx = null, mxL = null;
        PREC.forEach(l => { const v = qrsAmp(d, l); if (v !== null && (mx === null || v > mx)) { mx = v; mxL = l; } });
        if (SIII !== null && mx !== null) { const g = SIII + mx, sg = sesso === 'F' ? 28 : 30; if (g >= sg) crit.push('Gertsch (EAS) SIII + (R+S) max precordiale (' + mxL + ') = ' + f1(g) + ' mm (≥ ' + sg + ')'); }
      }
      // Peguero-Lo Presti
      let deep = null, deepLead = null;
      LEADS.forEach(l => { const s = amp(d, l, 's'); if (s !== null && (deep === null || s > deep)) { deep = s; deepLead = l; } });
      if (deep !== null && SV4 !== null) {
        const plp = deepLead === 'V4' ? 2 * SV4 : deep + SV4;
        const sog = sesso === 'F' ? 23 : 28;
        if (plp >= sog) crit.push('Peguero-Lo Presti S più profonda (' + deepLead + ') + SV4 = ' + f1(plp) + ' mm (≥ ' + sog + ')');
      }
      // pattern "strain": ST sottoslivellato discendente con T negativa asimmetrica nelle derivazioni a R dominante (I, aVL, V4–V6)
      const strainLeads = ['I', 'aVL', 'V4', 'V5', 'V6'].filter(l => st(d, l) !== null && st(d, l) <= -0.5 && amp(d, l, 't') !== null && amp(d, l, 't') <= -1 && (amp(d, l, 'r') || 0) > (amp(d, l, 's') || 0));
      const strain = !!(d.pattern && d.pattern.strain) || (strainLeads.length >= 2 && strainLeads.some(l => ['V5', 'V6'].includes(l)));
      ctx.strain = strain; ctx.strainLeads = strainLeads;
      // 1.4.0: criteri di voltaggio segnalati dall'elettrocardiografo (modulo «Misure stampate»): l'apparecchio
      // misura R e S sul segnale digitale anche quando sulla carta (6×2) le tracce si sovrappongono
      const ivsStamp = !!(d.stampate && d.stampate.ivs);
      if (ivsStamp) crit.unshift('criteri di voltaggio per IVS segnalati dall\'elettrocardiografo (misure stampate)');
      if (crit.length) {
        ctx.lvh = true;
        const det = ['Criteri positivi: ' + crit.join('; ') + '.'];
        const daVer = d.fotoDaVerificare && !ivsStamp;
        if (eta !== null && eta < 35) det.push('Età < 35 anni: i criteri di voltaggio hanno bassa specificità.');
        if (strain) det.push('Pattern "strain"' + (strainLeads.length ? ' in ' + strainLeads.join(', ') : '') + ': ST discendente con T negativa asimmetrica nelle derivazioni a R dominante (alterazioni secondarie della ripolarizzazione).');
        // 1.3.5: con ampiezze lette dalla foto e non ancora verificate i criteri di voltaggio restano "da verificare"
        // (segnalazione: falsa IVS «Sokolow > 35 mm» su un tracciato a bassi voltaggi)
        if (daVer) det.unshift('DA VERIFICARE: ampiezze lette automaticamente dalla foto. Prima di accettare il reperto misura S in V1/V3 e R in V5/V6/aVL con lo strumento «Onda R/S» (o correggile nella scheda Derivazioni) e conferma le misure.');
        if (ivsStamp) det.push('Criteri ECG di voltaggio: sensibilità bassa (~20–50%), specificità alta (~85–95%); nel giovane e nell\'atleta specificità ridotta (Hancock 2009).');
        // 1.6.2 (caso 20: BBDx + EAS con «IVS con alterazioni ST-T» stampata): con BBDx e/o EAS i criteri di voltaggio sono
        // poco affidabili (EAS: R di aVL e Cornell aumentati, S in V1–V3 ridotte; BBDx: S in V1 ridotta, ST-T secondario) → IVS
        // solo «possibile», criterio di Gertsch con EAS (AHA/ACCF/HRS 2009 parte V)
        const cond = ctx.rbbb && ctx.lafb ? 'BBDx + EAS' : ctx.rbbb ? 'BBDx' : ctx.lafb ? 'EAS' : null;
        if (cond) det.push('Con ' + cond + ' i criteri di voltaggio sono poco affidabili' + (ctx.lafb ? ' (EAS: R di aVL e indice di Cornell aumentati dal solo emiblocco; criterio raccomandato: Gertsch SIII + (R+S) max precordiale ≥ 30 mm, ≥ 28 mm nelle donne)' : '') + (ctx.rbbb ? '; con BBDx S in V1 ridotta e ST-T secondario' : '') + ': IVS da confermare con l\'ecocardiogramma.');
        F.add(CAT.CAMERE, 'ivs', (cond ? 'Ipertrofia ventricolare sinistra possibile (voltaggi con ' + cond + ')' : strain ? 'Ipertrofia ventricolare sinistra con alterazioni della ripolarizzazione ("strain")' : ivsStamp ? 'Ipertrofia ventricolare sinistra probabile (criteri di voltaggio)' : 'Ipertrofia ventricolare sinistra (criteri ECG)') + (daVer ? ' – da verificare' : ''), daVer ? LIV.INFO : LIV.MOD, det.concat(strain ? ['Lo strain si associa a maggiore massa ventricolare e a prognosi peggiore; ST e T sono discordanti al QRS (secondari).'] : []),
          'Hancock EW et al. AHA/ACCF/HRS 2009 (parte V); Peguero-Lo Presti JACC 2017', 'Confermare con ecocardiogramma; l\'IVS può simulare/mascherare ischemia (ST secondario): confrontare con ECG precedenti.');
      } else if (strain && strainLeads.length) {
        ctx.strainNoVolt = true;
        F.add(CAT.RIPOL, 'strain-novolt', 'Sottoslivellamento ST con T negativa asimmetrica laterale (pattern tipo "strain")', LIV.MOD,
          ['ST discendente con T negativa in ' + strainLeads.join(', ') + ' (derivazioni a R dominante).',
            'DD: IVS (i criteri di voltaggio hanno sensibilità < 50%: verificare R e S, anche se le tracce si sovrappongono), ischemia subendocardica, digitale, cardiomiopatia ipertrofica.'],
          'Hancock EW et al. AHA/ACCF/HRS 2009 (parte V)', 'Confrontare con ECG precedenti, troponina se clinica compatibile, ecocardiogramma.');
      }
    }

    // IVD
    if (!ctx.rbbb && !ctx.paced) {
      const RV1 = amp(d, 'V1', 'r'), SV1 = amp(d, 'V1', 's'), SV5 = amp(d, 'V5', 's'), SV6 = amp(d, 'V6', 's');
      const c = [];
      if (RV1 !== null && RV1 >= 7) c.push('R in V1 ≥ 7 mm');
      if (RV1 !== null && SV1 !== null && SV1 > 0 && RV1 / SV1 > 1 && (m.qrs === null || m.qrs < 120)) c.push('R/S in V1 > 1');
      if ((SV5 !== null && SV5 >= 7) || (SV6 !== null && SV6 >= 7)) c.push('S in V5 o V6 ≥ 7 mm');
      if (RV1 !== null && (SV5 !== null || SV6 !== null) && RV1 + Math.max(SV5 || 0, SV6 || 0) > 10.5) c.push('RV1 + SV5/V6 > 10,5 mm');
      if (m.asse !== undefined && m.asse !== null && m.asse >= 110 && m.asse <= 180) c.push('asse ≥ +110°');
      // 1.8.0 (caso 11: S di V5 10 mm letta per intero, R di V1 0,7 mm, asse −5°): «S in V5/V6» e «RV1 + SV5/V6» con una r di V1 piccola
      // sono la STESSA misura contata due volte (transizione spostata a sinistra): senza asse ≥ +90° valgono un solo criterio
      if (c.length === 2 && RV1 !== null && RV1 < 4 && /^S in V5/.test(c[0]) && /^RV1/.test(c[1]) && !(m.asse >= 90)) c.pop();
      if (c.length >= 2 && ctx.lvh) {
        F.add(CAT.CAMERE, 'ivd-poss', 'Possibile ipertrofia biventricolare (criteri di IVD in presenza di IVS)', LIV.INFO,
          ['Criteri di IVD: ' + c.join('; ') + '.', 'Con IVS i criteri di IVD hanno bassa sensibilità e specificità: confermare con ecocardiogramma; verificare che le S in V5–V6 non siano misure errate (tracce sovrapposte).'],
          'Hancock EW et al. AHA/ACCF/HRS 2009 (parte V)');
      } else if (c.length >= 2) {
        ctx.rvhProbabile = true;
        F.add(CAT.CAMERE, 'ivd', 'Ipertrofia ventricolare destra probabile', LIV.MOD, ['Criteri: ' + c.join('; ') + '.', 'DD della R dominante in V1: IM posteriore, BBDx, WPW, cardiomiopatia ipertrofica, destrocardia.'], 'AHA/ACCF/HRS 2009');
      } else if (c.length === 1) {
        F.add(CAT.CAMERE, 'ivd-poss', 'Ipertrofia ventricolare destra possibile (1 criterio)', LIV.INFO, ['Criterio: ' + c[0] + '.'], 'AHA/ACCF/HRS 2009');
      }
    }
    ipertrofiaPannello(d, m, F, ctx);

    // Bassi voltaggi
    /* 1.7.4 (casi 25–26, 6×2 con QRS precordiali di 15–35 mm): dalla FOTO i tratti ripidi e sottili del QRS che invadono
       la riga vicina possono andare persi o essere tagliati → ampiezza del QRS SOTTOSTIMATA (caso 26: V5 «1 mm» con T
       di 4 mm) e falsi «bassi voltaggi». Una T più ampia del QRS (|T| ≥ 2 mm e > R + S) in una derivazione letta dalla
       foto e non corretta a mano indica un QRS non catturato: con ≥ 2 derivazioni così nel gruppo (periferiche o
       precordiali) i bassi voltaggi di quel gruppo non vengono dichiarati (nota con le derivazioni da misurare). */
    const manV = d.manual || {};
    const qrsSosp = d.fotoDaVerificare ? LEADS.filter(l => { const q = qrsAmp(d, l), t = amp(d, l, 't'); return q !== null && t !== null && Math.abs(t) >= 2 && Math.abs(t) > q && !manV['leads.' + l + '.r'] && !manV['leads.' + l + '.s']; }) : [];
    ctx.qrsSosp = qrsSosp;
    const sospL = qrsSosp.filter(l => LIMB.indexOf(l) >= 0), sospP = qrsSosp.filter(l => PREC.indexOf(l) >= 0);
    const limb = LIMB.map(l => qrsAmp(d, l));
    const prec = PREC.map(l => qrsAmp(d, l));
    /* 1.7.5 (Daily ECG 27: «bassi voltaggi periferici» con R di II ≈ 5,5 mm, non stampati dall'elettrocardiografo): dalla
       FOTO l'ampiezza del QRS ha un errore di ± 0,5 mm (tratti ripidi chiari, punta della R) → con valori letti dalla foto e
       non corretti a mano i bassi voltaggi si dichiarano solo con un margine (massimo < 4,5 mm nelle periferiche, < 9 mm
       nelle precordiali); tra 4,5 e 5 mm (9–10 mm) solo una nota «ai limiti» */
    const fotoV = (grp) => d.fotoDaVerificare && grp.some(l => !manV['leads.' + l + '.r'] && !manV['leads.' + l + '.s']);
    const limMaxL = fotoV(LIMB) ? 4.5 : 5, limMaxP = fotoV(PREC) ? 9 : 10;
    const lowLimb = limb.every(x => x !== null) && limb.every(x => x < limMaxL) && sospL.length < 2;
    const lowPrec = prec.every(x => x !== null) && prec.every(x => x < limMaxP) && sospP.length < 2;
    const borderL = !lowLimb && limb.every(x => x !== null) && limb.every(x => x < 5) && sospL.length < 2;
    const borderP = !lowPrec && prec.every(x => x !== null) && prec.every(x => x < 10) && sospP.length < 2;
    if (borderL || borderP) {
      const mx = (grp, vals) => { const v = Math.max.apply(null, vals); return f1(v) + ' mm in ' + grp[vals.indexOf(v)]; };
      F.add(CAT.QUALITA, 'bassi-volt-lim', 'QRS ' + (borderL && borderP ? 'periferici e precordiali' : borderL ? 'periferici' : 'precordiali') + ' ai limiti inferiori (bassi voltaggi non dichiarati)', LIV.INFO,
        [(borderL ? 'Periferiche: QRS massimo ' + mx(LIMB, limb) + ' (soglia < 5 mm in tutte). ' : '') + (borderP ? 'Precordiali: QRS massimo ' + mx(PREC, prec) + ' (soglia < 10 mm in tutte).' : ''),
          'Valori letti dalla foto entro ~0,5 mm dalla soglia: l\'errore di misura (punta della R, tratti ripidi chiari) non permette di dichiarare i bassi voltaggi. Misura il QRS più ampio con lo strumento «Onda R/S».'],
        'AHA/ACCF/HRS 2009; Minnesota Code 9-1');
    }
    if (qrsSosp.length >= 2) F.add(CAT.QUALITA, 'qrs-foto-basso', 'Ampiezza del QRS probabilmente sottostimata dalla foto in ' + qrsSosp.join(', '), LIV.INFO,
      ['In queste derivazioni l\'onda T letta è più ampia del QRS: i tratti ripidi del QRS (sottili, o che invadono la riga vicina) sono stati persi o tagliati nella lettura.',
        'R, S e i criteri di voltaggio (bassi voltaggi, ipertrofia) non sono valutabili in queste derivazioni: misura R e S con lo strumento «Onda R/S».']);
    if (lowLimb || lowPrec) {
      const p = d.pattern || {};
      F.add(CAT.CAMERE, 'bassi-volt', 'Bassi voltaggi del QRS' + (lowLimb && lowPrec ? ' (periferici e precordiali)' : lowLimb ? ' (periferici)' : ' (precordiali)'), LIV.MOD,
        ['QRS < 5 mm in tutte le periferiche' + (lowPrec ? ' e/o < 10 mm in tutte le precordiali' : '') + '.',
          'Cause: versamento pericardico, obesità, BPCO/enfisema, amiloidosi, mixedema, edema anasarcatico.'].concat((d.contesto || {}).postCCH ? ['Post-cardiochirurgia: confrontare con l\'ECG preoperatorio — una riduzione NUOVA dei voltaggi orienta verso versamento pericardico (anche localizzato, con tamponamento regionale), versamento pleurico, pneumotorace o edema; valutare ecocardiogramma, drenaggi ed emodinamica (PVC, PA, diuresi, lattati).', 'Accuratezza: per il tamponamento i bassi voltaggi hanno sensibilità 56% e specificità 74% (Argula 2015, versamento neoplastico): la loro assenza non lo esclude. Nelle prime 24 h dopo cardiochirurgia anche l\'ecocardiogramma è poco sensibile (37%, Ellenbroek 2022): un esame negativo non esclude il tamponamento se il sospetto clinico resta.'] : []), 'AHA/ACCF/HRS 2009; ESC 2025 Miocarditi e Pericarditi',
        (d.contesto || {}).postCCH ? 'Se nuovi rispetto al preoperatorio: ecocardiogramma e valutazione emodinamica.' : undefined);
      if (p.alternanza && m.fc && m.fc > 100) {
        F.add(CAT.CAMERE, 'tamponamento', 'Sospetto tamponamento cardiaco', LIV.CRIT,
          ['Triade: bassi voltaggi + alternanza elettrica + tachicardia sinusale.'],
          'ESC 2025 Miocarditi e Pericarditi', 'Ecocardiogramma urgente. Nel post-cardiochirurgia considerare tamponamento (anche localizzato) e revisione chirurgica.');
      }
    }
    if (amp(d, 'V3', 'r') !== null && amp(d, 'V3', 'r') <= 3 && !ctx.lbbb) {
      F.add(CAT.CAMERE, 'scarsa-r', 'Scarsa progressione dell\'onda R', LIV.INFO, ['R in V3 ≤ 3 mm.', 'Cause: IM anteriore pregresso, IVS, BBS, errato posizionamento elettrodi, BPCO.'], 'AHA/ACCF/HRS 2009');
    }
  }

  /* =====================================================================
     6. ISCHEMIA / OMI
     ===================================================================== */
  function sogliaSTE(l, sesso, eta) {
    if (l === 'V2' || l === 'V3') {
      if (sesso === 'F') return 1.5;
      if (eta !== null && eta < 40) return 2.5;
      return 2.0;
    }
    return 1.0;
  }
  function territorioDi(leads) {
    const t = [];
    Object.keys(TERR).forEach(k => { if (TERR[k].some(l => leads.includes(l))) t.push(k); });
    return t;
  }

  /* 1.8.5 (Daily ECG 31: paziente di cardiochirurgia, stampato «sopraslivellamento di ST compatibile con lesione,
     pericardite o ripolarizzazione precoce»; l'app diceva «STEMI anterolaterale (esteso) – IVA prossimale – alto» per la
     formula IVA positiva). STE DIFFUSO DIRETTO VERSO L'APICE: ST ≥ 0,5 mm SIA in I SIA in II, ST sottoslivellato in aVR
     (≤ −0,5 mm), ST ≥ 0,5 mm anche in V5 o V6, STE in tutti e 3 i territori (inferiore, laterale, anteriore), nessuno STD
     ≥ 0,5 mm fuori da aVR/V1, STE II ≥ III, nessuna convessità e STE < 5 mm. Il vettore dello ST è diretto verso l'apice
     (+30/+60°): è il quadro della pericardite (anche post-pericardiotomica) e della variante normale, non di un singolo
     territorio coronarico (l'occlusione dà STE nel suo territorio con STD reciproco in III/aVL o in I/aVL; ESC 2025;
     Witting 2020; Bischof 2016). Restano segni di occlusione (che annullano questo quadro) reciprocità, STE III > II, STD
     in aVL, convessità, onde Q, T iperacute in ≥ 2 derivazioni, distorsione terminale. */
  function steApice(d) {
    const v = {}; LEADS.forEach(l => { v[l] = st(d, l); });
    const p = d.pattern || {}, sh = d.autoSTShape || {};
    const s05 = LEADS.filter(l => l !== 'aVR' && l !== 'V1' && v[l] !== null && v[l] >= 0.5);
    const rec = LEADS.filter(l => l !== 'aVR' && l !== 'V1' && v[l] !== null && v[l] <= -0.5);
    const maxS = s05.length ? Math.max.apply(null, s05.map(l => v[l])) : 0;
    const ok = v.I !== null && v.II !== null && v.aVR !== null && v.I >= 0.5 && v.II >= 0.5 && v.aVR <= -0.5 &&
      ((v.V5 !== null && v.V5 >= 0.5) || (v.V6 !== null && v.V6 >= 0.5)) && territorioDi(s05).length >= 3 && !rec.length &&
      !(v.III !== null && v.III > v.II) && !(sh.convesso || []).length && !p.stConvesso && !p.distorsioneTerminale && !p.deWinter && maxS < 5;
    return ok ? { leads: s05, aVR: v.aVR } : null;
  }

  /* 1.7.0 – SMITH-MODIFIED SGARBOSSA AUTOMATICO (richiesta A di Cimox del 07/12). Regola (Smith SW et al. Ann Emerg Med
     2012;60:766 – ST misurato al punto J rispetto al PR; Meyers HP et al. Am Heart J 2015;170:1255): ≥ 1 derivazione con
     (1) STE concordante ≥ 1 mm, (2) STD concordante ≥ 1 mm in V1–V3, (3) STE discordante ≥ 1 mm con rapporto ST/S
     ≥ 0,25 in valore assoluto (≤ −0,25 con il segno: «discordanza eccessiva»). Derivazione: sens. 91%, spec. 90%;
     validazione BBS: sens. 80%, spec. 99% (Sgarbossa pesato 49%/100%). Ritmo stimolato dal VD (studio PERFECT, Dodd KW
     et al. Ann Emerg Med 2021;78:517): sens. 81% vs 56%, spec. 96% (controlli PS) / 84% (controlli angiografici).
     Barcellona (solo BBS, Di Marco A et al. JAHA 2020;9:e015573): deviazione ST concordante ≥ 1 mm in qualunque
     derivazione, o discordante ≥ 1 mm nelle derivazioni con max(R|S) ≤ 6 mm. Validazione esterna in PS (Lindow T et al.
     Int J Cardiol 2024;395:131569, BBS o stimolazione, 15 OMI su 623): Barcellona sens. 53%, spec. 82%; Smith-modified
     60% / 86% → nessuna regola basta da sola: ECG seriati, troponina, ecocardiogramma.
     Dalla FOTO: per ogni derivazione ST, R/S e rapporto ST/S sono riportati in una tabella; S letta come valore minimo
     («≥», traccia fusa con la riga sottostante) → rapporto massimo = ST/S «≥»: se < 0,25 la derivazione è negativa con
     certezza; altrimenti si usa la S RICOSTRUITA dalle branche (stima): ≥ 0,20 → «OMI non escludibile – misura ST e S»
     (tag omiSosp, mai STEMI-equivalente da una stima); < 0,20 → probabilmente proporzionato. */
  function sgarbossa(d, F, ctx) {
    const hits = [], barc = [], incerte = [], righe = [], nonVal = [], transiz = [];
    let c5 = false, c3 = false, c2 = false;
    const lc = d.lowConf || {}, man = d.manual || {};
    LEADS.forEach(l => {
      const r = amp(d, l, 'r'), s = amp(d, l, 's'), stv = st(d, l);
      if (stv !== null && r === null && s === null && Math.abs(stv) >= 1) nonVal.push(l + ' (ST ' + f1(stv) + ' mm)');
      if (stv === null || (r === null && s === null)) return;
      const rr = r || 0, ss = s || 0;
      const sMin = d.fotoDaVerificare && !man['leads.' + l + '.s'] && !!(lc['leads.' + l + '.s'] || ((d.extra || {}).sSovrapposte || []).indexOf(l) >= 0);
      const sEst = sMin ? amp(d, l, 'sEst') : null;
      const pos = rr >= ss;
      const maxRS = Math.max(rr, ss);
      const riga = { l, r: rr, s: ss, sTipo: sMin ? (sEst ? 'stimata' : 'minima') : 'misurata', sEst, st: stv, ratio: null, esito: 'negativo' };
      // 1.8.0 (caso 14: V4 con complesso RS di transizione, R 6,7 / S 2,6 mm e ST +1,2 mm in continuità con lo STE discordante di V3; prima
      // la S di V4 non si leggeva): in un RS di transizione la «concordanza» non è definita; dalla foto uno STE < 1,5 mm accanto a
      // una derivazione con S dominante e STE proporzionato non è un criterio positivo, ma va misurato
      const iV = ['V1', 'V2', 'V3', 'V4', 'V5'].indexOf(l), pv = iV > 0 ? ['V1', 'V2', 'V3', 'V4', 'V5'][iV - 1] : null;
      // 1.9.1 (caso 14 a 1800 px: la S di V3, profonda 25,7 mm, scende fino alla linea di base di V4 e il tracciatore di V4 la risale →
      // R di V4 letta 21,5 mm invece di ≈ 6,7 e «Smith-Sgarbossa positivo» falso): con la S della derivazione precedente ≥ 15 mm la R
      // letta dalla foto non è attendibile (tratto d'inchiostro condiviso con la riga sopra) e vale la stessa regola della transizione RS
      const sovrSopra = d.fotoDaVerificare && !man['leads.' + l + '.r'] && iV > 1 && (amp(d, pv, 's') || 0) >= 15;
      const trans = d.fotoDaVerificare && !man['leads.' + l + '.st'] && pos && iV > 1 && (ss >= 0.3 * rr || sovrSopra) && stv >= 1 && stv < 1.5 && (amp(d, pv, 's') || 0) > (amp(d, pv, 'r') || 0) && st(d, pv) !== null && st(d, pv) >= stv;
      if (trans) { riga.esito = 'transizione RS: ST da misurare'; transiz.push(l + ' (R ' + f1(rr) + ' / S ' + f1(ss) + ', ST ' + f1(stv) + ' mm)'); righe.push(riga); return; }
      if (pos && stv >= 1) { hits.push(l + ': STE concordante ' + f1(stv) + ' mm'); c5 = true; riga.esito = 'POSITIVO (STE concordante)'; }
      if (!pos && stv <= -1 && ['V1', 'V2', 'V3'].includes(l)) { hits.push(l + ': STD concordante ' + f1(stv) + ' mm in V1–V3'); c3 = true; riga.esito = 'POSITIVO (STD concordante V1–V3)'; }
      if (!pos && stv >= 1 && ss > 0) {
        const ratio = stv / ss; riga.ratio = ratio;
        if (!sMin) { if (ratio >= 0.25) { hits.push(l + ': STE discordante con rapporto ST/S = ' + f2(ratio) + ' (≥ 0,25)'); riga.esito = 'POSITIVO (discordanza eccessiva)'; } else riga.esito = 'proporzionato'; }
        else if (ratio < 0.25) riga.esito = 'proporzionato (S ≥ ' + f1(ss) + ' mm: rapporto ≤ ' + f2(ratio) + ')';
        else if (sEst) {
          const re = stv / sEst; riga.ratioEst = re;
          if (re >= 0.2) { incerte.push(l + ': ST ' + f1(stv) + ' mm, S ≥ ' + f1(ss) + ' mm (stimata ≈ ' + f1(sEst) + ' mm) → rapporto ≈ ' + f2(re)); riga.esito = 'NON ESCLUDIBILE (S stimata)'; }
          else riga.esito = 'probabilmente proporzionato (S stimata ≈ ' + f1(sEst) + ' mm, rapporto ≈ ' + f2(re) + ')';
        } else { incerte.push(l + ': ST ' + f1(stv) + ' mm con S ≥ ' + f1(ss) + ' mm (traccia fusa con la riga sottostante: rapporto ≤ ' + f2(ratio) + ', non valutabile)'); riga.esito = 'NON VALUTABILE (S ≥)'; }
      } else if (!pos && stv > -1 && stv < 1) riga.esito = 'negativo';
      if (!pos && stv >= 5) c2 = true;
      // Barcellona (solo BBS)
      if ((pos && stv >= 1) || (!pos && stv <= -1)) barc.push(l + ': deviazione ST concordante ≥ 1 mm');
      else if (Math.abs(stv) >= 1 && maxRS <= 6 && !sMin) barc.push(l + ': deviazione ST discordante ≥ 1 mm con max(R|S) ≤ 6 mm');
      righe.push(riga);
    });
    const sgScore = (c5 ? 5 : 0) + (c3 ? 3 : 0) + (c2 ? 2 : 0);
    const label = ctx.paced ? 'ritmo stimolato (VD)' : 'BBS';
    ctx.sgarb = { righe, positivo: hits.length > 0, incerto: !hits.length && incerte.length > 0, label, nonVal: nonVal.map(x => x.split(' ')[0]) };
    // derivazioni determinanti evidenziate nei pannelli «Derivazioni» (lesione = criterio di Smith-Sgarbossa positivo)
    ctx.lesione = { ste: righe.filter(x => /^POSITIVO/.test(x.esito) && x.st > 0).map(x => x.l), std: righe.filter(x => /^POSITIVO/.test(x.esito) && x.st < 0).map(x => x.l) };
    // tabella per derivazione (referto e pannelli «Derivazioni»)
    const tab = righe.map(x => ({ nome: x.l + (x.r >= x.s ? ' (QRS positivo)' : ' (QRS negativo)'), valore: 'ST ' + f1(x.st) + ' mm · R ' + f1(x.r) + ' / S ' + (x.sTipo === 'misurata' ? '' : '≥ ') + f1(x.s) + ' mm' + (x.sEst ? ' (stimata ≈ ' + f1(x.sEst) + ')' : '') + (x.ratio !== null ? ' · ST/S ' + f2(x.ratio) : ''),
      soglia: x.r >= x.s ? 'STE concordante ≥ 1 mm' : (['V1', 'V2', 'V3'].includes(x.l) ? 'STD concordante ≥ 1 mm; ' : '') + 'STE discordante con ST/S ≥ 0,25', esito: x.esito, fonte: 'Smith 2012; Meyers 2015' }));
    const tabTxt = tab.map(r => r.nome + ': ' + r.valore + ' → ' + r.esito).concat(nonVal.length ? ['Non valutabili per Smith-Sgarbossa (R/S non misurate dalla foto: tracce sovrapposte o variabili): ' + nonVal.join(', ') + ' – misura R/S con lo strumento «Onda» per completare la valutazione.'] : []).concat(transiz.length ? ['Complesso RS di transizione in ' + transiz.join(', ') + ': la concordanza ST–QRS non è definita; misura J con lo strumento «ST» e confronta con un ECG precedente.'] : []);
    if (hits.length) {
      const f = F.add(CAT.OMI, 'smith-sgarbossa', 'STEMI-equivalente: Smith-modified Sgarbossa positivo (' + label + ')', LIV.CRIT,
        tabTxt.concat(hits.map(h => 'Determinante → ' + h), ['Sgarbossa originale: punteggio ' + sgScore + (sgScore >= 3 ? ' (≥ 3, positivo)' : ' (< 3)') + '.',
          ctx.paced ? 'Ritmo stimolato dal VD (PERFECT, Dodd 2021): sensibilità 81%, specificità 96% (controlli PS) / 84% (controlli angiografici).' : 'BBS: sensibilità 80–91%, specificità 90–99% (Smith 2012, Meyers 2015); in una validazione esterna in PS 60% / 86% (Lindow 2024).']),
        'Smith 2012; Meyers 2015; Dodd 2021 (PERFECT); ACC 2022 ECDP; ESC 2023 ACS', 'Attivare il percorso STEMI / emodinamica.', 'omi');
      if (f) f.tabella = tab;
    } else if (incerte.length) {
      const f = F.add(CAT.OMI, 'smith-sgarbossa-inc', 'OMI non escludibile (' + label + '): misura ST e S in ' + incerte.map(x => x.split(':')[0]).join(', '), LIV.ALTO,
        tabTxt.concat(['Determinanti incerte: ' + incerte.join('; ') + '.',
          'La S tocca la riga sottostante: il rapporto ST/S dalla foto è solo stimato. Misura la profondità della S con lo strumento «Onda S» (pagina Modifica) o sul PDF dell\'elettrocardiografo: il referto si ricalcola (Smith-Sgarbossa positivo se ST/S ≥ 0,25).']),
        'Smith 2012; Meyers 2015; Dodd 2021', 'Con dolore toracico: ECG ripetuto (anche con derivazioni a guadagno 5 mm/mV per vedere tutta la S), troponina, valutazione medica immediata.', 'omiSosp');
      if (f) f.tabella = tab;
    }
    // 1.8.0 (caso 23 a 1800 px: ST di II −1,0 mm letto dalla foto, −0,7/−0,8 alle altre risoluzioni → falso «Barcellona positivo»):
    // un solo elemento positivo entro 0,3 mm dalla soglia è dentro l'errore di lettura della foto → non conclusivo
    const barcLim = d.fotoDaVerificare && barc.length === 1 && !hits.length && (() => { const l = LEADS.find(x => new RegExp('(^|[^A-Za-z0-9])' + x + '([^0-9A-Za-z]|$)').test(barc[0])); const v = l ? st(d, l) : null; return l && v !== null && Math.abs(v) < 1.3 && !(d.manual || {})['leads.' + l + '.st'] ? l : null; })();
    if (!ctx.paced && barcLim) {
      F.add(CAT.OMI, 'barcelona-lim', 'Algoritmo di Barcellona al limite in ' + barcLim + ' (' + f1(st(d, barcLim)) + ' mm letti dalla foto): ST da misurare', LIV.INFO,
        barc.concat(['Unico elemento, entro l\'errore di lettura della foto (± 0,3 mm; soglia 1 mm): Smith-Sgarbossa negativo nelle altre derivazioni. Misura J in ' + barcLim + ' con lo strumento «ST»; con sintomi ECG seriati e troponina.']), 'Di Marco A et al. JAHA 2020; Lindow T et al. Int J Cardiol 2024');
    } else if (!ctx.paced && barc.length && !hits.length) {
      F.add(CAT.OMI, 'barcelona', 'Algoritmo di Barcellona positivo (BBS)', LIV.CRIT,
        barc.concat(['Derivazione: sens. 93–95%, spec. 89–94% (Di Marco 2020); validazione esterna in PS: sens. 53%, spec. 82% (Lindow 2024) → confermare con ECG seriati, troponina ed ecocardiogramma.']),
        'Di Marco A et al. JAHA 2020; Lindow T et al. Int J Cardiol 2024', 'Discutere con emodinamista; considerare angiografia urgente.', 'omi');
    } else if (!ctx.paced && barc.length && hits.length) {
      F.list.find(f => f.id === 'smith-sgarbossa').dettagli.push('Anche l\'algoritmo di Barcellona è positivo: ' + barc.join('; ') + '.');
    }
    if (!hits.length && (ctx.paced || !barc.length) && !incerte.length) { // Barcellona non si applica al ritmo stimolato
      const anyST = LEADS.some(l => st(d, l) !== null);
      if (anyST) { const f = F.add(CAT.OMI, 'sgarbossa-neg', 'Sgarbossa / Smith-modified / Barcellona negativi (' + label + ')', LIV.INFO,
        tabTxt.concat(['Un risultato negativo non esclude l\'IMA: ripetere ECG, troponina, ecocardiogramma (validazione esterna: sensibilità 53–60%, Lindow 2024).']), 'Smith 2012; Di Marco 2020; Lindow 2024'); if (f) f.tabella = tab; }
    }
  }

  /* =====================================================================
     6b. 1.6.4 – MODULO «BBS / RITMO STIMOLATO» (richiesta di Cimox del 07/12)
     Con BBS o stimolazione ventricolare destra l'ECG si legge su DUE binari separati:
       • OCCLUSIONE ACUTA (ripolarizzazione, tratto ST): Sgarbossa / Smith-modified / Barcellona (funzione sgarbossa);
       • CICATRICE (depolarizzazione, QRS frammentato): segno di CABRERA (notch ≥ 40 ms sulla branca ascendente della S
         in V3–V5; Cabrera E, Friedland C 1953) e segno di CHAPMAN (notch sulla branca ascendente della R in I, aVL o V6).
     Cabrera/Chapman indicano miocardio infartuato (IM pregresso o recente), come un'onda Q: NON sono segni di
     occlusione in atto → mai tag 'omi' (non entrano nella scheda «Infarto»).
     Accuratezza: BBS – Cabrera sens. 27% (47% nell'IM anterosettale), modifiche seriali di QRS/ST sens. 67%
     (Cardiol Clin 1987;5:393); stimolazione VD (ICD, 89 IM vs 99 controlli) – Cabrera sens. 23,6%, spec. 97%,
     OR 9,9 (IC 2,8–34,5), unico predittore indipendente, uguale con elettrocatetere apicale o settale (Tzeis, Int J
     Cardiol 2014); stimolazione apicale (45 IM vs 26 controlli) – singoli criteri spec. 42–69%, Cabrera + Chapman
     sens. 77,7%, spec. 82,2% (PACE 2002;25:1061). Non validati nella stimolazione biventricolare. */
  function moduloBBSPacing(d, m, F, ctx) {
    const p = d.pattern || {};
    const cab = !!p.cabrera, chap = !!p.chapman, nuovo = !!p.qrsNuovoBB;
    const segni = cab || chap || nuovo;
    const biv = (d.ritmo || {}).pacing === 'biventricolare';
    if (!ctx.lbbb && !ctx.paced) {
      if (segni) F.add(CAT.QUALITA, 'cabrera-na', 'Segni di Cabrera / Chapman non applicabili: servono BBS o ritmo stimolato dal VD', LIV.INFO,
        ['Sono stati descritti e validati solo con blocco di branca sinistra o stimolazione ventricolare destra, quando le onde Q non sono interpretabili.',
          'Con QRS stretto la cicatrice si cerca con le onde Q patologiche (IV/V Definizione Universale). Se il QRS è largo, indica la morfologia BBS nella scheda Ritmo o il tipo di stimolazione.'],
        'Cabrera & Friedland 1953; IV UDMI 2018');
      return;
    }
    if (biv) {
      if (segni) F.add(CAT.QUALITA, 'cabrera-biv', 'Segni di Cabrera / Chapman non validati nella stimolazione biventricolare (CRT)', LIV.INFO,
        ['Gli studi riguardano BBS e stimolazione dal ventricolo destro (apice o setto): con la stimolazione biventricolare o del sistema di conduzione la sequenza di attivazione è diversa.',
          'Per la cicatrice: ecocardiogramma o RM con gadolinio (LGE).'],
        'Tzeis 2014; PACE 2002; Herweg, Barold 2016');
      return;
    }
    const label = ctx.paced ? 'ritmo stimolato dal VD' : 'BBS';
    const postCCH = !!ctx.postCCH;
    // stato del binario «occlusione acuta»
    let omiTxt;
    if (F.has('smith-sgarbossa')) omiTxt = 'Smith-modified Sgarbossa POSITIVO → occlusione acuta da trattare come STEMI, indipendentemente da una cicatrice.';
    else if (F.has('barcelona')) omiTxt = 'algoritmo di Barcellona POSITIVO → discutere subito con l\'emodinamista.';
    else if (F.has('smith-sgarbossa-inc')) omiTxt = 'Smith-modified Sgarbossa NON ESCLUDIBILE (S profonde lette come valore minimo dalla foto): misura ST e S nelle derivazioni indicate.';
    else if (F.has('sgarbossa-neg')) omiTxt = 'Sgarbossa / Smith-modified / Barcellona negativi nelle derivazioni lette (non escludono l\'IMA: ECG seriati e troponina).';
    else omiTxt = 'ST non inserito: misura lo ST (punto J) e R/S nelle 12 derivazioni per applicare Sgarbossa / Smith-modified / Barcellona.';
    const comuni = ['Indica miocardio infartuato (IM pregresso o recente), come un\'onda Q: NON è un segno di occlusione in atto. Occlusione acuta: ' + omiTxt,
      'Le incisure si vedono con il filtro diagnostico (passa-basso 150 Hz, AHA 2007): il filtro «monitor» a 40 Hz può cancellarle. Utile ingrandire a 50 mm/s.',
      'DD (frammentazione del QRS non ischemica): cardiomiopatia dilatativa, fibrosi da sarcoidosi o miocardite, BBS molto largo → confermare con eco (acinesia/assottigliamento di parete) o RM (LGE).'];
    if (postCCH) comuni.push('Post-cardiochirurgia: confronta con l\'ECG preoperatorio; un notch NUOVO dopo l\'intervento fa sospettare un IM correlato a procedura (V UDMI) → troponina, ecocardiogramma, valutazione dei graft.' +
      (ctx.paced ? ' Con stimolazione epicardica sono descritte incisure tardive analoghe del QRS: confronta ECG con la stessa sede di stimolazione.' : ''));
    const fonti = 'Cabrera & Friedland 1953; Cardiol Clin 1987;5:393; PACE 2002;25:1061; Tzeis S et al. Int J Cardiol 2014;177:977; Herweg, Barold 2016';
    const azione = 'Ecocardiogramma (cinesi segmentaria) e confronto con ECG precedenti; RM con LGE se serve definire la cicatrice. Per il dolore toracico acuto decidono Smith-Sgarbossa, ECG seriati e troponina, non questi segni.';
    const def = [];
    if (cab) def.push('Cabrera: incisura ≥ 40 ms sulla branca ascendente della S in V3, V4 o V5 (Smith usa > 50 ms; varianti: piccola r terminale, micro-incisure «a sega»).');
    if (chap) def.push('Chapman: incisura sulla branca ascendente della R in I, aVL o V6 (≥ 50 ms in alcune definizioni).');
    if (cab && chap) {
      F.add(CAT.OMI, 'cabrera-chapman', 'Cicatrice miocardica probabile: segni di Cabrera e di Chapman (' + label + ')', LIV.MOD,
        def.concat(['Insieme: sensibilità 77,7%, specificità 82,2% per IM pregresso nella stimolazione dall\'apice del VD (PACE 2002, casistica piccola); da soli specificità 42–69%.',
          'Entrambi sono stati studiati soprattutto nell\'IM anteriore; nella stimolazione apicale l\'accuratezza non dipendeva dalla sede dell\'infarto.'], comuni),
        fonti, azione);
    } else if (cab) {
      F.add(CAT.OMI, 'cabrera', 'Segno di Cabrera: cicatrice miocardica probabile, di solito anteriore/anterosettale (' + label + ')', LIV.MOD,
        def.concat([ctx.paced ? 'Stimolazione VD: specificità 97%, sensibilità 23,6%, OR 9,9 per IM pregresso; unico predittore indipendente, uguale con elettrocatetere apicale o settale (Tzeis 2014).'
          : 'BBS: sensibilità 27% (47% nell\'IM anterosettale); specificità buona ma variabilità tra osservatori elevata (Cardiol Clin 1987).',
          'Specifico ma poco sensibile: se presente rende probabile un IM; se assente non lo esclude.'], comuni),
        fonti, azione);
    } else if (chap) {
      F.add(CAT.OMI, 'chapman', 'Segno di Chapman: possibile cicatrice miocardica (' + label + ') – poco specifico da solo', LIV.INFO,
        def.concat(['Da solo è poco specifico (42–69% nella stimolazione apicale; non predittivo nella stimolazione VD apicale/settale, Tzeis 2014): cerca anche il segno di Cabrera in V3–V5, che aumenta la specificità.'], comuni),
        fonti, azione);
    }
    if (nuovo) {
      F.add(CAT.OMI, 'qrs-nuovo-bb', 'Frammentazione del QRS NUOVA rispetto all\'ECG precedente (' + label + '): possibile IM recente', LIV.ALTO,
        ['Nel BBS le modifiche seriali del QRS o dello ST sono il criterio più sensibile di IM (67%, Cardiol Clin 1987).',
          ctx.paced ? 'Con QRS stimolato confronta solo ECG con la stessa sede di stimolazione e cattura completa: cambi di sede, di uscita o battiti di fusione modificano il QRS senza infarto.' : 'Verifica che il confronto sia con un BBS già presente (non un BBS nuovo) e con elettrodi nella stessa posizione.',
          'Occlusione acuta: ' + omiTxt].concat(postCCH ? ['Post-cardiochirurgia: possibile IM correlato a procedura (V UDMI) → troponina hs seriata, ecocardiogramma, valutazione dei graft.'] : []),
        fonti + '; V UDMI 2026', 'Troponina hs seriata ed ecocardiogramma; con sintomi o instabilità valutazione cardiologica immediata.');
    }
    // Riepilogo del modulo: sempre presente con BBS / ritmo stimolato dal VD (informativo, non in conclusione)
    const cicTxt = cab || chap ? 'segni indicati: ' + [cab ? 'Cabrera' : null, chap ? 'Chapman' : null].filter(Boolean).join(' + ') + (nuovo ? ' (nuovi rispetto all\'ECG precedente)' : '') + '.'
      : nuovo ? 'frammentazione del QRS nuova rispetto all\'ECG precedente.'
        : 'segni non indicati: cerca nella scheda Pattern il segno di Cabrera (incisura ≥ 40 ms sulla risalita della S in V3–V5) e di Chapman (incisura sulla salita della R in I, aVL, V6).';
    F.add(CAT.OMI, 'modulo-bb', 'BBS / ritmo stimolato: occlusione acuta e cicatrice valutate separatamente (' + label + ')', LIV.INFO,
      ['Occlusione acuta (tratto ST): ' + omiTxt, 'Cicatrice (QRS frammentato): ' + cicTxt].concat(ctx.lbbb ? ['Ipertrofia: con BBS valgono i criteri specifici (pannello «Ipertrofia ventricolare»).'] : []),
      'Smith 2012; Meyers 2015; Di Marco 2020; Cabrera & Friedland 1953; Tzeis 2014');
  }

  function analizzaIschemia(d, m, F, ctx) {
    const p = d.pattern || {};
    const ex = d.extra || {};
    const sesso = (d.paziente || {}).sesso;
    const eta = n((d.paziente || {}).eta);
    const stv = {};
    LEADS.forEach(l => { stv[l] = st(d, l); });
    const nST = LEADS.filter(l => stv[l] !== null).length;
    ctx.nST = nST;
    // 1.6.3: valori di ST per derivazione e derivazioni con la lesione (pannelli «Derivazioni» della schermata iniziale)
    ctx.stv = Object.assign({}, stv); ctx.lesione = { ste: [], std: [] };
    ctx.st60v = {}; LEADS.forEach(l => { ctx.st60v[l] = n(L(d, l).st60); });

    if (ctx.lbbb || ctx.paced) {
      sgarbossa(d, F, ctx);
      // pattern-based items still valid
    }

    // QRS largo senza morfologia definita: lo ST può essere secondario (BBDx/BBSx non indicati)
    // 1.8.0 (caso 4: QRS 117–121 letto, 134 stampato, asse −48°, rsr′s′ in V1): QRS di 110–119 ms letto dalla foto (errore ± 15 ms) con
    // asse ≤ −45° = probabile blocco bifascicolare/ritardo di conduzione → ST valutato come con QRS largo
    const qrsLimF = !!(d.fotoDaVerificare && m.qrs !== null && m.qrs >= 110 && m.qrs < 120 && m.asse !== null && m.asse !== undefined && m.asse <= -45 && m.asse >= -120 && !(d.manual || {})['intervalli.qrs']);
    const wideUndef = m.qrs !== null && (m.qrs >= 120 || qrsLimF) && !ctx.lbbb && !ctx.rbbb && !ctx.paced && !ctx.wpw;
    if (wideUndef && nST) F.add(CAT.OMI, 'st-qrs-largo', 'QRS largo: valutazione dello ST da confermare', LIV.ALTO,
      ['QRS ' + r0(m.qrs) + ' ms senza morfologia indicata: le alterazioni dello ST potrebbero essere secondarie al disturbo di conduzione.',
        'Indica nella scheda Ritmo la morfologia (BBDx: rsR′ in V1; BBSx: QS/rS in V1 con R larghe laterali). Con BBSx si applicano Sgarbossa/Smith/Barcellona.'],
      'AHA/ACCF/HRS 2009; ACC 2022 ECDP');
    if (!ctx.lbbb && !ctx.paced && !ctx.wpw && nST) {
      // STEMI (IV Definizione Universale)
      const steOK = LEADS.filter(l => l !== 'aVR' && stv[l] !== null && stv[l] >= sogliaSTE(l, sesso, eta));
      const coppie = CONTIG.filter(c => steOK.includes(c[0]) && steOK.includes(c[1]));
      const leadsStemi = Array.from(new Set([].concat.apply([], coppie)));
      const stdLeads = LEADS.filter(l => l !== 'aVR' && stv[l] !== null && stv[l] <= -0.5);
      ctx.lesione = { ste: steOK.slice(), std: stdLeads.slice() };
      // IVS: STE in V1–V3 discordante a S profonde è atteso; ischemico se STE/S ≥ 25% (Armstrong 2012)
      let lvhSte = null;
      if (leadsStemi.length && ctx.lvh && leadsStemi.every(l => ['V1', 'V2', 'V3'].includes(l))) {
        const rat = leadsStemi.map(l => { const S = amp(d, l, 's'); return S ? { l, r: stv[l] / S, S } : null; });
        if (rat.every(x => x)) {
          const mx = rat.reduce((a, b) => b.r > a.r ? b : a);
          lvhSte = { ok: mx.r >= 0.25, txt: rat.map(x => x.l + ' ' + f1(stv[x.l]) + '/' + f1(x.S) + ' mm = ' + r0(x.r * 100) + '%').join(', ') };
        }
      }
      if (lvhSte && !lvhSte.ok) {
        F.add(CAT.OMI, 'ste-ivs', 'Sopraslivellamento ST in V1–V3 proporzionato alla IVS (non criteri di STEMI)', LIV.MOD,
          ['STE discordante alle onde S profonde: rapporto STE/S ' + lvhSte.txt + ' (tutti < 25%).',
            'Nell\'IVS lo STE in V1–V3 è atteso; il rapporto STE/S ≥ 25% identifica meglio l\'occlusione (Armstrong 2012).'],
          'Armstrong EJ et al. Am J Cardiol 2012;110:977-83; ESC 2023 ACS', 'Se clinica compatibile: ECG seriati, confronto con ECG precedenti, troponina, ecocardiogramma.');
      }
      if (leadsStemi.length && !(lvhSte && !lvhSte.ok)) {
        const terr = territorioDi(leadsStemi);
        const det = ['Sopraslivellamento ST al punto J in derivazioni contigue: ' + leadsStemi.map(l => l + ' ' + f1(stv[l]) + ' mm').join(', ') + '.',
          'Soglie: ≥ 1 mm in tutte le derivazioni; in V2–V3 ≥ 2 mm (uomini ≥ 40 a), ≥ 2,5 mm (uomini < 40 a), ≥ 1,5 mm (donne).' + (!sesso ? ' Sesso non indicato: applicata soglia maschile ≥ 40 a.' : ''),
          'Territorio: ' + terr.join(', ') + '.',
          'V Definizione Universale (2026, capitolo 13 e tabella 5): soglie di STE INVARIATE rispetto alla IV (V2–V3: ≥ 2,5 mm uomini < 40 a, ≥ 2 mm uomini ≥ 40 a, ≥ 1,5 mm donne; ≥ 1 mm nelle altre). L\'IM è ora classificato come primario, secondario o correlato a procedura.'];
        if (stdLeads.length) det.push('Sottoslivellamento reciproco in ' + stdLeads.join(', ') + ' (aumenta la specificità per IMA vs mimics).');
        if (lvhSte && lvhSte.ok) det.push('IVS presente: rapporto STE/S ' + lvhSte.txt + ' (≥ 25% → sproporzionato, Armstrong 2012).');
        else if (ctx.lvh) det.push('IVS presente: parte dello STE può essere secondario; valutare il rapporto STE/S (≥ 25% in V1–V3) e il confronto con ECG precedenti.');
        if (terr.includes('inferiore')) {
          if (stv.III !== null && stv.II !== null && stv.III > stv.II) det.push('STE III > II: probabile occlusione della coronaria destra.');
          const v4r = n(ex.stV4R);
          const sogR = (sesso !== 'F' && eta !== null && eta < 30) ? 1 : 0.5;
          if ((v4r !== null && v4r >= sogR) || (stv.V1 !== null && stv.V1 >= 1)) {
            det.push('Coinvolgimento del ventricolo destro (' + (v4r !== null && v4r >= sogR ? 'STE V4R ' + f1(v4r) + ' mm' : 'STE in V1') + '): evitare nitrati e diuretici, sostenere il precarico.');
          } else det.push('Registrare V3R–V4R per escludere infarto del VD.');
        }
        if (terr.includes('anteriore') && stv.aVL !== null && stv.aVL >= 1 && ['II', 'III', 'aVF'].some(l => stv[l] !== null && stv[l] <= -0.5)) {
          det.push('STE in aVL con sottoslivellamento inferiore: occlusione prossimale della IVA (prima di D1).');
        }
        F.add(CAT.OMI, 'stemi', 'STEMI (criteri della Definizione Universale di IMA)', LIV.CRIT, det,
          'IV UDMI 2018; V UDMI 2026; ESC 2023 ACS; ACC/AHA 2025 ACS', 'Attivare la rete STEMI: angioplastica primaria (obiettivo diagnosi→filo ≤ 90 min ESC 2023).', 'omi');
      }
      // 1.6.1 – SICUREZZA (falso NEGATIVO trovato provando i voltaggi precordiali alti: STE 2,5 mm in V2 e V4 con V3 non
      // letta dalla foto → «nessun criterio»): una derivazione NON LETTA tra due derivazioni contigue con STE sopra soglia
      // impedisce il criterio delle 2 contigue → «STEMI probabile»; con una sola contigua sopra soglia → «non escludibile»
      if (!F.has('stemi') && !(lvhSte && !lvhSte.ok)) {
        const forte = [], debole = [];
        LEADS.filter(l => l !== 'aVR' && stv[l] === null).forEach(x => {
          const part = CONTIG.filter(c => c.includes(x)).map(c => c[0] === x ? c[1] : c[0]).filter(l => steOK.includes(l));
          if (part.length >= 2) forte.push({ x, part }); else if (part.length === 1) debole.push({ x, part });
        });
        const txt = g => g.part.map(l => l + ' ' + f1(stv[l]) + ' mm').join(' e ');
        if (forte.length) {
          const ls = Array.from(new Set([].concat.apply([], forte.map(g => g.part)))), nl = forte.map(g => g.x);
          F.add(CAT.OMI, 'stemi-gap', 'STEMI probabile: ST sopraslivellato in ' + ls.join(', ') + ' (' + nl.join(', ') + ' non letta)', LIV.CRIT,
            ['STE sopra soglia in ' + forte.map(txt).join('; ') + '; la derivazione intermedia ' + nl.join(', ') + ' non è stata letta: il criterio delle 2 derivazioni contigue non è verificabile ma è molto probabile.',
              'Territorio: ' + territorioDi(ls.concat(nl)).join(', ') + '.', 'Misura lo ST in ' + nl.join(', ') + ' con lo strumento «ST» (pagina Modifica) per confermare.'],
            'IV UDMI 2018; ESC 2023 ACS', 'Con clinica compatibile: attivare la rete STEMI senza attendere; ECG ripetuto.', 'omi');
        } else if (debole.length) {
          F.add(CAT.OMI, 'stemi-nv', 'STEMI non escludibile: ST sopraslivellato in ' + debole.map(g => g.part[0]).join(', ') + ' con ' + debole.map(g => g.x).join(', ') + ' non letta', LIV.ALTO,
            ['STE sopra soglia in ' + debole.map(g => txt(g) + ' (contigua a ' + g.x + ', non letta)').join('; ') + ': se lo STE è presente anche in ' + debole.map(g => g.x).join(', ') + ' i criteri di STEMI sono soddisfatti.',
              'Misura lo ST in ' + debole.map(g => g.x).join(', ') + ' con lo strumento «ST» (pagina Modifica).'],
            'IV UDMI 2018; ESC 2023 ACS', 'ECG ripetuto; con clinica compatibile valutazione medica immediata.', 'omiSosp');
        }
      }

      // Posteriore (V7–V9)
      const post = n(ex.stPost);
      if (post !== null) {
        const sogP = (sesso !== 'F' && eta !== null && eta < 40) ? 1 : 0.5;
        if (post >= sogP) F.add(CAT.OMI, 'post-v7', 'STEMI posteriore (V7–V9)', LIV.CRIT,
          ['STE ' + f1(post) + ' mm in V7–V9 (soglia ' + f1(sogP) + ' mm).'], 'IV UDMI 2018; ESC 2023 ACS', 'Attivare la rete STEMI.', 'omi');
      }

      // 1.3.2: per lo STD conta il sottoslivellamento orizzontale/discendente (UDMI): se 60 ms dopo J il tratto
      // ST è tornato sopra −0,5 mm ed è risalito di ≥ 0,5 mm (STD "ascendente" del punto J) non è considerato ischemico
      const sD = {}, upSl = [];
      LEADS.forEach(l => { const v = stv[l], s60 = n(L(d, l).st60); if (v !== null && v <= -0.5 && s60 !== null && s60 > -0.5 && s60 - v >= 0.5 && !p.deWinter) { sD[l] = 0; upSl.push(l); } else sD[l] = v; });
      if (upSl.length) F.add(CAT.OMI, 'std-asc', 'Sottoslivellamento del punto J con ST ascendente in ' + upSl.join(', '), LIV.INFO,
        ['A J+60 ms il tratto ST è a ' + upSl.map(l => l + ' ' + f1(n(L(d, l).st60)) + ' mm').join(', ') + ': STD ascendente rapido, non considerato ischemico (la IV/V UDMI richiede STD orizzontale o discendente). Se le T sono alte e simmetriche valuta il pattern di de Winter.'],
        'IV UDMI 2018; de Winter NEJM 2008');
      // STDmax V1–V4 = OMI posteriore
      const stdAnt = ['V1', 'V2', 'V3', 'V4'].filter(l => sD[l] !== null && sD[l] < 0);
      if (stdAnt.length) {
        const maxAnt = Math.min.apply(null, stdAnt.map(l => sD[l]));
        const lat = ['V5', 'V6'].filter(l => sD[l] !== null).map(l => sD[l]);
        const maxLat = lat.length ? Math.min.apply(null, lat.concat([0])) : 0;
        const leadMax = stdAnt.find(l => sD[l] === maxAnt);
        // a parità (< 0,5 mm) si confronta lo STD relativo al QRS (Meyers 2021)
        const rel = l => { const q = Math.max(amp(d, l, 'r') || 0, amp(d, l, 's') || 0); return q > 0 ? -sD[l] / q : null; };
        let antWins = maxAnt < maxLat;
        const latLead = ['V5', 'V6'].filter(l => sD[l] !== null).sort((a, b) => sD[a] - sD[b])[0];
        if (antWins && latLead && maxLat < 0 && maxLat - maxAnt < 0.5 && rel(leadMax) !== null && rel(latLead) !== null && rel(latLead) >= rel(leadMax)) antWins = false;
        // IVS / strain: STD in una derivazione a R dominante è discordante e atteso (secondario)
        const rDom = (amp(d, leadMax, 'r') || 0) > (amp(d, leadMax, 's') || 0);
        const secondario = (ctx.lvh || ctx.strain || ctx.strainNoVolt) && rDom && (leadMax === 'V4' || leadMax === 'V3') &&
          (ctx.strainLeads || []).some(l => ['V5', 'V6'].includes(l));
        if (maxAnt <= -0.5 && antWins && secondario && !F.has('stemi')) {
          F.add(CAT.OMI, 'std-ivs', 'Sottoslivellamento ST in ' + leadMax + ' compatibile con strain da IVS (STDmax V1–V4 non applicabile)', LIV.MOD,
            ['STD ' + f1(maxAnt) + ' mm in ' + leadMax + ' (R dominante) in continuità con lo strain di ' + ctx.strainLeads.join(', ') + ': ST discordante al QRS, secondario.',
              'Meyers 2021 considera ischemico lo STDmax V1–V4 solo se non spiegato da cause secondarie (IVS, BBDx, ritmo stimolato…).',
              'Sospetto ischemico se lo STD compare in V1–V3 a QRS negativo (concordante) o se è nuovo rispetto agli ECG precedenti.'],
            'Meyers HP et al. JAHA 2021; Hancock EW et al. AHA/ACCF/HRS 2009', 'Confronto con ECG precedenti e troponina se clinica compatibile.');
        } else if (maxAnt <= -0.5 && antWins && !F.has('stemi') && (ctx.rbbb || wideUndef)) {
          // 1.4.0: con BBDx o QRS ≥ 120 ms lo STD in V1–V3 è di norma SECONDARIO (discordante all'R' terminale):
          // Meyers 2021 considera ischemico solo lo STDmax non spiegato da cause secondarie → «da confermare»
          // (segnalazione: falso «OMI posteriore» su BBDx + EAS + BAV I, tracciato reale 4)
          // 1.6.2 (caso 20): con BBDx uno STD < 1 mm con T negativa in V1–V3 è la ripolarizzazione secondaria attesa → solo
          // informativo (non in conclusione); resta «da confermare» se ≥ 1 mm o con T positiva (concordante)
          const tMax = amp(d, leadMax, 't');
          // 1.8.0 (caso 20 con le R lette per intero: V2 R 19 mm, STD 1,2 mm, T −4 mm): atteso anche ≥ 1 mm se la derivazione ha R/R'
          // dominante, la T è negativa (≤ −1 mm) e lo STD è proporzionato (≤ 10% della R)
          const rMx = amp(d, leadMax, 'r') || 0;
          const atteso = ctx.rbbb && tMax !== null && ((maxAnt > -1 && tMax <= 0) || (tMax <= -1 && rMx > (amp(d, leadMax, 's') || 0) && rMx >= 5 && -maxAnt <= 0.1 * rMx));
          F.add(CAT.OMI, 'stdmax-v14-sec', atteso ? 'Sottoslivellamento ST lieve in ' + leadMax + ' con T negativa: secondario al BBDx' : 'Sottoslivellamento ST in ' + leadMax + ' con QRS largo/BBDx: OMI posteriore DA CONFERMARE', atteso ? LIV.INFO : LIV.ALTO,
            ['STD ' + f1(maxAnt) + ' mm in ' + leadMax + ' con ' + (ctx.rbbb ? 'BBDx' : 'QRS ≥ 120 ms') + ': nel BBDx ST e T in V1–V3 sono attesi discordanti all\'R\' terminale (secondari).',
              'Sospetto ischemico se lo STD è sproporzionato, con T POSITIVA (concordante) in V1–V3, se c\'è STD anche in V4–V6 o se è nuovo rispetto all\'ECG precedente.',
              'Registrare V7–V9 (STE ≥ 0,5 mm) e confrontare con l\'ECG precedente; troponina hs seriata.'],
            'Meyers HP et al. JAHA 2021;10:e022866; Surawicz B et al. AHA/ACCF/HRS 2009 (parte III)', 'ECG seriati, V7–V9, ecocardiogramma (cinesi posteriore) se la clinica è compatibile.');
        } else if (maxAnt <= -0.5 && antWins && !F.has('stemi') && (
          // V1–V3 con STD ≥ 0,5 mm; dalla FOTO (non verificato) anche a J+60 (orizzontale/discendente, IV UDMI): uno STD
          // del solo punto J di 0,5 mm che risale a J+60 è nel rumore di misura della foto
          !['V1', 'V2', 'V3'].some(l => sD[l] !== null && sD[l] <= -0.5 && (!d.fotoDaVerificare || (d.manual || {})['leads.' + l + '.st'] || (n(L(d, l).st60) !== null && n(L(d, l).st60) <= -0.5))) ||
          (d.fotoDaVerificare && maxAnt > -1 && ['V1', 'V2', 'V3', 'V4'].filter(l => sD[l] !== null && sD[l] <= -0.5).length < 2 && !(d.manual || {})['leads.' + leadMax + '.st']))) {
          // 1.7.5 (Daily ECG 27, ECG «ai limiti della norma» con T appiattite: «OMI posteriore non escludibile» da uno STD di
          // −0,5 mm letto dalla foto SOLO in V4 – segnalazione di Cimox: «anche se ci fosse non sarebbe un OMI posteriore»).
          // La parete posteriore si proietta in specchio su V1–V3 (STD orizzontale massimo in V2–V3 con R prominente e T
          // positive, conferma con STE ≥ 0,5 mm in V7–V9 – ESC 2023); la IV UDMI richiede ≥ 2 derivazioni contigue.
          // → STD SOLO in V4 (nessuno in V1–V3): mai OMI posteriore; STD < 1 mm in UNA sola derivazione di V1–V4 letto dalla
          // foto: rumore di misura frequente → reperto informativo (confluisce nelle alterazioni aspecifiche di ST-T)
          const iso = Math.abs(maxAnt) >= 1;
          F.add(CAT.OMI, 'std-iso', 'Sottoslivellamento ST isolato in ' + leadMax + ' (' + f1(maxAnt) + ' mm): non è un criterio di OMI posteriore', iso ? LIV.MOD : LIV.INFO,
            ['L\'OMI posteriore si riconosce dallo STD orizzontale in V1–V3 (massimo in V2–V3, in genere in ≥ 2 derivazioni) con R prominente e T positive in V2–V3, confermato da STE ≥ 0,5 mm in V7–V9 (ESC 2023); la IV UDMI richiede ≥ 2 derivazioni contigue.',
              leadMax === 'V4' ? 'Uno STD limitato a V4 non riflette la parete posteriore: è un reperto aspecifico (o un errore di misura della foto).' : 'Uno STD in una sola derivazione letto dalla foto è spesso un errore di misura (S profonda che tocca la riga vicina, punto J impreciso).',
              iso ? 'STD ≥ 1 mm in una sola derivazione: con sintomi ripeti l\'ECG e misura J e J+60 con lo strumento «ST».' : 'Valutato insieme alle altre alterazioni della ripolarizzazione (vedi «Alterazioni aspecifiche di ST-T»).'],
            'Byrne RA et al. ESC 2023 SCA; Thygesen K et al. IV UDMI 2018; Meyers HP et al. JAHA 2021');
        } else if (maxAnt <= -0.5 && antWins && !F.has('stemi') && d.fotoDaVerificare && ['V1', 'V2', 'V3', 'V4'].filter(l => sD[l] !== null && sD[l] <= -0.5).length < 2 && !(d.manual || {})['leads.' + leadMax + '.st']) {
          // 1.6.2 (caso 9b a 2600 px, ECG normale: falso «OMI posteriore» da STD −1,1 mm in V1 letto dalla foto con la S che
          // tocca la riga sottostante): STD in UNA sola derivazione di V1–V4 letto dalla foto → «non escludibile», da verificare
          F.add(CAT.OMI, 'stdmax-v14-1', 'OMI posteriore non escludibile: sottoslivellamento ST isolato in ' + leadMax + ' (' + f1(maxAnt) + ' mm) letto dalla foto', LIV.ALTO,
            ['Lo STDmax V1–V4 dell\'OMI posteriore interessa di solito più derivazioni (massimo in V2–V3); uno STD in una sola derivazione letto dalla foto può essere un errore di misura (S profonda che tocca la riga vicina, punto J impreciso).',
              'Misura J e J+60 in V1–V4 con lo strumento «ST»; con sintomi registra V7–V9 (STE ≥ 0,5 mm) e ripeti l\'ECG.'],
            'Meyers HP et al. JAHA 2021; ACC 2022 ECDP', 'Con sintomi: ECG seriati, V7–V9, troponina.', 'omiSosp');
        } else if (maxAnt <= -0.5 && antWins && !F.has('stemi') ) {
          F.add(CAT.OMI, 'stdmax-v14', 'STEMI-equivalente: OMI posteriore (sottoslivellamento ST massimo in V1–V4)', LIV.CRIT,
            ['Sottoslivellamento ST massimo in ' + leadMax + ' (' + f1(maxAnt) + ' mm), maggiore che in V5–V6.',
              'STDmax V1–V4 ischemico: specificità 97% per OMI (Meyers 2021); spesso R prominente e T positive in V2–V3.',
              ctx.rbbb || wideUndef ? 'ATTENZIONE: con BBDx/QRS largo un ST negativo in V1–V3 può essere secondario; considerare ischemico solo se sproporzionato.' : ctx.lvh ? 'IVS presente: in V1–V3 (QRS negativo) lo ST atteso è sopraslivellato; uno STD concordante è sospetto per ischemia.' : 'Registrare V7–V9 (≥ 0,5 mm) — un risultato negativo non esclude.'],
            'Meyers HP et al. JAHA 2021; ACC 2022 ECDP; ESC 2023 ACS', 'Trattare come OMI fino a prova contraria in presenza di sintomi compatibili.', 'omi');
        } else if (maxAnt <= -0.5 && antWins && F.has('stemi')) {
          F.list.find(f => f.id === 'stemi').dettagli.push('STD massimo in V1–V4: estensione posteriore.');
        }
      }

      // Inferiore con reciprocità in aVL (sotto soglia)
      if (!F.has('stemi')) {
        const infUp = ['II', 'III', 'aVF'].filter(l => stv[l] !== null && stv[l] >= 0.5);
        // 1.3.6: almeno 2 derivazioni inferiori (contigue) con STE ≥ 0,5 mm: con una sola derivazione a 0,5 mm il
        // reperto è nel rumore di misura (foto) – segnalazione: falso OMI in BBDx + EAS (tracciato 4)
        const qrsLargo = m.qrs !== null && m.qrs >= 120;
        // 1.6.2 (caso 19 a 2200 px, ECG normale: «OMI inferiore» ALTO da STE 0,6–0,8 mm e aVL −0,5 mm letti dalla foto): con
        // valori della FOTO al limite (aVL > −1 mm e nessuna inferiore ≥ 1 mm, entro il rumore di misura) → «non escludibile»
        const manI = d.manual || {};
        const alLimite = d.fotoDaVerificare && !['II', 'III', 'aVF', 'aVL'].some(l => manI['leads.' + l + '.st']) && stv.aVL > -1 && !infUp.some(l => stv[l] >= 1);
        if (infUp.length >= 2 && stv.aVL !== null && stv.aVL <= -0.5 && !ctx.lvh && alLimite) {
          F.add(CAT.OMI, 'inf-avl-lim', 'OMI inferiore non escludibile: STE inferiore < 1 mm con aVL ' + f1(stv.aVL) + ' mm letti dalla foto', LIV.ALTO,
            ['STE in ' + infUp.map(l => l + ' ' + f1(stv[l]) + ' mm').join(', ') + ' con sottoslivellamento in aVL ' + f1(stv.aVL) + ' mm: valori entro il margine di errore della lettura della foto (± 0,5 mm).',
              'Il sottoslivellamento in aVL con STE inferiore è sensibile per IMA inferiore (Bischof, Smith 2016): misura J e J+60 in II, III, aVF e aVL con lo strumento «ST»; con sintomi ECG seriati e troponina.'],
            'Bischof, Smith Am J Emerg Med 2016; IV UDMI 2018', 'Con sintomi: ECG seriati ogni 15–30 min, troponina.', 'omiSosp');
        } else if (infUp.length >= 2 && stv.aVL !== null && stv.aVL <= -0.5 && !ctx.lvh) {
          F.add(CAT.OMI, 'inf-avl', 'OMI inferiore sospetta (STE inferiore sotto soglia con reciprocità in aVL)' + (qrsLargo ? ' – da confermare (QRS largo)' : ''), qrsLargo ? LIV.ALTO : LIV.CRIT,
            ['STE in ' + infUp.map(l => l + ' ' + f1(stv[l]) + ' mm').join(', ') + ' con sottoslivellamento in aVL ' + f1(stv.aVL) + ' mm.',
              'Il sottoslivellamento in aVL è raro nella pericardite e nella ripolarizzazione precoce (alta sensibilità per IMA inferiore).'].concat(qrsLargo ? ['QRS ' + r0(m.qrs) + ' ms: con blocco di branca/emiblocco lo ST di aVL e delle inferiori può essere secondario; confronta con ECG precedenti e valuta la proporzionalità al QRS.'] : []),
            'Bischof, Smith Am J Emerg Med 2016; IV UDMI 2018', 'ECG seriati ogni 15–30 min, troponina, ecocardiogramma; discutere con emodinamista.', 'omi');
        }
      }

      // South African flag / laterale alto
      if (stv.aVL !== null && stv.aVL >= 1 && stv.III !== null && stv.III <= -0.5 && !leadsStemi.includes('aVL')) {
        F.add(CAT.OMI, 'laterale-alto', 'OMI laterale alta sospetta (pattern "South African flag")', LIV.CRIT,
          ['STE in aVL ' + f1(stv.aVL) + ' mm' + (stv.I !== null ? ', I ' + f1(stv.I) + ' mm' : '') + (stv.V2 !== null ? ', V2 ' + f1(stv.V2) + ' mm' : '') + ' con STD reciproco in III ' + f1(stv.III) + ' mm.',
            'Tipico dell\'occlusione della prima diagonale o di un ramo marginale/circonflessa.'],
          'Durant & Singh, Am J Emerg Med 2015; Smith SW', 'Coronarografia urgente.', 'omi');
      }

      // Aslanger
      if (stv.III !== null && stv.III > 0 && (stv.II === null || stv.II <= 0) && (stv.aVF === null || stv.aVF <= 0) &&
        ['V4', 'V5', 'V6'].some(l => stv[l] !== null && stv[l] <= -0.5 && (amp(d, l, 't') === null || amp(d, l, 't') > 0)) &&
        (stv.V2 === null || stv.V2 > -0.5) && stv.V1 !== null && stv.V2 !== null && stv.V1 > stv.V2) {
        F.add(CAT.OMI, 'aslanger', 'STEMI-equivalente: pattern di Aslanger (OMI inferiore + malattia multivasale)', LIV.CRIT,
          ['STE isolato in III (' + f1(stv.III) + ' mm), STD in V4–V6 con T positiva, nessun STD in V2, ST V1 > ST V2.'],
          'Aslanger E et al. J Electrocardiol 2020', 'Coronarografia urgente.', 'omi');
      }

      // Ischemia subendocardica diffusa
      const std1 = LEADS.filter(l => l !== 'aVR' && sD[l] !== null && sD[l] <= -1);
      if (std1.length >= 6 && ((stv.aVR !== null && stv.aVR >= 1) || (stv.V1 !== null && stv.V1 >= 1))) {
        F.add(CAT.OMI, 'sei', 'NSTEMI ad alto rischio: ischemia subendocardica diffusa (sospetto TC/trivasale)', LIV.ALTO,
          ['STD ≥ 1 mm in ' + std1.length + ' derivazioni (' + std1.join(', ') + ') con STE in aVR' + (stv.aVR !== null ? ' ' + f1(stv.aVR) + ' mm' : '') + ' e/o V1.',
            'Suggerisce ischemia multivasale o stenosi del tronco comune, soprattutto con instabilità emodinamica. Non è di per sé un\'occlusione.'],
          'ESC 2023 ACS; IV UDMI 2018', 'Strategia invasiva immediata (< 2 h) se instabile o dolore refrattario (ESC 2023). Ricercare cause di mismatch (anemia, ipotensione, tachiaritmia).', 'nstemi');
      } else if (std1.length >= 2) {
        const cont = CONTIG.some(c => std1.includes(c[0]) && std1.includes(c[1]));
        const soloStrain = (ctx.strain || ctx.strainNoVolt) && std1.every(l => (ctx.strainLeads || []).includes(l) || l === 'V4' || l === 'V3');
        if (cont && !F.has('stdmax-v14') && !F.has('stemi') && !soloStrain) {
          // 1.8.0 (caso 4, blocco bifascicolare con QRS 134 stampato e STD 1,3–1,6 mm in V2–V4): con QRS ≥ 120 ms o BBDx lo STD può
          // essere secondario (AHA/ACCF/HRS 2009 parte IV) → ischemia non escludibile, non «NSTEMI ad alto rischio»
          const wideS = (wideUndef || ctx.rbbb) && Math.min.apply(null, std1.map(l => sD[l])) > -2;
          F.add(CAT.OMI, 'std', wideS ? 'Sottoslivellamento ST con QRS largo: ischemia non escludibile' : 'Sottoslivellamento ST di tipo ischemico', LIV.ALTO,
            ['STD ≥ 1 mm in ' + std1.join(', ') + '.' + (ctx.lvh ? ' Possibile componente secondaria a IVS.' : ''),
              'Se massimo in V1–V4 valutare OMI posteriore; se diffuso e massimo in V4–V6/II considerare ischemia subendocardica.'],
            'IV UDMI 2018; ESC 2023 ACS', 'Troponina hs seriata, ECG seriati.' + (wideS ? ' Confronto con ECG precedenti.' : ''), wideS ? 'omiSosp' : 'nstemi');
        }
      }

      // Inversione T
      // 1.3.6: III conta solo insieme ad aVF/II (T negativa isolata in III è spesso normale) – UDMI: ≥ 2 derivazioni contigue
      let tInv = LEADS.filter(l => l !== 'aVR' && l !== 'V1' && amp(d, l, 't') !== null && amp(d, l, 't') <= -1 && (amp(d, l, 'r') || 0) >= (amp(d, l, 's') || 0));
      if (tInv.includes('III') && !tInv.includes('aVF') && !tInv.includes('II')) tInv = tInv.filter(l => l !== 'III');
      const tStrain = (ctx.strain || ctx.strainNoVolt) && tInv.every(l => (ctx.strainLeads || []).includes(l) || l === 'V4');
      if (tInv.length >= 2 && CONTIG.some(c => tInv.includes(c[0]) && tInv.includes(c[1])) && !ctx.rbbb && !tStrain) {
        F.add(CAT.RIPOL, 't-inv', 'Inversione dell\'onda T (' + tInv.join(', ') + ')', LIV.MOD,
          ['T negativa ≥ 1 mm in ' + tInv.join(', ') + ' con R prominente.', 'DD: ischemia/riperfusione (Wellens), IVS/strain, cardiomiopatia, EP, pattern giovanile, memoria cardiaca, emorragia cerebrale.'],
          'IV UDMI 2018');
      }
      // 1.8.3 – T NEGATIVE ANTERIORI con QRS rS (V2–V4): non coperte dall'inversione T «con R prominente» della UDMI (es. Wellens B,
      // embolia polmonare, cardiomiopatia aritmogena). Criteri internazionali per l'ECG dell'atleta (Sharma/Drezner 2017; IC25
      // 2025): T negativa ≥ 1 mm in ≥ 2 derivazioni contigue escluse aVR, III e V1; normali se solo V1–V2, V1–V3 sotto i 16 anni,
      // V1–V4 precedute da sopraslivellamento del punto J/ST (ripolarizzazione precoce anteriore dell'atleta)
      if (!F.has('t-inv') && !ctx.rbbb && !ctx.lbbb && !ctx.paced && !ctx.wpw && !(m.qrs !== null && m.qrs >= 120) && !(d.pattern || {}).wellensA && !(d.pattern || {}).wellensB && !F.list.some(f => f.tag === 'omi')) {
        const etaP = n((d.paziente || {}).eta);
        const tn = ['V2', 'V3', 'V4'].filter(l => amp(d, l, 't') !== null && amp(d, l, 't') <= -1);
        const contA = [['V2', 'V3'], ['V3', 'V4']].some(c => tn.includes(c[0]) && tn.includes(c[1]));
        const giov = etaP !== null && etaP < 16 && !tn.includes('V4');
        const jPrima = tn.every(l => st(d, l) !== null && st(d, l) >= 1);
        if (contA && !giov && !jPrima) {
          const tv1 = amp(d, 'V1', 't'), ll = (tv1 !== null && tv1 <= -1 ? ['V1'] : []).concat(tn), prof = tn.filter(l => amp(d, l, 't') <= -5);
          F.add(CAT.RIPOL, 't-neg-ant', 'T negative anteriori (' + ll.join(', ') + ')', LIV.MOD,
            ['T negativa ≥ 1 mm in ' + tn.map(l => l + ' ' + f1(amp(d, l, 't')) + ' mm').join(', ') + (prof.length ? ' (profonda ≥ 5 mm in ' + prof.join(', ') + ')' : '') + ', con QRS stretto.',
              'Normali solo se limitate a V1–V2, in V1–V3 sotto i 16 anni (pattern giovanile) o in V1–V4 precedute da sopraslivellamento del punto J/ST (ripolarizzazione precoce anteriore, frequente negli atleti di origine africana).',
              'DD: riperfusione della IVA (Wellens tipo B: dolore recente, R conservate, nessuna Q), sovraccarico/embolia polmonare (tachicardia, S1Q3T3, BBDx), cardiomiopatia aritmogena (T negative V1–V3 dopo i 14 anni senza BBDx: criterio maggiore Task Force 2010 / Padova 2020), cardiomiopatia ipertrofica, Takotsubo, memoria cardiaca, evento cerebrale, post-cardiochirurgia.'],
            'AHA/ACCF/HRS 2009 parte IV; Sharma S, Drezner JA et al. Eur Heart J 2018 / Br J Sports Med 2017 (criteri internazionali); IC25 2025; Marcus FI Circulation 2010; Corrado D Int J Cardiol 2020',
            'Confronto con ECG precedenti; troponina hs ed ECG seriati se dolore recente (Wellens: evitare il test da sforzo); ecocardiogramma; RMN cardiaca se persistenti senza causa.');
        }
      }

      /* 1.9.2 (Daily ECG 32: ELI 280 «moderata anomalia dell'onda T, considerare ischemia inferiore [T −0,1+ mV in DII/aVF]»,
         assi P-R-T 49/−4/−67; l'app leggeva bene T II −1,3, III −2,1, aVF −1,9 mm e asse T −64°, ma concludeva «T normale»):
         T NEGATIVE INFERIORI. In II la T deve essere positiva (AHA/ACCF/HRS 2009 parte IV); III e aVF sono a T variabile solo da
         sole: con II negativa formano un quadro di territorio inferiore. L'inversione «con R prominente» della UDMI ('t-inv') le
         perde quando il QRS inferiore è rS/RS (asse QRS vicino a 0°). Regola: T ≤ −1 mm in II e in aVF o III, QRS stretto, nessun
         blocco di branca/stimolazione/WPW, nessun OMI già riconosciuto, nessuna onda Q inferiore (lì vale la T nel territorio
         delle Q), non spiegate dallo strain da IVS. */
      if (!ctx.rbbb && !ctx.lbbb && !ctx.paced && !ctx.wpw && !(m.qrs !== null && m.qrs >= 120) && !F.list.some(f => f.tag === 'omi')) {
        const tI3 = ['II', 'III', 'aVF'].filter(l => amp(d, l, 't') !== null && amp(d, l, 't') <= -1);
        const qInf = (ctx.qPat || []).some(tq => /inferiore/.test(tq.nome));
        const strInf = (ctx.strain || ctx.strainNoVolt) && tI3.every(l => (ctx.strainLeads || []).includes(l));
        if (tI3.includes('II') && (tI3.includes('aVF') || tI3.includes('III')) && !qInf && !strInf) {
          // l'inversione «con R prominente» limitata alle inferiori è descritta qui (con III/aVF e asse della T): si toglie il doppione
          if (F.has('t-inv') && tInv.every(l => ['II', 'III', 'aVF'].indexOf(l) >= 0)) F.list = F.list.filter(f => f.id !== 't-inv');
          const aT = m.asseT, rs = l => { const r = amp(d, l, 'r') || 0, s2 = amp(d, l, 's') || 0; return r > 0 && r >= s2; };
          const udmi = tI3.filter(rs);
          F.add(CAT.RIPOL, 't-neg-inf', 'T negative inferiori (' + tI3.join(', ') + ')' + (aT !== null && aT !== undefined && aT < -15 ? ', asse della T ' + r0(aT) + '°' : '') + ': ischemia inferiore da considerare', LIV.MOD,
            ['T negativa ≥ 1 mm in ' + tI3.map(l => l + ' ' + f1(amp(d, l, 't')) + ' mm').join(', ') + ', con QRS stretto' + (aT !== null && aT !== undefined ? '; asse della T ' + r0(aT) + '°' + (aT < -15 ? ' (anormale: < −15°, Kors 1998)' : '') + (m.angoloQRST !== null && m.angoloQRST !== undefined ? ', angolo QRS-T ' + r0(m.angoloQRST) + '°' : '') : '') + '.',
              'In II la T deve essere positiva (AHA/ACCF/HRS 2009): con II negativa anche III e aVF, da sole a T variabile, delineano il territorio inferiore. Criterio UDMI dell\'ischemia (T negativa > 1 mm in ≥ 2 contigue con R prominente o R/S > 1): ' + (udmi.length >= 2 ? 'soddisfatto (' + udmi.join(', ') + ').' : 'soddisfatto solo in ' + (udmi.join(', ') || 'nessuna derivazione') + ' (QRS inferiori rS/RS).'),
              'DD: ischemia o riperfusione nel territorio inferiore (CDx/Cx), soprattutto se NUOVE o dinamiche; IM inferiore pregresso senza onde Q; pericardite/miocardite in fase di T negative; dopo cardiochirurgia (frequenti, spesso aspecifiche); memoria cardiaca (dopo stimolazione ventricolare o tachicardia); cardiomiopatie; farmaci/elettroliti (soprattutto con QT lungo); T inferiori modeste che si positivizzano in inspirazione (posizionali).'],
            'Rautaharju PM et al. AHA/ACCF/HRS 2009 parte IV; Thygesen K et al. IV UDMI 2018; Kors JA et al. Lancet 1998; Byrne RA et al. ESC 2023 ACS',
            'Confronto con gli ECG precedenti (pre-operatorio); troponina hs ed ECG seriati se sintomi o se nuove; ecocardiogramma (cinetica inferiore e versamento); K+, Mg2+ e farmaci se QT lungo.');
        }
      }

      // Formula 4 variabili / Aslanger semplificata
      const ste60 = n(ex.ste60V3) !== null ? n(ex.ste60V3) : n(L(d, 'V3').st60); // 1.3.0: anche da ST60 di V3 nella tabella
      const rv4 = amp(d, 'V4', 'r');
      const qrsv2 = qrsAmp(d, 'V2');
      const anteriorSTE = ['V2', 'V3', 'V4'].some(l => stv[l] !== null && stv[l] >= 1);
      if (anteriorSTE && ste60 !== null && rv4 !== null && qrsv2 !== null && !ctx.lvh && !ctx.rbbb) {
        const det = [];
        let pos = false, qtLim = false, qtLimPos = false, v4F = null, simF = null;
        const recipSTD = ['II', 'III', 'aVF'].filter(l => stv[l] !== null && stv[l] <= -0.5).length > 0;
        // 1.7.3 (caso 25): il QT letto dalla FOTO tende a essere sottostimato (20–45 ms nei casi 23–25) e un QTcB più
        // basso sposta la formula verso il NEGATIVO → con QT dalla foto non confermato la formula è «negativa» solo se lo
        // resta anche con QTcB + 30 ms (margine prudente); altrimenti è al limite (né positiva né negativa)
        const lcQ = d.lowConf || {}, manQ = d.manual || {};
        const qtFoto = !!(d.fotoDaVerificare && lcQ['intervalli.qt'] && !manQ['intervalli.qt']);
        if (m.qtcBazett) {
          const v4 = 0.052 * m.qtcBazett - 0.151 * qrsv2 - 0.268 * rv4 + 1.062 * ste60;
          v4F = v4; det.push('Formula a 4 variabili = ' + f2(v4) + ' (QTcB ' + r0(m.qtcBazett) + ' ms, QRS V2 ' + f1(qrsv2) + ' mm, R V4 ' + f1(rv4) + ' mm, STE60 V3 ' + f1(ste60) + ' mm). Cut-off ≥ 18,2 → occlusione IVA.');
          if (v4 >= 18.2) pos = true;
          // 1.9.4: QT dalla foto ora calibrato (scarto medio 5,5 ms dal QT stampato) → margine ± 10 ms (± 0,52 punti) invece di + 30 ms
          else if (qtFoto && v4 + 0.052 * 10 >= 18.2) { qtLim = true; det.push('QT letto dalla foto (± 10 ms): con QTcB + 10 ms la formula sarebbe ' + f2(v4 + 0.052 * 10) + ' → risultato al limite, inserisci il QT stampato.'); }
          if (v4 >= 18.2 && qtFoto && v4 - 0.052 * 10 < 18.2) { qtLimPos = true; det.push('QT letto dalla foto (± 10 ms): con QTcB − 10 ms la formula sarebbe ' + f2(v4 - 0.052 * 10) + ' → positiva solo di poco, entro l\'errore di lettura del QT.'); }
          if (Math.abs(v4 - 18.2) < 0.5) det.push('Valore vicino al cut-off: accuratezza ridotta.');
        }
        if (m.qtMm) {
          const sim = (rv4 + qrsv2) - (m.qtMm + ste60);
          simF = sim; det.push('Formula semplificata di Aslanger = ' + f1(sim) + ' (< 12 → occlusione IVA).');
          if (sim < 12) pos = true;
          else if (qtFoto && sim - 10 / 40 < 12) { qtLim = true; det.push('QT letto dalla foto: con QT + 10 ms la formula di Aslanger sarebbe ' + f1(sim - 0.25) + ' → al limite.'); }
        }
        /* 1.9.4 (caso 28: QT lungo ora letto correttamente, 465 contro 463 stampato → formula 18,5 «positiva di poco» → falso «OMI della
           IVA non escludibile»): positiva SOLO entro l'errore del QT dalla foto (± 10 ms), con la formula di Aslanger negativa, come
           unico dato → al limite (informativo), come la negativa al limite */
        if (pos && qtLimPos && !(simF !== null && simF < 12)) { pos = false; qtLim = true; }
        if (pos) qtLim = false;
        // 1.6.2 (caso 13 alla risoluzione originale: falso «OMI della IVA»): con R/S di V2–V4 lette dalla foto come valori
        // minimi o non proposte (tracce sovrapposte, R/S variabili) l'ampiezza del QRS è SOTTOSTIMATA e la formula è
        // spostata verso il positivo → positivo solo come «OMI IVA non escludibile» (non conclusivo), da misurare a mano
        const lcF = d.lowConf || {}, manF = d.manual || {};
        const ampInc = d.fotoDaVerificare && ['leads.V2.r', 'leads.V2.s', 'leads.V4.r', 'leads.V4.s'].some(p => lcF[p] && !manF[p]);
        // 1.8.0 (caso 1: STE V2–V3 con R di V4 25 mm e di V5 27 mm, PR sottoslivellato, QTcB > 500 ms; formula calcolabile solo ora
        // che le R sono lette per intero): la formula distingue l'occlusione SUBDOLA della IVA dalla variante normale e non è
        // validata con voltaggi da ipertrofia (R V5 o V6 ≥ 26 mm, AHA 2009) né con PR sottoslivellato e STE anche in II
        // (pericardite): in questi casi un risultato positivo è dichiarato come non applicabile, non come segno di occlusione
        const rv56 = Math.max(amp(d, 'V5', 'r') || 0, amp(d, 'V6', 'r') || 0), pPer = !!((d.pattern || {}).prDep) && stv.II !== null && stv.II >= 1;
        // 1.8.5 (Daily ECG 31): né con STE diffuso diretto verso l'apice (I, II, V5–V6 e anteriore, STD solo in aVR): la formula
        // è stata derivata confrontando l'occlusione subdola della IVA con la variante normale con STE in V2–V4 (Driver 2017;
        // Smith: «usarla solo quando la DD è occlusione subdola della IVA vs ripolarizzazione precoce»), non la pericardite;
        // un QRS piccolo (bassi voltaggi, versamento, edema post-operatorio) e un QTc lungo la spostano verso il positivo
        const apF = steApice(d), tIperF = ['tIperAnt', 'tIperInf', 'tIperLat'].some(k => (d.pattern || {})[k]);
        const fuori = rv56 >= (d.fotoDaVerificare ? 25 : 26) ? 'voltaggi precordiali da ipertrofia (R V5/V6 ' + f1(rv56) + ' mm, soglia 26 mm)' : pPer ? 'PR sottoslivellato con STE anche in II (quadro di pericardite)' :
          apF && !tIperF ? 'STE diffuso diretto verso l\'apice (' + apF.leads.join(', ') + ') con ST sottoslivellato solo in aVR (' + f1(apF.aVR) + ' mm): quadro di pericardite o variante normale, non della sola IVA' : null;
        if (det.length && pos && fuori) {
          F.add(CAT.QUALITA, 'formula-iva-fuori', 'Formula IVA positiva ma non applicabile: ' + fuori, LIV.INFO,
            det.concat(['La formula è stata validata per distinguere l\'occlusione subdola della IVA dalla variante normale: fuori da questo ambito (' + fuori + ') il risultato non è interpretabile. Restano validi reciprocità, evoluzione su ECG seriati, troponina ed ecocardiogramma.'].concat(/apice/.test(fuori) ? ['Il risultato positivo non esclude l\'occlusione della IVA (l\'occlusione di una IVA lunga che avvolge l\'apice può dare STE anteriore, laterale e inferiore): con dolore toracico, troponina in aumento, nuova acinesia anteriore all\'ecocardiogramma o comparsa di reciprocità/T iperacute su ECG seriati va trattato come OMI.'] : [])), 'Driver 2017; Aslanger 2018; Smith SW');
        } else if (det.length && pos && d.fotoDaVerificare && !ampInc && !F.has('stemi') && !F.has('stemi-gap') && !['deWinter', 'distorsioneTerminale', 'tIperAnt'].some(k => (d.pattern || {})[k]) && !recipSTD && v4F !== null && ((v4F < 20 && !(simF !== null && simF < 10)) || !['V2', 'V3', 'V4'].some(l => stv[l] !== null && stv[l] >= sogliaSTE(l, sesso, eta)))) {
          // 1.8.0 (caso 13: IM inferiore pregresso, V2 STE 1,1 mm sotto soglia, formula 19,2 letta dalla foto e 19,5 con il QT
          // stampato): valori tra 18,2 e 20 sono entro l'errore di lettura (QT ± 20 ms ≈ ± 1 punto, R/ST ± 1 mm ≈ ± 0,5) e la
          // specificità della formula è 88%: come unico elemento, senza criteri di STEMI né reciprocità → non conclusivo
          F.add(CAT.OMI, 'formula-iva-inc', 'OMI della IVA non escludibile: formula ' + (v4F < 20 ? 'positiva di poco' : 'positiva') + ' (' + f1(v4F) + ', soglia 18,2) come unico elemento', LIV.ALTO,
            det.concat(['Unico elemento a favore: nessun criterio di STEMI, nessuna reciprocità. Il valore è entro l\'errore di lettura dalla foto (QT ± 20 ms, ampiezze ± 1 mm): inserisci QT stampato, R/S di V2 e V4 e ST a 60 ms in V3.']), 'Driver 2017; Aslanger 2018; Smith SW', 'Con sintomi: ECG seriati, troponina, valutazione medica.', 'omiSosp');
        } else if (det.length && pos && ampInc) {
          F.add(CAT.OMI, 'formula-iva-inc', 'OMI della IVA non escludibile: formula positiva con ampiezze di V2/V4 incerte dalla foto', LIV.ALTO,
            det.concat(['R/S di V2 o V4 lette come valori minimi o non proposte (tracce sovrapposte o variabili): il QRS è sottostimato e la formula tende al positivo. Misura R e S di V2 e V4 con lo strumento «Onda R/S» e lo ST a 60 ms in V3: il referto si ricalcola.']),
            'Driver 2017; Aslanger 2018; Smith SW', 'Con sintomi: ECG seriati, troponina, valutazione medica.', 'omiSosp');
        } else if (det.length) {
          if (pos) F.add(CAT.OMI, 'formula-iva', 'OMI della IVA sospetta (formula: occlusione vs sopraslivellamento variante normale)', LIV.CRIT,
            det.concat(['Validazione esterna: sensibilità 83%, specificità 88% al cut-off 18,2.']),
            'Driver 2017; Aslanger 2018; Smith SW', 'ECG seriati, ecocardiogramma; discutere con emodinamista.', 'omi');
          else if (qtLim) F.add(CAT.OMI, 'formula-iva-lim', 'Formula IVA al limite (QT dalla foto)', LIV.INFO,
            det.concat(['Inserisci QT (o QTcB) stampato e misura R/S di V2 e V4 e lo ST a 60 ms in V3: il referto si ricalcola.']), 'Driver 2017; Aslanger 2018');
          else F.add(CAT.OMI, 'formula-iva-neg', 'Formula IVA: favorisce sopraslivellamento variante normale', LIV.INFO,
            det.concat(['Un valore negativo NON deve rassicurare se il sospetto clinico è alto (Smith).']), 'Driver 2017; Aslanger 2018');
        }
      } else if (anteriorSTE && (ctx.lvh || ctx.rbbb)) {
        F.add(CAT.QUALITA, 'formula-na', 'Formula IVA a 4 variabili non applicabile', LIV.INFO,
          ['Non validata in presenza di ' + (ctx.lvh ? 'IVS' : 'BBDx') + ' (STE secondario).'], 'Driver 2017; Smith SW');
      } else if (anteriorSTE && !F.has('stemi')) {
        F.add(CAT.QUALITA, 'formula-dati', 'Formula IVA a 4 variabili non calcolabile', LIV.INFO,
          ['Inserisci STE a 60 ms dopo J in V3, R e S in V2 e V4, QT e RR per discriminare occlusione IVA da ripolarizzazione precoce.']);
      }

      // Takotsubo vs STEMI anteriore
      if (anteriorSTE && !p.prDep && !p.prAVR && stv.aVR !== null && stv.aVR <= -0.5 && stv.V1 !== null && stv.V1 < 0.5) {
        F.add(CAT.OMI, 'takotsubo', 'Considerare sindrome Takotsubo nella diagnosi differenziale', LIV.INFO,
          ['STD in aVR con assenza di STE in V1 (sens. 91%, spec. 96% vs STEMI anteriore, Kosuge 2010).', 'La diagnosi di Takotsubo richiede la coronarografia: NON ritardare la riperfusione.'],
          'Kosuge M et al. JACC 2010');
      }

      // T/QRS: aneurisma vs IMA acuto
      if (p.aneurisma) {
        const sumT = ['V1', 'V2', 'V3', 'V4'].map(l => amp(d, l, 't')).filter(x => x !== null);
        const sumQ = ['V1', 'V2', 'V3', 'V4'].map(l => { const r = amp(d, l, 'r'), s = amp(d, l, 's'); return (r === null && s === null) ? null : Math.max(r || 0, s || 0); }).filter(x => x !== null);
        if (sumT.length === 4 && sumQ.length === 4) {
          const ratio = sumT.reduce((a, b) => a + b, 0) / sumQ.reduce((a, b) => a + b, 0);
          const anyLead = ['V1', 'V2', 'V3', 'V4'].some(l => { const t = amp(d, l, 't'); const q = Math.max(amp(d, l, 'r') || 0, amp(d, l, 's') || 0); return q > 0 && t / q >= 0.36; });
          if (ratio > 0.22 || anyLead) F.add(CAT.OMI, 'aneur-acuto', 'Pattern QS + STE: rapporto T/QRS favorisce IMA ACUTO', LIV.CRIT,
            ['Σ T / Σ QRS V1–V4 = ' + f2(ratio) + (ratio > 0.22 ? ' (> 0,22)' : '') + (anyLead ? '; T/QRS ≥ 0,36 in almeno una derivazione' : '') + '.'],
            'Klein LR, Smith SW et al. Am J Emerg Med 2015', 'Considerare occlusione acuta.', 'omi');
          else F.add(CAT.OMI, 'aneurisma', 'STE persistente da aneurisma ventricolare sinistro (pattern cronico)', LIV.MOD,
            ['Σ T / Σ QRS V1–V4 = ' + f2(ratio) + ' (≤ 0,22) e nessuna derivazione ≥ 0,36.'], 'Klein LR, Smith SW et al. 2015');
        }
      }
    }

    // Pattern-based OMI (validi anche con BBS dove indicato)
    if (p.deWinter) F.add(CAT.OMI, 'dewinter', 'STEMI-equivalente: pattern di de Winter', LIV.CRIT,
      ['STD ascendente 1–3 mm al punto J in V1–V6 che si continua in T alte, simmetriche; spesso STE 0,5–1 mm in aVR.', 'Occlusione prossimale della IVA (~2% delle occlusioni IVA).'],
      'de Winter NEJM 2008; ACC 2022 ECDP', 'Attivare la rete STEMI.', 'omi');
    const hyp = [];
    if (p.tIperAnt) hyp.push('anteriori (V1–V4)');
    if (p.tIperInf) hyp.push('inferiori');
    if (p.tIperLat) hyp.push('laterali');
    if (hyp.length) F.add(CAT.OMI, 'iperacute', 'STEMI-equivalente: onde T iperacute ' + hyp.join(', '), LIV.CRIT,
      ['T ampie alla base, simmetriche, voluminose rispetto al QRS: fase precoce di occlusione.', 'DD: iperkaliemia (T strette e appuntite), ripolarizzazione precoce (QRS di alto voltaggio).'],
      'ACC 2022 ECDP; Smith SW', 'ECG seriati ogni 15–30 min; considerare coronarografia urgente.', 'omi');
    // 1.5.0 – T IPERACUTE: regola AUTOMATICA prudente (solo «sospetto – verifica», mai «OMI positivo»).
    // Le definizioni oggettive pubblicate (Meyers/Smith, JACC 2025 abstract ACC.25 e JACC Adv 2025;
    // doi:10.1016/j.jacadv.2025.102120: area della T rispetto all'ampiezza del QRS + simmetria, ≥ 2 derivazioni
    // contigue, QRS < 110 ms; specificità ~98%, sensibilità ~21–37%) NON pubblicano le soglie per derivazione:
    // il motore usa quindi una soglia OPERATIVA sul rapporto di ampiezza T/QRS, dichiarata come non validata.
    if (!hyp.length && !ctx.lbbb && !ctx.paced && !ctx.wpw && !ctx.lvh && !(m.qrs !== null && m.qrs >= 110)) {
      const prec = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
      const tq = {}, asim = {};
      /* 1.9.5 (Daily ECG 35, STE diffuso con T alte in V2–V3 e QRS piccolo: a 1700 px T/QRS di V2 1,02 → «T iperacute
         anteriori» → falso STEMI anterolaterale «IVA prossimale»; a 2000–2600 px 0,98 → nessun reperto): con la morfologia
         della T letta (foto/PDF), una T ASIMMETRICA (picco oltre il 72% dell'intervallo J–fine T dalla foto, oltre il 67% dal
         PDF) non soddisfa la definizione oggettiva di T iperacuta (Meyers, Smith et al. 2025: T voluminosa E simmetrica) e
         non conta per la sola regola di ampiezza; con i valori inseriti a mano (senza morfologia) la regola resta invariata */
      const symLim = d.fotoDaVerificare ? TMORF.symFoto : TMORF.sym;
      LEADS.forEach(l => {
        if (l === 'aVR') return;
        const T = amp(d, l, 't'), R = amp(d, l, 'r'), S = amp(d, l, 's');
        if (T === null || R === null || T <= 0) return;
        const qrs = Math.abs(R) + Math.abs(S || 0); if (qrs < 1) return;
        const lim = prec.includes(l) ? { rat: 1.0, min: 6 } : { rat: 0.75, min: 2.5 };
        if (T >= lim.min && T / qrs >= lim.rat) {
          const a = (d.autoT || {})[l];
          if (a && a.sym != null && a.sym > symLim) asim[l] = { rat: T / qrs, sym: a.sym }; else tq[l] = T / qrs;
        }
      });
      const aPairs = CONTIG.filter(c => (tq[c[0]] || asim[c[0]]) && (tq[c[1]] || asim[c[1]]) && (asim[c[0]] || asim[c[1]]));
      if (aPairs.length && !CONTIG.some(c => tq[c[0]] && tq[c[1]])) {
        const la = Array.from(new Set([].concat.apply([], aPairs))).filter(l => asim[l]);
        F.add(CAT.OMI, 'tiper-asim', 'T ampie rispetto al QRS ma asimmetriche in ' + la.join(', ') + ': non soddisfano la definizione di T iperacute', LIV.INFO,
          ['T/QRS ' + la.map(l => l + ' ' + f2(asim[l].rat) + ' (picco al ' + Math.round(asim[l].sym * 100) + '% di J–fine T)').join(', ') + ': la T sale lentamente e scende rapidamente (forma normale), mentre la T iperacuta è voluminosa, larga alla base e SIMMETRICA (picco ≤ 67% dell\'intervallo J–fine T).',
            'Un rapporto T/QRS alto con QRS piccolo (bassi voltaggi in V2–V3) è frequente nella ripolarizzazione precoce e nella pericardite. Non esclude un OMI: confronta con l\'ECG precedente e ripeti l\'ECG se ci sono sintomi o troponina in aumento.'],
          'Meyers HP, Smith SW et al. JACC Adv 2025 (doi:10.1016/j.jacadv.2025.102120); Koechlin L et al. Ann Emerg Med 2023');
      }
      const pairs = CONTIG.filter(c => tq[c[0]] && tq[c[1]]);
      if (pairs.length) {
        const ll = Array.from(new Set([].concat.apply([], pairs)));
        const terr = ll.some(l => ['II', 'III', 'aVF'].includes(l)) ? 'inferiori' : ll.some(l => ['V1', 'V2', 'V3', 'V4'].includes(l)) ? 'anteriori' : 'laterali';
        F.add(CAT.OMI, 'tiper-auto', 'Possibili onde T iperacute ' + terr + ' (rilevate automaticamente) – OMI da escludere', LIV.ALTO,
          ['T voluminose rispetto al QRS in ' + ll.map(l => l + ' (T/QRS ' + tq[l].toFixed(2).replace('.', ',') + ')').join(', ') + ', derivazioni contigue.',
            'Soglia OPERATIVA di ECGcheck (T/QRS ≥ 0,75 periferiche con T ≥ 2,5 mm; ≥ 1,0 precordiali con T ≥ 6 mm): NON è un cut-off validato. Le definizioni pubblicate (Meyers, Smith et al. 2025) usano area della T/ampiezza del QRS e simmetria (picco della T ≤ 67% dell\'intervallo J–T) con soglie per derivazione non pubblicate.',
            'Verifica: T larghe alla base, simmetriche, ST «dritto», reciprocità (aVL per le inferiori), confronto con ECG precedenti e ECG seriati ogni 15–30 min. Calcolatore «Onda T» nella scheda Calcoli.',
            'Mimics: iperkaliemia (T strette, a tenda), ripolarizzazione precoce, IVS, bassi voltaggi del QRS (rapporto falsamente alto), vagotonia.'],
          'Meyers HP, Smith SW et al. JACC Adv 2025 (doi:10.1016/j.jacadv.2025.102120); ACC 2022 ECDP; ESC 2023 ACS', 'ECG seriati ogni 15–30 min, troponina, valutazione medica immediata se sintomi: non attendere la conferma automatica.', 'omiSosp');
        ctx.tIperAuto = ll;
      }
    }
    // 1.8.3 – T IPERACUTE DALLA MORFOLOGIA (modulo «Onda T», richiesta di Cimox del 22/12). Stessa struttura della definizione
    // oggettiva pubblicata (Meyers HP, Smith SW et al. JACC 2025, abstract ACC.25; JACC Adv 2025;4:102120): ≥ 2 derivazioni
    // contigue con T VOLUMINOSA rispetto al QRS (area della T dal punto J alla fine divisa per l'ampiezza totale del QRS) E
    // SIMMETRICA (picco ≤ 67% dell'intervallo J–fine T); QRS ≤ 110 ms, non aVR né V1. Soglie per derivazione e coefficienti del
    // punteggio HATW NON pubblicati nel testo → soglie OPERATIVE prudenti (TMORF), tarate sui tracciati reali (OMI anteriore del
    // caso 18 contro le T alte da variante dei casi 1, 19, 25, 28, 29: nessun falso positivo)
    if (!hyp.length && !ctx.tIperAuto && !ctx.lbbb && !ctx.paced && !ctx.wpw && !ctx.lvh && !(m.qrs !== null && m.qrs > 110) && d.autoT) {
      const ok = {};
      LEADS.forEach(l => { const x = tMorf(d, l); if (x && x.iper) ok[l] = x; });
      const pairs = CONTIG.filter(c => ok[c[0]] && ok[c[1]]);
      if (pairs.length) {
        const ll = Array.from(new Set([].concat.apply([], pairs)));
        const terr = ll.some(l => ['II', 'III', 'aVF'].includes(l)) ? 'inferiori' : ll.some(l => ['V1', 'V2', 'V3', 'V4'].includes(l)) ? 'anteriori' : 'laterali';
        F.add(CAT.OMI, 'tiper-morf', 'Possibili onde T iperacute ' + terr + ' (voluminose e simmetriche) – OMI da escludere', LIV.ALTO,
          ['T voluminose e simmetriche in ' + ll.map(l => l + ' (T/QRS ' + f2(ok[l].rat) + ', area/QRS ' + Math.round(ok[l].mag) + ' ms, picco al ' + Math.round(ok[l].sym * 100) + '% di J–fine T)').join(', ') + ', derivazioni contigue.',
            'Criterio di ECGcheck con la struttura della definizione oggettiva delle T iperacute (Meyers, Smith et al. 2025: area della T rispetto all\'ampiezza del QRS + simmetria con picco ≤ 67% dell\'intervallo J–T, ≥ 2 derivazioni contigue, QRS ≤ 110 ms; specificità 98,4%, sensibilità 20,7% senza criteri di STEMI). Soglie OPERATIVE, non validate: T ≥ 2 mm (periferiche) / ≥ 3 mm (precordiali), T/QRS ≥ 0,75, area/QRS ≥ 80 ms, picco ≤ 67% (≤ 72% dalla foto).',
            'Verifica: confronto con ECG precedenti, reciprocità (aVL per le inferiori, III/aVF per le anteriori), ECG seriati ogni 15–30 min. Modulo «Onda T» nella schermata iniziale.',
            'Mimics: iperkaliemia (T strette e appuntite, QT breve), ripolarizzazione precoce/variante normale (T asimmetriche, QRS ampi), bassi voltaggi del QRS (rapporto falsamente alto), vagotonia.'],
          'Meyers HP, Smith SW et al. JACC Adv 2025 (doi:10.1016/j.jacadv.2025.102120); JACC 2025 abstract ACC.25; IV UDMI 2018; ESC 2023 ACS', 'ECG seriati ogni 15–30 min, troponina hs, valutazione medica immediata se sintomi.', 'omiSosp');
        ctx.tIperAuto = ll;
      }
    }
    if (p.distorsioneTerminale) F.add(CAT.OMI, 'distorsione', 'Distorsione terminale del QRS in V2–V3', LIV.CRIT,
      ['Assenza sia di onda S sia di onda J in V2 o V3: non compatibile con ripolarizzazione precoce, depone per occlusione IVA.'],
      'Lewis M, Smith SW et al.; Armstrong EJ 2012', 'Trattare come OMI della IVA.', 'omi');
    // 1.9.3 (Daily ECG 34): S assente in V2/V3 con STE sotto la soglia di STEMI → solo nota informativa (vedi autoread)
    else if (Array.isArray(d.autoTQDsub) && d.autoTQDsub.length && !(m.qrs !== null && m.qrs >= 120)) F.add(CAT.OMI, 'distorsione-sub',
      'S assente in ' + d.autoTQDsub.map(x => x.l).join(', ') + ' con ST sotto la soglia di STEMI: non è distorsione terminale',
      LIV.INFO,
      [d.autoTQDsub.map(x => x.l + ': R ' + f1(x.r) + ' mm, S assente, ST ' + f1(x.ste) + ' mm').join('; ') + '.',
        'La distorsione terminale è l\'assenza sia di onda S sia di onda J in V2 o V3 in presenza di sopraslivellamento ST anteriore (Lee/Smith 2016): lo ST è così alto da «sollevare» la S. Una S assente con R alta e ST ≤ 1–1,5 mm è di solito una transizione precoce (variante anatomica), spesso con un\'incisura terminale (onda J) che dalla foto non si vede.',
        'Proposta automatica solo con ST ≥ 1,5 mm (o ≥ 25% della R) nella derivazione senza S e ST alla soglia di STEMI in almeno una tra V2–V4 (soglie per sesso ed età): qui non soddisfatta.',
        'Se il sospetto clinico è alto e all\'ingrandimento manca anche l\'onda J, spunta «Distorsione terminale» nella scheda Pattern: il referto si ricalcola.'],
      'Lee DH, Walsh B, Smith SW. Am J Emerg Med 2016;34:2182; IV/V UDMI');
    if (p.wellensA || p.wellensB) F.add(CAT.OMI, 'wellens', 'NSTEMI ad alto rischio: sindrome di Wellens (riperfusione) — tipo ' + (p.wellensA ? 'A' : 'B'), LIV.ALTO,
      [p.wellensA ? 'Tipo A: T bifasiche (+/−) in V2–V3.' : 'Tipo B: T negative profonde e simmetriche in V2–V3 (± V1–V6).',
        'Paziente spesso senza dolore, R conservate, assenza di Q, STE < 1 mm: IVA critica transitoriamente riaperta.'],
      'de Zwaan 1982; ESC 2023 ACS', 'Coronarografia precoce; EVITARE test da sforzo (rischio di riocclusione).', 'nstemi');

    if (p.qPatologiche && !F.has('q-pat-auto')) F.add(CAT.OMI, 'q-pat', 'Onde Q patologiche (necrosi pregressa o in evoluzione)', LIV.MOD,
      ['Q ≥ 30 ms e ≥ 1 mm in ≥ 2 derivazioni contigue, o qualunque Q ≥ 20 ms / QS in V2–V3, o R ≥ 40 ms con R/S ≥ 1 in V1–V2 (equivalente posteriore).'],
      'IV UDMI 2018');
  }

  /* =====================================================================
     7b. 1.7.0 – DIAGNOSI DIFFERENZIALE DEL SOPRASLIVELLAMENTO ST (richiesta C di Cimox del 07/12)
     STEMI/OMI vs ripolarizzazione precoce (RP) vs pericardite: per ogni ipotesi gli elementi a favore e contro
     letti dal tracciato (automatici o indicati a mano), la conclusione più probabile e le fonti. Regola di sicurezza:
     un reperto di pericardite o di RP NON declassa né nasconde uno STEMI/OMI – con qualunque reperto OMI (tag «omi»)
     la conclusione è «STEMI/OMI», con un reperto «OMI non escludibile» è «OMI non escludibile».
     Fonti: ESC 2025 miocarditi e pericarditi (Schulz-Menger J, Collini V et al. Eur Heart J 2025;46:3952: criteri
     diagnostici – dolore tipico + ≥ 2 tra sfregamento, alterazioni ECG, PCR elevata, versamento nuovo/in aumento,
     infiammazione pericardica alla RM); Witting MD et al. J Emerg Med 2020 (165 STEMI vs 42 pericarditi: segno di
     Spodick 5% vs 29%; predittori di STEMI: STD fuori da V1/aVR OR 31, STE III > II OR 21, assenza di PR
     sottoslivellato OR 12); Porela P et al. Ann Noninvasive Electrocardiol 2012 (PR sottoslivellato ≥ 0,5 mm in
     qualunque derivazione: sens. 88%, spec. 78% per miopericardite vs STEMI); Ginzton LE, Laks MM. Circulation
     1982;65:1004 (ST/T in V6 ≥ 0,25 → pericardite vs variante normale); Macfarlane PW et al. JACC 2015;66:470 (RP:
     notch/slurring terminale con Jp ≥ 0,1 mV in ≥ 2 contigue inferiori/laterali, V1–V3 escluse, QRS < 120 ms);
     Bischof JE, Smith SW et al. Am J Emerg Med 2016 (qualunque STD in aVL: 154/154 STEMI inferiori, 0/49 pericarditi);
     Lee DH, Walsh B, Smith SW. Am J Emerg Med 2016;34:2182 (distorsione terminale V2–V3: 0/171 RP); Driver BE et al.
     J Electrocardiol 2017;50:561 (formula a 4 variabili ≥ 18,2: sens. 89%, spec. 95%); Aslanger E et al. Am J Cardiol
     2018;122:1303 (formula semplificata < 12: sens. 87%, spec. 92%); IV UDMI 2018 / V UDMI 2026. */
  /* 1.8.0 – STE < 2 mm CON ONDE ATRIALI SOVRAPPOSTE (caso 10, flutter/tachicardia atriale: ST inferiore 1,1–1,2 mm con onde F di
     1–2 mm): le onde F/f si sommano al tratto ST e lo spostano di 0,5–2 mm; dalla foto uno STE < 2 mm non è attribuibile con
     certezza a una lesione → «non escludibile» (scheda Infarto «non conclusivo»), mai «negativo». STE ≥ 2 mm resta «alto» */
  function steOndeAtriali(d, m, F, ctx) {
    if (!d.fotoDaVerificare || ctx.lbbb || ctx.paced) return;
    const irr = F.list.some(f => f.id === 'ritmo-nc' && /irregolare/.test(f.titolo));
    if (['fa', 'flutter'].indexOf(ctx.ritmo) < 0 && !irr) return;
    const omi = F.list.filter(f => f.tag === 'omi'); if (!omi.length || omi.some(f => ['stemi', 'stemi-gap', 'inf-avl', 'formula-iva', 'peric-vs-omi'].indexOf(f.id) < 0)) return;
    const man = d.manual || {}, ste = LEADS.filter(l => l !== 'aVR' && st(d, l) !== null && st(d, l) >= 1);
    if (!ste.length || ste.some(l => st(d, l) >= 2 || man['leads.' + l + '.st'])) return;
    if (['tIperAnt', 'tIperInf', 'tIperLat', 'distorsioneTerminale', 'deWinter', 'stConvesso'].some(k => (d.pattern || {})[k])) return;
    omi.forEach((f, i) => { f.tag = 'omiSosp'; f.livello = i ? LIV.INFO : LIV.ALTO; if (!i) { f.titolo = 'STEMI non escludibile: ST sopraslivellato < 2 mm in ' + ste.join(', ') + ' con onde atriali (flutter/FA) sovrapposte'; f.dettagli.unshift('Le onde F del flutter o le onde f della FA si sommano al tratto ST: uno STE di 1–2 mm può essere solo apparente. Ripeti l\'ECG dopo rallentamento della conduzione AV (o ripristino del ritmo) e confronta con i tracciati precedenti.'); f.azione = 'Con dolore toracico o instabilità: valutazione medica immediata, ECG ripetuto, troponina hs seriata, ecocardiogramma.'; } });
  }
  function ddxSTE(d, m, F, ctx) {
    if (ctx.lbbb || ctx.paced || ctx.wpw) return;
    const p = d.pattern || {};
    const stv = {}; LEADS.forEach(l => { stv[l] = st(d, l); });
    const ste = LEADS.filter(l => l !== 'aVR' && stv[l] !== null && stv[l] >= 1);
    const pericSegni = !!(p.prDep || p.prAVR || p.spodick);
    if (ste.length < 2 && !(pericSegni && ste.length) && !p.ripolPrecoce) return;
    const terr = territorioDi(ste);
    const recip = LEADS.filter(l => !['aVR', 'V1'].includes(l) && stv[l] !== null && stv[l] <= -0.5);
    const inf = ['II', 'III', 'aVF'].some(l => ste.includes(l));
    const stdAVL = stv.aVL !== null && stv.aVL <= -0.5;
    const iii = steIIIgtII(d, 0.5); // 1.9.1: dalla foto con margine (vedi steIIIgtII)
    const iiGt = stv.III !== null && stv.II !== null && stv.II >= 0.5 && stv.II > stv.III;
    const sh = d.autoSTShape || {};
    const concavi = (sh.concavo || []).filter(l => ste.includes(l)), convessi = (sh.convesso || []).filter(l => ste.includes(l));
    const tV6 = amp(d, 'V6', 't'); const ginz = stv.V6 !== null && tV6 && tV6 > 0 && stv.V6 >= 0.5 ? stv.V6 / tV6 : null;
    const diffuso = ste.length >= 4 && terr.length >= 2;
    const qOnde = !!(p.qPatologiche || F.has('q-pat-auto') || F.has('q-pat'));
    // 1.8.3: anche le T iperacute rilevate automaticamente (ampiezza o morfologia) sono un segno di occlusione: l'OMI prevale
    const tIper = !!(p.tIperAnt || p.tIperInf || p.tIperLat || (ctx.tIperAuto && ctx.tIperAuto.length));
    const omiF = F.list.filter(f => f.tag === 'omi'), sospF = F.list.filter(f => f.tag === 'omiSosp');
    const formulaPos = F.has('formula-iva'), formulaNeg = F.has('formula-iva-neg');
    const jWave = !!p.ripolPrecoce;
    // elementi
    const omiPro = [], omiCon = [], perPro = [], perCon = [], rpPro = [], rpCon = [];
    if (F.has('stemi') || F.has('stemi-gap')) omiPro.push('criteri di STEMI (STE in derivazioni contigue sopra soglia)');
    if (recip.length) { omiPro.push('STD reciproco in ' + recip.join(', ')); perCon.push('STD fuori da aVR/V1 (' + recip.join(', ') + ')'); rpCon.push('STD reciproco'); } else { omiCon.push('nessun STD reciproco'); perPro.push('nessun STD reciproco (salvo aVR/V1)'); }
    if (inf && stdAVL) { omiPro.push('STD in aVL con STE inferiore (Bischof 2016: 0/49 pericarditi)'); perCon.push('STD in aVL'); }
    if (iii) { omiPro.push('STE III > II'); perCon.push('STE III > II (OR 21 per STEMI)'); }
    if (iiGt && diffuso) perPro.push('STE II ≥ III');
    if (convessi.length || p.stConvesso) { omiPro.push('ST a convessità superiore' + (convessi.length ? ' (' + convessi.join(', ') + ')' : '')); perCon.push('ST convesso'); rpCon.push('ST convesso'); }
    if (concavi.length) { perPro.push('ST concavo (' + concavi.join(', ') + ')'); rpPro.push('ST concavo (' + concavi.join(', ') + ')'); if (!convessi.length) omiCon.push('ST concavo'); }
    if (qOnde) { omiPro.push('onde Q patologiche'); perCon.push('onde Q'); rpCon.push('onde Q'); }
    if (tIper) { omiPro.push('T iperacute'); rpCon.push('T iperacute (sproporzionate al QRS)'); }
    if (p.distorsioneTerminale) { omiPro.push('distorsione terminale del QRS in V2–V3 (Lee/Smith 2016: 0/171 RP)'); rpCon.push('distorsione terminale del QRS'); }
    if (formulaPos) { omiPro.push('formula IVA positiva (Driver 2017 / Aslanger 2018)'); rpCon.push('formula IVA positiva'); }
    if (formulaNeg) { rpPro.push('formula IVA negativa (favorisce variante normale)'); }
    if (diffuso) { perPro.push('STE diffuso in ' + ste.length + ' derivazioni (' + terr.join(', ') + ')'); omiCon.push('STE diffuso a più territori senza reciprocità tipica'); } else if (ste.length) { omiPro.push('STE localizzato (' + terr.join(', ') + ')'); perCon.push('STE localizzato a un territorio'); }
    if (p.prDep) { perPro.push('PR sottoslivellato' + (d.autoPRDep ? ' (' + d.autoPRDep.join(', ') + ')' : '') + ' (Porela 2012: sens. 88%, spec. 78%)'); rpCon.push('PR sottoslivellato'); }
    else { perCon.push('PR non sottoslivellato'); omiPro.push('PR non sottoslivellato (OR 12 per STEMI vs pericardite)'); }
    if (p.prAVR) perPro.push('PR sopraslivellato in aVR');
    if (p.spodick) { perPro.push('segno di Spodick (TP discendente: 29% pericarditi vs 5% STEMI)'); }
    if (ginz !== null) { if (ginz >= 0.25) { perPro.push('ST/T in V6 = ' + f2(ginz) + ' (≥ 0,25)'); rpCon.push('ST/T in V6 ≥ 0,25'); } else { rpPro.push('ST/T in V6 = ' + f2(ginz) + ' (< 0,25)'); perCon.push('ST/T in V6 < 0,25'); } }
    if (jWave) { rpPro.push('onda J (notch/slurring terminale) inferolaterale' + (d.autoER ? ' (' + d.autoER.join(', ') + ')' : '')); }
    else rpCon.push('nessuna onda J (notch) inferolaterale riconosciuta');
    if (ste.length && ste.every(l => stv[l] < 3)) rpPro.push('STE modesto (< 3 mm)');
    const maxSte = ste.length ? Math.max.apply(null, ste.map(l => stv[l])) : 0;
    if (maxSte >= 5) { rpCon.push('STE ≥ 5 mm'); perCon.push('STE ≥ 5 mm'); }
    // conclusione
    let concl, liv = LIV.INFO, tag;
    const scoreP = perPro.length - perCon.length, scoreR = rpPro.length - rpCon.length;
    // segni SPECIFICI di occlusione (non il solo voltaggio dello STE): reciprocità, STD in aVL con STE inferiore, STE III > II,
    // convessità, onde Q, T iperacute, distorsione terminale, formula IVA positiva, pattern OMI diversi dai criteri di voltaggio
    const omiSpec = recip.length > 0 || (inf && stdAVL) || iii || convessi.length > 0 || !!p.stConvesso || qOnde || tIper || !!p.distorsioneTerminale || formulaPos ||
      omiF.some(f => ['stemi', 'stemi-gap', 'peric-vs-omi'].indexOf(f.id) < 0);
    const pericPatt = !!(p.prDep || p.prAVR || p.spodick) && diffuso && !convessi.length;
    const rpPatt = jWave && !p.prDep && !formulaPos;
    /* 1.7.3 – STE SOPRA LA SOGLIA DI VOLTAGGIO SENZA SEGNI DI OCCLUSIONE (caso 25, approvato da Cimox il 15/12: donna di
       70 anni, stampato «bradicardia sinusale, ripolarizzazione precoce»; l'app diceva «STEMI – IVA prossimale – rete
       STEMI»). Con i SOLI criteri di voltaggio di STEMI (STE in derivazioni contigue sopra soglia) e NESSUN segno
       specifico di occlusione (omiSpec: reciprocità fuori da aVR/V1, STD in aVL con STE inferiore, STE III > II,
       convessità, onde Q, T iperacute, distorsione terminale, formula IVA positiva o positiva con ampiezze incerte, altri
       pattern OMI), STE < 5 mm (Smith: > 5 mm esclude la variante), ST concavo in ≥ 2 derivazioni e almeno uno tra:
       (a) onde J (ripolarizzazione precoce, Macfarlane 2015); (b) formula IVA negativa (Driver 2017); (c) PR sottoslivellato
       / sopraslivellato in aVR / Spodick con STE diffuso (pericardite); (d) STE ≥ 1 mm SIA in I SIA in II con STE in ≥ 3
       territori e nessun STD reciproco (vettore dello ST verso l'apice, +30/+60°: tipico di pericardite e variante
       normale, improbabile per l'occlusione di una sola coronaria, che dà STD in III/aVL o in I/aVL)
       → scheda Infarto «Non conclusivo» (non «alto»): «STE sopra la soglia di STEMI senza segni di occlusione», nessuna
       arteria colpita e nessuna «rete STEMI»; azioni: ECG precedenti, troponina hs seriata, ECG seriati, ecocardiogramma.
       Gli STEMI veri dei casi 12, 18, 22 (reciprocità, STE III > II, distorsione terminale) restano «alto». */
    const omiVolt = omiF.concat(sospF);
    const soloVolt = omiVolt.length > 0 && omiVolt.every(f => ['stemi', 'stemi-gap', 'stemi-nv'].indexOf(f.id) >= 0);
    const asseST = stv.I !== null && stv.II !== null && stv.I >= 1 && stv.II >= 1 && terr.length >= 3;
    const prPeric = !!(p.prDep || p.prAVR);
    const varPatt = [];
    if (jWave) varPatt.push('onde J (ripolarizzazione precoce)');
    if (formulaNeg) varPatt.push('formula IVA negativa');
    if (pericSegni && diffuso) varPatt.push(prPeric ? 'PR alterato con STE diffuso (pericardite)' : 'segno di Spodick con STE diffuso');
    if (asseST) varPatt.push('STE sia in I sia in II senza reciprocità (ST diretto verso l\'apice, non un territorio coronarico)');
    // 1.8.5 (Daily ECG 31): stesso quadro con STE ≥ 0,5 mm in I e II, ST sottoslivellato in aVR e STE in tutti e 3 i territori
    const apST = !asseST ? steApice(d) : null;
    if (apST) varPatt.push('STE diffuso diretto verso l\'apice (' + apST.leads.join(', ') + ') con ST sottoslivellato solo in aVR (' + f1(apST.aVR) + ' mm): non un territorio coronarico');
    // 1.8.0 (caso 7: «ECG ai limiti della norma», STE 2 mm in V3–V4 con onde J in II, V5, V6, R alte e T negativa solo in V4, FC 57):
    // con onde J in ≥ 2 derivazioni inferolaterali, STE < 3 mm e R di V4 o V5 ≥ 15 mm basta 1 derivazione con ST concavo
    const jForte = Math.max((d.autoER || []).length, (d.autoJW || []).length) >= 2 && maxSte < 3 && Math.max(amp(d, 'V4', 'r') || 0, amp(d, 'V5', 'r') || 0) >= 15;
    const steVariante = soloVolt && !omiSpec && maxSte < 5 && concavi.length >= (jForte ? 1 : 2) && !convessi.length && !recip.length && varPatt.length > 0;
    if (steVariante) { concl = (prPeric || apST ? 'Pericardite o ripolarizzazione precoce più probabile' : 'Ripolarizzazione precoce / variante normale più probabile (DD pericardite)') + ': STE sopra la soglia di STEMI ma nessun segno di occlusione (' + varPatt.join('; ') + ') – OMI non escluso: confronto con ECG precedenti, troponina hs seriata, ECG seriati (ogni 15–30 min se sintomi), ecocardiogramma'; liv = LIV.ALTO; }
    else if (omiF.length && !omiSpec && pericPatt) { concl = 'Pattern di pericardite più probabile, MA i criteri di STEMI sono soddisfatti: l\'OMI non è escluso (la scheda Infarto resta «alto») – troponina, ecocardiogramma, ECG seriati; coronarografia se il dubbio persiste'; liv = LIV.ALTO; }
    else if (omiF.length && !omiSpec && rpPatt) { concl = 'Ripolarizzazione precoce possibile, MA i criteri di STEMI sono soddisfatti: l\'OMI non è escluso (la scheda Infarto resta «alto») – ECG seriati, troponina, confronto con ECG precedenti'; liv = LIV.ALTO; }
    else if (omiF.length) { concl = 'STEMI/OMI più probabile: prevale sulle altre ipotesi (' + omiF.slice(0, 2).map(f => f.titolo.replace(/^STEMI-equivalente: /, '')).join('; ') + ')'; liv = LIV.ALTO; }
    else if (sospF.length) { concl = 'OMI NON ESCLUDIBILE (' + sospF[0].titolo + '): pericardite e RP non vanno ipotizzate prima di aver escluso l\'occlusione'; liv = LIV.ALTO; }
    else if (pericSegni && diffuso && !recip.length && !(inf && stdAVL) && !iii && scoreP >= 2) { concl = 'Pericardite acuta più probabile (pattern ECG): STE diffuso concavo senza reciprocità con alterazioni del PR/TP – diagnosi clinica (ESC 2025: dolore tipico + ≥ 2 tra sfregamento, ECG, PCR, versamento, RM)'; liv = LIV.MOD; }
    else if ((jWave || concavi.length || formulaNeg) && !recip.length && !p.prDep && scoreR >= 1 && !convessi.length) { concl = 'Ripolarizzazione precoce / variante normale più probabile: STE concavo senza reciprocità' + (jWave ? ', con onda J' : '') + ' – solo se la clinica è compatibile; con dolore toracico ECG seriati'; liv = LIV.INFO; }
    else {
      /* 1.9.3 (Daily ECG 33, ELI 280 «ECG normale»): STE 1–1,7 mm solo in V2–V3, sotto la soglia di STEMI per sesso ed età
         (IV/V UDMI: ≥ 2 mm uomo ≥ 40 anni, ≥ 2,5 mm uomo < 40, ≥ 1,5 mm donna) → reperto «moderato» nascosto che rendeva la
         scheda Funzione VS «ECG non normale» in contrasto con «ECG normale». Lo STE sotto soglia in V2–V3 è il pattern normale
         maschile (presente nella maggioranza degli uomini giovani): solo informativo. */
      const pz = d.paziente || {}, etaP = n(pz.eta);
      const sottoSoglia = ste.length && ste.every(l => (l === 'V2' || l === 'V3') && stv[l] < sogliaSTE(l, pz.sesso, etaP));
      if (sottoSoglia) { concl = 'STE solo in ' + ste.join('–') + ' sotto la soglia di STEMI per sesso ed età: pattern normale frequente (soprattutto nell\'uomo), nessuna ipotesi patologica dal solo ECG – con sintomi ECG seriati e troponina'; liv = LIV.INFO; }
      else { concl = 'Nessuna ipotesi prevalente dal solo ECG: STE da interpretare con la clinica, ECG seriati (ogni 15–30 min con sintomi) e troponina'; liv = ste.length >= 2 ? LIV.MOD : LIV.INFO; }
    }
    if (ctx.postCCH) concl += '. Post-cardiochirurgia: la pericardite post-pericardiotomica è frequente, ma uno STE localizzato con reciprocità o nuove onde Q impone di escludere l\'occlusione di un graft (IM correlato a procedura, V UDMI 2026)';
    const lst = a => a.length ? a.join('; ') : '—';
    const tab = [
      { nome: 'STEMI / OMI', valore: lst(omiPro), soglia: lst(omiCon), esito: steVariante ? 'NON ESCLUSO (solo criteri di voltaggio)' : omiF.length ? (omiSpec || !(pericPatt || rpPatt) ? 'PREVALE' : 'NON ESCLUSO (criteri di STEMI)') : sospF.length ? 'NON ESCLUDIBILE' : omiPro.length > omiCon.length ? 'possibile' : 'meno probabile', fonte: 'IV/V UDMI; Witting 2020; Bischof 2016; Lee/Smith 2016; Driver 2017; Aslanger 2018' },
      { nome: 'Pericardite acuta', valore: lst(perPro), soglia: lst(perCon), esito: /^(Pericardite|Pattern di pericardite)/.test(concl) ? 'PIÙ PROBABILE' : steVariante ? 'possibile' : omiF.length ? 'non esclude l\'OMI' : scoreP >= 1 ? 'possibile' : 'meno probabile', fonte: 'ESC 2025; Porela 2012; Witting 2020; Ginzton 1982' },
      { nome: 'Ripolarizzazione precoce', valore: lst(rpPro), soglia: lst(rpCon), esito: /^Ripolarizzazione precoce \/ variante/.test(concl) ? 'PIÙ PROBABILE' : steVariante ? 'possibile' : /^Ripolarizzazione precoce possibile/.test(concl) ? 'possibile' : omiF.length ? 'non esclude l\'OMI' : scoreR >= 1 ? 'possibile' : 'meno probabile', fonte: 'Macfarlane 2015; Ginzton 1982; Driver 2017' }
    ];
    const f = F.add(CAT.RIPOL, 'ddx-ste', 'Diagnosi differenziale del sopraslivellamento ST: ' + concl.split(':')[0], liv,
      tab.map(r => r.nome + ' – a favore: ' + r.valore + ' · contro: ' + r.soglia + ' → ' + r.esito).concat(['Conclusione: ' + concl + '.',
        'Regola di sicurezza: segni di pericardite o di ripolarizzazione precoce NON escludono un OMI; reciprocità, STD in aVL, STE III > II, ST convesso, onde Q nuove, T iperacute, distorsione terminale o formula positiva fanno prevalere l\'OMI. Calcolatore DD del sopraslivellamento ST: scheda Calcoli.']),
      'ESC 2025 Miocarditi/Pericarditi; Macfarlane 2015; Ginzton & Laks 1982; Witting 2020; Porela 2012; Bischof 2016; Lee/Smith 2016; Driver 2017; Aslanger 2018', tag);
    if (f) { f.tabella = tab; f.tabCols = ['Ipotesi', 'A favore', 'Contro', 'Valutazione']; f.conclusioneDD = concl; }
    ctx.ddxSTE = { concl, omi: omiF.length > 0 && !steVariante };
    if (steVariante) {
      ctx.steVariante = { elementi: varPatt.slice() };
      const tipoV = prPeric || apST ? 'pericardite o ripolarizzazione precoce' : 'ripolarizzazione precoce / variante normale';
      const azV = 'Confronto con ECG precedenti (variante stabile vs quadro nuovo); troponina hs seriata; ECG seriati ogni 15–30 min se sintomi; ecocardiogramma (cinetica segmentaria, versamento). Con dolore tipico, troponina in aumento o comparsa di segni di occlusione: trattare come OMI.';
      const motivi = 'Nessun segno di occlusione: nessuno STD reciproco (salvo aVR/V1), ST concavo, nessuna onda Q, nessuna distorsione terminale, STE < 5 mm; a favore della variante: ' + varPatt.join('; ') + '.';
      omiVolt.forEach(o => {
        o.tag = 'omiSosp';
        if (o.id === 'stemi-nv') { o.titolo = o.titolo.replace(/^STEMI non escludibile: ST sopraslivellato in (.+) con (.+) non lett[ae]$/, 'STE sopra la soglia in $1 ($2 non letta) senza segni di occlusione: ' + tipoV + ' più probabile – OMI non escluso'); o.dettagli.push(motivi); o.azione = azV; return; }
        o.titolo = 'STE sopra la soglia di STEMI senza segni di occlusione: ' + tipoV + ' più probabile – OMI non escluso';
        if (o.livello === LIV.CRIT) o.livello = LIV.ALTO;
        o.dettagli = [motivi, 'STE in ' + ste.map(l => l + ' ' + f1(stv[l])).join(', ') + ' mm: i criteri di VOLTAGGIO di STEMI sono soddisfatti, ma da soli non distinguono l\'occlusione dalla variante (IV/V UDMI: STE «nuovo» nel contesto clinico).',
          ctx.postCCH ? 'Post-cardiochirurgia: la pericardite post-operatoria è frequente; uno STE localizzato con reciprocità o nuove onde Q impone di escludere l\'occlusione di un graft.' : ''].filter(Boolean).concat(o.dettagli.filter(x => /^Soglie|^Sesso/.test(x)));
        o.azione = azV;
      });
      const pf = F.list.find(x => x.id === 'pericardite' && /prevale lo STEMI/.test(x.titolo));
      if (pf) { pf.titolo = 'Segni di pericardite presenti (STE senza segni di occlusione)'; pf.dettagli = pf.dettagli.filter(x => !/prevalgono/.test(x)).concat(['STE sopra la soglia di STEMI ma senza segni di occlusione: pericardite e ripolarizzazione precoce sono le ipotesi principali; la diagnosi di pericardite è clinica (ESC 2025: ≥ 2 tra dolore tipico, sfregamento, ECG, versamento) e l\'OMI non è escluso.']); pf.azione = azV; }
      const rf = F.list.find(x => x.id === 'rp');
      if (rf) rf.dettagli = rf.dettagli.filter(x => !/NON spiega lo STE/.test(x));
    }
  }

  /* =====================================================================
     7. RIPOLARIZZAZIONE, PERICARDITE, PATTERN SPECIALI
     ===================================================================== */
  function analizzaRipol(d, m, F, ctx) {
    const p = d.pattern || {};
    const stv = {};
    LEADS.forEach(l => { stv[l] = st(d, l); });

    // Pericardite
    if (!ctx.lbbb && !ctx.paced) {
      const diffuse = ['I', 'II', 'III', 'aVL', 'aVF', 'V2', 'V3', 'V4', 'V5', 'V6'].filter(l => stv[l] !== null && stv[l] >= 0.5);
      const terr = territorioDi(diffuse);
      const reciproci = LEADS.filter(l => !['aVR', 'V1'].includes(l) && stv[l] !== null && stv[l] <= -0.5);
      const pericSegni = [];
      if (diffuse.length >= 5 && terr.length >= 2) pericSegni.push('STE diffuso in ' + diffuse.length + ' derivazioni (' + diffuse.join(', ') + ')');
      if (p.prDep) pericSegni.push('sottoslivellamento del PR');
      if (p.prAVR) pericSegni.push('sopraslivellamento del PR in aVR');
      if (p.spodick) pericSegni.push('segno di Spodick (TP discendente)');
      if (pericSegni.length && (diffuse.length >= 5 || p.prDep || p.prAVR)) {
        const contro = [];
        if (reciproci.length) contro.push('sottoslivellamenti reciproci in ' + reciproci.join(', '));
        if (steIIIgtII(d, 0.5)) contro.push('STE III > II');
        // 1.3.3: STD in aVL ≥ 0,5 mm (valori minori sono nel rumore di misura, soprattutto da foto)
        if (stv.aVL !== null && stv.aVL <= -0.5) contro.push('STD in aVL');
        else if (stv.aVL !== null && stv.aVL < 0 && pericSegni.length) pericSegni.push('STD minimo in aVL (' + f1(stv.aVL) + ' mm): verificalo sul tracciato, se reale favorisce l\'IMA inferiore');
        if (p.stConvesso) contro.push('ST convesso');
        if (p.qPatologiche) contro.push('onde Q');
        if (p.tIperAnt || p.tIperInf || p.tIperLat) contro.push('T iperacute');
        let ginz = '';
        const tV6 = amp(d, 'V6', 't');
        if (stv.V6 !== null && tV6 && tV6 > 0) {
          const ratio = stv.V6 / tV6;
          ginz = 'Rapporto ST/T in V6 = ' + f2(ratio) + (ratio >= 0.25 ? ' (≥ 0,25: favorisce pericardite su ripolarizzazione precoce).' : ' (< 0,25: favorisce ripolarizzazione precoce).');
        }
        // 1.3.6: «favorire OMI» solo se c'è davvero uno STE diffuso (≥ 0,5 mm in ≥ 4 derivazioni di ≥ 2 territori); il solo PR
        // sottoslivellato con piccoli ST negativi (foto) non basta – segnalazione: falso OMI (tracciato 4)
        const steDiff = diffuse.length >= 4 && terr.length >= 2;
        // 1.6.2 (caso 19, ECG normale: «Pattern ECG di pericardite acuta» e «STE diffuso – favorire OMI» da ST di 0,5–0,9 mm
        // letti dalla foto): uno STE di 0,5–1 mm in più derivazioni è frequente nell'ECG normale (punto J, ripolarizzazione
        // precoce). Pattern di pericardite / «favorire OMI» solo con STE ≥ 1 mm (≥ 2 mm in V2–V3) in ≥ 4 derivazioni di ≥ 2
        // territori, oppure con PR sottoslivellato / segno di Spodick (solo pericardite)
        const ste1 = diffuse.filter(l => stv[l] >= (/^V[23]$/.test(l) ? 2 : 1));
        const steForte = ste1.length >= 4 && territorioDi(ste1).length >= 2;
        const recForte = reciproci.filter(l => stv[l] <= -1).length > 0 || steIIIgtII(d, 1) ||
          // 1.9.1: STD in aVL (≥ 0,5 mm) con STE inferiore ≥ 1 mm in ≥ 2 derivazioni (Bischof & Smith 2016: 154/154 STEMI inferiori, 0/49 pericarditi)
          (stv.aVL !== null && stv.aVL <= -0.5 && ['II', 'III', 'aVF'].filter(l => stv[l] !== null && stv[l] >= 1).length >= 2);
        // 1.8.4 (Daily ECG 30: bradicardia sinusale con IM inferiore pregresso, falso «Pattern ECG di pericardite acuta»): il segno di
        // Spodick PROPOSTO dalla lettura automatica (TP discendente letto dalla foto, non confermato a mano) è un indizio debole
        // (29% delle pericarditi; imitato da linea di base inclinata, bradicardia e T lunghe) e da solo non trasforma uno STE lieve
        // (< 1 mm, < 2 mm in V2–V3) nel pattern di pericardite: servono STE diffuso marcato o PR sottoslivellato (ESC 2025)
        const spodAuto = !!(p.spodick && d.autoSpodick && !(d.manual || {})['pattern.spodick']);
        if (!steForte && !p.prDep && !p.prAVR && (!p.spodick || spodAuto)) {
          F.add(CAT.RIPOL, 'ste-diffuso-lieve', 'Sopraslivellamento ST lieve e diffuso (< 1 mm)', LIV.INFO,
            ['ST ≥ 0,5 mm in ' + diffuse.join(', ') + ' senza valori ≥ 1 mm (≥ 2 mm in V2–V3) in ≥ 4 derivazioni e senza PR sottoslivellato: più probabile variante normale (punto J, ripolarizzazione precoce).' + (spodAuto ? ' Il tratto TP discendente proposto dalla lettura automatica (segno di Spodick in ' + (d.autoSpodick || []).join(', ') + ') da solo non basta per il pattern di pericardite: confermalo sul tracciato (Pattern) solo se evidente.' : ''), 'Pattern di pericardite solo con STE diffuso concavo più marcato e/o PR sottoslivellato, nel contesto clinico (ESC 2025).'],
            'ESC 2025 Miocarditi e Pericarditi; Macfarlane 2015 (ripolarizzazione precoce)');
        } else if (contro.length && steDiff && steForte && recForte) {
          F.add(CAT.RIPOL, 'peric-vs-omi', 'STE diffuso: elementi CONTRO la pericardite — favorire OMI', LIV.CRIT,
            ['Segni pericarditici: ' + pericSegni.join('; ') + '.', 'Elementi a favore di ischemia: ' + contro.join('; ') + '.', ginz].filter(Boolean),
            'ESC 2025 Miocarditi/Pericarditi; Bischof & Smith 2016', 'La SCA è la principale diagnosi differenziale (ESC 2025): ECG seriati, troponina, ecocardiogramma, coronarografia se dubbio.', 'omi');
        } else if (!steDiff) {
          // 1.3.6: senza STE diffuso il solo PR alterato non basta per il «pattern di pericardite» (segnalazione tracciato 6)
          F.add(CAT.RIPOL, 'pr-isolato', 'Alterazioni del PR senza sopraslivellamento ST diffuso', LIV.INFO,
            ['Segni: ' + pericSegni.join('; ') + '. Senza STE diffuso (≥ 4 derivazioni di ≥ 2 territori) non bastano per il pattern ECG di pericardite né indicano un OMI.'].concat(contro.length ? ['Presenti anche ' + contro.join('; ') + ': verificali sul tracciato (piccoli valori letti dalla foto possono essere rumore di misura).'] : []).concat(ctx.postCCH ? ['Post-cardiochirurgia: la pericardite post-pericardiotomica è una diagnosi clinica (dolore, sfregamento, versamento, PCR): l\'ECG può essere poco tipico.'] : []), 'ESC 2025 Miocarditi e Pericarditi');
        } else if (F.list.some(f => f.tag === 'omi')) {
          // 1.7.0 (richiesta C, sicurezza): con criteri di STEMI/OMI i segni di pericardite NON declassano l'OMI (caso 1)
          F.add(CAT.RIPOL, 'pericardite', 'Segni di pericardite presenti, ma prevale lo STEMI/OMI', LIV.MOD,
            ['Segni: ' + pericSegni.join('; ') + '.', ginz, 'I criteri di occlusione coronarica presenti (vedi scheda Infarto) prevalgono: la pericardite è una diagnosi di esclusione in presenza di STE che soddisfa i criteri di STEMI (ESC 2025: la SCA è la principale diagnosi differenziale).',
              ctx.postCCH ? 'Nel post-cardiochirurgia: pericardite post-pericardiotomica frequente, ma va esclusa l\'occlusione di un graft (IM correlato a procedura).' : ''].filter(Boolean),
            'ESC 2025 Miocarditi e Pericarditi; Witting 2020', 'Trattare come possibile OMI: ECG seriati, troponina, ecocardiogramma, coronarografia se il dubbio persiste.');
        } else {
          F.add(CAT.RIPOL, 'pericardite', 'Pattern ECG di pericardite acuta', LIV.ALTO,
            ['Criteri: ' + pericSegni.join('; ') + '; assenza di reciprocità (eccetto aVR/V1).', ginz,
              'ESC 2025: l\'ECG (STE diffuso concavo + PR depresso) è uno dei criteri diagnostici; le alterazioni indicano coinvolgimento del miocardio subepicardico → escludere miocardite (troponina, RMN).',
              ctx.postCCH ? 'Nel post-cardiochirurgia: sindrome post-pericardiotomica frequente; escludere tamponamento e IM correlato a procedura.' : ''].filter(Boolean),
            'ESC 2025 Miocarditi e Pericarditi (Schulz-Menger, Imazio)', 'Diagnosi clinica: ≥ 2 criteri tra dolore pleuritico, sfregamento, versamento, ECG tipico (+ PCR / imaging).');
          const sf = F.list.find(f => f.id === 'stemi');
          if (sf) sf.dettagli.push('ATTENZIONE DD: STE diffuso multi-territorio, senza reciprocità e con alterazioni del PR → possibile pericardite (mimic). I criteri STEMI restano soddisfatti: confrontare con clinica, ECG precedenti, ecocardiogramma e troponina prima di escludere l\'occlusione.');
        }
      }
    }

    // Ripolarizzazione precoce (consenso 2015)
    if (p.ripolPrecoce) {
      const alto = [];
      if (p.stOrizzontale) alto.push('ST orizzontale/discendente dopo J');
      if (['II', 'III', 'aVF'].some(l => stv[l] !== null && stv[l] >= 1)) alto.push('localizzazione inferiore');
      // 1.8.0 (caso 7): J ≥ 2 mm solo nelle derivazioni inferiori e laterali (Macfarlane 2015 esclude V1–V3, dove 2 mm di STE sono normali)
      if (['I', 'II', 'III', 'aVL', 'aVF', 'V4', 'V5', 'V6'].some(l => stv[l] !== null && stv[l] >= 2)) alto.push('J ≥ 2 mm');
      // 1.8.0 (caso 25, onde J lette automaticamente in V4–V5 con ST concavo): con ST ascendente dopo l'onda J (concavo in ≥ 2
      // derivazioni, mai orizzontale) il pattern è benigno anche con J ≥ 2 mm o sede inferiore (Tikkanen 2011; ESC 2022 VA)
      const asc = ((d.autoSTShape || {}).concavo || []).length >= 2 && !((d.autoSTShape || {}).convesso || []).length && !p.stOrizzontale;
      if (asc) alto.length = 0;
      F.add(CAT.RIPOL, 'rp', 'Pattern di ripolarizzazione precoce' + (alto.length ? ' con caratteristiche ad alto rischio' : ''), alto.length ? LIV.MOD : LIV.NORM,
        (F.list.some(f => f.tag === 'omi') ? ['Criteri di STEMI/OMI presenti: la ripolarizzazione precoce NON spiega lo STE e non declassa l\'occlusione (vedi scheda Infarto).'] : []).concat(d.autoER ? ['Onda J riconosciuta dalla lettura automatica in ' + d.autoER.join(', ') + '.'] : []).concat(['Elevazione del punto J ≥ 1 mm con notch o slurring terminale del QRS in ≥ 2 derivazioni inferiori e/o laterali contigue (esclude V1–V3).',
          alto.length ? 'Caratteristiche associate a maggior rischio aritmico: ' + alto.join(', ') + '.' : 'ST ascendente: variante comune, generalmente benigna.',
          'Una "ripolarizzazione precoce" in V2–V4 va discriminata dall\'occlusione IVA con la formula a 4 variabili.',
          'Sindrome (ERS) solo con aritmie/arresto: Shanghai score ERS modificato 2026 (J ≥ 0,2 mV in > 2 inferolaterali con ST orizzontale/discendente = 2 punti; ≥ 5 punti probabile/definita, 3–4,5 possibile).']),
        'Macfarlane PW et al. JACC 2015; ESC 2022 VA; consenso J-wave 2026');
    }

    // Brugada
    if (p.brugada1) F.add(CAT.RIPOL, 'brugada1', 'Pattern di Brugada tipo 1 (coved)', LIV.CRIT,
      ['STE a tenda ≥ 2 mm in ≥ 1 derivazione precordiale destra (V1–V2, anche in II–III spazio intercostale) seguito da T negativa.',
        'Spontaneo: diagnostico di sindrome di Brugada (ESC 2022). Escludere fenocopie (febbre, iperK+, farmaci bloccanti Na+).',
        'Shanghai score modificato (consenso J-wave 2026): tipo 1 spontaneo 3,5 punti; indotto da febbre 3; indotto da bloccante Na+ 2; + anamnesi, familiarità, SCN5A. > 3,5 = probabile/definita, 2–3 = possibile, < 2 = non diagnostica.'],
      'ESC 2022 VA; Nademanee, Wilde et al. J Arrhythm 2026;42:e70284', 'Consulenza aritmologica; trattare la febbre; evitare farmaci elencati su brugadadrugs.org.');
    else if (p.brugada2) F.add(CAT.RIPOL, 'brugada2', 'Pattern di Brugada tipo 2 (saddle-back)', LIV.MOD,
      ['STE a sella ≥ 0,5 mm in V1–V2; non diagnostico da solo.'], 'ESC 2022 VA', 'Ripetere ECG con V1–V2 nel II–III spazio; consulenza aritmologica se sincope/familiarità.');

    // Elettroliti e farmaci
    if (p.tPiccate || p.sineWave) {
      const sev = p.sineWave || (m.qrs && m.qrs >= 120) ? LIV.CRIT : LIV.ALTO;
      F.add(CAT.RIPOL, 'iperk', 'Pattern di iperkaliemia', sev,
        ['T appuntite, strette e simmetriche' + (m.qrs && m.qrs >= 120 ? '; QRS allargato' : '') + (p.sineWave ? '; onda sinusoidale (pre-arresto)' : '') + '.', 'Sequenza: T appuntite → P appiattite/PR lungo → QRS largo → onda sinusoidale → FV/asistolia.'],
        'ERC 2025 (circostanze speciali); KDIGO', 'Dosare K+; calcio gluconato/cloruro EV se alterazioni ECG, insulina-glucosio, salbutamolo.');
    }
    if (p.ondeU) F.add(CAT.RIPOL, 'ipok', 'Onde U prominenti (ipokaliemia possibile)', LIV.MOD,
      ['Onde U ≥ 1 mm, T appiattite, STD; QT apparentemente lungo (in realtà QU).'], 'AHA/ACCF/HRS 2009', 'Dosare K+ e Mg2+; nel cardiochirurgico mantenere K+ 4–5 mmol/L.');
    if (p.digitale) F.add(CAT.RIPOL, 'digitale', 'Effetto digitalico ("ST a cucchiaio")', LIV.INFO,
      ['STD a scodella, QT breve, T appiattite. Effetto, non necessariamente tossicità.'], 'AHA/ACCF/HRS 2009', 'Sospettare tossicità se aritmie (TA con blocco, ritmo giunzionale accelerato, TV bidirezionale).');
    if (p.osborn) F.add(CAT.RIPOL, 'osborn', 'Onde J di Osborn (ipotermia)', LIV.ALTO,
      ['Deflessione positiva al punto J, più evidente in V2–V5; ampiezza correlata al grado di ipotermia.'], 'AHA/ACCF/HRS 2009', 'Verificare temperatura centrale; rischio di FV.');
    if (p.epsilon) F.add(CAT.RIPOL, 'epsilon', 'Onda epsilon', LIV.ALTO,
      ['Piccola deflessione post-QRS in V1–V3: depolarizzazione ritardata del VD.', 'Criterio (minore nei criteri di Padova 2020) per cardiomiopatia aritmogena.'],
      'Corrado D et al. Padua criteria 2020', 'RMN cardiaca, Holter, consulenza aritmologica.');
    if (p.s1q3t3 || p.straindx) F.add(CAT.RIPOL, 'ep', 'Pattern di sovraccarico ventricolare destro (considerare embolia polmonare)', LIV.ALTO,
      [p.s1q3t3 ? 'Pattern S1Q3T3.' : '', p.straindx ? 'T negative in V1–V4 associate a T negative in III/aVF.' : '', 'Segni aspecifici; associati tachicardia sinusale e BBDx (nuovo).'].filter(Boolean),
      'ESC 2019 Embolia polmonare', 'Ecocardiogramma, angio-TC; score di probabilità clinica.');
    if (p.alternanza && !F.has('tamponamento')) F.add(CAT.RIPOL, 'alternanza', 'Alternanza elettrica', LIV.ALTO,
      ['Variazione battito-battito dell\'ampiezza del QRS.', 'Con bassi voltaggi e tachicardia → tamponamento.'], 'ESC 2025 Pericarditi', 'Ecocardiogramma urgente.');
  }

  /* =====================================================================
     7b. ALTERAZIONI ASPECIFICHE DELLA RIPOLARIZZAZIONE (ST-T) – 1.7.5
     ---------------------------------------------------------------------
     Richiesta di Cimox (Daily ECG 27, ELI 280 «ritmo sinusale, anomalie di ST e dell'onda T aspecifiche, ECG ai limiti
     della norma»): criteri delle alterazioni aspecifiche di ST-T con calcolo automatico, derivazioni coinvolte e cause.
     Criteri (per derivazione, valori in mm a 10 mm/mV, rispetto alla linea PR/TP):
      • T PIATTA: −1 < T < +1 mm in I, II, aVL (con R > 3 mm), V4–V6 (Rautaharju AHA/ACCF/HRS 2009 parte IV: «flat»
        tra +0,1 e −0,1 mV; T normalmente positiva in I, II, V3–V6);
      • T BASSA: T positiva < 10% della R della stessa derivazione (AHA 2009 parte IV), valutata con R ≥ 10 mm
        (Minnesota 5-4: T/R < 1/20 con R ≥ 10 mm);
      • T NEGATIVA LIEVE/ISOLATA: T tra −1 e −5 mm in I, II, V3–V6, aVL (R ≥ 5 mm), aVF (QRS prevalentemente positivo)
        senza i criteri di «inversione dell'onda T» (≥ 2 derivazioni contigue) (Minnesota 5-2);
      • ST SOTTOSLIVELLATO MINORE: J e J+60 ≤ −0,5 mm orizzontale/discendente in I, II, aVL, aVF, V2–V6 senza i criteri
        di STD ischemico (Minnesota 4-2/4-3), oppure J ≤ −1 mm con ST ascendente (Minnesota 4-4).
     Si dichiarano «alterazioni aspecifiche» con ≥ 2 derivazioni con T anomala, oppure ST minore + T anomala, oppure ST
     minore in ≥ 2 derivazioni – SOLO se non c'è una causa specifica o secondaria che le spiega (BBS, BBDx, QRS largo,
     ritmo stimolato, WPW, IVS/strain, STEMI/OMI/NSTEMI, inversione T, pericardite, pattern elettrolitici/digitale, de
     Winter, Wellens, Brugada, ipotermia, EP). Con le derivazioni a QRS non catturato dalla foto (ctx.qrsSosp) la T/R non
     viene calcolata. Asse della T stimato da T in I e aVF e angolo QRS-T frontale (normale ≤ 45°, > 90° anormale).
     ===================================================================== */
  function stTAspecifiche(d, m, F, ctx) {
    const SPEC = ['stemi', 'stemi-gap', 'stemi-nv', 'stdmax-v14', 'stdmax-v14-1', 'stdmax-v14-sec', 'std', 't-inv', 't-neg-ant', 't-neg-inf', 'iperk', 'ipok', 'digitale',
      'osborn', 'ep', 'brugada1', 'brugada2', 'ripol-sec-bbs', 'ripol-sec-bbd', 'pericardite', 'tamponamento', 'wpw-st', 'ivs', 'ivs-bbs'];
    if (ctx.lbbb || ctx.rbbb || ctx.paced || ctx.wpw || ctx.wide || (m.qrs && m.qrs >= 120)) return;
    if (ctx.strain || ctx.strainNoVolt || ctx.steVariante) return;
    if (['fa', 'flutter'].indexOf(ctx.ritmo) >= 0) return;
    if (F.list.some(f => f.tag === 'omi' || f.tag === 'nstemi' || f.tag === 'omiSosp')) return;
    if (SPEC.some(id => F.has(id))) return;
    const p = d.pattern || {};
    if (p.deWinter || p.wellensA || p.wellensB || p.tIperacute) return;
    const sosp = ctx.qrsSosp || [];
    const flat = [], low = [], neg = [], stm = [], det = [], auxF = [], auxL = [];
    ['I', 'II', 'aVL', 'aVF', 'V2', 'V3', 'V4', 'V5', 'V6'].forEach(l => {
      const t = amp(d, l, 't'), r = amp(d, l, 'r') || 0, s = amp(d, l, 's') || 0;
      // 1.8.0 (caso 26, ECG normale: T di I 0,8 mm e di aVL 0,4 mm con R di aVL 3,1 mm): margine di lettura della foto 0,25 mm sulla
      // T piatta e 0,5 mm sulla R di aVL
      // 1.8.2 (Daily ECG 28, ELI 280 «ritmo sinusale, QT allungato», nessuna anomalia di ST-T stampata: «T piatte in aVL, V6» con
      // T lette 0,6 e 0,7 mm, reali ≈ 0,5 e 1,0 mm – osservazione di Cimox: «in aVL la T può essere positiva o piatta»):
      //  • margine della foto portato a 0,5 mm, cioè l'errore di lettura dichiarato nel referto: dalla foto la T è «piatta» solo
      //    se |T| < 0,5 mm (sicuramente < 1 mm); tra 0,5 e 1 mm non viene contata; T bassa dalla foto solo se T + 0,5 < 10% R;
      //  • aVL è una derivazione a T variabile (AHA 2009: «upright or inverted in aVL, III, V1»): T piatta o bassa in aVL
      //    valutata solo con R ≥ 5 mm (Minnesota 5-3/5-4; ≥ 5,5 mm dalla foto) e SOLO A SUPPORTO – non conta tra le 2
      //    derivazioni richieste, viene citata solo se il criterio è già soddisfatto da I, II, V4–V6
      const fT = d.fotoDaVerificare && !(d.manual || {})['leads.' + l + '.t'], tFl = fT ? 0.5 : 1, rVL = fT ? 5.5 : 5, tM = fT ? 0.5 : 0;
      if (t !== null) {
        const flatOk = ['I', 'II', 'V4', 'V5', 'V6'].indexOf(l) >= 0 || (l === 'aVL' && r >= rVL);
        const negOk = ['I', 'II', 'V3', 'V4', 'V5', 'V6'].indexOf(l) >= 0 || (l === 'aVL' && r >= 5) || (l === 'aVF' && r >= 3 && r > s);
        if (t <= -1 && t > -5 && negOk) { neg.push(l); det.push(l + ': T ' + f1(t) + ' mm (negativa, Minnesota 5-2)'); }
        else if (t > -1 && t < tFl && flatOk) { (l === 'aVL' ? auxF : flat).push(l); det.push(l + ': T ' + f1(t) + ' mm (piatta: tra −1 e +1 mm' + (fT ? '; dalla foto < 0,5 mm' : '') + ')' + (l === 'aVL' ? ' – solo a supporto (T variabile in aVL)' : '')); }
        else if (t >= 1 && r >= 10 && t + tM < 0.1 * r && sosp.indexOf(l) < 0 && flatOk) {
          (l === 'aVL' ? auxL : low).push(l); det.push(l + ': T ' + f1(t) + ' mm con R ' + f1(r) + ' mm (T/R ' + Math.round(100 * t / r) + '% < 10%: bassa' + (t < r / 20 ? '; < 1/20 = Minnesota 5-4' : '') + ')' + (l === 'aVL' ? ' – solo a supporto' : ''));
        }
      }
      if (l === 'V2' || ['I', 'II', 'aVL', 'aVF', 'V3', 'V4', 'V5', 'V6'].indexOf(l) >= 0) {
        const j = st(d, l), j60 = n(L(d, l).st60);
        if (j !== null && j60 !== null) {
          if (j <= -0.5 && j60 <= -0.5 && j60 <= j + 0.3) { stm.push(l); det.push(l + ': ST J ' + f1(j) + ' / J+60 ' + f1(j60) + ' mm, orizzontale o discendente (' + (Math.min(j, j60) > -1 ? 'Minnesota 4-2/4-3' : 'isolato ≥ 1 mm') + ')'); }
          else if (j <= -1 && j60 > j + 0.5) { stm.push(l); det.push(l + ': J ' + f1(j) + ' mm con ST ascendente (J+60 ' + f1(j60) + ' mm, Minnesota 4-4)'); }
        }
      }
    });
    const tAb = flat.concat(low, neg);
    if (!(tAb.length >= 2 || (stm.length >= 1 && tAb.length >= 1) || stm.length >= 2)) return;
    flat.push.apply(flat, auxF); low.push.apply(low, auxL); // aVL citata solo a supporto (1.8.2)
    ctx.stTAspec = { flat, low, neg, st: stm };
    const parts = [];
    if (flat.length) parts.push('T piatte in ' + flat.join(', '));
    if (low.length) parts.push('T basse rispetto alla R in ' + low.join(', '));
    if (neg.length) parts.push('T negative isolate in ' + neg.join(', '));
    if (stm.length) parts.push('ST lievemente sottoslivellato in ' + stm.join(', '));
    // asse della T e angolo QRS-T frontale (1.7.6: calcolati in misure() sulle 6 periferiche o inseriti)
    let axTxt = '';
    if (m.asseT !== undefined) {
      ctx.stTAspec.tAsse = m.asseT; ctx.stTAspec.qrsT = m.angoloQRST;
      axTxt = 'Asse della T ' + Math.round(m.asseT) + '°' + (m.asseTFonte === 'inserito' ? '' : ' (calcolato)') + (m.angoloQRST !== undefined ? ', asse del QRS ' + Math.round(m.asse) + '°: angolo QRS-T frontale ' + m.angoloQRST + '° (' + (m.angoloQRST <= 45 ? 'normale ≤ 45°' : m.angoloQRST <= 90 ? 'ai limiti, 45–90°' : 'ampio > 90°') + ')' : '') +
        (m.asseT >= 65 && m.asseT <= 115 ? '. Un vettore della T diretto verso +90° è quasi perpendicolare a I e aVL: lì la T risulta piatta.' : '.');
    } else if (/indeterminato/.test(m.asseTFonte || '')) axTxt = 'Asse della T indeterminato: T piccole in tutte le periferiche.';
    const foto = !!d.fotoDaVerificare;
    F.add(CAT.RIPOL, 'st-t-aspec', 'Alterazioni aspecifiche della ripolarizzazione (ST-T)', LIV.INFO,
      [parts.join('; ') + '.'].concat(det.map(x => '• ' + x), axTxt ? [axTxt] : [], [
        'Significato: alterazioni «primarie» lievi della ripolarizzazione, senza le caratteristiche di un quadro specifico (ischemia acuta, pericardite, ipertrofia, disturbo di conduzione). Da sole non sono diagnostiche e non sono un criterio di infarto/OMI.',
        'Cause possibili: frequenza cardiaca elevata, iperventilazione, postura, pasto/glicemia, catecolamine e ansia; elettroliti (K+, Mg2+, Ca2+); farmaci (digitale, antiaritmici, antipsicotici, antidepressivi triciclici); ischemia cronica, cardiomiopatie, miocardite, pericardite, patologia del SNC; nel cardiochirurgico anche esiti post-operatori e ipokaliemia.',
        'Nei grandi studi di popolazione le alterazioni minori di ST-T isolate si associano a un rischio cardiovascolare a lungo termine lievemente aumentato (Daviglus, JAMA 1999): confrontare con gli ECG precedenti.'
      ], foto ? ['Ampiezze lette dalla foto (errore ≈ ± 0,5 mm): verifica le T più basse con lo strumento «Onda T».'] : []),
      'Rautaharju PM et al. AHA/ACCF/HRS 2009 parte IV (Circulation 2009;119:e241); Prineas RJ et al. Minnesota Code Manual 2010 (codici 4 e 5); Hanna EB, Glancy DL. Cleve Clin J Med 2011;78:404; Daviglus ML et al. JAMA 1999;281:530',
      'Confronta con ECG precedenti; elettroliti (K+, Mg2+) e farmaci; con sintomi troponina ed ECG seriati.');
    const f = F.list.find(x => x.id === 'st-t-aspec'); if (f) f.breve = parts.join('; ');
  }

  /* =====================================================================
     7d. MODULO «ONDA T» – 1.8.3 (richiesta di Cimox del 22/12, Daily ECG 29): CLASSIFICAZIONE AUTOMATICA dell'onda T con
     spiegazione, tabella per derivazione, segni da confrontare, diagnosi differenziale e azioni.
     Classi, in ordine di priorità: T iperacute → T patologiche gravi (Wellens, iperkaliemia, Brugada tipo 1, T negative giganti)
     → alterazioni secondarie (QRS ≥ 120 ms, blocchi di branca, stimolazione, WPW, strain da IVS) → T patologiche (inversione T,
     T negative anteriori, onde U/ipokaliemia, digitale, sovraccarico destro, Brugada tipo 2, Osborn) → alterazioni aspecifiche
     (st-t-aspec) → variante normale (ripolarizzazione precoce, T ampie ma asimmetriche e proporzionate al QRS, pattern giovanile)
     → T normale. Non valutabile se le derivazioni lette sono < 8 o la lettura è insufficiente.
     Riferimenti: Rautaharju PM et al. AHA/ACCF/HRS 2009 parte IV (T positive in I, II, V3–V6, negativa in aVR, variabile in aVL,
     III, V1; T piatta ± 1 mm; bassa < 10% della R; ampiezza normale massima in V2: 1,0–1,4 mV nell'uomo, fino a 1,6 mV tra 18 e
     29 anni, 0,7–1,0 mV nella donna); IV UDMI 2018 (T iperacute = T prominenti e simmetriche in ≥ 2 contigue, segno precoce che
     precede lo STE; T negative ischemiche ≥ 1 mm in ≥ 2 contigue con R prominente o R/S > 1); Meyers/Smith JACC 2025 e JACC Adv
     2025 (definizione oggettiva delle T iperacute: area/QRS + simmetria); Koechlin L et al. Ann Emerg Med 2023 (la sola ampiezza
     > 95° percentile non è utile); de Zwaan 1982 (Wellens); de Winter 2008; criteri internazionali dell'ECG dell'atleta (Sharma,
     Drezner 2017; IC25 2025); Marriott / Mansouri 2021 (perdita del bilanciamento precordiale TV1 > TV6); Montague 2008 (iperK).
     ===================================================================== */
  function ondaT(d, m, F, ctx) {
    const paz = d.paziente || {}, sesso = paz.sesso, eta = n(paz.eta);
    const foto = !!d.fotoDaVerificare, man = d.manual || {};
    const VAR = ['III', 'aVL', 'V1'];
    const limV = sesso === 'F' ? 10 : (eta !== null && eta < 30 ? 16 : 14); // V2–V4 (mm), AHA 2009
    const limTxt = sesso === 'F' ? '10 mm (donna)' : sesso === 'M' ? (eta !== null && eta < 30 ? '16 mm (uomo < 30 anni)' : '14 mm (uomo)') : '14 mm nell\'uomo, 10 mm nella donna (sesso non indicato)';
    const sec = !!(ctx.lbbb || ctx.rbbb || ctx.paced || ctx.wpw || (m.qrs !== null && m.qrs >= 120));
    const strain = !!(ctx.strain || ctx.strainNoVolt);
    const iperL = ctx.tIperAuto || [];
    // 1.8.4 (Daily ECG 30): derivazioni del territorio con onde Q patologiche (ctx.qPat): una T negativa lì fa parte del quadro
    // dell'infarto (necrosi), anche in III/aVF dove la T sarebbe «variabile»
    const qTL = [];
    (ctx.qPat || []).forEach(tq => { (/inferiore/.test(tq.nome) ? ['II', 'III', 'aVF'] : /laterale alta/.test(tq.nome) ? ['I', 'aVL'] : tq.q).forEach(l => { if (qTL.indexOf(l) < 0) qTL.push(l); }); });
    // 1.9.2 (Daily ECG 32): con T negative inferiori ('t-neg-inf') III e aVF non sono più «variabili»: fanno parte del quadro
    const infL = F.has('t-neg-inf') ? ['II', 'III', 'aVF'] : [];
    const per = [];
    const tvAt = l => amp(d, l, 't');
    LEADS.forEach(l => {
      const x = tMorf(d, l);
      if (!x) { per.push({ l, stato: 'non letta', cls: 'nd' }); return; }
      const tFl = foto && !man['leads.' + l + '.t'] ? 0.5 : 1;
      const t = x.t, r = Math.abs(x.r || 0), s = Math.abs(x.s || 0);
      let morf = t >= tFl ? 'positiva' : t <= -tFl ? 'negativa' : 'piatta';
      if (x.bif && Math.abs(t) >= 1) morf = x.bif === '+-' ? 'bifasica +/−' : 'bifasica −/+';
      const simm = x.sym === null ? null : x.sym <= 0.67 ? 'simmetrica' : 'asimmetrica';
      let stato = 'normale', cls = 'ok', nota = '';
      const qrsNeg = s > r;
      if (sec && l !== 'aVR') {
        const disc = (t >= tFl && qrsNeg) || (t <= -tFl && !qrsNeg);
        stato = morf === 'piatta' ? 'piatta (QRS largo)' : disc ? 'discordante al QRS (secondaria, attesa)' : 'concordante al QRS'; cls = disc || morf === 'piatta' ? 'sec' : 'warn';
      } else if (l === 'aVR') {
        if (t <= -tFl) stato = 'negativa (normale)'; else if (t >= 1) { stato = 'positiva (attesa negativa)'; cls = 'warn'; } else stato = 'piatta (ammessa)';
      } else if (iperL.indexOf(l) >= 0) { stato = 'voluminosa e simmetrica (iperacuta?)'; cls = 'crit'; }
      else if (t <= -10) { stato = 'negativa gigante (≥ 10 mm)'; cls = 'crit'; }
      else if (t <= -5) { stato = 'negativa profonda (≥ 5 mm)'; cls = 'bad'; }
      else if (qTL.indexOf(l) >= 0 && t <= -tFl) { stato = 'negativa nel territorio delle onde Q'; cls = 'bad'; }
      else if (infL.indexOf(l) >= 0 && t <= -tFl) { stato = 'negativa (territorio inferiore con T negativa in II)'; cls = 'bad'; }
      else if (VAR.indexOf(l) >= 0) { stato = t <= -tFl ? 'negativa (ammessa: T variabile)' : t < tFl ? 'piatta (ammessa: T variabile)' : 'positiva (T variabile)'; cls = 'var'; }
      else if (l === 'aVF' && qrsNeg && t < tFl) { stato = (t <= -tFl ? 'negativa' : 'piatta') + ' con QRS negativo (ammessa)'; cls = 'var'; }
      else if (l === 'V2' && t <= -tFl) { const v3 = tvAt('V3'); const ext = v3 !== null && v3 <= -1; stato = ext ? 'negativa' : 'negativa isolata in V2 (ammessa)'; cls = ext ? 'bad' : 'var'; }
      else if (t <= -tFl) { stato = t <= -1 ? 'negativa' : 'lievemente negativa'; cls = 'bad'; }
      else if (t < tFl) { stato = 'piatta'; cls = 'warn'; }
      else if (r >= 10 && t + (tFl < 1 ? 0.5 : 0) < 0.1 * r) { stato = 'bassa (< 10% della R)'; cls = 'warn'; }
      else if (['V2', 'V3', 'V4'].indexOf(l) >= 0 && t > limV) { stato = 'alta (oltre ' + limV + ' mm)'; cls = 'warn'; }
      else if (!/^V/.test(l) && t > 6) { stato = 'alta (> 6 mm)'; cls = 'warn'; }
      if (x.iper && iperL.indexOf(l) < 0 && !sec) nota = 'voluminosa e simmetrica (solo in questa derivazione)';
      per.push({ l, t, qrs: x.qrs, rat: x.rat, mag: x.mag, sym: x.sym, w50: x.w50, morf, simm, stato, cls, nota });
    });
    const lette = per.filter(p => p.cls !== 'nd').length;
    const P = l => per.find(p => p.l === l) || {};
    const iperF = F.list.filter(f => ['iperacute', 'dewinter', 'tiper-auto', 'tiper-morf'].indexOf(f.id) >= 0);
    const patF = F.list.filter(f => ['wellens', 'iperk', 'brugada1', 't-inv', 't-neg-ant', 't-neg-inf', 'ipok', 'digitale', 'ep', 'brugada2', 'osborn'].indexOf(f.id) >= 0);
    const grave = patF.filter(f => ['wellens', 'iperk', 'brugada1'].indexOf(f.id) >= 0);
    const giant = sec ? [] : per.filter(p => p.cls === 'crit' && /gigante/.test(p.stato)).map(p => p.l);
    const rpN = F.list.some(f => f.id === 'rp' && f.livello === LIV.NORM);
    const alteAs = per.filter(p => ['V2', 'V3', 'V4'].indexOf(p.l) >= 0 && p.t >= 0.7 * limV && p.simm !== 'simmetrica' && (p.rat === null || p.rat < 0.75) && p.cls !== 'crit');
    const negAnt = ['V1', 'V2', 'V3', 'V4'].filter(l => P(l).t !== undefined && P(l).t <= -1);
    const giov = eta !== null && eta < 16 && negAnt.length && negAnt.every(l => ['V1', 'V2', 'V3'].indexOf(l) >= 0);
    const postQ = per.filter(p => /territorio delle onde Q/.test(p.stato)).map(p => p.l);
    const insuff = lette < 8 || (d.autoConf && d.autoConf.livello === 'insufficiente');
    let classe;
    if (insuff) classe = 'nv';
    else if (iperF.length) classe = 'iperacute';
    else if (grave.length || giant.length) classe = 'patologiche';
    else if (sec || strain) classe = 'secondarie';
    else if (patF.length || postQ.length >= 2) classe = 'patologiche';
    else if (F.has('st-t-aspec')) classe = 'aspecifiche';
    else if (rpN || alteAs.length || giov) classe = 'variante';
    else classe = 'normale';
    const ETI = { normale: 'T normale', variante: 'Variante normale', aspecifiche: 'Alterazioni aspecifiche della T', patologiche: 'T patologiche', iperacute: 'T iperacute (possibile OMI)', secondarie: 'Alterazioni secondarie della T', nv: 'Onda T non valutabile' };
    const spieg = [], dd = [], azioni = [], segni = [];
    const fonti = ['Rautaharju PM et al. AHA/ACCF/HRS 2009 parte IV (Circulation 2009;119:e241)'];
    const lst = a => a.join(', ');
    const tAx = m.asseT != null ? 'asse T ' + Math.round(m.asseT) + '°' + (m.angoloQRST != null ? ', angolo QRS-T ' + Math.round(m.angoloQRST) + '°' : '') : null;
    let titolo = '', livCol = 'normale';
    if (classe === 'nv') {
      titolo = 'Derivazioni con T lette: ' + lette + '/12';
      spieg.push('Servono almeno 8 derivazioni lette per classificare l\'onda T. Completa le T mancanti nella scheda Derivazioni (ampiezza in mm, con segno) o rifai la foto.');
      livCol = 'info';
    } else if (classe === 'iperacute') {
      const ll = iperL.length ? iperL : [];
      titolo = 'T voluminose rispetto al QRS' + (ll.length ? ' in ' + lst(ll) : '') + ': OMI da escludere';
      spieg.push('IV Definizione universale (2018): T prominenti e simmetriche in ≥ 2 derivazioni contigue sono un segno PRECOCE di occlusione, che può precedere il sopraslivellamento ST; l\'ACC (2022) le considera uno STEMI-equivalente.');
      spieg.push('Definizione oggettiva (Meyers, Smith et al. 2025): T voluminosa = area della T grande rispetto all\'ampiezza del QRS; simmetrica = picco ≤ 67% dell\'intervallo J–fine T; ≥ 2 derivazioni contigue; specificità 98,4%, sensibilità 20,7% senza criteri di STEMI.');
      iperF.forEach(f => spieg.push(cleanTit(f.titolo) + '.'));
      dd.push('Iperkaliemia: T strette, appuntite «a tenda», simmetriche, QT breve, P piatte; dosare il potassio.', 'Variante normale/ripolarizzazione precoce: T asimmetriche (salita lenta), QRS ampi, stabili nel tempo.', 'Bassi voltaggi del QRS: rapporto T/QRS falsamente alto.', 'de Winter: ST sottoslivellato ascendente al punto J che si continua in T alte e simmetriche (IVA prossimale).');
      azioni.push('ECG seriati ogni 15–30 minuti e confronto con ECG precedenti; troponina hs; valutazione medica IMMEDIATA se sintomi.');
      fonti.push('Thygesen K et al. IV UDMI 2018 (Eur Heart J 2019;40:237)', 'Meyers HP, Smith SW et al. JACC Adv 2025;4:102120 e JACC 2025 (ACC.25)', 'Koechlin L et al. Ann Emerg Med 2023;82:194', 'Kontos MC et al. ACC 2022 ECDP (JACC 2022;80:1925)');
      livCol = 'critico';
    } else if (classe === 'patologiche') {
      const tit = grave.concat(patF.filter(f => grave.indexOf(f) < 0)).map(f => cleanTit(f.titolo));
      if (postQ.length >= 2) tit.unshift('T negative nel territorio delle onde Q (' + lst(postQ) + ')');
      if (giant.length) tit.unshift('T negative giganti (≥ 10 mm) in ' + lst(giant));
      titolo = tit.slice(0, 2).join(' · ');
      const negL = per.filter(p => p.cls === 'bad' || (p.cls === 'crit' && !/iperacuta/.test(p.stato))).map(p => p.l + ' ' + f1(p.t) + ' mm' + (p.simm ? ' (' + p.simm + ')' : ''));
      if (negL.length) spieg.push('T alterate nelle derivazioni in cui dovrebbero essere positive: ' + lst(negL) + '.');
      patF.forEach(f => spieg.push(cleanTit(f.titolo) + (f.dettagli && f.dettagli[0] ? ': ' + f.dettagli[0] : '')));
      if (postQ.length >= 2) {
        spieg.push('T negative nelle derivazioni con onde Q patologiche (' + lst(postQ) + '): fanno parte del quadro dell\'infarto (necrosi). Anche in III e aVF, dove da sole sarebbero «variabili», qui non vanno considerate normali (IV UDMI 2018).');
        dd.push('IM pregresso con T negative persistenti (cicatrice; con STE persistente considerare aneurisma ventricolare).', 'IM recente o in evoluzione se Q e T negative sono NUOVE rispetto agli ECG precedenti, con sintomi o troponina elevata.', 'Ischemia residua nel territorio della necrosi.');
        fonti.push('Thygesen K et al. IV UDMI 2018 (Eur Heart J 2019;40:237)');
      }
      if (giant.length) { spieg.push('T negative giganti (≥ 10 mm): cardiomiopatia ipertrofica apicale (V4–V6), evento cerebrale acuto (T larghe, QT lungo), Takotsubo, Wellens tipo B, sindrome di riperfusione.'); fonti.push('Ommen SR et al. 2024 AHA/ACC Guideline HCM (Circulation 2024;149:e1239)'); }
      if (F.has('t-inv') || F.has('t-neg-ant') || F.has('wellens')) {
        spieg.push('IV UDMI 2018: T negative ≥ 1 mm in ≥ 2 derivazioni contigue con R prominente o R/S > 1 = alterazione compatibile con ischemia; simmetriche e profonde in un territorio coronarico depongono per ischemia/riperfusione, asimmetriche con ST sottoslivellato discendente per strain.');
        dd.push('Ischemia o riperfusione (Wellens A: bifasiche +/− in V2–V3; B: negative profonde simmetriche V2–V3).', 'Strain da IVS (asimmetriche, laterali, con QRS ampi).', 'Cardiomiopatie (ipertrofica, aritmogena: T negative V1–V3 dopo i 14 anni senza BBDx), miocardite, pericardite in fase tardiva.', 'Embolia polmonare / sovraccarico destro (V1–V4 e III, tachicardia).', 'Memoria cardiaca (dopo pacing, BBS intermittente, ablazione di WPW), evento cerebrale, Takotsubo, farmaci, elettroliti.');
        fonti.push('Thygesen K et al. IV UDMI 2018', 'de Zwaan C et al. Am Heart J 1982;103:730', 'Sharma S, Drezner JA et al. criteri internazionali dell\'atleta 2017; IC25 2025', 'Marcus FI et al. Circulation 2010;121:1533; Corrado D et al. Int J Cardiol 2020;319:106');
      }
      if (F.has('t-neg-inf')) {
        spieg.push('T negative inferiori: in II la T deve essere positiva; con II negativa, anche le T negative di III e aVF (da sole «variabili») fanno parte del quadro. Un asse della T < −15° (Kors 1998) conferma che il vettore della T è diretto verso l\'alto.');
        dd.push('Ischemia/riperfusione inferiore (CDx/Cx) se nuove o dinamiche.', 'IM inferiore pregresso senza onde Q; pericardite o miocardite in fase di T negative; post-cardiochirurgia (frequenti, spesso aspecifiche).', 'Memoria cardiaca (dopo stimolazione ventricolare o tachicardie), cardiomiopatie, farmaci/elettroliti (con QT lungo).');
        fonti.push('Rautaharju PM et al. AHA/ACCF/HRS 2009 parte IV', 'Kors JA et al. Lancet 1998;352:601');
      }
      if (F.has('iperk')) { dd.push('Iperkaliemia: sequenza T appuntite → PR lungo e P piatte → QRS largo → onda sinusoidale; l\'ECG può essere normale anche con potassio alto.'); fonti.push('Montague BT et al. Clin J Am Soc Nephrol 2008;3:324'); }
      if (F.has('ipok')) dd.push('Ipokaliemia/ipomagnesiemia: T appiattite con onde U e QT(U) apparentemente lungo.');
      azioni.push('Confronta con un ECG precedente: T negative NUOVE con dolore recente → troponina hs ed ECG seriati; Wellens → coronarografia precoce, evitare il test da sforzo.', 'Ecocardiogramma se la causa non è chiara; elettroliti (K, Mg) se iperK/ipoK sospette.');
      livCol = grave.length || giant.length ? 'critico' : 'alto';
    } else if (classe === 'secondarie') {
      const cause = [ctx.lbbb ? 'blocco di branca sinistra' : null, ctx.rbbb ? 'blocco di branca destra' : null, ctx.paced ? 'ritmo stimolato' : null, ctx.wpw ? 'pre-eccitazione' : null, (!ctx.lbbb && !ctx.rbbb && !ctx.paced && !ctx.wpw && m.qrs !== null && m.qrs >= 120) ? 'QRS largo (' + Math.round(m.qrs) + ' ms)' : null, strain ? 'IVS con strain' : null].filter(Boolean);
      titolo = 'T secondarie a ' + lst(cause) + ': attese';
      spieg.push('Con ' + lst(cause) + ' la ripolarizzazione segue la depolarizzazione anomala: T (e ST) DISCORDANTI al QRS sono attese e non indicano da sole ischemia (AHA/ACCF/HRS 2009 parte IV).');
      const conc = per.filter(p => p.cls === 'warn' && /concordante/.test(p.stato)).map(p => p.l);
      if (conc.length && (ctx.lbbb || ctx.paced)) spieg.push('T concordanti al QRS in ' + lst(conc) + ': con BBS o ritmo stimolato una T concordante può essere PRIMARIA – valuta lo ST con Smith-Sgarbossa/Barcellona.');
      if (strain) spieg.push('Strain da IVS: ST sottoslivellato discendente e T negative asimmetriche nelle derivazioni con R alte (V5–V6, I, aVL).');
      dd.push('Alterazioni primarie sovrapposte (ischemia): con BBS/stimolazione criteri di Smith-Sgarbossa e Barcellona; con BBDx le T negative oltre V1–V3 o lo STD in V1–V3 ≥ 1 mm non sono secondarie.');
      azioni.push('Confronto con ECG precedenti (memoria cardiaca dopo pacing o BBS intermittente).');
      livCol = 'info';
    } else if (classe === 'aspecifiche') {
      const fa = F.list.find(f => f.id === 'st-t-aspec');
      titolo = 'Alterazioni aspecifiche della ripolarizzazione' + (fa && fa.breve ? ' (' + fa.breve + ')' : '');
      spieg.push('T piatte (tra −1 e +1 mm) o basse (< 10% della R) in derivazioni in cui la T dovrebbe essere positiva (I, II, V3–V6), senza una causa specifica o secondaria: reperto ASPECIFICO (AHA/ACCF/HRS 2009 parte IV; Minnesota Code 4-x e 5-x). aVL, III e V1 sono a T variabile e non bastano da sole.');
      if (fa && fa.dettagli) fa.dettagli.slice(0, 2).forEach(x => spieg.push(x));
      dd.push('Cause frequenti: ipertensione/IVS iniziale, cardiopatia ischemica cronica, farmaci (antiaritmici, psicofarmaci, digitale), elettroliti (K, Mg), iperventilazione, postura, pasto, obesità, variazioni del posizionamento degli elettrodi.');
      azioni.push('Correlare con la clinica e con ECG precedenti; elettroliti se in TI; ecocardiogramma se persistono senza causa.');
      livCol = 'moderato';
    } else if (classe === 'variante') {
      titolo = 'T nei limiti della variante normale';
      if (alteAs.length) spieg.push('T ampie (' + lst(alteAs.map(p => p.l + ' ' + f1(p.t) + ' mm')) + ') ma ASIMMETRICHE (salita lenta, discesa rapida: picco al ' + lst(alteAs.map(p => p.sym != null ? Math.round(p.sym * 100) + '%' : '—')) + ' dell\'intervallo J–fine T), a base larga e proporzionate al QRS (T/QRS < 0,75): variante normale (vagotonia, bradicardia, soggetti giovani e atleti).');
      if (rpN) spieg.push('Pattern di ripolarizzazione precoce senza caratteristiche di rischio (Macfarlane 2015): T alte e asimmetriche con ST concavo sono parte del pattern.');
      if (giov) spieg.push('T negative in ' + lst(negAnt) + ' sotto i 16 anni: pattern giovanile (normale).');
      spieg.push('Limite superiore normale della T in V2: ' + limTxt + ' (AHA/ACCF/HRS 2009).');
      dd.push('T iperacute: simmetriche e voluminose rispetto al QRS, reciprocità, evoluzione; iperkaliemia: strette e appuntite, QT breve.');
      fonti.push('Macfarlane PW et al. JACC 2015;66:470', 'Meyers HP, Smith SW et al. JACC Adv 2025;4:102120');
      livCol = 'normale';
    } else {
      titolo = 'Onda T nella norma';
      spieg.push('T positiva nelle derivazioni in cui deve esserlo (I, II, V3–V6), negativa in aVR; aVL, III e V1 sono a T variabile (AHA/ACCF/HRS 2009).');
      spieg.push('Ampiezza nei limiti (V2–V4 ≤ ' + limTxt + '), T ≥ 10% della R, forma asimmetrica (salita lenta e discesa rapida)' + (tAx ? '; ' + tAx : '') + '.');
      livCol = 'normale';
    }
    // segni da confrontare / valutare (in tutte le classi)
    const tv1 = tvAt('V1'), tv6 = tvAt('V6');
    if (!sec && !ctx.lvh && tv1 !== null && tv6 !== null && tv1 >= 1.5 && tv1 > tv6) {
      segni.push('T in V1 positiva e più ampia della T in V6 (' + f1(tv1) + ' vs ' + f1(tv6) + ' mm): «perdita del bilanciamento precordiale della T» (Marriott). Specifica ma poco sensibile per coronaropatia (Sp 84–96%, Se 16–73%), significativa soprattutto se NUOVA rispetto agli ECG precedenti; altre cause: IVS, BBS, elettrodi precordiali mal posizionati.');
      fonti.push('Mansouri MH et al. ARYA Atheroscler 2021 (TV1 > TV6); Barthwal SP 1993; Nalbantgil 2007');
    }
    if (!sesso && !sec) { const fem = per.filter(p => ['V2', 'V3', 'V4'].indexOf(p.l) >= 0 && p.t > 10 && p.t <= 14).map(p => p.l); if (fem.length) segni.push('T di ' + lst(fem) + ' tra 10 e 14 mm: nella norma per un uomo, sopra il limite per una donna (0,7–1,0 mV) – indica il sesso del paziente.'); }
    if (!sec && P('aVR').cls === 'warn') segni.push('T positiva in aVR (' + f1(P('aVR').t) + ' mm): insolita; si osserva in Takotsubo (T negative diffuse con T positiva in aVR), inversione dei cavi, destrocardia.');
    const sing = per.filter(p => p.nota).map(p => p.l);
    if (sing.length && classe !== 'iperacute') segni.push('T voluminosa e simmetrica solo in ' + lst(sing) + ' (non in 2 derivazioni contigue): non soddisfa la definizione di T iperacute; ECG seriati se ci sono sintomi.');
    if (classe !== 'nv' && (F.has('qt-lungo') || F.has('qt-lim'))) segni.push('QT prolungato o ai limiti: la fine della T è più tardiva (vedi «Ripolarizzazione e QT»).');
    if (m.asseT != null && (m.asseT < 15 || m.asseT > 75 || (m.angoloQRST != null && m.angoloQRST > 45)) && classe !== 'secondarie') segni.push('Asse della T ' + Math.round(m.asseT) + '°' + (m.angoloQRST != null ? ', angolo QRS-T ' + Math.round(m.angoloQRST) + '°' : '') + ' (normale +15°/+75° e ≤ 45°).');
    if (ctx.postCCH) segni.push('Post-cardiochirurgia: T negative diffuse sono frequenti nei primi giorni (pericardite/sindrome post-pericardiotomica, edema, ipotermia); T iperacute o STE in un territorio di bypass = possibile occlusione del graft. Confronta con l\'ECG preoperatorio.');
    const omiAlt = F.list.filter(f => (f.tag === 'omi' || f.tag === 'omiSosp' || f.tag === 'nstemi') && ['tiper-auto', 'tiper-morf', 'iperacute'].indexOf(f.id) < 0);
    if (omiAlt.length && classe !== 'iperacute') segni.unshift('Scheda Infarto: ' + cleanTit(omiAlt[0].titolo) + '. La classe dell\'onda T riguarda solo la T e NON esclude un\'occlusione.');
    if (foto && classe !== 'nv') segni.push('Ampiezze e forma della T lette dalla foto (errore ≈ ± 0,5 mm; la fine della T si stima con la tangente): conferma i valori dubbi nella scheda Derivazioni.');
    const res = { classe, etichetta: ETI[classe], titolo, livCol, spiegazione: spieg, segni, dd, azioni, per, lette, fonti: Array.from(new Set(fonti)),
      soglie: { limV, limTxt, tmorf: TMORF } };
    F.add(CAT.RIPOL, 'onda-t', 'Onda T: ' + ETI[classe].toLowerCase() + (titolo && classe !== 'normale' ? ' – ' + titolo : ''), ['normale', 'variante'].indexOf(classe) >= 0 ? LIV.NORM : LIV.INFO,
      spieg.concat(segni), res.fonti.join('; '));
    return res;
  }
  function cleanTit(t) { return String(t || '').replace(/^SOSPETTO da verificare – /, '').split(' — ')[0]; }

  /* =====================================================================
     7c. ASSE DELL'ONDA T E ANGOLO QRS-T FRONTALE – 1.7.6 (richiesta di Cimox)
     ---------------------------------------------------------------------
      • Asse della T (adulto): normale +15°/+75°; ai limiti −15°/+15° e +75°/+105°; anormale oltre (Kors JA et al.
        Lancet 1998, Rotterdam Study: T assiale anormale → morte cardiaca HR 3,9; stesse classi in Moli-sani).
      • Angolo QRS-T frontale: ≤ 45° normale; 45–90° ai limiti; > 90° ampio (Chua KC et al. J Cardiovasc Electrophysiol
        2016: > 90° associato ad arresto cardiaco improvviso indipendentemente dalla FE, OR 2,2). Nei grandi studi di
        popolazione la soglia è per percentili (MESA, ARIC): la regola dei 45° è pratica, non un limite assoluto.
      • Con QRS ≥ 120 ms, BBS/BBDx, ritmo stimolato, WPW o IVS con strain l'angolo ampio è atteso (ripolarizzazione
        secondaria): solo nota informativa.
      • T dalla foto (non verificate): un asse anormale è «da verificare» (informativo), mai in conclusione da solo.
     ===================================================================== */
  function analizzaAsseT(d, m, F, ctx) {
    if (m.asseT === undefined) {
      const inc = /incoerenti/.test(m.asseTFonte || '');
      if (/indeterminato/.test(m.asseTFonte || '')) F.add(CAT.ASSE, 'asse-t-ind', inc ? 'Asse della T non calcolato: T delle periferiche lette dalla foto incoerenti' : 'Asse della T indeterminato (T piccole in tutte le periferiche)', LIV.INFO,
        [inc ? 'Le ampiezze della T lette dalla foto non rispettano le relazioni tra le periferiche (II = I + III; aVR + aVL + aVF = 0): almeno una è misurata male, quindi l\'asse non viene proposto.' : 'Il vettore della T nel piano frontale è troppo piccolo (T < 0,8 mm in tutte le periferiche) per calcolarne la direzione.',
          'Se l\'elettrocardiografo stampa gli «Assi P-R-T», inserisci l\'asse della T nella scheda Modifica → Intervalli e asse (o nel riquadro «Misure stampate»).'],
        'Rautaharju PM et al. AHA/ACCF/HRS 2009 parte IV');
      return;
    }
    const tA = Math.round(m.asseT), ang = m.angoloQRST;
    const clT = tA >= 15 && tA <= 75 ? 'n' : (tA >= -15 && tA < 15) || (tA > 75 && tA <= 105) ? 'l' : 'a';
    const clA = ang === undefined ? 'n' : ang <= 45 ? 'n' : ang <= 90 ? 'l' : 'a';
    const secCause = m.qrs && m.qrs >= 120 ? 'QRS ≥ 120 ms' : ctx.lbbb ? 'BBS' : ctx.rbbb ? 'BBDx' : ctx.paced ? 'ritmo stimolato' : ctx.wpw ? 'pre-eccitazione' : (ctx.strain || ctx.strainNoVolt) ? 'IVS con strain' : null;
    const foto = d.fotoDaVerificare && m.asseTFonte !== 'inserito';
    const lbl = { n: 'normale', l: 'ai limiti', a: 'anormale' };
    const det = ['Asse della T ' + tA + '° (' + lbl[clT] + ': normale +15°/+75°, ai limiti −15°/+15° e +75°/+105°)' + (m.asseTFonte === 'inserito' ? ', valore inserito.' : ', ' + (m.asseTFonte || 'calcolato') + '.'),
      ang !== undefined ? 'Angolo QRS-T frontale ' + ang + '° (asse QRS ' + Math.round(m.asse) + '°; ' + (clA === 'n' ? 'normale ≤ 45°' : clA === 'l' ? 'ai limiti 45–90°' : 'ampio > 90°') + ').' : 'Angolo QRS-T non calcolabile (asse del QRS non disponibile).',
      'Significato: nel cuore normale ripolarizzazione e depolarizzazione hanno direzioni simili (T concordante con il QRS); una divergenza ampia indica una ripolarizzazione alterata (ischemia, ipertrofia, cardiomiopatie, farmaci, elettroliti) ed è un marcatore prognostico indipendente.'];
    if (tA >= 65 && tA <= 115) det.push('Con l\'asse della T vicino a +90° il vettore è quasi perpendicolare a I e aVL: lì la T è piatta anche senza patologia.');
    if (foto) det.push('Asse calcolato dalle ampiezze delle T lette dalla foto (errore ≈ ± 0,5 mm): con T piccole l\'errore sull\'asse può superare 20°. Se l\'elettrocardiografo stampa gli «Assi P-R-T», inserisci il valore nella scheda Modifica.');
    const rif = 'Kors JA et al. Lancet 1998;352:601 (Rotterdam); Chua KC et al. J Cardiovasc Electrophysiol 2016;27:833; Walsh JA 3rd et al. Am J Cardiol 2013;112(12) (MESA); Rautaharju PM et al. AHA/ACCF/HRS 2009 parte IV';
    if (clT === 'n' && clA === 'n') { F.add(CAT.ASSE, 'asse-t', 'Asse della T ' + tA + '° e angolo QRS-T ' + (ang !== undefined ? ang + '°' : '—') + ': nella norma', LIV.NORM, det, rif); return; }
    if (secCause) {
      F.add(CAT.ASSE, 'asse-t-sec', 'Angolo QRS-T ' + (ang !== undefined ? ang + '° ' : '') + (clA === 'a' ? 'ampio ' : '') + 'atteso con ' + secCause + ' (ripolarizzazione secondaria)', LIV.INFO,
        det.concat(['Con ' + secCause + ' ST e T sono discordanti al QRS per definizione: l\'angolo QRS-T ampio non ha qui significato autonomo.']), rif);
      return;
    }
    if (clT !== 'a' && clA !== 'a') {
      F.add(CAT.ASSE, 'asse-t-lim', 'Asse della T ' + tA + '°' + (clA === 'l' ? ', angolo QRS-T ' + ang + '°' : ang !== undefined ? ' (angolo QRS-T ' + ang + '°)' : '') + ': ai limiti', LIV.INFO,
        det.concat(['Valori ai limiti: frequenti con l\'età, l\'ipertensione, la sindrome metabolica e le variazioni posturali; da soli non sono una diagnosi.']), rif);
      return;
    }
    F.add(CAT.ASSE, 'asse-t-anom', (clT === 'a' ? 'Asse della T anormale (' + tA + '°)' : 'Asse della T ' + tA + '°') + (clA === 'a' ? ' con angolo QRS-T ampio (' + ang + '°)' : ang !== undefined ? ', angolo QRS-T ' + ang + '°' : '') + (foto ? ' – da verificare' : ''),
      foto ? LIV.INFO : LIV.MOD,
      det.concat(['Associato a maggior rischio di eventi cardiaci e di morte improvvisa nella popolazione generale (Rotterdam: HR 3,9 per morte cardiaca con asse della T anormale; angolo > 90°: OR 2,2 per arresto cardiaco improvviso).',
        'Cerca la causa: T negative o piatte nelle derivazioni a QRS positivo, ischemia, ipertrofia, cardiomiopatia, farmaci, K+/Mg2+; confronta con gli ECG precedenti.']), rif,
      'Confronto con ECG precedenti; elettroliti; ecocardiogramma se non già noto.');
  }

  /* =====================================================================
     8. QT
     ===================================================================== */
  function analizzaQT(d, m, F, ctx) {
    if (!m.qt) return;
    if (['fa'].includes(ctx.ritmo) && m.rrStats && m.rrStats.n < 5) {
      F.add(CAT.QUALITA, 'qt-fa', 'QTc in FA', LIV.INFO, ['In FA calcolare il QTc come media su ≥ 5–10 battiti consecutivi.']);
    }
    const sesso = (d.paziente || {}).sesso;
    const c = d.contesto || {};
    const qtc = m.qtcModificato || m.qtc;
    const lbl = m.qtcModificato ? 'QTc (Framingham, QT modificato di Bogossian QT − 0,485 × QRS = ' + r0(m.qtModificato) + ' ms)' : 'QTc (Framingham)';
    const det = [lbl + ' ' + r0(qtc) + ' ms; Bazett ' + r0(m.qtcBazett) + ', Fridericia ' + r0(m.qtcFridericia) + ', Hodges ' + r0(m.qtcHodges) + ' ms.'];
    if (m.fc && (m.fc > 90 || m.fc < 60)) det.push('FC fuori 60–90/min: Bazett è inaccurata (preferire Framingham/Fridericia).');
    const lim = sesso === 'F' ? 460 : 450;
    const qtFotoNV = d.fotoDaVerificare && (d.lowConf || {})['intervalli.qt'] && !(d.manual || {})['intervalli.qt'];
    if (qtc >= 500) {
      F.add(CAT.QT, 'qt-500', 'QT lungo marcato (QTc ≥ 500 ms)', LIV.CRIT, det.concat(['Rischio elevato di torsione di punta.']),
        'AHA/ACCF/HRS 2009; ESC 2022 VA', 'Sospendere farmaci che allungano il QT (crediblemeds.org), correggere K+ ≥ 4, Mg2+ ≥ 2; monitoraggio.');
    } else if (qtc >= 480 && qtc < 500 && !c.sincope && qtFotoNV) {
      // 1.8.0 (casi 1 e 10, QT letto 20–35 ms più lungo): il criterio ESC (≥ 480 ms) richiede ECG RIPETUTI; un solo valore letto dalla
      // foto è un «QTc prolungato» da confermare, non una sospetta sindrome
      F.add(CAT.QT, 'qt-lungo', 'QTc prolungato', LIV.MOD, det.concat(['Soglia ≥ ' + lim + ' ms (' + (sesso === 'F' ? 'donne' : 'uomini') + '). QT letto dalla foto: inserisci il valore stampato o misuralo con il calibro.', 'ESC 2022: QTc ≥ 480 ms su ECG RIPETUTI (o score di Schwartz > 3) fa sospettare una sindrome del QT lungo; escludere prima le forme acquisite (farmaci, ipoK+, ipoMg2+, ipoCa2+, bradicardia).']), 'AHA/ACCF/HRS 2009; ESC 2022 VA');
    } else if (qtc >= 480 || (qtc >= 460 && c.sincope)) {
      F.add(CAT.QT, 'lqts', 'Sospetta sindrome del QT lungo', LIV.ALTO,
        det.concat(['ESC 2022: diagnosi con QTc ≥ 480 ms su ECG ripetuti, oppure score di Schwartz > 3; QTc ≥ 460 ms con sincope inspiegata.', 'Escludere forme acquisite (farmaci, ipoK+, ipoMg2+, ipoCa2+, bradicardia).']),
        'ESC 2022 VA', 'ECG seriati, test genetico se sospetto congenito.');
    } else if (qtc >= lim && qtc < lim + 15 && d.fotoDaVerificare && (d.lowConf || {})['intervalli.qt'] && !(d.manual || {})['intervalli.qt']) {
      // 1.8.0 (caso 27, QT 396–399 letti contro 386 stampati): errore di lettura del QT dalla foto ± 15 ms
      // 1.8.2 (caso 28: QTc 457 dalla foto, stampato QT/QTc 463/465 «INTERVALLO QT ALLUNGATO»): nella conclusione, non solo nei
      // reperti – il QT dalla foto può essere sottostimato quanto sovrastimato (casi 23–25 e 27)
      F.add(CAT.QT, 'qt-lim', 'QTc ai limiti superiori (' + r0(qtc) + ' ms, QT letto dalla foto): possibile QT lungo, verifica il QT stampato', LIV.INFO, det.concat(['Soglia ≥ ' + lim + ' ms' + (sesso ? '' : ' (sesso non indicato: soglia maschile; nelle donne ≥ 460 ms)') + ': il valore è entro l\'errore di lettura della foto (± 15 ms), quindi può essere normale o prolungato. Inserisci il QT stampato o misuralo con il calibro: con il valore stampato il referto dirà «QTc prolungato» o «nei limiti».']), 'AHA/ACCF/HRS 2009');
    } else if (qtc >= lim) {
      F.add(CAT.QT, 'qt-lungo', 'QTc prolungato', LIV.MOD, det.concat(['Soglia ≥ ' + lim + ' ms (' + (sesso === 'F' ? 'donne' : 'uomini') + ').']), 'AHA/ACCF/HRS 2009');
    } else if ((m.qtcBazett || qtc) <= 360 && !m.qtcModificato && d.fotoDaVerificare && (d.lowConf || {})['intervalli.qt'] && !(d.manual || {})['intervalli.qt']) {
      // 1.6.2 (caso 21: «QT corto» da QT 261 ms letto su derivazioni sfalsate): un QT corto letto dalla FOTO è molto più
      // spesso una fine della T non riconosciuta (T piatte, tracce sovrapposte) che una sindrome del QT corto (rarissima):
      // nessuna diagnosi, solo l'invito a misurarlo
      F.add(CAT.QT, 'qt-corto-foto', 'QT breve letto dalla foto (' + r0(m.qt) + ' ms, QTc ' + r0(qtc) + ' ms): da misurare', LIV.INFO,
        det.concat(['La fine dell\'onda T è spesso sottostimata dalla lettura automatica (T piatte o sovrapposte alla P successiva): misura il QT con il calibro nella derivazione con la T più ampia (II o V5) o inserisci il QT stampato.', 'Sindrome del QT corto (ESC 2022) solo con QTc ≤ 360 ms misurato e confermato + criteri clinici/genetici.']),
        'ESC 2022 VA');
    } else if ((m.qtcBazett || qtc) <= 320 && !m.qtcModificato) {
      F.add(CAT.QT, 'sqts-forte', 'Sospetta sindrome del QT corto (QTc ≤ 320 ms)', LIV.ALTO, det, 'ESC 2022 VA', 'Escludere ipercalcemia, digitale, acidosi, ipertermia; consulenza aritmologica.');
    } else if ((m.qtcBazett || qtc) <= 360 && !m.qtcModificato) {
      F.add(CAT.QT, 'sqts', 'QT corto: sospetta sindrome del QT corto', LIV.ALTO,
        det.concat(['ESC 2022: SQTS con QTc ≤ 360 ms + ≥ 1 tra variante patogena, familiarità per SQTS, sopravvivenza a TV/FV senza cardiopatia.']), 'ESC 2022 VA');
    } else {
      F.add(CAT.QT, 'qt-norm', 'QTc nei limiti', LIV.NORM, det, 'AHA/ACCF/HRS 2009');
    }
  }

  /* =====================================================================
     9. EXTRASISTOLI, CONTESTO, FUNZIONE VS
     ===================================================================== */
  function analizzaAltro(d, m, F, ctx) {
    const r = d.ritmo || {};
    const c = d.contesto || {};
    const es = [];
    if (r.esv) es.push('sopraventricolari');
    if (r.esg) es.push('giunzionali');
    if (r.ev) es.push('ventricolari');
    if (es.length) F.add(CAT.RITMO, 'extrasistoli', 'Complessi prematuri ' + es.join(' e '), LIV.MOD,
      [r.esg ? 'Giunzionali: QRS prematuro uguale a quello di base, senza P o con P retrograda (negativa in II, III, aVF) vicina al QRS (RP < 120 ms o PR < 120 ms).' : '', r.bigeminismo ? 'Bigeminismo.' : '', r.trigeminismo ? 'Trigeminismo.' : '', r.coppie ? 'Coppie.' : '', r.evPolimorfi ? 'Extrasistoli ventricolari polimorfe.' : '', r.rsuT ? 'Fenomeno R su T.' : '',
        // 1.9.5 (Daily ECG 35): extrasistole ventricolare interpolata riconosciuta dalla lettura automatica
        r.ev && d.autoEct && d.autoEct.interp ? 'Interpolata (lettura automatica): l\'extrasistole cade tra due battiti sinusali senza pausa compensatoria; il battito sinusale successivo ha PR allungato (conduzione retrograda occulta nel nodo AV) e il ciclo seguente è più breve. La FC indicata è quella sinusale: l\'elettrocardiografo conta anche i QRS interpolati nella FC media dei 10 s, che risulta quindi più alta (e il QTc calcolato su quella FC più lungo).' : ''].filter(Boolean).concat(['Correggere K+/Mg2+.']),
      'AHA/ACCF/HRS 2009; ESC 2022 VA');
    if (r.tvns) F.add(CAT.RITMO, 'tvns', 'Tachicardia ventricolare non sostenuta', LIV.ALTO,
      ['≥ 3 battiti ventricolari consecutivi a > 100/min, durata < 30 s.'], 'ESC 2022 VA', 'Ricercare cardiopatia strutturale, ischemia, disionie.');
    if (r.rsuT || r.evPolimorfi) F.list.find(f => f.id === 'extrasistoli') && (F.list.find(f => f.id === 'extrasistoli').livello = LIV.ALTO);
    // 1.9.0: parasistolia – focus ectopico protetto (blocco d'entrata) che scarica a frequenza propria
    if (r.parasistolia) F.add(CAT.RITMO, 'parasistolia', 'Parasistolia (' + (r.ev ? 'ventricolare' : 'ectopica') + ')', LIV.MOD,
      ['Intervallo di accoppiamento VARIABILE (variazione > 80–100 ms) tra battito di base ed ectopico.', 'Intervalli tra ectopici multipli di un ciclo comune (± 5–10%); battiti di fusione frequenti.',
        'Su 10 s di tracciato la diagnosi è raramente possibile: conferma con un tracciato lungo (striscia del ritmo, Holter).'], 'Surawicz B et al. AHA/ACCF/HRS 2009; Zeppenfeld K et al. ESC 2022 VA');

    if (c.postCCH) {
      F.add(CAT.CONTESTO, 'post-cch', 'Contesto post-cardiochirurgico', LIV.INFO, [
        'STE diffuso: frequente pericardite post-pericardiotomica; deviazioni di ST e T negative sono comuni dopo cardiochirurgia anche senza ischemia (V UDMI 2026).',
        'IM CORRELATO A PROCEDURA (V UDMI 2026, sostituisce il tipo 5; entro 30 giorni): probabile se la troponina continua a salire a 24 h (es. > 35 × URL dopo chirurgia; soglia dichiarata arbitraria e non diagnostica da sola: il 97,5% degli operati supera 10 × URL); da confermare con complicanza coronarica/di graft alla coronarografia e nuova acinesia o perdita di miocardio vitale. Le Q subito dopo CABG possono essere transitorie. (IV UDMI 2018: troponina > 10 × URL entro 48 h più nuove Q, occlusione di graft/nativa o nuova perdita di miocardio.)',
        'STE localizzato in un territorio coronarico, reciprocità o nuova acinesia → sospetta occlusione/spasmo di graft: discutere subito con il cardiochirurgo.',
        'Dopo chirurgia valvolare (soprattutto aortica/mitralica) attenzione a nuovi BAV e BBS.',
        'FA post-operatoria: picco 2°–4° giorno.',
        'Bassi voltaggi + alternanza + ipotensione → tamponamento.'
      ], 'IV UDMI 2018; V UDMI 2026; ESC 2024 FA');
      ctx.postCCH = true;
    }
    const fe = n(d.fevs);
    if (fe !== null) {
      let t, lv;
      if (fe < 50) { t = 'FEVS ridotta (< 50%) — HFrEF (ESC 2026)'; lv = fe <= 40 ? LIV.ALTO : LIV.MOD; }
      else { t = 'FEVS conservata (≥ 50%) — HFpEF se scompenso (ESC 2026)'; lv = LIV.NORM; }
      F.add(CAT.FVS, 'fevs', t, lv, ['FEVS ' + fe + '% da ecocardiogramma (dato inserito, NON stimato dall\'ECG).',
        'Linee guida ESC 2026: abolita la categoria HFmrEF (41–49%); due fenotipi con un solo cut-off al 50% (HFrEF < 50%, HFpEF ≥ 50%); stadi A–D; "scompenso acuto" → "scompenso decompensato".',
        fe <= 40 ? 'FEVS ≤ 40%: valutare indicazione a CRT/ICD se QRS largo (soprattutto BBSx ≥ 150 ms) secondo le linee guida su pacing e aritmie.' : '',
        'La stima AI della FE dall\'ECG non è riproducibile con regole.'].filter(Boolean), 'ESC 2026 Scompenso (Køber, Adamo et al., doi:10.1093/eurheartj/ehag100)');
    }
  }

  /* =====================================================================
     10. MODULO «ARITMIE» (1.9.0, richiesta di Cimox del 27/12)
     Classificazione automatica del ritmo con albero decisionale (frequenza → QRS → regolarità → attività atriale → relazione
     P–QRS) e stato di ogni aritmia del catalogo (presente / probabile / possibile / esclusa / non valutabile) con i criteri
     validati e le fonti. Usa i reperti già calcolati (analizzaRitmo, analizzaSAeAV, analizzaIV, valutaTCL…): non duplica le
     regole, le spiega. Fonti generali: Surawicz B et al. AHA/ACCF/HRS 2009 (parti II–III); Brugada J et al. ESC 2019 SVT;
     Van Gelder IC et al. ESC 2024 FA; Zeppenfeld K et al. ESC 2022 VA; Kusumoto FM et al. ACC/AHA/HRS 2018 bradicardia;
     Glikson M et al. ESC 2021 pacing; Soar J et al. ERC 2025 ALS; Antzelevitch C et al. 2016/APHRS 2026 (Brugada).
     ===================================================================== */
  const ARIT_GRUPPI = ['Nodo del seno', 'Sopraventricolari', 'Giunzionali', 'Conduzione AV', 'Ventricolari', 'Tachicardia a QRS largo', 'Conduzione intraventricolare', 'Pre-eccitazione', 'Pacemaker', 'Varianti e altro'];
  function aritmieModulo(d, m, F, ctx) {
    const r = d.ritmo || {}, man = d.manual || {}, lc = d.lowConf || {};
    const hr = m.fc, qrs = m.qrs, wide = qrs !== null && qrs >= 120;
    const P = r.ondeP || '', rap = r.rapportoPQRS || '', reg = r.regolarita || m.regolaritaAuto || '';
    const has = id => F.has(id), any = ids => ids.filter(has), tit = id => { const f = F.list.find(x => x.id === id); return f ? f.titolo : ''; };
    const foto = !!d.fotoDaVerificare;
    const pNote = 'onde P non riconosciute dalla lettura: indicale nella scheda Ritmo';
    const nBatt = (r.rrList || []).length + 1;
    const qrsOrg = hr !== null && hr <= 250 && (reg === 'regolare' || reg === 'irregolare' || !!ctx.ritmo);
    const src = p => man[p] ? 'manuale' : lc[p] ? 'automatico, da verificare' : (p.split('.').reduce((o, k) => o && o[k], d) ? 'inserito/automatico' : '—');
    const S = (stato, motivo) => ({ stato, motivo });
    const pres = (ids, extra) => { const h = any(ids); return h.length ? S('presente', h.map(tit).join(' · ') + (extra ? ' – ' + extra : '')) : null; };
    const tsvT = ctx.tsvTipo || null, T = ctx.tcl || null;
    const narrowTachy = !wide && hr !== null && hr > 100;
    const ev = !!r.ev, esv = !!r.esv;
    const sinus = P === 'sinusali' || ctx.ritmo === 'sinusale';
    const CAT_A = [
      { n: 1, id: 'tachi-sin', g: 0, nome: 'Tachicardia sinusale', crit: ['FC > 100/min (ERC 2025; AHA/ACCF/HRS 2009).', 'Onde P sinusali: positive in I, II, aVF, negative in aVR; ogni P seguita da QRS con PR costante.', 'Inizio e fine graduali; > 150/min con P «sinusali»: escludere tachicardia atriale e flutter 2:1. Tachicardia sinusale inappropriata = diagnosi di esclusione (ESC 2019).'], ref: 'AHA/ACCF/HRS 2009; ESC 2019 SVT',
        ev: () => pres(['tachi-sin']) || (hr !== null && hr <= 100 ? S('assente', 'FC ' + r0(hr) + '/min (≤ 100)') : hr !== null && P && !sinus ? S('assente', 'onde P non sinusali') : S('nv', pNote)) },
      { n: 2, id: 'esa', g: 1, nome: 'Extrasistoli atriali (sopraventricolari)', crit: ['Battito prematuro con onda P di morfologia diversa dalla sinusale (spesso nascosta nella T precedente).', 'QRS in genere uguale al basale; può essere condotto con aberranza (QRS largo, di solito tipo BBDx) o bloccato (P prematura non seguita da QRS: causa frequente di pause).', 'Pausa di solito NON compensatoria (reset del nodo del seno). Bigeminismo / trigeminismo / coppie.'], ref: 'AHA/ACCF/HRS 2009; ESC 2019 SVT',
        ev: () => esv ? S('presente', tit('extrasistoli') + (lc['ritmo.esv'] ? ' (dalla lettura automatica)' : '')) : (ctx.ritmo === 'fa' ? S('assente', 'in FA non si definiscono extrasistoli atriali') : !foto && sinus && nBatt < 6 ? S('assente', 'non indicate nella scheda Ritmo') : nBatt >= 6 && sinus ? S('assente', 'nessun battito prematuro sopraventricolare in ' + nBatt + ' battiti (10 s)') : S('nv', 'ritmo di base non definito')) },
      { n: 3, id: 'aritmia-sin', g: 0, nome: 'Aritmia sinusale (respiratoria e ventricolofasica)', crit: ['Respiratoria: ritmo sinusale con variazione dei cicli PP > 120 ms (o > 10%), graduale e fasica con il respiro (accorcia in inspirazione); morfologia della P e PR costanti. Variante normale, soprattutto nei giovani.', 'Non respiratoria: variazione non legata al respiro (anziani, digitale, ipertono vagale).', 'Ventricolofasica: nei BAV di II/III grado il ciclo PP che contiene un QRS è più breve di quello senza QRS.'], ref: 'AHA/ACCF/HRS 2009 (parte II)',
        ev: () => { const a = any(['aritmia-sin', 'aritmia-vf']); if (a.length) return S('presente', a.map(tit).join(' · ')); if (!sinus) return S('nv', 'richiede ritmo sinusale'); return m.ppVar !== null && m.ppVar !== undefined ? S('assente', 'variazione PP ' + r0(m.ppVar) + ' ms (≤ 120)') : m.rrVar !== null && m.rrVar !== undefined && m.rrVar <= 120 ? S('assente', 'variazione RR ' + r0(m.rrVar) + ' ms (≤ 120)') : S('nv', 'cicli PP non misurati'); } },
      { n: 4, id: 'bsa', g: 0, nome: 'Blocchi seno-atriali di II e III grado', crit: ['II grado tipo I (Wenckebach SA): progressivo ACCORCIAMENTO dei PP, poi pausa < 2 × PP.', 'II grado tipo II: pausa = multiplo esatto (2×, 3×) del PP di base (± 10%).', 'III grado: assenza completa di P sinusali con ritmo di scappamento: all\'ECG di superficie NON è distinguibile dall\'arresto sinusale (pausa non multipla). Pause ≥ 3 s in veglia sono patologiche (ACC/AHA/HRS 2018).'], ref: 'AHA/ACCF/HRS 2009; ACC/AHA/HRS 2018; ESC 2021 pacing',
        ev: () => pres(['bsa1', 'bsa2', 'arresto-sin']) || (sinus && reg === 'regolare' ? S('assente', 'ritmo sinusale regolare senza pause') : S('nv', 'richiede ritmo sinusale e misura delle pause (scheda Ritmo → Nodo del seno)')) },
      { n: 5, id: 'tsv-gen', g: 1, nome: 'Tachiaritmia sopraventricolare', crit: ['Frequenza atriale e/o ventricolare > 100/min con meccanismo che coinvolge il fascio di His o strutture superiori (ESC 2019).', 'QRS stretto (< 120 ms) salvo aberranza, blocco di branca preesistente o pre-eccitazione.', 'Regolare: sinusale, TRNAV, TRAV, tachicardia atriale focale, flutter a conduzione fissa, tachicardia giunzionale. Irregolare: FA, flutter/TA a conduzione variabile, TA multifocale.'], ref: 'ESC 2019 SVT',
        ev: () => { if (narrowTachy) { const h = any(['tachi-sin', 'ta', 'mat', 'fa', 'fa-rvr', 'flutter', 'flutter-rvr', 'flutter-11', 'tsv', 'giunz-tachi']); return S('presente', h.length ? h.map(tit).join(' · ') : 'tachicardia a QRS stretto, FC ' + r0(hr) + '/min'); } if (wide && hr > 100) return T && T.esito === 'TV' ? S('nv', 'tachicardia a QRS largo con criteri di TV: una TSV con aberranza/pre-eccitazione non è esclusa ma è meno probabile') : S('possibile', 'tachicardia a QRS largo: TSV con aberranza/pre-eccitazione possibile se i criteri di TV sono negativi'); return hr !== null ? S('assente', 'FC ' + r0(hr) + '/min (≤ 100)') : S('nv', 'FC non disponibile'); } },
      { n: 6, id: 'flutter', g: 1, nome: 'Flutter atriale', crit: ['Attività atriale regolare ~240–340/min senza linea isoelettrica: onde F «a dente di sega».', 'Tipico (istmo-dipendente, antiorario): F negative in II, III, aVF e positive in V1; orario: F positive in inferiori, negative in V1. Atipico: morfologie diverse.', 'Conduzione AV 2:1 (FC ~150/min regolare: sospettarlo sempre), 3:1, 4:1 o variabile; 1:1 = emergenza.'], ref: 'ESC 2019 SVT; ESC 2024 FA',
        ev: () => pres(['flutter', 'flutter-rvr', 'flutter-slow', 'flutter-11']) || ((any(['irr-nop']).length || ctx.ritmoNcIrr) && !wide ? S('possibile', 'ritmo irregolare senza P definite: flutter/tachicardia atriale a conduzione variabile nella diagnosi differenziale con la FA (cerca onde F in II, III, aVF, V1)') : narrowTachy && reg === 'regolare' && hr >= 140 && hr <= 160 && !sinus ? S('possibile', 'tachicardia regolare a ~150/min senza P sinusali: flutter 2:1 da escludere (cerca F in II, III, aVF, V1)') : sinus ? S('assente', 'onde P sinusali') : ctx.ritmo === 'fa' ? S('assente', 'ritmo fibrillatorio') : S('nv', pNote)) },
      { n: 7, id: 'fa', g: 1, nome: 'Fibrillazione atriale', crit: ['RR irregolarmente irregolari (senza schema ripetitivo).', 'Assenza di onde P distinte; attività atriale fibrillatoria (onde f) o linea di base piatta.', 'Diagnosi clinica: tracciato a 12 derivazioni o striscia singola ≥ 30 s (ESC 2024). Con QRS larghi, irregolari e > 200/min: FA pre-eccitata.'], ref: 'Van Gelder IC et al. ESC 2024 FA',
        ev: () => pres(['fa', 'fa-rvr', 'fa-slow', 'fa-wpw', 'fa-bav']) || (any(['irr-nop']).length || ctx.ritmoNcIrr ? S('possibile', 'ritmo irregolare senza P definite') : sinus && reg !== 'irregolare' ? S('assente', 'onde P sinusali e RR regolari') : sinus ? S('assente', 'onde P sinusali') : S('nv', pNote)) },
      { n: 8, id: 'tpsv', g: 1, nome: 'Tachicardia parossistica sopraventricolare (TPSV)', crit: ['Tachicardia regolare a QRS stretto (di solito 150–250/min) a inizio e fine improvvisi.', 'P non visibili o retrograde (RP corto) – nel 90% TRNAV o TRAV ortodromica.', 'Manovre vagali/adenosina: interruzione (rientro che coinvolge il nodo AV) o smascheramento dell\'attività atriale (TA, flutter).'], ref: 'ESC 2019 SVT',
        ev: () => pres(['tsv']) || (!narrowTachy ? S('assente', hr !== null && hr <= 100 ? 'FC ' + r0(hr) + '/min' : 'QRS largo: vedi tachicardia a QRS largo') : sinus ? S('assente', 'onde P sinusali condotte 1:1') : S('nv', pNote)) },
      { n: 9, id: 'avrt', g: 1, nome: 'TRAV – rientro atrio-ventricolare (via accessoria)', crit: ['Ortodromica (≈ 95%): QRS stretto, P retrograda DOPO il QRS con RP ≥ 70 ms e RP < PR (RP corto); possibile alternanza del QRS, sottoslivellamento ST.', 'Antidromica: QRS largo, completamente pre-eccitato (diagnosi differenziale con la TV).', 'In ritmo sinusale: pre-eccitazione (PR corto + onda delta) o via accessoria nascosta (ECG basale normale).'], ref: 'ESC 2019 SVT',
        ev: () => tsvT === 'avrt' ? S('probabile', 'TPSV con RP ≥ 70 ms e RP < PR') : (T && r.ondaDelta ? S('possibile', 'tachicardia a QRS largo con pre-eccitazione nota: TRAV antidromica possibile') : has('tsv') ? S('nv', 'misura l\'intervallo RP (calibro «RP») per distinguere TRNAV e TRAV') : S('assente', 'nessuna TPSV')) },
      { n: 10, id: 'avnrt', g: 1, nome: 'TRNAV – rientro nodale', crit: ['Tipica (slow-fast, ~90%): P retrograda nascosta nel QRS o subito dopo: pseudo-r′ in V1, pseudo-S in II, III, aVF; RP < 70 ms.', 'Atipica (fast-slow): RP lungo (RP > PR), P negativa nelle inferiori (DD: tachicardia atriale, PJRT).', 'Frequenza 140–250/min; più frequente nelle donne giovani.'], ref: 'ESC 2019 SVT; Katritsis DG 2017',
        ev: () => tsvT === 'avnrt' ? S('probabile', r.pseudoR ? 'pseudo-r′ V1 / pseudo-S inferiori' : (r.rp && n(r.rp) < 70) ? 'RP < 70 ms' : 'P non visibili nella TPSV') : tsvT === 'rp-lungo' ? S('possibile', 'RP lungo: TRNAV atipica nella diagnosi differenziale') : has('tsv') ? S('nv', 'indica le P retrograde o misura l\'RP') : S('assente', 'nessuna TPSV') },
      { n: 11, id: 'giunz', g: 2, nome: 'Ritmo giunzionale (di scappamento)', crit: ['QRS stretto (uguale al basale) senza P precedenti, oppure con P retrograda (negativa in II, III, aVF) appena prima (PR < 120 ms), dentro o dopo il QRS.', 'Frequenza 40–60/min (scappamento); < 40/min bradicardia giunzionale.', 'Si manifesta quando il seno rallenta o in BAV completo con blocco sopra la giunzione.'], ref: 'AHA/ACCF/HRS 2009; ACC/AHA/HRS 2018',
        ev: () => pres(['giunz', 'giunz-bradi']) || (sinus ? S('assente', 'onde P sinusali condotte') : wide ? S('assente', 'QRS largo') : S('nv', pNote)) },
      { n: 12, id: 'giunz-tachi', g: 2, nome: 'Ritmo giunzionale accelerato e tachicardia giunzionale', crit: ['Ritmo giunzionale accelerato: QRS stretti, P assenti/retrograde/dissociate, FC 61–100/min.', 'Tachicardia giunzionale (ectopica, JET): FC > 100/min con dissociazione AV o conduzione VA variabile.', 'Cause: digitale, post-cardiochirurgia, miocardite, ischemia inferiore, catecolamine.'], ref: 'AHA/ACCF/HRS 2009; ESC 2019 SVT',
        ev: () => pres(['giunz-acc', 'giunz-tachi']) || (sinus ? S('assente', 'onde P sinusali condotte') : S('nv', pNote)) },
      { n: 13, id: 'esg', g: 2, nome: 'Extrasistoli giunzionali', crit: ['QRS prematuro uguale a quello di base (o con aberranza).', 'P assente, oppure retrograda negativa in II, III, aVF subito prima (PR < 120 ms) o dopo il QRS (RP < 120 ms).', 'Pausa di solito compensatoria se la P sinusale non viene resettata.'], ref: 'AHA/ACCF/HRS 2009',
        ev: () => r.esg ? S('presente', 'extrasistoli giunzionali (inserite)') : esv ? S('possibile', 'battiti prematuri sopraventricolari: dalla foto non sempre distinguibili dalle extrasistoli atriali (cerca la P prima del QRS)') : (nBatt >= 6 || !foto) && sinus ? S('assente', 'nessun battito prematuro sopraventricolare') : S('nv', 'ritmo di base non definito') },
      { n: 14, id: 'bav', g: 3, nome: 'Blocchi AV di I, II e III grado', crit: ['I grado: PR > 200 ms costante, ogni P condotta.', 'II grado Mobitz I (Wenckebach): PR che si allunga fino a una P non condotta; II grado Mobitz II: PR costante con P improvvisamente bloccata (sede infranodale); 2:1: non classificabile; avanzato: ≥ 2 P consecutive bloccate.', 'III grado: P e QRS indipendenti con frequenza atriale > ventricolare; scappamento giunzionale (QRS stretti, 40–60/min) o ventricolare (QRS larghi, < 40/min).'], ref: 'AHA/ACCF/HRS 2009; ACC/AHA/HRS 2018; ESC 2021 pacing',
        ev: () => pres(['bav1', 'bav2-1', 'bav2-2', 'bav21', 'bav-avanzato', 'bav3']) || (sinus && (rap === '1:1' || rap === '') && m.pr !== null && m.pr <= 200 ? S('assente', 'P sinusali condotte 1:1, PR ' + r0(m.pr) + ' ms') : ctx.ritmo === 'fa' ? S('nv', 'in FA solo il BAV completo è riconoscibile (risposta regolare lenta)') : S('nv', 'richiede onde P e relazione P–QRS: le P non condotte non sono riconosciute dalla foto')) },
      { n: 15, id: 'ev', g: 4, nome: 'Extrasistoli ventricolari', crit: ['Battito prematuro con QRS largo (≥ 120 ms) e morfologia diversa dal basale, non preceduto da P prematura.', 'ST-T opposto alla deflessione principale; pausa di solito compensatoria (RR pre + post = 2 RR).', 'Monomorfe/polimorfe, bigeminismo, trigeminismo, coppie, R su T; ≥ 3 consecutive > 100/min = TV non sostenuta.'], ref: 'AHA/ACCF/HRS 2009; ESC 2022 VA',
        ev: () => ev ? S('presente', tit('extrasistoli') + (lc['ritmo.ev'] ? ' – ' + lc['ritmo.ev'] : '')) : !foto && nBatt < 6 && qrsOrg ? S('assente', 'non indicate nella scheda Ritmo') : nBatt >= 6 && qrsOrg && ctx.ritmo !== 'tv' ? S('assente', 'nessun battito prematuro a QRS diverso in ' + nBatt + ' battiti (10 s)') : S('nv', 'battiti non riconosciuti') },
      { n: 16, id: 'tv', g: 4, nome: 'Tachicardia ventricolare', crit: ['≥ 3 battiti ventricolari consecutivi a > 100/min (non sostenuta < 30 s; sostenuta ≥ 30 s o con instabilità).', 'Monomorfa: QRS largo regolare; dissociazione AV, battiti di cattura/fusione, concordanza precordiale, asse nord-ovest sono specifici.', 'Diagnosi differenziale con la TSV con aberranza: algoritmi di Brugada, Vereckei, Basilea, VT score (sezione dedicata). In dubbio: trattare come TV.'], ref: 'Zeppenfeld K et al. ESC 2022 VA',
        ev: () => has('tv') ? S('probabile', tit('tv')) : has('tvns') ? S('presente', tit('tvns')) : has('tcl-p') ? S('possibile', tit('tcl-p')) : has('tcl') ? S('possibile', 'tachicardia a QRS largo: vedi diagnosi differenziale') : !wide || (hr !== null && hr <= 100) ? S('assente', !wide ? 'QRS stretto' : 'FC ≤ 100/min') : S('nv', 'ritmo non definito') },
      { n: 17, id: 'tdp', g: 4, nome: 'Torsione di punta', crit: ['TV polimorfa con QRS che ruotano attorno alla linea isoelettrica (ampiezza e asse che cambiano ogni 5–20 battiti), 160–250/min.', 'Insorge su QT lungo (QTc ≥ 500 ms o allungamento ≥ 60 ms), spesso con sequenza breve-lunga-breve.', 'Cause: farmaci, ipoK, ipoMg, bradicardia, LQTS congenito.'], ref: 'ESC 2022 VA; AHA/ACCF/HRS 2009',
        ev: () => pres(['tdp']) || (qrsOrg && !(wide && hr > 150 && reg === 'irregolare') ? S('assente', 'QRS organizzati e monomorfi') : S('nv', 'valuta la morfologia battito per battito')) },
      { n: 18, id: 'fv', g: 4, nome: 'Fibrillazione ventricolare', crit: ['Attività elettrica caotica e irregolare, senza QRS, ST e T riconoscibili (frequenza > 300/min, ampiezza variabile: a onde ampie o fini).', 'Ritmo defibrillabile da arresto cardiaco (ERC 2025).'], ref: 'ERC 2025 ALS; ESC 2022 VA',
        ev: () => pres(['fv']) || (qrsOrg ? S('assente', 'QRS riconoscibili' + (hr !== null ? ', FC ' + r0(hr) + '/min' : '')) : S('nv', 'nessun QRS riconosciuto')) },
      { n: 19, id: 'flutter-v', g: 4, nome: 'Flutter ventricolare', crit: ['Oscillazioni regolari, ampie e sinusoidali a 250–350/min senza distinzione tra QRS, ST e T.', 'Evolve rapidamente in FV; trattamento come arresto cardiaco.'], ref: 'ERC 2025 ALS; ESC 2022 VA',
        ev: () => pres(['flutter-v']) || (qrsOrg ? S('assente', 'QRS e onde T distinguibili') : S('nv', 'nessun QRS riconosciuto')) },
      { n: 20, id: 'tv-idio', g: 5, nome: 'TV fascicolare e TV idiopatiche', crit: ['Fascicolare sinistra (verapamil-sensibile): morfologia BBDx con deviazione assiale sinistra (fascicolo posteriore, ~90%) o destra (anteriore), QRS relativamente stretto (120–145 ms), intervallo RS 60–80 ms, cuore strutturalmente normale.', 'Tratto di efflusso (adenosina-sensibile): BBS con asse inferiore; transizione ≥ V3 (RVOT) o ≤ V2 (LVOT/cuspidi).', 'Diagnosi di esclusione della cardiopatia strutturale (eco/RM): DD con TSV con BBDx + emiblocco e con la cardiomiopatia aritmogena.'], ref: 'Zeppenfeld K et al. ESC 2022 VA; Cronin EM et al. HRS/EHRA 2019',
        ev: () => T && T.sotto ? S('possibile', T.sotto.titolo) : T ? S('nv', 'morfologia non tipica di TV idiopatica') : S('assente', 'nessuna tachicardia a QRS largo') },
      { n: 21, id: 'brugada', g: 9, nome: 'Sindrome / pattern di Brugada', crit: ['Tipo 1 (diagnostico): STE ≥ 2 mm a tenda (coved) con T negativa in ≥ 1 derivazione tra V1–V2 (anche in 2°–3° spazio intercostale), spontaneo o indotto da febbre/farmaci.', 'Tipo 2 (saddleback): STE ≥ 0,5 mm (≥ 2 mm al punto J) a sella con T positiva in V2: NON diagnostico (test con bloccante dei canali del Na).', 'Shanghai score ≥ 3,5 = probabile/definita (tipo 1 spontaneo 3,5 punti); DD: BBDx, ripolarizzazione precoce, pectus excavatum, iperK, farmaci.'], ref: 'Antzelevitch C et al. 2016 (Shanghai); Zeppenfeld K et al. ESC 2022 VA; Nademanee K et al. APHRS 2026',
        ev: () => pres(['brugada1', 'brugada2']) || S('assente', 'nessun pattern di tipo 1 o 2 in V1–V2') },
      { n: 22, id: 'bb', g: 6, nome: 'Blocchi di branca destro e sinistro (completi e incompleti)', crit: ['BBDx completo: QRS ≥ 120 ms, rsR′/rSR′ in V1–V2 (R′ più larga), S larga in I e V6 (> 40 ms o > R), R-peak time in V1 > 50 ms. Incompleto: stessa morfologia con QRS 110–119 ms.', 'BBS completo (AHA 2009): QRS ≥ 120 ms, R larghe e incise/monofasiche in I, aVL, V5–V6 (RS ammesso in V5–V6), nessuna q in I, V5, V6, R-peak time > 60 ms in V5–V6, ST-T discordante. Incompleto: 110–119 ms. Strauss: ≥ 140 ms (uomo)/130 (donna) + notch medio-QRS (solo informativo).', 'Ritardo aspecifico (IVCD): QRS > 110 ms senza criteri di blocco di branca.'], ref: 'Surawicz B et al. AHA/ACCF/HRS 2009 (parte III); Strauss DG 2011',
        ev: () => pres(['bbdx', 'bbdx-inc', 'bbsx', 'bbsx-inc', 'ivcd', 'bifasc', 'bb-alternante']) || (qrs !== null && qrs < 110 ? S('assente', 'QRS ' + r0(qrs) + ' ms (< 110)') : S('nv', 'QRS ' + (qrs !== null ? r0(qrs) + ' ms' : 'non misurato') + ': morfologia da verificare')) },
      { n: 23, id: 'varianti', g: 9, nome: 'Varianti normali del ritmo e della conduzione', crit: ['Aritmia sinusale respiratoria; bradicardia sinusale nel sonno e negli atleti (fino a 30–40/min); pacemaker atriale migrante/ritmo atriale basso a frequenza normale.', 'BAV di I grado e Mobitz I notturni o negli atleti (ipertono vagale); ritardo destro minore (rSr′ in V1 con QRS < 110 ms); ripolarizzazione precoce.', 'Criteri internazionali dell\'ECG dell\'atleta (Sharma/Drezner 2017): reperti normali che non richiedono approfondimenti.'], ref: 'Sharma S, Drezner JA et al. 2017; AHA/ACCF/HRS 2009',
        ev: () => { const v = any(['aritmia-sin', 'aritmia-vf', 'wap', 'ectopico', 'bav1', 'bav2-1', 'rp', 'bbdx-inc', 'pr-corto']); return v.length ? S('presente', v.map(tit).join(' · ') + ' – da interpretare nel contesto clinico') : S('assente', 'nessuna variante del ritmo/conduzione riconosciuta'); } },
      { n: 24, id: 'emiblocchi', g: 6, nome: 'Emiblocchi anteriore e posteriore sinistro', crit: ['Anteriore (EAS): asse −45°/−90°, qR in aVL con R-peak time aVL ≥ 45 ms, rS in II, III, aVF, QRS < 120 ms (escludere IM inferiore, che dà QS/Qr inferiori).', 'Posteriore (EPS): asse +90°/+180°, rS in I e aVL, qR in III e aVF, QRS < 120 ms; diagnosi di esclusione (IVD, IM laterale, costituzione longilinea).', 'Bifascicolare: BBDx + EAS o EPS.'], ref: 'Surawicz B et al. AHA/ACCF/HRS 2009 (parte III)',
        ev: () => pres(['eas', 'eps', 'bifasc', 'bifasc-bav1']) || (m.asse !== null && m.asse !== undefined && m.asse > -45 && m.asse < 90 ? S('assente', 'asse ' + r0(m.asse) + '°') : S('nv', m.asse !== null && m.asse !== undefined ? 'asse ' + r0(m.asse) + '°: verifica la morfologia (IM inferiore? IVD?)' : 'asse non calcolato')) },
      { n: 25, id: 'paced', g: 8, nome: 'Ritmo da pacemaker', crit: ['Spike di stimolazione seguiti da P (atriale) o QRS largo (ventricolare: VD → morfologia tipo BBS con asse sinistro; BiV → spesso R in V1).', 'Funzione: cattura (ogni spike seguito da depolarizzazione), sensing (nessuno spike durante l\'attività spontanea).', 'Ischemia con ritmo stimolato da VD: criteri di Sgarbossa / Smith modificati.'], ref: 'Glikson M et al. ESC 2021 pacing',
        ev: () => pres(['paced', 'paced-a', 'pm-cattura', 'pm-sensing']) || S('assente', 'nessuno spike di stimolazione riconosciuto') },
      { n: 26, id: 'wpw', g: 7, nome: 'Wolff-Parkinson-White', crit: ['PR < 120 ms, onda delta (impastamento iniziale del QRS), QRS ≥ 110–120 ms, ST-T secondario.', 'Pattern WPW se asintomatico; sindrome WPW con tachiaritmie (TRAV, FA pre-eccitata).', 'Le onde delta negative simulano onde Q (pseudo-infarto); localizzazione della via (algoritmi di Arruda/Milstein).'], ref: 'ESC 2019 SVT',
        ev: () => pres(['wpw', 'fa-wpw']) || (m.pr !== null && m.pr >= 120 ? S('assente', 'PR ' + r0(m.pr) + ' ms (≥ 120)') : m.pr !== null ? S('possibile', 'PR corto: verifica l\'onda delta') : S('nv', 'PR non misurato')) },
      { n: 27, id: 'preecc', g: 7, nome: 'Altre forme di pre-eccitazione e TSV pre-eccitate', crit: ['FA pre-eccitata: QRS larghi, variabili, irregolari, > 200/min (RR pre-eccitato più breve ≤ 250 ms = alto rischio): evitare i bloccanti del nodo AV.', 'TRAV antidromica e tachicardia di Mahaim (via atrio-fascicolare: tachicardia con morfologia BBS e asse sinistro, pre-eccitazione minima o assente in ritmo sinusale).', 'PR corto senza onda delta (conduzione nodale accelerata, ex «LGL»): non è una sindrome riconosciuta come entità distinta.'], ref: 'ESC 2019 SVT',
        ev: () => pres(['fa-wpw', 'pr-corto']) || (T && r.ondaDelta ? S('possibile', 'tachicardia a QRS largo con pre-eccitazione nota') : S('assente', 'nessuna pre-eccitazione riconosciuta')) },
      { n: 28, id: 'parasistolia', g: 4, nome: 'Parasistolia', crit: ['Battiti ectopici con accoppiamento VARIABILE (> 80–100 ms) rispetto al battito precedente.', 'Intervalli interectopici multipli di un ciclo comune (± 5–10%); battiti di fusione.', 'Diagnosi su tracciati lunghi (striscia del ritmo, Holter): raramente possibile su 10 s.'], ref: 'AHA/ACCF/HRS 2009',
        ev: () => pres(['parasistolia']) || (ev || esv ? S('nv', 'extrasistoli presenti: per la parasistolia servono ≥ 3 ectopici e un tracciato lungo') : S('assente', 'nessun battito ectopico')) },
      { n: 29, id: 'altro', g: 9, nome: 'Altre aritmie', crit: ['Ritmo idioventricolare (< 40/min) e idioventricolare accelerato (RIVA, 40–100/120/min, tipico della riperfusione).', 'Tachicardia atriale focale e multifocale (≥ 3 morfologie di P, > 100/min), pacemaker atriale migrante, ritmo atriale ectopico, dissociazione AV isoritmica.', 'Malattia del nodo del seno (bradi-tachi), FA con risposta regolare lenta (BAV completo/digitale), flutter con conduzione 1:1.'], ref: 'AHA/ACCF/HRS 2009; ESC 2019 SVT; ESC 2021 pacing',
        ev: () => pres(['riva', 'idiov', 'ta', 'mat', 'wap', 'ectopico', 'dissociazione', 'mns', 'fa-bav', 'flutter-11', 'qrs-largo']) || S('assente', 'nessuna') }
    ];
    const catalogo = CAT_A.map(e => { let v; try { v = e.ev(); } catch (er) { v = { stato: 'nv', motivo: 'non valutabile' }; } return { n: e.n, id: e.id, gruppo: ARIT_GRUPPI[e.g], nome: e.nome, stato: v.stato, motivo: v.motivo, criteri: e.crit, ref: e.ref }; });
    // albero decisionale
    const Pl = { sinusali: 'onde P sinusali', ectopiche: 'onde P ectopiche (non sinusali)', multiformi: 'onde P multiformi (≥ 3 morfologie)', retrograde: 'onde P retrograde', assenti: 'onde P assenti / non visibili', fibrillazione: 'onde f (fibrillazione)', flutter: 'onde F (flutter)' };
    const Rl = { '1:1': '1:1 (ogni P condotta)', piu_p: 'più P che QRS (P bloccate)', dissociazione: 'P e QRS indipendenti (dissociazione)' };
    const albero = [
      { passo: 'Frequenza ventricolare', valore: hr !== null ? r0(hr) + '/min – ' + (hr < 60 ? 'bradicardia (< 60)' : hr > 100 ? 'tachicardia (> 100)' : 'normale (60–100)') : 'non disponibile', src: src('ritmo.fc'), nota: 'ERC 2025: tachicardia > 100/min, bradicardia < 60/min (clinicamente rilevante < 50/min, ACC/AHA/HRS 2018).' },
      { passo: 'Durata del QRS', valore: qrs !== null ? r0(qrs) + ' ms – ' + (wide ? 'largo (≥ 120)' : qrs >= 110 ? 'ai limiti (110–119)' : 'stretto (< 120)') : 'non misurato', src: src('intervalli.qrs'), nota: 'QRS largo in tachicardia → TV fino a prova contraria (ESC 2022).' },
      { passo: 'Regolarità RR', valore: reg ? reg.replace('_', ' ') + (m.rrVar !== null && m.rrVar !== undefined ? ' (variazione RR ' + r0(m.rrVar) + ' ms)' : '') : 'non definita', src: src('ritmo.regolarita'), nota: 'Irregolarmente irregolare senza P: FA; regolarmente irregolare: extrasistoli, Wenckebach, conduzione variabile.' },
      { passo: 'Attività atriale', valore: Pl[P] || 'non definita (' + pNote + ')', src: src('ritmo.ondeP'), nota: 'Sinusale: P + in I, II, aVF e − in aVR. Frequenza atriale: ' + (m.fcAtriale ? r0(m.fcAtriale) + '/min' : 'non misurata') + '.' },
      { passo: 'Relazione P–QRS', valore: (Rl[rap] || (P === 'sinusali' || P === 'ectopiche' ? '1:1' : '—')) + (m.pr !== null && (P === 'sinusali' || P === 'ectopiche') ? ', PR ' + r0(m.pr) + ' ms' : '') + (r.rp ? ', RP ' + r0(n(r.rp)) + ' ms' : ''), src: src('ritmo.rapportoPQRS'), nota: 'PR > 200 ms: BAV I; P bloccate: BAV II; P indipendenti con atri più veloci: BAV III; ventricoli più veloci: dissociazione (TV, RIVA, JET).' }
    ];
    const ritF = F.list.find(f => f.cat === CAT.RITMO && ['extrasistoli', 'tvns', 'fa-150', 'flutter-11', 'aritmia-sin', 'aritmia-vf', 'parasistolia'].indexOf(f.id) < 0);
    const presenti = catalogo.filter(c => c.stato === 'presente' || c.stato === 'probabile');
    return { principale: ritF ? ritF.titolo : (ctx.ritmo ? ctx.ritmo : 'Ritmo da definire'), livello: ritF ? ritF.livello : null, albero, catalogo, presenti: presenti.map(c => c.nome), gruppi: ARIT_GRUPPI, tcl: ctx.tcl || ctx.tclInfo || null, foto,
      nota: foto ? 'Lettura automatica dalla foto: frequenza, regolarità, QRS, onde P prima del QRS, extrasistoli e criteri della tachicardia a QRS largo sono misurati; le onde P non condotte, dissociate o retrograde e le onde F/f vanno confermate sul tracciato (scheda Ritmo).' : '' };
  }

  /* =====================================================================
     ANALISI COMPLETA
     ===================================================================== */
  function analizza(d) {
    d = d || {};
    const F = new Findings();
    const ctx = { postCCH: !!(d.contesto || {}).postCCH };
    const m = misure(d);

    analizzaRitmo(d, m, F, ctx);
    analizzaSAeAV(d, m, F, ctx);
    // RVH prima dell'EPS (diagnosi di esclusione)
    analizzaIV(d, m, F, ctx);
    analizzaQ(d, m, F, ctx);
    analizzaAsse(d, m, F, ctx);
    analizzaCamere(d, m, F, ctx);
    if (ctx.rvhProbabile && F.has('eps')) {
      F.list.find(f => f.id === 'eps').dettagli.push('ATTENZIONE: criteri di IVD presenti, l\'EPS potrebbe non essere diagnosticabile.');
    }
    analizzaAltro(d, m, F, ctx);
    analizzaIschemia(d, m, F, ctx);
    moduloBBSPacing(d, m, F, ctx); // 1.6.4: dopo Sgarbossa/Smith/Barcellona (ne riporta l'esito)
    analizzaRipol(d, m, F, ctx);
    analizzaQT(d, m, F, ctx);

    // 1.5.8 (caso 10: flutter/TA con STE inferiore stampato «infarto acuto»): con ritmo irregolare senza P riconoscibili
    // (FA/flutter) le onde F/f deformano il tratto ST (pseudo-sopra/sottoslivellamento) – lo ST resta da verificare a
    // mano e un OMI NON è escluso dall'assenza di criteri automatici
    if ((ctx.ritmoNcIrr || ctx.ritmo === 'irregolare' || ctx.ritmo === 'fa' || ctx.ritmo === 'flutter') && !F.list.some(f => f.tag === 'omi')) {
      const inf = ['II', 'III', 'aVF'].filter(l => st(d, l) !== null && st(d, l) >= 0.5);
      F.add(CAT.OMI, 'omi-ne-atriale', 'OMI non escludibile: ST alterabile dalle onde F/f (FA/flutter)' + (inf.length ? ' – STE ' + inf.join(', ') : ''), inf.length ? LIV.ALTO : LIV.INFO,
        ['Con attività atriale non sinusale le onde F del flutter (a dente di sega, soprattutto in II, III, aVF, V1) e le onde f della FA si sommano al tratto ST: possono simularlo o mascherarlo.',
          'Misura J e J+60 nei punti in cui non cade un\'onda F, confronta con ECG precedenti, ECG seriati e troponina; con sintomi tratta come possibile OMI.'],
        'Byrne RA et al. ESC 2023 SCA; Kontos MC et al. ACC 2022 ECDP', 'Valutazione medica; ECG seriati.', inf.length ? 'omiSosp' : undefined);
    } else if ((ctx.ritmoNcIrr || ctx.ritmo === 'irregolare' || ctx.ritmo === 'fa' || ctx.ritmo === 'flutter') && F.list.some(f => f.tag === 'omi')) {
      F.list.filter(f => f.tag === 'omi').forEach(f => f.dettagli.push('Ritmo irregolare senza P organizzate (FA/flutter?): le onde F/f possono contribuire al sopraslivellamento (pseudo-STE) – verifica J e J+60 tra le onde F, ma un OMI NON è escluso.'));
    }
    steOndeAtriali(d, m, F, ctx);
    ddxSTE(d, m, F, ctx); // 1.7.0: diagnosi differenziale STEMI/OMI – ripolarizzazione precoce – pericardite
    if (ctx.wpw) F.add(CAT.OMI, 'wpw-st', 'Valutazione ischemica limitata dalla pre-eccitazione', LIV.INFO, ['ST-T secondario alla pre-eccitazione; onde delta negative possono simulare Q.']);
    stTAspecifiche(d, m, F, ctx); // 1.7.5: alterazioni aspecifiche di ST-T (caso 27), dopo tutte le cause specifiche
    analizzaAsseT(d, m, F, ctx); // 1.7.6: asse della T e angolo QRS-T frontale
    const OT = ondaT(d, m, F, ctx); // 1.8.3: modulo «Onda T» (classificazione automatica con spiegazione)
    // 1.9.0 (modulo «Aritmie»): durante una tachicardia a QRS largo (TV probabile o meccanismo da definire) ST, onde Q, blocchi
    // di branca, ipertrofia e QT descrivono la tachicardia stessa e non sono interpretabili: si tolgono dal referto e si rimanda
    // alla rivalutazione in ritmo sinusale (TV sintetica: «STEMI», «BBDx», «Q patologiche» falsi accanto alla TV)
    if (ctx.tcl) {
      const via = F.list.filter(f => [CAT.OMI, CAT.COND, CAT.CAMERE, CAT.QT].indexOf(f.cat) >= 0 || (f.cat === CAT.RIPOL && f.id !== 'onda-t'));
      if (via.length) { F.list = F.list.filter(f => via.indexOf(f) < 0);
        F.add(CAT.QUALITA, 'tcl-nv', 'ST, onde Q, blocchi di branca, ipertrofia e QT non valutabili durante la tachicardia a QRS largo', LIV.INFO,
          ['Durante la tachicardia la morfologia del QRS e dello ST-T è quella del ritmo ectopico/aberrante: ' + via.length + ' reperti automatici non mostrati (' + via.slice(0, 6).map(f => f.titolo.replace(/ – .*/, '')).join('; ') + (via.length > 6 ? '…' : '') + ').', 'Ripeti l\'ECG in ritmo sinusale per ischemia, conduzione e ipertrofia.'], 'Zeppenfeld K et al. ESC 2022 VA'); }
    }
    const AR = aritmieModulo(d, m, F, ctx); // 1.9.0: modulo «Aritmie» (albero decisionale + catalogo con criteri)
    if (ctx.nST !== undefined && ctx.nST > 0 && ctx.nST < 12) F.add(CAT.QUALITA, 'st-incompleto', 'Analisi ST su ' + ctx.nST + '/12 derivazioni', LIV.INFO, ['Derivazioni senza ST affidabile: ' + LEADS.filter(l => st(d, l) === null).join(', ') + '. Un OMI limitato a queste derivazioni NON è escluso: misura lo ST con lo strumento «ST» o con il calibro.']);

    F.list.sort((a, b) => ORDINE_LIV[a.livello] - ORDINE_LIV[b.livello]);

    // Sintesi tipo "Queen of Hearts"
    let omi = 'non valutabile';
    // 1.5.0 – FLUSSO AUTOMATICO: il modulo OMI valuta le derivazioni lette in modo affidabile e dichiara sempre
    // quante e quali sono state valutate; mai un «negativo» pieno con derivazioni mancanti o non verificate
    const lette = LEADS.filter(l => st(d, l) !== null);
    const nonLette = LEADS.filter(l => st(d, l) === null);
    const auto = d.autoConf || null; // { livello: 'alta'|'media'|'bassa'|'insufficiente', motivo, ritmo, asse }
    // 1.4.0 (sicurezza): con ST letto automaticamente dalla FOTO e non ancora verificato i criteri OMI/STEMI
    // diventano «sospetto da verificare» (3 falsi OMI su 7 foto reali: ST secondario a BBDx non riconosciuto,
    // IVS, ripolarizzazione precoce, J impreciso). Dopo «Ho verificato e corretto le misure» valgono pienamente.
    if (d.fotoDaVerificare && F.list.some(f => f.tag === 'omi')) {
      F.list.forEach(f => { if (f.tag === 'omi') { f.titolo = 'SOSPETTO da verificare – ' + f.titolo; if (f.livello === LIV.CRIT) f.livello = LIV.ALTO; f.dettagli = ['ST letto automaticamente dalla foto (non ancora verificato): misura J e J+60 con lo strumento «ST» nelle derivazioni determinanti, inserisci le misure stampate (QRS!) e conferma. Con QRS ≥ 120 ms (BBDx/BBSx) lo ST in V1–V3 può essere secondario.'].concat(f.dettagli || []); } });
      F.list.sort((a, b) => ORDINE_LIV[a.livello] - ORDINE_LIV[b.livello]);
      omi = 'sospetto (da verificare)';
    } else if (F.list.some(f => f.tag === 'omi')) omi = 'positivo';
    else if (F.list.some(f => f.tag === 'nstemi')) omi = 'NSTEMI ad alto rischio';
    else if (auto && auto.livello === 'insufficiente') omi = 'lettura non affidabile';
    else if (F.list.some(f => f.tag === 'omiSosp')) omi = 'sospetto (da verificare)';
    else if (lette.length === 12 && !d.fotoDaVerificare) omi = 'negativo';
    else if (lette.length > 0) omi = 'nessun criterio';
    else if (auto) omi = 'lettura non affidabile';
    // affidabilità della sintesi automatica (ritmo, asse, OMI): dichiarata sempre quando i valori vengono dalla lettura automatica
    const affid = auto ? {
      lettura: auto.livello, motivo: auto.motivo || '',
      ritmo: auto.ritmo || auto.livello, asse: auto.asse || auto.livello,
      omi: omi === 'lettura non affidabile' ? 'insufficiente' : lette.length === 12 && auto.livello === 'alta' ? 'media' : lette.length >= 8 ? (auto.livello === 'bassa' ? 'bassa' : 'media') : 'bassa'
    } : null;

    // 1.5.8 – ARTERIA COLPITA PROBABILE (richiesta di Cimox 29/11): per ogni STEMI/OMI (anche sospetto)
    let arteria = null;
    const omiF = F.list.filter(f => f.tag === 'omi' || f.tag === 'omiSosp' || (f.tag === 'nstemi' && /aVR|subendocard/.test(f.titolo)));
    const CU = (typeof module !== 'undefined' && module.exports) ? (() => { try { return require('./culprit.js'); } catch (e) { return null; } })() : root.ECGCulprit;
    // 1.7.3: nessuna arteria colpita per lo STE da variante senza segni di occlusione (ddxSTE, caso 25)
    if (omiF.length && CU && !ctx.steVariante) {
      arteria = CU.localizza(d, { trigger: omiF.map(f => f.id) });
      if (arteria) {
        F.add(CAT.OMI, 'arteria', 'Arteria colpita probabile: ' + arteria.arteria + ' (' + arteria.territorio.toLowerCase() + ') – confidenza ' + arteria.confidenza, LIV.INFO,
          arteria.motivi.concat(['DD: ' + arteria.dd.join('; ') + '.', 'Localizzazione a regole (nessuna percentuale): dominanza coronarica, IVA «wrap-around», collaterali e malattia multivasale possono modificarla; il riferimento resta la coronarografia.']),
          arteria.fonti, arteria.azione);
      }
    }
    const ritmoF = F.list.find(f => f.cat === CAT.RITMO && f.id !== 'extrasistoli' && f.id !== 'tvns' && f.id !== 'fa-150' && f.id !== 'flutter-11');
    // 1.6.2 (caso 20): extrasistoli nella stessa riga del ritmo, come la lettura stampata («ritmo sinusale con occasionali
    // extrasistoli ventricolari»)
    const esF = F.list.find(f => f.id === 'extrasistoli');
    const ritmoT = ritmoF ? ritmoF.titolo + (esF ? ' con ' + esF.titolo.charAt(0).toLowerCase() + esF.titolo.slice(1) + ((d.ritmo || {}).bigeminismo && (d.ritmo || {}).ev ? ' frequenti (bigeminismo ventricolare)' : d.autoEct && (d.autoEct.pvc + d.autoEct.esv) <= 3 ? ' occasionali' : '') : '') : null; // 1.9.3: bigeminismo (Daily ECG 34)
    // IVD «possibile» con un solo criterio letto dalla foto: non in conclusione (rumore di misura frequente)
    const noConcl = d.fotoDaVerificare ? ['ivd-poss'] : [];
    // 1.7.5 (caso 27): classificazione complessiva come la lettura stampata dell'elettrocardiografo («ECG normale» /
    // «ECG ai limiti della norma»), dichiarata solo quando la conclusione contiene il ritmo sinusale e al più reperti
    // minori (alterazioni aspecifiche di ST-T, QRS ai limiti, ripolarizzazione precoce senza caratteristiche di rischio)
    const MINORI = ['st-t-aspec', 'rp', 'std-iso', 'std-asc', 'bassi-volt-lim', 'scarsa-r', 'ivd-poss', 'pr-corto'];
    // 1.9.1 (caso 29: «bradicardia sinusale … ECG ai limiti della norma» stampato dall'ELI 280, come nel caso 25; l'app non dava alcuna
    // classificazione): la bradicardia sinusale ≥ 40/min senza altri reperti è classificata «ai limiti della norma» (mai «normale»)
    const bradiSin = !!(ritmoF && /^Bradicardia sinusale/.test(ritmoF.titolo) && !esF && m.fc !== null && m.fc >= 40);
    const sinNorm = (ritmoF && /^(Ritmo sinusale|Aritmia sinusale)/.test(ritmoF.titolo) && !esF) || bradiSin;
    const anom = F.list.some(f => f !== ritmoF && f.cat !== CAT.QUALITA && f.cat !== CAT.RITMO && f.id !== 'ddx-ste' && [LIV.CRIT, LIV.ALTO, LIV.MOD].indexOf(f.livello) >= 0 && MINORI.indexOf(f.id) < 0);
    const minori = F.list.filter(f => ['st-t-aspec', 'bassi-volt-lim', 'qt-lim'].indexOf(f.id) >= 0 || (f.id === 'rp' && f.livello === LIV.NORM));
    // 1.8.0 (caso 11, screenshot: III, aVF e V6 non lette → «ECG normale» con Q inferiori non valutate): nessuna classificazione
    // complessiva se dalla foto mancano due derivazioni contigue o più di 2 derivazioni
    const nlT = d.fotoDaVerificare ? nonLette : [], territ = nlT.length > 2 || CONTIG.some(c => nlT.indexOf(c[0]) >= 0 && nlT.indexOf(c[1]) >= 0);
    const classe = !sinNorm || territ || anom || (auto && auto.livello === 'insufficiente') ? null : minori.length || bradiSin ? 'limiti' : 'normale';
    return {
      meta: META,
      misure: m,
      reperti: F.list,
      sintesi: {
        omi,
        nLette: lette.length, lette, nonLette, affidabilita: affid,
        ritmo: ritmoT || 'Ritmo non classificato',
        critici: F.list.filter(f => f.livello === LIV.CRIT).length,
        // 1.5.3: CONCLUSIONE immediata (richiesta di Cimox 27/11): diagnosi principali in una riga, in ordine di
        // gravità, come la lettura stampata dall'elettrocardiografo; l'operatore conferma o corregge
        conclusione: [ritmoT].concat(F.list.filter(f => f !== ritmoF && f.cat !== CAT.QUALITA && f.cat !== CAT.RITMO && noConcl.indexOf(f.id) < 0 &&
          f.id !== 'ddx-ste' && ([LIV.CRIT, LIV.ALTO, LIV.MOD].indexOf(f.livello) >= 0 || ['ripol-sec-bbs', 'ripol-sec-bbd', 'ivs', 'ivs-bbs', 'ivs-bbs-poss', 'ivd', 'ivd-poss', 'pr-corto', 'eas', 'st-t-aspec', 'qt-lim'].indexOf(f.id) >= 0) && !(f.id === 'eas' && F.has('bifasc')))
          .sort((a, b) => ORDINE_LIV[a.livello] - ORDINE_LIV[b.livello]).map(f => f.titolo + (f.breve ? ' (' + f.breve + ')' : '') + (arteria && f === omiF.find(o => [LIV.CRIT, LIV.ALTO, LIV.MOD].indexOf(o.livello) >= 0) ? ' – ' + arteria.breve : ''))).filter(Boolean).slice(0, 8)
          .concat(classe ? [classe === 'normale' ? 'ECG normale' : 'ECG ai limiti della norma'] : []),
        classe,
        arteria
      },
      ondaT: OT,
      aritmie: AR,
      ctx
    };
  }

  /* =====================================================================
     CATALOGO DIAGNOSI SUPPORTATE (incluso elenco PMcardio 55 + extra)
     ===================================================================== */
  const CATALOGO = [
    ['Ritmo', [
      ['Bradicardia sinusale', 'moderato'], ['Ritmo sinusale', 'normale'], ['Tachicardia sinusale', 'moderato'], ['Aritmia sinusale', 'normale'],
      ['Ritmo da pacemaker (+ perdita di cattura / undersensing)', 'moderato'], ['Fibrillazione atriale', 'alto'],
      ['FA a risposta ventricolare rapida', 'alto'], ['FA a bassa risposta ventricolare', 'alto'], ['FA pre-eccitata (WPW)', 'critico'], ['FA con risposta regolare lenta (BAV completo)', 'critico'],
      ['Flutter atriale', 'alto'], ['Flutter a risposta rapida', 'alto'], ['Flutter a bassa risposta', 'alto'], ['Flutter 1:1', 'critico'],
      ['Tachicardia sopraventricolare (TRNAV / TRAV / RP lungo)', 'alto'], ['Tachicardia atriale focale', 'alto'], ['Ritmo atriale ectopico', 'moderato'],
      ['Tachicardia atriale multifocale', 'alto'], ['Pacemaker atriale migrante', 'moderato'],
      ['Ritmo giunzionale (sospetto)', 'alto'], ['Bradicardia giunzionale (sospetta)', 'critico'], ['Ritmo giunzionale accelerato (sospetto)', 'alto'],
      ['Tachicardia giunzionale (JET) – 1.9.0', 'alto'], ['TRNAV / TRAV ortodromica / RP lungo (RP, pseudo-r′) – 1.9.0', 'alto'], ['Flutter ventricolare – 1.9.0', 'critico'], ['Aritmia sinusale ventricolofasica – 1.9.0', 'info'], ['Extrasistoli giunzionali, trigeminismo – 1.9.0', 'moderato'], ['Parasistolia – 1.9.0', 'moderato'],
      ['Tachicardia a QRS largo: Brugada, Vereckei, Pava, Basilea, VT score, Wellens (criteri automatici) e morfologie di TV fascicolare / tratto di efflusso – 1.9.0', 'critico'],
      ['Ritmo a QRS largo', 'critico'], ['Ritmo idioventricolare', 'critico'], ['RIVA', 'alto'],
      ['Tachicardia ventricolare (Brugada, Vereckei, Basilea, Pava)', 'critico'], ['TV polimorfa / torsione di punta', 'critico'], ['Fibrillazione ventricolare', 'critico'],
      ['Complessi prematuri sopraventricolari / ventricolari', 'moderato'], ['TV non sostenuta', 'alto']
    ]],
    ['Infarto miocardico / OMI (modello "Queen of Hearts"-like, a regole)', [
      ['STEMI (IV Definizione Universale, soglie per sesso/età; soglie invariate nella V UDMI 2026, tabella 5)', 'critico'], ['STEMI posteriore V7–V9', 'critico'],
      ['STEMI-equivalente: OMI posteriore (STDmax V1–V4)', 'critico'], ['STEMI-equivalente: de Winter', 'critico'],
      ['STEMI-equivalente: T iperacute', 'critico'], ['STEMI-equivalente: Smith-modified Sgarbossa (BBS / stimolato)', 'critico'],
      ['Algoritmo di Barcellona (BBS)', 'critico'], ['Pattern di Aslanger', 'critico'], ['OMI inferiore con reciprocità aVL', 'critico'],
      ['OMI laterale alta ("South African flag")', 'critico'], ['OMI IVA: formula a 4 variabili + formula di Aslanger', 'critico'],
      ['Distorsione terminale QRS V2–V3', 'critico'], ['Coinvolgimento VD (V4R)', 'critico'],
      ['NSTEMI alto rischio (riperfusione): Wellens A/B', 'alto'], ['NSTEMI alto rischio: ischemia subendocardica diffusa (STE aVR)', 'alto'],
      ['Sottoslivellamento ST ischemico', 'alto'], ['Aneurisma VS vs IMA acuto (T/QRS)', 'moderato'], ['Onde Q patologiche', 'moderato'],
      ['Cicatrice con BBS / ritmo stimolato VD: segni di Cabrera e Chapman (modulo BBS / pacing)', 'moderato'], ['Frammentazione del QRS nuova con BBS / ritmo stimolato', 'alto'], ['DD Takotsubo', 'info']
    ]],
    ['Disturbi di conduzione', [
      ['Blocco SA II grado tipo I e II', 'alto'], ['Pausa / arresto sinusale', 'alto'], ['Malattia del nodo del seno', 'alto'],
      ['BAV I grado', 'moderato'], ['BAV II grado Mobitz I (Wenckebach)', 'moderato'], ['BAV II grado Mobitz II', 'critico'], ['BAV 2:1', 'critico'],
      ['BAV avanzato / alto grado', 'critico'], ['BAV III grado', 'critico'], ['Dissociazione AV', 'alto'],
      ['BBDx completo', 'moderato'], ['BBDx incompleto', 'moderato'], ['BBSx completo (AHA 2009 / Strauss)', 'alto'], ['BBSx incompleto', 'alto'],
      ['Ritardo di conduzione intraventricolare aspecifico', 'moderato'], ['Emiblocco anteriore sinistro', 'normale'], ['Emiblocco posteriore sinistro', 'alto'],
      ['Blocco bifascicolare (BBDx + EAS)', 'alto'], ['Blocco bifascicolare (BBDx + EPS)', 'alto'],
      ['Bifascicolare + BAV I ("trifascicolare" BBDx + EAS + BAV1)', 'critico'], ['Bifascicolare + BAV I ("trifascicolare" BBDx + EPS + BAV1)', 'critico'],
      ['Blocco di branca alternante', 'critico'], ['Pre-eccitazione (WPW)', 'alto'], ['PR corto', 'info']
    ]],
    ['Asse', [['Asse normale', 'normale'], ['Deviazione assiale sinistra', 'alto'], ['Deviazione assiale destra', 'alto'], ['Deviazione assiale estrema', 'critico']]],
    ['Misure', [['Frequenza cardiaca', 'info'], ['Onda P', 'info'], ['Intervallo PR', 'info'], ['Durata QRS', 'info'], ['Intervallo QT', 'info'],
      ['QTc Framingham (+ Bazett, Fridericia, Hodges, QT modificato per QRS largo)', 'info'], ['Intervallo RR (media, variabilità)', 'info'], ['Intervallo PP', 'info'], ['PTFV1', 'info']]],
    ['Altro', [['Ritmo irregolare senza P definite (sospetta FA)', 'alto'], ['Sospetta sindrome del QT lungo / QT ≥ 500', 'alto'], ['Sospetta sindrome del QT corto', 'alto'],
      ['Ingrandimento atriale destro / sinistro', 'moderato'], ['Blocco interatriale parziale / avanzato (Bayés)', 'alto'],
      ['Ipertrofia ventricolare sinistra (Sokolow, Cornell, prodotto di Cornell, aVL, Peguero-Lo Presti)', 'moderato'], ['Ipertrofia ventricolare destra', 'moderato'],
      ['Bassi voltaggi / sospetto tamponamento', 'critico'], ['Scarsa progressione R', 'info'],
      ['Pericardite acuta (ESC 2025) e DD con OMI', 'alto'], ['Ripolarizzazione precoce (consenso 2015)', 'normale'], ['Brugada tipo 1 / tipo 2', 'critico'],
      ['Iperkaliemia', 'critico'], ['Ipokaliemia (onde U)', 'moderato'], ['Effetto digitalico', 'info'], ['Ipotermia (Osborn)', 'alto'],
      ['Onda epsilon (ACM)', 'alto'], ['Sovraccarico VD / embolia polmonare', 'alto'], ['Alternanza elettrica', 'alto'], ['Inversione onde T', 'moderato'],
      ['FEVS da eco (HFrEF < 50% / HFpEF ≥ 50%, ESC 2026)', 'info'], ['Contesto post-cardiochirurgico', 'info']]]
  ];

  const API = { META, LEADS, CAT, LIV, CONTIG, analizza, misure, CATALOGO, sogliaSTE, ARIT_GRUPPI };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.ECGCriteria = API;
})(typeof window !== 'undefined' ? window : this);
