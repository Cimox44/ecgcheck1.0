/* =====================================================================
   ECGcheck — interfaccia, visualizzatore/calibro, archivio, PDF
   ===================================================================== */
(function () {
  'use strict';
  const C = window.ECGCriteria;
  const TL = window.ECGTools;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const LS_CASE = 'ecgcheck.case.v1';
  const LS_NOTIF = 'ecgcheck.notif.last';

  function blank() {
    return {
      id: null, creato: null,
      paziente: {}, contesto: {}, tecnica: { velocita: '25', guadagno: '10', profilo: 'auto' },
      ritmo: {}, intervalli: {}, asse: {}, atri: {}, morfologia: {}, leads: {}, extra: {}, pattern: {}, tcl: {},
      fevs: '', note: '', operatore: '', cal: null,
      manual: {}, asseCalc: {}, qtcCalc: {}
    };
  }

  const state = {
    data: blank(),
    img: null,            // canvas con l'immagine (già ruotata)
    imgUrl: null,         // dataURL JPEG per archivio/PDF
    v: { s: 1, tx: 0, ty: 0 },
    enh: false,
    mode: 'pan',
    calPts: [], misPts: [], rMarks: [], pMarks: [], gPts: [], gLead: 'II', gWave: 'r',
    overlay: [], auto: null, pdfBuf: null,
    result: null
  };

  if (/[?&]test\b/.test(location.search)) window.__ecgState = state; // solo per i test automatici

  /* ---------------- util ---------------- */
  function get(o, path) { return path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o); }
  function set(o, path, val) {
    const ks = path.split('.'); let a = o;
    for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null || typeof a[ks[i]] !== 'object') a[ks[i]] = {}; a = a[ks[i]]; }
    a[ks[ks.length - 1]] = val;
  }
  function num(v) { if (v === '' || v == null) return null; const x = Number(String(v).replace(',', '.')); return Number.isFinite(x) ? x : null; }
  function fmt(x, d) { if (x == null || !Number.isFinite(x)) return '—'; const k = Math.pow(10, d || 0); return (Math.round(x * k) / k).toString().replace('.', ','); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function toast(msg, ms) {
    const t = $('#msgToast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), ms || 2600);
  }
  function loadScript(src) {
    return new Promise((res, rej) => {
      if (document.querySelector('script[src="' + src + '"]')) return res();
      const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Impossibile caricare ' + src)); document.head.appendChild(s);
    });
  }
  function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function itDate(iso) { if (!iso) return '—'; const p = iso.slice(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function nowStr() { return new Date().toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }); }

  /* ---------------- IndexedDB ---------------- */
  const DB = {
    db: null,
    open() {
      return new Promise((res) => {
        try {
          const r = indexedDB.open('ecgcheck', 1);
          r.onupgradeneeded = () => { const db = r.result; db.createObjectStore('cases', { keyPath: 'id' }); db.createObjectStore('kv'); };
          r.onsuccess = () => { DB.db = r.result; res(true); };
          r.onerror = () => res(false);
        } catch (e) { res(false); }
      });
    },
    tx(store, mode, fn) {
      return new Promise((res, rej) => {
        if (!DB.db) return rej(new Error('DB non disponibile'));
        const t = DB.db.transaction(store, mode); const st = t.objectStore(store); const rq = fn(st);
        t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error);
      });
    },
    put(store, val, key) { return DB.tx(store, 'readwrite', s => key !== undefined ? s.put(val, key) : s.put(val)); },
    get(store, key) { return DB.tx(store, 'readonly', s => s.get(key)); },
    all(store) { return DB.tx(store, 'readonly', s => s.getAll()); },
    del(store, key) { return DB.tx(store, 'readwrite', s => s.delete(key)); }
  };

  /* =====================================================================
     DEFINIZIONE DEI FORM
     ===================================================================== */
  const SPEED = [['25', '25 mm/s'], ['50', '50 mm/s']];
  const GAIN = [['10', '10 mm/mV (standard)'], ['5', '5 mm/mV'], ['20', '20 mm/mV']];

  const PROFILE_OPTS = Object.keys((window.ECGPhoto && window.ECGPhoto.PROFILES) || { auto: { nome: 'Automatico' } }).map(k => [k, window.ECGPhoto.PROFILES[k].nome]);
  const FORM_TECNICA = [
    { p: 'tecnica.profilo', t: 'sel', l: 'Apparecchio / formato del tracciato', o: PROFILE_OPTS, h: 'Usato dalla lettura automatica delle foto e dei PDF senza etichette per assegnare le derivazioni. ELI 280: 6×2.' },
    { p: 'tecnica.velocita', t: 'sel', l: 'Velocità carta', o: SPEED },
    { p: 'tecnica.guadagno', t: 'sel', l: 'Guadagno', o: GAIN, h: 'Le ampiezze vengono normalizzate a 10 mm/mV.' }
  ];
  const FORM_PAZIENTE = [
    { p: 'paziente.codice', t: 'txt', l: 'Codice / iniziali' },
    { p: 'paziente.eta', t: 'num', l: 'Età', u: 'anni' },
    { p: 'paziente.sesso', t: 'sel', l: 'Sesso', o: [['', '—'], ['M', 'Maschio'], ['F', 'Femmina']], h: 'Determina le soglie di STE in V2–V3, Cornell, Peguero, QTc.' },
    { p: 'fevs', t: 'num', l: 'FEVS da eco (facoltativa)', u: '%' },
    { p: 'contesto.dolore', t: 'chk', l: 'Dolore toracico / sintomi da SCA in atto' },
    { p: 'contesto.instabile', t: 'chk', l: 'Instabilità emodinamica / shock' },
    { p: 'contesto.postCCH', t: 'chk', l: 'Post-cardiochirurgia', s: 'Attiva note su pericardite post-pericardiotomica, IM correlato a procedura, POAF, tamponamento.' },
    { p: 'contesto.imaPregresso', t: 'chk', l: 'IMA pregresso', s: 'Criterio clinico dell\'algoritmo di Basilea.' },
    { p: 'contesto.scompenso', t: 'chk', l: 'Scompenso / FE < 35%', s: 'Criterio clinico dell\'algoritmo di Basilea.' },
    { p: 'contesto.device', t: 'chk', l: 'Portatore di ICD / CRT', s: 'Criterio clinico dell\'algoritmo di Basilea.' },
    { p: 'contesto.sincope', t: 'chk', l: 'Sincope inspiegata', s: 'Usata nella soglia QTc ≥ 460 ms per LQTS.' }
  ];

  const FORM_RITMO = [
    { card: 'Frequenza, regolarità e onde P', f: [
      { p: 'ritmo.fc', t: 'num', l: 'FC ventricolare', u: '/min', h: 'Se vuota: da RR o marker R.' },
      { p: 'ritmo.rr', t: 'num', l: 'RR medio', u: 'ms' },
      { p: 'ritmo.regolarita', t: 'sel', l: 'Regolarità RR', o: [['', 'Automatica (marker R)'], ['regolare', 'Regolare'], ['irregolare', 'Irregolarmente irregolare'], ['regolarmente_irregolare', 'Regolarmente irregolare']] },
      { p: 'ritmo.ondeP', t: 'sel', l: 'Onde P', o: [['', '— seleziona —'], ['sinusali', 'Sinusali (+ I, II, aVF; − aVR)'], ['ectopiche', 'Ectopiche (non sinusali, 1 per QRS)'], ['multiformi', 'Multiformi (≥ 3 morfologie)'], ['retrograde', 'Retrograde (dopo il QRS)'], ['assenti', 'Assenti / non visibili'], ['fibrillazione', 'Onde f fibrillatorie'], ['flutter', 'Onde F di flutter']] },
      { p: 'ritmo.fcAtriale', t: 'num', l: 'Frequenza atriale', u: '/min', h: 'Se vuota: da PP o marker P.' },
      { p: 'ritmo.pp', t: 'num', l: 'PP medio', u: 'ms' },
      { p: 'ritmo.rapportoPQRS', t: 'sel', l: 'Relazione P–QRS', o: [['', '1:1 / non specificata'], ['1:1', '1:1 (ogni P condotta)'], ['piu_p', 'Più P che QRS (P bloccate)'], ['dissociazione', 'P e QRS indipendenti']] },
      { p: 'ritmo.prPattern', t: 'sel', l: 'Comportamento del PR', o: [['', 'Costante / non applicabile'], ['progressivo', 'Si allunga → P bloccata'], ['costante_con_blocco', 'Costante → P bloccata improvvisa'], ['2:1', 'Conduzione 2:1'], ['alto_grado', '≥ 2 P consecutive bloccate']] },
      { p: 'ritmo.rp', t: 'num', l: 'Intervallo RP (in TSV)', u: 'ms' },
      { p: 'ritmo.pseudoR', t: 'chk', l: 'Pseudo-r′ in V1 / pseudo-S in II, III, aVF (in TSV)', s: 'P retrograda alla fine del QRS: TRNAV tipica.' }
    ] },
    { card: 'Intervalli e asse', f: [
      { p: 'intervalli.p', t: 'num', l: 'Durata onda P', u: 'ms' },
      { p: 'intervalli.pr', t: 'num', l: 'PR', u: 'ms' },
      { p: 'intervalli.qrs', t: 'num', l: 'QRS', u: 'ms' },
      { p: 'intervalli.qt', t: 'num', l: 'QT', u: 'ms', h: 'Metodo della tangente, in II o V5.' },
      { p: 'asse.gradi', t: 'num', l: 'Asse QRS (facoltativo)', u: '°', h: 'Se vuoto: calcolato da R/S nelle periferiche. Calcolo manuale con le regole: menu ☰ → «Asse elettrico».' },
      { p: 'asse.t', t: 'num', l: 'Asse T (facoltativo)', u: '°', h: 'Se vuoto: calcolato dalle T delle 6 periferiche (minimi quadrati). Valore stampato «Assi P-R-T»: il terzo numero.' }
    ] },
    { card: 'Aritmie maligne', f: [
      { p: 'ritmo.fv', t: 'chk', l: 'Fibrillazione ventricolare', s: 'Attività caotica senza QRS riconoscibili.' },
      { p: 'ritmo.torsione', t: 'chk', l: 'TV polimorfa / torsione di punta', s: 'QRS polimorfi che ruotano attorno alla linea di base.' },
      { p: 'ritmo.flutterV', t: 'chk', l: 'Flutter ventricolare', s: 'Onda sinusoidale regolare 250–350/min senza distinzione QRS/ST/T.' }
    ] },
    { card: 'Nodo del seno e pause', f: [
      { p: 'ritmo.pausaMax', t: 'num', l: 'Pausa massima', u: 'ms' },
      { p: 'ritmo.pausaTipo', t: 'sel', l: 'Tipo di pausa', o: [['', '—'], ['multiplo_pp', 'Multiplo esatto del PP (BSA tipo II)'], ['accorciamento_pp', 'PP che si accorciano poi pausa (BSA tipo I)'], ['non_multiplo', 'Non multipla del PP (arresto sinusale)']] },
      { p: 'ritmo.aritmiaSinusale', t: 'chk', l: 'Aritmia sinusale (variazione PP > 120 ms)' },
      { p: 'ritmo.bradiTachi', t: 'chk', l: 'Alternanza bradi–tachiaritmie (sindrome bradi-tachi)' },
      { p: 'ritmo.ventricolofasica', t: 'chk', l: 'Aritmia sinusale ventricolofasica', s: 'Nei BAV II/III grado il PP con QRS è più breve del PP senza QRS.' }
    ] },
    { card: 'Pacemaker', f: [
      { p: 'ritmo.pacing', t: 'sel', l: 'Stimolazione', o: [['', 'Nessuna'], ['atriale', 'Atriale'], ['ventricolare', 'Ventricolare (VD)'], ['bicamerale', 'Bicamerale (DDD, stimolo V)'], ['biventricolare', 'Biventricolare (CRT)']] },
      { p: 'ritmo.pmNoCattura', t: 'chk', l: 'Perdita di cattura', s: 'Spike non seguiti da QRS/P.' },
      { p: 'ritmo.pmNoSensing', t: 'chk', l: 'Undersensing', s: 'Spike indipendenti dall\'attività spontanea.' }
    ] },
    { card: 'Battiti prematuri', f: [
      { p: 'ritmo.esv', t: 'chk', l: 'Extrasistoli sopraventricolari' },
      { p: 'ritmo.esg', t: 'chk', l: 'Extrasistoli giunzionali', s: 'QRS prematuro uguale al basale senza P o con P retrograda vicina al QRS.' },
      { p: 'ritmo.ev', t: 'chk', l: 'Extrasistoli ventricolari' },
      { p: 'ritmo.bigeminismo', t: 'chk', l: 'Bigeminismo' },
      { p: 'ritmo.trigeminismo', t: 'chk', l: 'Trigeminismo' },
      { p: 'ritmo.coppie', t: 'chk', l: 'Coppie' },
      { p: 'ritmo.evPolimorfi', t: 'chk', l: 'EV polimorfe' },
      { p: 'ritmo.rsuT', t: 'chk', l: 'Fenomeno R su T' },
      { p: 'ritmo.tvns', t: 'chk', l: 'TV non sostenuta (≥ 3 battiti, < 30 s)' },
      { p: 'ritmo.parasistolia', t: 'chk', l: 'Parasistolia', s: 'Accoppiamento variabile, intervalli interectopici multipli di un ciclo comune, fusioni.' }
    ] },
    { card: 'Morfologia del QRS (blocchi, pre-eccitazione)', f: [
      { p: 'morfologia.rsrV1', t: 'chk', l: 'rsR′ / rSR′ in V1–V2', s: 'R′ più larga della r iniziale.' },
      { p: 'morfologia.sLarga', t: 'chk', l: 'S larga e impastata in I e V6', s: 'S > R in durata o > 40 ms.' },
      { p: 'morfologia.qsV1', t: 'chk', l: 'QS o rS in V1 (BBS-simile)' },
      { p: 'morfologia.notchLat', t: 'chk', l: 'Notch/slurring medio-QRS in ≥ 2 tra I, aVL, V1, V2, V5, V6', s: 'Criterio di Strauss.' },
      { p: 'morfologia.rLargaLat', t: 'chk', l: 'R larga, senza q, in I, aVL, V5–V6', s: 'Criterio AHA 2009 (R-peak time > 60 ms in V5–V6).' },
      { p: 'morfologia.qrAVL', t: 'chk', l: 'qR in aVL (rS in II, III, aVF)', s: 'Emiblocco anteriore.' },
      { p: 'morfologia.rsIaVL', t: 'chk', l: 'rS in I e aVL', s: 'Emiblocco posteriore.' },
      { p: 'morfologia.qrIIIaVF', t: 'chk', l: 'qR in III e aVF', s: 'Emiblocco posteriore.' },
      { p: 'morfologia.bbAlternante', t: 'chk', l: 'Blocco di branca alternante' },
      { p: 'ritmo.ondaDelta', t: 'chk', l: 'Onda delta', s: 'Impastamento iniziale del QRS (pre-eccitazione).' },
      { p: 'ritmo.qrsVariabili', t: 'chk', l: 'QRS di morfologia variabile battito-battito' }
    ] },
    { card: 'Atri', f: [
      { p: 'atri.pAmpII', t: 'num', l: 'Ampiezza P in II', u: 'mm' },
      { p: 'atri.pAmpV1', t: 'num', l: 'Componente positiva P in V1', u: 'mm' },
      { p: 'atri.ptfDepth', t: 'num', l: 'PTFV1: profondità parte negativa', u: 'mm' },
      { p: 'atri.ptfDur', t: 'num', l: 'PTFV1: durata parte negativa', u: 'ms' },
      { p: 'atri.pNotch', t: 'chk', l: 'P bifida in II ("P mitrale")' },
      { p: 'atri.pBifInf', t: 'chk', l: 'P bifasica (+/−) in II, III, aVF', s: 'Blocco interatriale avanzato.' }
    ] },
    { card: 'Tachicardia a QRS largo (TV vs TSV)', det: true, f: [
      { p: 'tcl.dissociazione', t: 'chk', l: 'Dissociazione AV', s: 'Brugada / Vereckei.' },
      { p: 'tcl.catture', t: 'chk', l: 'Battiti di cattura o di fusione' },
      { p: 'tcl.assenzaRS', t: 'chk', l: 'Assenza di complessi RS in tutte le precordiali', s: 'Brugada step 1.' },
      { p: 'tcl.rs100', t: 'chk', l: 'Inizio R – nadir S > 100 ms in una precordiale', s: 'Brugada step 2.' },
      { p: 'tcl.morfTV', t: 'chk', l: 'Criteri morfologici di TV in V1–V2 e V6', s: 'Brugada step 4.' },
      { p: 'tcl.inizR_aVR', t: 'chk', l: 'aVR: R iniziale', s: 'Vereckei step 1.' },
      { p: 'tcl.rq40_aVR', t: 'chk', l: 'aVR: r o q iniziale > 40 ms', s: 'Vereckei step 2.' },
      { p: 'tcl.notch_aVR', t: 'chk', l: 'aVR: notch sulla discesa di un QRS negativo', s: 'Vereckei step 3.' },
      { p: 'tcl.vivt', t: 'chk', l: 'vi/vt ≤ 1', s: 'Vereckei step 4 (ampiezza nei primi vs ultimi 40 ms).' },
      { p: 'tcl.ttfpII', t: 'chk', l: 'Lead II: time-to-first-peak > 40 ms', s: 'Basilea.' },
      { p: 'tcl.ttfpAVR', t: 'chk', l: 'aVR: time-to-first-peak > 40 ms', s: 'Basilea.' },
      { p: 'tcl.rwptII', t: 'chk', l: 'R-wave peak time in DII ≥ 50 ms', s: 'Pava 2010.' },
      { p: 'tcl.concordanza', t: 'chk', l: 'Concordanza precordiale (tutte + o tutte −)' },
      { p: 'tcl.asseNW', t: 'chk', l: 'Asse nord-ovest (−90° / ±180°)' },
      { p: 'tcl.v1InitR', t: 'chk', l: 'V1: R iniziale', s: 'VT score.' },
      { p: 'tcl.r40V12', t: 'chk', l: 'V1/V2: r iniziale > 40 ms', s: 'VT score.' },
      { p: 'tcl.notchSV1', t: 'chk', l: 'V1: S incisa', s: 'VT score. I criteri sono calcolati anche dalla lettura automatica (menu ☰ → Aritmie): quelli spuntati o tolti qui prevalgono.' }
    ] }
  ];

  const FORM_EXTRA = [
    { p: 'extra.ste60V3', t: 'num', l: 'STE 60 ms dopo J in V3', u: 'mm', h: 'Per la formula a 4 variabili (IVA).' },
    { p: 'extra.stV4R', t: 'num', l: 'ST in V4R', u: 'mm', h: 'Infarto del ventricolo destro.' },
    { p: 'extra.stPost', t: 'num', l: 'ST massimo in V7–V9', u: 'mm', h: 'IMA posteriore.' }
  ];

  const FORM_PATTERN = [
    { card: 'OMI / STEMI-equivalenti', f: [
      { p: 'pattern.deWinter', t: 'chk', l: 'Pattern di de Winter', s: 'STD ascendente 1–3 mm al punto J in V1–V6 che prosegue in T alte e simmetriche; ± STE aVR.' },
      { p: 'pattern.tIperAnt', t: 'chk', l: 'T iperacute anteriori (V1–V4)', s: 'Larghe alla base, simmetriche, voluminose rispetto al QRS.' },
      { p: 'pattern.tIperInf', t: 'chk', l: 'T iperacute inferiori' },
      { p: 'pattern.tIperLat', t: 'chk', l: 'T iperacute laterali' },
      { p: 'pattern.distorsioneTerminale', t: 'chk', l: 'Distorsione terminale del QRS in V2–V3', s: 'Assenza sia di S sia di onda J in V2 o V3.' },
      { p: 'pattern.wellensA', t: 'chk', l: 'Wellens tipo A', s: 'T bifasiche (+/−) in V2–V3, paziente spesso senza dolore.' },
      { p: 'pattern.wellensB', t: 'chk', l: 'Wellens tipo B', s: 'T negative profonde e simmetriche in V2–V3.' },
      { p: 'pattern.qPatologiche', t: 'chk', l: 'Onde Q patologiche', s: 'Q ≥ 30 ms e ≥ 1 mm in 2 contigue; ogni Q ≥ 20 ms o QS in V2–V3.' },
      { p: 'pattern.aneurisma', t: 'chk', l: 'QS in V1–V4 con STE persistente', s: 'Attiva il rapporto T/QRS (aneurisma vs IMA acuto). Servono R, S e T in V1–V4.' },
      { p: 'pattern.stConvesso', t: 'chk', l: 'ST a convessità superiore ("a schiena di delfino")' }
    ] },
    // 1.6.4: modulo BBS / ritmo stimolato – cicatrice (QRS frammentato); l'occlusione acuta resta a Sgarbossa/Smith/Barcellona
    { card: 'BBS / ritmo stimolato dal VD: cicatrice (QRS frammentato)', f: [
      { p: 'pattern.cabrera', t: 'chk', l: 'Segno di Cabrera', s: 'Incisura ≥ 40 ms sulla branca ascendente (risalita) della S in V3, V4 o V5. Solo con BBS o stimolazione VD.' },
      { p: 'pattern.chapman', t: 'chk', l: 'Segno di Chapman', s: 'Incisura sulla branca ascendente della R in I, aVL o V6. Poco specifico da solo.' },
      { p: 'pattern.qrsNuovoBB', t: 'chk', l: 'Incisure / frammentazione del QRS NUOVE rispetto all\'ECG precedente', s: 'Es. confronto con l\'ECG preoperatorio; con PM stessa sede di stimolazione e cattura completa.' }
    ] },
    { card: 'Pericardite e ripolarizzazione precoce', f: [
      { p: 'pattern.prDep', t: 'chk', l: 'Sottoslivellamento del PR (II, aVF, V4–V6)' },
      { p: 'pattern.prAVR', t: 'chk', l: 'Sopraslivellamento del PR in aVR' },
      { p: 'pattern.spodick', t: 'chk', l: 'Segno di Spodick (TP discendente)' },
      { p: 'pattern.ripolPrecoce', t: 'chk', l: 'Ripolarizzazione precoce', s: 'J ≥ 1 mm con notch/slurring terminale in ≥ 2 contigue inferiori/laterali.' },
      { p: 'pattern.stOrizzontale', t: 'chk', l: 'ST orizzontale/discendente dopo J', s: 'Variante a maggior rischio aritmico.' }
    ] },
    { card: 'Canalopatie e cardiomiopatie', f: [
      { p: 'pattern.brugada1', t: 'chk', l: 'Brugada tipo 1 (coved)', s: 'STE ≥ 2 mm a tenda in V1–V2 con T negativa.' },
      { p: 'pattern.brugada2', t: 'chk', l: 'Brugada tipo 2 (saddle-back)' },
      { p: 'pattern.epsilon', t: 'chk', l: 'Onda epsilon (V1–V3)' },
      { p: 'pattern.strain', t: 'chk', l: 'Pattern strain VS', s: 'ST discendente + T negativa asimmetrica in V5–V6, I, aVL.' }
    ] },
    { card: 'Elettroliti, farmaci, altro', f: [
      { p: 'pattern.tPiccate', t: 'chk', l: 'T appuntite e strette (iperkaliemia)' },
      { p: 'pattern.sineWave', t: 'chk', l: 'Onda sinusoidale' },
      { p: 'pattern.ondeU', t: 'chk', l: 'Onde U prominenti (ipokaliemia)' },
      { p: 'pattern.digitale', t: 'chk', l: 'ST "a cucchiaio" (digitale)' },
      { p: 'pattern.osborn', t: 'chk', l: 'Onde J di Osborn (ipotermia)' },
      { p: 'pattern.s1q3t3', t: 'chk', l: 'S1Q3T3' },
      { p: 'pattern.straindx', t: 'chk', l: 'T negative V1–V4 + III/aVF (sovraccarico destro)' },
      { p: 'pattern.alternanza', t: 'chk', l: 'Alternanza elettrica del QRS' }
    ] }
  ];

  /* ---------------- render form ---------------- */
  function fieldHTML(f) {
    const v = get(state.data, f.p);
    if (f.t === 'chk') {
      return '<label class="chk"><input type="checkbox" data-p="' + f.p + '"' + (v ? ' checked' : '') + '><div><b>' + esc(f.l) + '</b>' + (f.s ? '<small>' + esc(f.s) + '</small>' : '') + '</div></label>';
    }
    let inner;
    if (f.t === 'sel') {
      inner = '<select data-p="' + f.p + '">' + f.o.map(o => '<option value="' + esc(o[0]) + '"' + (String(v == null ? '' : v) === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
    } else if (f.t === 'area') {
      inner = '<textarea data-p="' + f.p + '">' + esc(v || '') + '</textarea>';
    } else {
      const isNum = f.t === 'num';
      inner = '<div class="unit"><input data-p="' + f.p + '" ' + (isNum ? 'inputmode="decimal" data-num="1"' : 'type="text"') + ' value="' + esc(v == null ? '' : v) + '">' + (f.u ? '<em>' + esc(f.u) + '</em>' : '') + '</div>';
    }
    return '<label class="field"><span>' + esc(f.l) + '</span>' + inner + (f.h ? '<small>' + esc(f.h) + '</small>' : '') + '</label>';
  }
  function renderFields(el, fields) {
    const chks = fields.filter(f => f.t === 'chk'), oth = fields.filter(f => f.t !== 'chk');
    el.innerHTML = oth.map(fieldHTML).join('') + (chks.length ? '<div style="grid-column:1/-1">' + chks.map(fieldHTML).join('') + '</div>' : '');
  }
  function renderCards(el, cards) {
    el.innerHTML = cards.map((c, i) => {
      const id = el.id + '_' + i;
      const body = '<div class="grid2" id="' + id + '"></div>';
      return c.det ? '<details class="card"><summary>' + esc(c.card) + '</summary>' + body + '</details>'
        : '<div class="card"><h3>' + esc(c.card) + '</h3>' + body + '</div>';
    }).join('');
    cards.forEach((c, i) => renderFields(document.getElementById(el.id + '_' + i), c.f));
  }
  // 1.3.0: tabella delle onde (P, Q, R, S, J, J+60, T) in mm / mV / mm carta, e durate (ms)
  const WCOLS = [['p', 'P'], ['q', 'Q'], ['r', 'R'], ['s', 'S'], ['st', 'J'], ['st60', 'J+60'], ['t', 'T']];
  const DCOLS = [['pd', 'P', 'p'], ['qd', 'Q', 'q'], ['rd', 'R', 'r'], ['sd', 'S', 's'], ['td', 'T', 't']];
  let leadMode = 'mm', lastLeadInput = null;
  function gainNow() { return num(state.data.tecnica.guadagno) || 10; }
  function leadCellVal(l, k) {
    const raw = get(state.data, 'leads.' + l + '.' + k);
    if (raw == null || raw === '') return '';
    if (leadMode === 'dur' || leadMode === 'mm') return String(raw).replace('.', ',');
    const v = TL.fromStd(raw, leadMode, gainNow()); if (v == null) return '';
    const d = TL.UNITS[leadMode].dec, kk = Math.pow(10, d);
    return String(Math.round(v * kk) / kk).replace('.', ',');
  }
  function renderLeadTable() {
    const L = C.LEADS, dur = leadMode === 'dur', cols = dur ? DCOLS : WCOLS;
    const unit = dur ? 'ms' : leadMode === 'mV' ? 'mV' : leadMode === 'carta' ? 'mm a ' + gainNow() + ' mm/mV' : 'mm (10 mm/mV)';
    let h = '<thead><tr><th></th>' + cols.map(c => '<th>' + c[1] + '</th>').join('') + '</tr><tr><th colspan="' + (cols.length + 1) + '" class="hint" style="font-weight:600">' + esc(unit) + '</th></tr></thead><tbody>';
    const man = state.data.manual || {};
    L.forEach((l, i) => {
      h += '<tr' + (i === 6 ? ' class="sep"' : '') + '><td class="ln">' + l + '</td>' + cols.map(c => {
        const k = c[0], v = leadCellVal(l, k), n0 = num(get(state.data, 'leads.' + l + '.' + k));
        const lc0 = !man['leads.' + l + '.' + k] && (state.data.lowConf || {})['leads.' + l + '.' + k], lc = lc0 && lcShown('leads.' + l + '.' + k, lc0) ? lc0 : '';
        const cls = [(k === 'st' || k === 'st60') && n0 !== null ? (n0 > 0 ? 'pos' : n0 < 0 ? 'neg' : '') : '', man['leads.' + l + '.' + k] ? 'man' : '', lc ? 'lowconf' : ''].filter(Boolean).join(' ');
        return '<td><input inputmode="' + (dur ? 'numeric' : 'decimal') + '" data-lw="' + l + '.' + k + '" class="' + cls + '" value="' + esc(v) + '"' + (lc ? ' title="Bassa affidabilità: ' + esc(lc) + '"' : '') + ' aria-label="' + c[1] + ' ' + l + '"></td>';
      }).join('') + '</tr>';
    });
    const t = $('#leadTable'); t.className = 'lead-table waves'; t.innerHTML = h + '</tbody>';
    validateLeads();
  }
  function validateLeads() {
    const out = [];
    $$('#leadTable input[data-lw]').forEach(el => {
      const [l, k] = el.dataset.lw.split('.');
      const dur = /^[pqrst]d$/.test(k);
      const base = dur ? k.slice(0, -1) : k;
      const r = TL.validate(base, get(state.data, 'leads.' + l + '.' + k), l, dur);
      el.classList.toggle('err', !!(r && r.lv === 'err')); el.classList.toggle('warn', !!(r && r.lv === 'warn'));
      if (r) out.push(r);
    });
    // coerenza tra derivazioni (Einthoven: II ≈ I + III sul QRS netto)
    const nq = l => TL.netQRS(state.data, l);
    const a = nq('I'), b = nq('II'), c = nq('III');
    if (a !== null && b !== null && c !== null && Math.abs(b - (a + c)) > 3) out.push({ lv: 'warn', msg: 'Legge di Einthoven: QRS netto II (' + fmt(b, 1) + ') ≠ I + III (' + fmt(a + c, 1) + '): controlla le ampiezze o il posizionamento degli elettrodi.' });
    const el = $('#leadValid'); if (el) el.innerHTML = out.slice(0, 12).map(r => '<div class="' + r.lv + '">' + (r.lv === 'err' ? '⛔ ' : '⚠️ ') + esc(r.msg) + '</div>').join('');
  }
  function onLeadInput(e) {
    const el = e.target; if (!el.dataset || !el.dataset.lw) return;
    const [l, k] = el.dataset.lw.split('.');
    const dur = leadMode === 'dur';
    let txt = el.value.replace(',', '.').replace(/[^0-9.\-]/g, '');
    if (e.type === 'change' && el.value !== txt.replace('.', ',')) el.value = txt.replace('.', ',');
    const p = 'leads.' + l + '.' + k;
    if (txt === '' || txt === '-' || txt === '.') set(state.data, p, txt === '' ? '' : get(state.data, p));
    else {
      const v = Number(txt); if (!Number.isFinite(v)) return;
      const std = dur ? Math.round(v) : Math.round(TL.toStd(v, leadMode, gainNow()) * 100) / 100;
      set(state.data, p, String(std));
    }
    markManual(p);
    el.classList.add('man');
    const n0 = num(get(state.data, p));
    if (k === 'st' || k === 'st60') { el.classList.toggle('pos', n0 > 0); el.classList.toggle('neg', n0 < 0); }
    if (l === 'V3' && k === 'st60') { /* la formula IVA usa anche lo ST60 di V3 della tabella */ }
    validateLeads();
    schedule();
  }
  function markManual(p) {
    state.data.manual = state.data.manual || {}; state.data.manual[p] = true;
    // 1.5.0 – REGISTRO DELLE CORREZIONI MANUALI rispetto alla lettura automatica (il referto si ricalcola al volo)
    const av = state.data.autoVals;
    if (av && state.data.refertoAuto) {
      const nv = get(state.data, p);
      const prev = Object.prototype.hasOwnProperty.call(av, p) ? av[p] : '(non letto)';
      const log = state.data.correzioni = state.data.correzioni || [];
      const last = log.length && log[log.length - 1].p === p ? log[log.length - 1] : null;
      if (last) { last.a = nv; last.quando = new Date().toISOString(); }
      else if (String(nv) !== String(prev)) log.push({ p, da: prev, a: nv, quando: new Date().toISOString() });
      if (state.data.lowConf) delete state.data.lowConf[p];
    }
    markLowConf();
  }
  /* 1.9.1 (Cimox, casi 29 e 30: 13–14 valori gialli e «bassa affidabilità» su foto leggibili): con foto di buona qualità (≥ 80/100,
     lettura non «bassa») NON sono evidenziati i valori che dalla foto sono sempre stimati (PR, P, QRS, QT globali, asse calcolato,
     P riconosciute in II, piccole q < 1 mm): restano in giallo le incertezze vere (tracce sovrapposte, R/S variabili, PR/P incoerenti
     o fuori intervallo, asse non proposto, Q ≥ 1 mm, pattern proposti). I valori restano «da foto» per i criteri (d.lowConf invariato). */
  const LC_GENERIC = { 'intervalli.pr': /^PR dalla foto: verificare$/, 'intervalli.p': /^Durata P dalla foto: verificare/, 'intervalli.qrs': /^QRS dalla foto \(tende/, 'intervalli.qt': /^QT dalla foto \(fine/, 'asse.gradi': /^asse calcolato dalla foto$/, 'ritmo.ondeP': /^P riconosciute automaticamente$/ };
  function lcShown(p, msg) {
    if (!msg) return false;
    const cf = state.data.autoConf || {};
    if (!(cf.foto && cf.q != null && cf.q >= 80 && cf.livello !== 'bassa' && cf.livello !== 'insufficiente')) return true;
    const g = LC_GENERIC[p]; if (g && g.test(String(msg))) return false;
    if (/^leads\.[^.]+\.q$/.test(p) && /^Q letta dalla foto/.test(String(msg))) { const v = num(get(state.data, p)); if (v !== null && v < 1) return false; }
    return true;
  }
  // evidenzia i campi a bassa affidabilità (lettura automatica) finché non vengono verificati/corretti
  function markLowConf() {
    const lc = state.data.lowConf || {}, man = state.data.manual || {};
    $$('[data-p]').forEach(el => { const p = el.dataset.p; const on = !!lc[p] && !man[p] && lcShown(p, lc[p]); el.classList.toggle('lowconf', on); if (on) el.title = 'Bassa affidabilità: ' + lc[p]; else if (el.title && /^Bassa affidabilità/.test(el.title)) el.title = ''; });
  }
  function renderAllForms() {
    renderFields($('#formTecnica'), FORM_TECNICA);
    renderFields($('#formPaziente'), FORM_PAZIENTE);
    renderCards($('#formRitmo'), FORM_RITMO);
    renderLeadTable();
    renderFields($('#formExtra'), FORM_EXTRA);
    renderCards($('#formPattern'), FORM_PATTERN);
    renderFields($('#formNote'), [
      { p: 'operatore', t: 'txt', l: 'Operatore' },
      { p: 'note', t: 'area', l: 'Note cliniche / conclusioni' }
    ]);
    markLowConf();
  }

  // binding generico
  document.addEventListener('input', onField);
  document.addEventListener('change', onField);
  document.addEventListener('input', onLeadInput);
  document.addEventListener('change', onLeadInput);
  document.addEventListener('focusin', e => { if (e.target.dataset && e.target.dataset.lw) lastLeadInput = e.target; });
  // campi che, se modificati a mano, prevalgono sulla lettura automatica
  const MANUAL_RE = /^(leads\.|intervalli\.|extra\.|asse\.gradi|ritmo\.(fc|rr|pp|fcAtriale|rp))/;
  function onField(e) {
    const el = e.target; const p = el.dataset && el.dataset.p; if (!p) return;
    let v;
    if (el.type === 'checkbox') v = el.checked;
    else if (el.dataset.num) v = el.value.replace(',', '.').replace(/[^0-9.\-]/g, '');
    else v = el.value;
    if (el.dataset.num && el.value !== v && e.type === 'change') el.value = v;
    set(state.data, p, v);
    if (e.isTrusted && MANUAL_RE.test(p)) markManual(p);
    // stesso campo presente in più schede (es. QT nel calcolatore QTc): sincronizza le copie
    $$('[data-p="' + p + '"]').forEach(o => { if (o !== el && o.type !== 'checkbox' && document.activeElement !== o) o.value = v; });
    if (p.startsWith('leads.') && /\.st(60)?$/.test(p)) { const n = num(v); el.classList.toggle('pos', n > 0); el.classList.toggle('neg', n < 0); }
    if (p.startsWith('tecnica.')) { updateCalStatus(); if (p === 'tecnica.guadagno' && leadMode === 'carta') renderLeadTable(); }
    if (p.startsWith('leads.') && !el.closest('#leadTable')) refreshLeadCell(p);
    schedule();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pm]'); if (!b) return;
    e.preventDefault();
    const p = b.dataset.pm; const n = num(get(state.data, p)); if (n === null) return;
    set(state.data, p, String(-n));
    const inp = document.querySelector('[data-p="' + p + '"]'); if (inp) { inp.value = String(-n); inp.classList.toggle('pos', -n > 0); inp.classList.toggle('neg', -n < 0); }
    schedule();
  });
  function setFieldRaw(p, v) { setField(p, v); }
  function setField(p, v) {
    set(state.data, p, v);
    $$('[data-p="' + p + '"]').forEach(el => { if (el.type === 'checkbox') el.checked = !!v; else el.value = v; if (/\.st(60)?$/.test(p)) { const n = num(v); el.classList.toggle('pos', n > 0); el.classList.toggle('neg', n < 0); } });
    if (p.startsWith('leads.')) refreshLeadCell(p);
    schedule();
  }
  function refreshLeadCell(p) {
    const m = p.match(/^leads\.([^.]+)\.([a-z0-9]+)$/); if (!m) return;
    const el = document.querySelector('#leadTable [data-lw="' + m[1] + '.' + m[2] + '"]'); if (!el) return;
    el.value = leadCellVal(m[1], m[2]);
    const n0 = num(get(state.data, p)); if (m[2] === 'st' || m[2] === 'st60') { el.classList.toggle('pos', n0 > 0); el.classList.toggle('neg', n0 < 0); }
    el.classList.toggle('man', !!(state.data.manual || {})[p]);
    validateLeads();
  }
  // modalità della tabella delle onde e cambio di segno
  $('#leadMode').addEventListener('click', e => { const b = e.target.closest('[data-lm]'); if (!b) return; leadMode = b.dataset.lm; $$('#leadMode button').forEach(x => x.classList.toggle('active', x === b)); renderLeadTable(); });
  $('#leadSign').onclick = () => {
    const el = lastLeadInput; if (!el || !document.body.contains(el)) return toast('Tocca prima una casella della tabella');
    const v = num(el.value); if (v === null || v === 0) return;
    el.value = String(-v).replace('.', ','); el.dispatchEvent(new Event('input', { bubbles: true })); el.focus();
  };

  /* =====================================================================
     ANALISI + AUTOSALVATAGGIO
     ===================================================================== */
  let tmr = null;
  function schedule() { clearTimeout(tmr); tmr = setTimeout(() => { analyze(); persist(); }, 250); }
  function analyze() {
    try { state.result = C.analizza(state.data); } catch (err) { console.error(err); toast('Errore di analisi: ' + err.message); return; }
    renderReport();
    const s = state.result.sintesi;
    const chip = $('#statusChip');
    // 1.6.0: chip come la barra della schermata iniziale (basso / non conclusivo / alto), senza «da verificare»
    const ov = omiView(state.result);
    chip.className = 'chip ' + (!ov ? '' : ov.lvl === 'a' ? 'crit' : ov.lvl === 'n' ? 'alto' : 'norm');
    chip.textContent = 'STEMI: ' + (!ov ? '—' : ov.lvl === 'a' ? 'alto' : ov.lvl === 'n' ? 'non concl.' : 'basso');
    void s;
    renderHome();
    const b = $('#critBadge'); b.textContent = s.critici; b.classList.toggle('hidden', !s.critici);
  }
  function persist() {
    try { localStorage.setItem(LS_CASE, JSON.stringify({ data: state.data, rMarks: state.rMarks, pMarks: state.pMarks, enh: state.enh, overlay: state.overlay, auto: state.auto })); } catch (e) { /* quota */ }
  }

  /* =====================================================================
     REFERTO
     ===================================================================== */
  const OMI_STYLE = {
    'positivo': ['omi-pos', 'OMI / STEMI(-equivalente) RILEVATO', 'Pattern di occlusione coronarica acuta: valutare attivazione immediata del percorso STEMI.'],
    'NSTEMI ad alto rischio': ['omi-nst', 'NSTEMI AD ALTO RISCHIO', 'Ischemia subendocardica o riperfusione (Wellens): strategia invasiva precoce.'],
    'negativo': ['omi-neg', 'NESSUN SEGNO DI STEMI · STEMI-EQUIVALENTE · OMI · NSTEMI', 'Nessun criterio di occlusione nelle derivazioni inserite. Non esclude SCA: troponina ed ECG seriati.'],
    'non valutabile': ['omi-nv', 'IN ATTESA DEL TRACCIATO', 'Carica una foto, uno screenshot o il PDF dell\'ECG: lettura e referto sono automatici (poi verifica). In alternativa inserisci le misure a mano.'],
    'nessun criterio': ['omi-nv', 'NESSUN CRITERIO OMI NELLE DERIVAZIONI LETTE', ''],
    'lettura non affidabile': ['omi-nv', 'NON CONCLUSIVO: ST NON LEGGIBILE DALLA FOTO', 'Lo ST non è stato letto in modo affidabile: misuralo con lo strumento «ST» nella pagina Modifica oppure rifai la foto. Se la clinica è suggestiva: ECG ripetuto e valutazione medica immediata.'],
    'sospetto (da verificare)': ['omi-pos', 'SEGNI DI STEMI / OMI (STEMI-EQUIVALENTE)', 'Criteri OMI/STEMI soddisfatti dai valori letti automaticamente. Se la clinica è suggestiva non attendere: valutazione medica immediata e attivazione del percorso STEMI secondo il protocollo locale. Le misure (J e J+60) si possono controllare nella pagina Modifica.']
  };
  function measureRows(m, d) {
    const rows = [
      ['Frequenza cardiaca', fmt(m.fc) + (m.fc ? ' /min' : '')],
      ['Intervallo RR', m.rr ? fmt(m.rr) + ' ms' + (m.rrStats && m.rrStats.n > 2 ? ' (min ' + fmt(m.rrStats.min) + ' – max ' + fmt(m.rrStats.max) + ')' : '') : '—'],
      ['Intervallo PP / FC atriale', (m.pp ? fmt(m.pp) + ' ms' : '—') + (m.fcAtriale ? ' / ' + fmt(m.fcAtriale) + ' /min' : '')],
      // 1.6.3: valori letti dalla foto ma non usati per la diagnosi (es. P ≥ 120 ms, PR con foto di qualità < 70) → «≈»
      ['Onda P', m.p ? fmt(m.p) + ' ms' : ((d || {}).autoMisFoto || {}).p ? (d.autoMisFoto.p < 150 ? '≈ ' + fmt(d.autoMisFoto.p) + ' ms (dalla foto, non usato: da misurare)' : '— (dalla foto non attendibile: misurala con lo strumento «Durata P»)') : '—'], // 1.9.3 (Daily ECG 33): P ≈ 170 ms implausibile non mostrata
      ['PR', m.pr ? fmt(m.pr) + ' ms' : ((d || {}).autoMisFoto || {}).pr ? '≈ ' + fmt(d.autoMisFoto.pr) + ' ms (dalla foto, non usato: da misurare)' : '—'],
      ['QRS', m.qrs ? fmt(m.qrs) + ' ms' : '—'],
      ['QT', m.qt ? fmt(m.qt) + ' ms' : '—'],
      ['QTc Framingham', m.qtcFramingham ? fmt(m.qtcFramingham) + ' ms' : '—'],
      ['QTc Bazett / Fridericia', m.qtcBazett ? fmt(m.qtcBazett) + ' / ' + fmt(m.qtcFridericia) + ' ms' : '—'],
      ['Asse QRS', m.asse != null ? fmt(m.asse) + '°' : '—'],
      ['PTFV1', m.ptfv1 != null ? fmt(m.ptfv1, 3) + ' mm·s' : '—']
    ];
    if (m.qtcModificato) rows.splice(9, 0, ['QTc (QT modificato, QRS largo)', fmt(m.qtcModificato) + ' ms']);
    return rows;
  }
  // 1.6.1: funzione ventricolare nella pagina del referto (richiesta di Cimox 30/11: non nella schermata iniziale)
  /* 1.8.3 – MODULO «ONDA T» (richiesta di Cimox del 22/12): classe automatica con spiegazione, scala delle classi, segni da
     confrontare, DD, azioni, tabella per derivazione (T, T/QRS, forma, posizione del picco, giudizio) e criteri */
  function ondaTHTML(o, wrap) {
    if (!o) return '';
    const CL = [['normale', 'T normale'], ['variante', 'Variante normale'], ['aspecifiche', 'Aspecifiche'], ['patologiche', 'Patologiche'], ['iperacute', 'Iperacute']];
    const pct = x => x == null ? '—' : Math.round(x * 100) + '%';
    let h = (wrap === 'card' ? '<div class="card" id="ondaTCard"><h3>🌊 Onda T <span class="pm-sec-tag">classificazione automatica</span></h3>' : '<div class="pm-sec">Onda T <span class="pm-sec-tag">classificazione automatica</span></div><div class="pm-box" id="ondaTBox"><div class="pm-in">');
    h += '<div class="t-head"><i class="dot ' + esc(o.livCol) + '"></i><b>' + esc(o.etichetta) + '</b></div>';
    if (o.titolo) h += '<div class="pm-sub t-tit">' + esc(o.titolo) + '</div>';
    h += '<div class="t-scale" aria-label="Classi dell\'onda T">' + CL.map(c => '<span class="' + c[0] + (o.classe === c[0] ? ' on' : '') + '">' + c[1] + '</span>').join('') + '</div>';
    if (o.classe === 'secondarie' || o.classe === 'nv') h += '<div class="pm-sub">' + (o.classe === 'secondarie' ? 'Classe a parte: alterazioni SECONDARIE al disturbo della depolarizzazione.' : 'Classificazione non possibile con le derivazioni lette.') + '</div>';
    h += '<div class="pm-sub"><b>Perché</b></div><ul class="lv-segni">' + o.spiegazione.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>';
    if (o.segni && o.segni.length) h += '<div class="pm-sub"><b>Da valutare / confrontare</b></div><ul class="lv-segni">' + o.segni.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>';
    if (o.dd && o.dd.length) h += '<div class="pm-sub"><b>Diagnosi differenziale</b></div><ul class="lv-segni">' + o.dd.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>';
    if (o.azioni && o.azioni.length) h += '<div class="pm-sub"><b>Cosa fare</b></div><ul class="lv-segni">' + o.azioni.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>';
    h += '<details class="t-det"><summary>Tabella per derivazione</summary><div class="lead-table-wrap"><table class="tw-table t-per"><tr><th></th><th>T mm</th><th>T/QRS</th><th>Forma</th><th>Picco*</th><th>Giudizio</th></tr>' +
      o.per.map(p => '<tr class="tc-' + esc(p.cls) + '"><td class="ln">' + p.l + '</td>' + (p.cls === 'nd' ? '<td colspan="5" class="hint">non letta</td>' :
        '<td>' + fmt(p.t, 1) + '</td><td>' + (p.rat != null ? fmt(p.rat, 2) : '—') + '</td><td>' + esc(p.morf) + (p.simm && Math.abs(p.t) >= 1 ? '<br><small>' + esc(p.simm) + '</small>' : '') + '</td><td>' + (Math.abs(p.t) >= 1 ? pct(p.sym) : '—') + '</td><td>' + esc(p.stato) + (p.nota ? '<br><small>' + esc(p.nota) + '</small>' : '') + '</td>') + '</tr>').join('') +
      '</table></div><p class="hint">* Picco = posizione del picco della T nell\'intervallo punto J – fine della T: T normale asimmetrica ≈ 70–80% (salita lenta, discesa rapida); T simmetrica ≤ 67% (definizione delle T iperacute, Meyers/Smith 2025). T/QRS = ampiezza della T / ampiezza totale del QRS. Le ampiezze si correggono nella scheda Derivazioni.</p></details>';
    h += '<details class="t-det"><summary>Criteri e fonti</summary><ul class="refs">' +
      '<li><b>T normale</b>: positiva in I, II, V3–V6; negativa in aVR; variabile in aVL, III, V1; ampiezza massima in V2 ' + esc(o.soglie.limTxt) + '; T ≥ 10% della R; asimmetrica.</li>' +
      '<li><b>Variante normale</b>: T ampie ma asimmetriche e proporzionate al QRS (T/QRS &lt; 0,75), ripolarizzazione precoce, pattern giovanile (T negative V1–V3 sotto i 16 anni), T negative limitate a V1–V2.</li>' +
      '<li><b>Alterazioni aspecifiche</b>: T piatte (±1 mm; ±0,5 mm dalla foto) o basse (&lt; 10% della R) in ≥ 2 derivazioni tra I, II, V4–V6 (aVL solo a supporto), T negative minori isolate, ST minore, senza causa specifica.</li>' +
      '<li><b>T patologiche</b>: T negative ≥ 1 mm in ≥ 2 contigue con R prominente (IV UDMI), T negative anteriori V2–V4 con QRS stretto, Wellens, T negative profonde (≥ 5 mm) o giganti (≥ 10 mm), iperkaliemia, onde U, digitale, sovraccarico destro, Brugada.</li>' +
      '<li><b>T iperacute</b>: ≥ 2 contigue con T voluminosa e simmetrica — soglie operative di ECGcheck (non validate): T ≥ ' + o.soglie.tmorf.tLimb + ' mm periferiche / ≥ ' + o.soglie.tmorf.tPrec + ' mm precordiali, T/QRS ≥ ' + fmt(o.soglie.tmorf.rat, 2) + ', area/QRS ≥ ' + o.soglie.tmorf.mag + ' ms, picco ≤ 67% (≤ 72% dalla foto), QRS ≤ 110 ms, non aVR né V1; oppure pattern de Winter / T iperacute indicate.</li>' +
      '<li><b>Alterazioni secondarie</b>: QRS ≥ 120 ms, blocchi di branca, stimolazione, WPW, strain da IVS (T discordanti attese).</li>' +
      o.fonti.map(f => '<li class="hint">' + esc(f) + '</li>').join('') + '</ul></details>';
    h += '<div class="actions"><button class="btn sm" data-critsec="ondat">📘 Criteri dell\'onda T</button><button class="btn sm" data-goto="calc">🌊 Calcolatore Onda T</button></div>';
    h += wrap === 'card' ? '</div>' : '</div></div>';
    return h;
  }
  /* 1.9.0 – modulo «Aritmie» (richiesta di Cimox del 27/12): albero decisionale del ritmo, catalogo delle aritmie con stato,
     criteri validati e fonti; diagnosi differenziale automatica della tachicardia a QRS largo (Brugada, Vereckei, Pava, Basilea,
     VT score, Wellens) con i valori misurati dalla lettura (auto) o inseriti a mano (scheda Ritmo) */
  const AR_ST = { presente: ['presente', 'alto'], probabile: ['probabile', 'alto'], possibile: ['possibile', 'moderato'], assente: ['esclusa', 'normale'], nv: ['non valutabile', 'info'] };
  function tclHTML(T, full) {
    if (!T) return '';
    const ic = v => v === true ? '✔' : v === false ? '✖' : '–';
    const crit = x => '<div class="ar-c ' + (x.v === true ? 'si' : x.v === false ? 'no' : 'nd') + '">' + ic(x.v) + ' ' + esc(x.lab) + (x.val ? ' <small>' + esc(x.val) + (x.src && x.src !== '—' ? ' · ' + esc(x.src) : '') + '</small>' : '') + '</div>';
    let h = '<div class="ar-tcl ar-' + T.esito + '"><b>' + esc(T.titolo) + '</b>' + (T.tipo ? '<br><small>Morfologia tipo ' + esc(T.tipo) + '</small>' : '') + '</div>';
    h += '<div class="lead-table-wrap"><table class="tw-table ar-alg"><tr><th>Algoritmo</th><th>Esito</th>' + (full ? '<th>Criteri (in ordine)</th>' : '') + '</tr>' +
      T.alg.map(a => '<tr><td><b>' + esc(a.nome) + '</b>' + (a.punti ? '<br><small>' + esc(a.punti) + '</small>' : '') + '</td><td class="ar-e ar-' + a.esito + '">' + (a.esito === 'TV' ? 'TV' : a.esito === 'TSV' ? 'TSV' : 'n.c.') + '</td>' +
        (full ? '<td>' + a.passi.map(crit).join('') + '<small class="hint">' + esc(a.ref) + '</small></td>' : '') + '</tr>').join('') + '</table></div>';
    if (full) {
      h += '<div class="pm-sub"><b>Altri criteri specifici di TV</b></div>' + T.extra.map(crit).join('');
      if (T.sotto) h += '<div class="pm-sub"><b>' + esc(T.sotto.titolo) + '</b></div><ul class="lv-segni">' + T.sotto.dettagli.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul><p class="hint">' + esc(T.sotto.ref) + '</p>';
      h += '<p class="hint">TV = l\'algoritmo indica tachicardia ventricolare; TSV = criteri di TV assenti; n.c. = un passo non è valutabile dalla lettura. «auto» = misurato dalla foto/PDF (errore ± 10–20 ms), «manuale» = inserito nella scheda Ritmo (prevale). ' +
        'In caso di dubbio trattare come TV (ESC 2022); i criteri dissociazione AV e battiti di cattura/fusione vanno cercati a occhio sul tracciato.</p>' +
        '<div class="actions"><button class="btn sm" data-goto="ritmo">✏️ Modifica i criteri (scheda Ritmo)</button></div>';
    }
    return h;
  }
  function aritmieHTML(A, mode) {
    if (!A) return '';
    const dot = l => '<i class="dot ' + esc(l || 'info') + '"></i>';
    const pres = A.catalogo.filter(c => c.stato === 'presente' || c.stato === 'probabile' || c.stato === 'possibile');
    const nEx = A.catalogo.filter(c => c.stato === 'assente').length, nNv = A.catalogo.filter(c => c.stato === 'nv').length;
    let h = '';
    if (mode === 'home' || mode === 'card') {
      h += mode === 'card' ? '<div class="card" id="aritCard"><h3>🫀 Ritmo e aritmie <span class="pm-sec-tag">diagnosi automatica</span></h3>' : '<div class="pm-sec">Ritmo e aritmie <span class="pm-sec-tag">diagnosi automatica</span></div><div class="pm-box" id="aritBox">';
      h += '<div class="t-head">' + dot(A.livello) + '<b>' + esc(cleanT(A.principale)) + '</b></div>';
      h += '<div class="kv ar-kv">' + A.albero.map(s => '<b>' + esc(s.passo) + '</b><span>' + esc(s.valore) + '</span>').join('') + '</div>';
      if (pres.length) h += '<div class="pm-sub"><b>Aritmie e disturbi riconosciuti</b></div><ul class="lv-segni">' + pres.map(c => '<li><span class="ar-st ar-' + c.stato + '">' + esc(AR_ST[c.stato][0]) + '</span> <b>' + esc(c.nome) + '</b> – ' + esc(c.motivo) + '</li>').join('') + '</ul>';
      if (A.tcl) h += '<div class="pm-sub"><b>Tachicardia a QRS largo</b></div>' + tclHTML(A.tcl, false);
      h += '<div class="pm-sub">' + nEx + ' aritmie escluse, ' + nNv + ' non valutabili dalla lettura' + (A.foto ? ' (onde P non condotte/dissociate e onde F/f da confermare sul tracciato)' : '') + '.</div>';
      h += '<div class="actions"><button class="btn sm" data-goto="arit">🫀 Tutte le aritmie e i criteri</button><button class="btn sm" data-critsec="aritmie">📘 Criteri</button></div>';
      h += mode === 'card' ? '</div>' : '</div>';
      return h;
    }
    // pagina completa
    h += '<div class="card"><h3>🫀 Aritmie: diagnosi automatica e criteri validati</h3><div class="t-head">' + dot(A.livello) + '<b>' + esc(cleanT(A.principale)) + '</b></div>' + (A.nota ? '<p class="hint">' + esc(A.nota) + '</p>' : '') + '</div>';
    h += '<div class="card"><h3>Albero decisionale</h3><ol class="ar-tree">' + A.albero.map(s => '<li><b>' + esc(s.passo) + '</b>: ' + esc(s.valore) + ' <small class="hint">(' + esc(s.src) + ')</small><br><small class="hint">' + esc(s.nota) + '</small></li>').join('') + '</ol></div>';
    h += '<div class="card"><h3>Tachicardia a QRS largo: TV o TSV?</h3>' + (A.tcl ? tclHTML(A.tcl, true) : '<p class="hint">La diagnosi differenziale automatica si attiva con QRS ≥ 120 ms e FC > 100/min senza P sinusali condotte 1:1. Algoritmi: Brugada 1991, Vereckei aVR 2008, Pava 2010, Basilea 2022, VT score 2016, Wellens.</p>') + '</div>';
    A.gruppi.forEach(g => {
      const it = A.catalogo.filter(c => c.gruppo === g); if (!it.length) return;
      h += '<div class="card"><h3>' + esc(g) + '</h3>' + it.map(c => '<details class="ar-it"><summary><span class="ar-st ar-' + c.stato + '">' + esc(AR_ST[c.stato][0]) + '</span> <b>' + c.n + '. ' + esc(c.nome) + '</b><br><small>' + esc(c.motivo) + '</small></summary>' +
        '<ul class="lv-segni">' + c.criteri.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul><p class="hint">Fonti: ' + esc(c.ref) + '</p></details>').join('') + '</div>';
    });
    h += '<div class="card"><p class="hint">Stato: <b>presente/probabile</b> = criteri soddisfatti dai valori letti o inseriti; <b>possibile</b> = criteri parziali; <b>esclusa</b> = criteri non soddisfatti su questo tracciato (10 s); <b>non valutabile</b> = servono dati non misurabili dalla lettura automatica (inseriscili nella scheda Ritmo). La diagnosi definitiva resta clinica.</p>' +
      '<div class="actions"><button class="btn sm" data-goto="ritmo">💓 Scheda Ritmo</button><button class="btn sm" data-critsec="aritmie">📘 Criteri delle aritmie</button></div></div>';
    return h;
  }
  function renderAritPage() { const el = $('#aritPage'); if (!el) return; const res = state.result || C.analizza(state.data); el.innerHTML = aritmieHTML(res.aritmie, 'page'); }
  function lvCardHTML(res, d) {
    const lv = window.ECGLV ? window.ECGLV.stima(res, d) : null; if (!lv) return '';
    let h = '<div class="card" id="lvCard"><h3>Funzione ventricolare sinistra <span class="pm-sec-tag">stima ECG a regole</span></h3>';
    if (lv.eco) {
      h += '<div class="pm-title" style="font-size:18px">' + esc(lv.eco.titolo) + '</div>';
      h += '<div class="lv-bands"><div class="rid' + (lv.eco.cat === 'ridotta' ? ' on' : '') + '">&lt; 50%<small>Ridotta (HFrEF)</small></div><div' + (lv.eco.cat === 'conservata' ? ' class="on"' : '') + '>≥ 50%<small>Conservata</small></div></div>';
      h += '<p class="hint">' + esc(lv.eco.nota) + '</p><hr class="sep">';
    }
    const e = lv.ecg;
    h += '<span class="lv-chip lv-' + e.cat + '">' + esc(LV_LBL[e.cat] || e.cat) + '</span><div><b>' + esc(e.titolo) + '</b></div>';
    if (e.segni.length) h += '<ul class="lv-segni">' + e.segni.map(x => '<li>' + esc(x.nome) + '</li>').join('') + '</ul>';
    h += '<p class="hint">' + esc(e.testo) + '</p>';
    h += '<label class="lv-eco">FEVS da ecocardiogramma <input data-p="fevs" data-num="1" inputmode="decimal" placeholder="%" value="' + esc(d.fevs || '') + '" aria-label="FEVS da ecocardiogramma"> %</label>';
    h += '<p class="hint">Stima indiretta dai reperti dell\'ECG, non una misura della FE (l\'ECG a regole non può stimare la frazione di eiezione come i modelli di intelligenza artificiale). ' + esc(lv.fonti) + '.</p></div>';
    return h;
  }
  function renderReport() {
    const res = state.result; if (!res) return;
    const ae0 = document.activeElement;
    if (ae0 && ae0.closest && ae0.closest('#reportView') && ae0.tagName === 'INPUT') { state.repDirty = true; return; }
    state.repDirty = false;
    const d = state.data, m = res.misure, s = res.sintesi;
    let os = OMI_STYLE[s.omi] || OMI_STYLE['non valutabile'];
    if (s.omi === 'nessun criterio') os = [os[0], 'NESSUN CRITERIO OMI NELLE ' + s.nLette + '/12 DERIVAZIONI LETTE', (s.nonLette && s.nonLette.length ? 'Non lette: ' + s.nonLette.join(', ') + '. ' : '') + 'NON esclude un OMI: un\'occlusione può essere visibile solo nelle derivazioni non lette. Troponina ed ECG seriati se sintomi.'];
    if (s.omi === 'negativo') os = [os[0], os[1] + ' (12/12 derivazioni)', os[2]];
    let h = '';
    // 1.5.3: conclusione immediata in testa al referto (diagnosi principali), da confermare o correggere
    if (s.conclusione && s.conclusione.length && (d.autoApplied || !d.refertoAuto)) h += '<div class="card" id="conclusione"><h3>Conclusione</h3><ol>' + s.conclusione.map(t => '<li><b>' + esc(cleanT(t)) + '</b></li>').join('') + '</ol></div>';
    // 1.3.4: lettura automatica eseguita ma valori non ancora applicati → il referto resterebbe vuoto
    if (d.refertoAuto && d.autoConf) {
      const cf = d.autoConf, af = s.affidabilita || {};
      const badge = v => '<span class="conf conf-' + (v || 'bassa') + '">' + esc(v || '—') + '</span>';
      const lc = Object.keys(d.lowConf || {}).filter(p => !(d.manual || {})[p] && lcShown(p, d.lowConf[p]));
      h += '<div class="qbox ' + (cf.livello === 'insufficiente' ? 'q-critico' : 'q-moderato') + '" id="autoBanner"><b>🤖 Lettura automatica</b> (' + (d.refertoAuto.src === 'foto' ? 'foto/screenshot' : 'PDF') + ')' +
        '<div class="kv"><b>Lettura</b><span>' + badge(cf.livello) + (cf.motivo ? ' ' + esc(cf.motivo) : '') + '</span><b>Ritmo</b><span>' + badge(af.ritmo || cf.ritmo) + '</span><b>Asse</b><span>' + badge(af.asse || cf.asse) + '</span><b>OMI</b><span>' + badge(af.omi) + ' ' + s.nLette + '/12 derivazioni con ST</span></div>' +
        (lc.length ? '<p class="hint">Valori a bassa affidabilità (evidenziati in giallo nelle schede): ' + lc.slice(0, 14).map(p => esc(p.replace(/^leads\./, '').replace(/^intervalli\./, '').replace(/^ritmo\./, ''))).join(', ') + (lc.length > 14 ? '…' : '') + '. Correggili nelle schede Derivazioni/Ritmo o con calibro e strumenti: il referto si ricalcola subito.</p>' : '') +
        ((d.correzioni || []).length ? '<details><summary class="hint">Correzioni manuali (' + d.correzioni.length + ')</summary><ul>' + d.correzioni.map(c => '<li>' + esc(c.p) + ': ' + esc(c.da) + ' → ' + esc(c.a) + '</li>').join('') + '</ul></details>' : '') +
        (state.preAuto ? '<div class="actions"><button class="btn sm" id="repUndo">↩️ Annulla lettura automatica</button></div>' : '') + '</div>';
    }
    if (state.auto && state.auto.ok && !d.autoApplied) h += '<div class="qbox q-moderato"><b>🤖 Lettura automatica pronta, ma non ancora applicata.</b><br>Il referto usa solo i valori applicati: senza «Applica» ritmo e misure restano vuoti.' + (state.auto.rhythm && state.auto.rhythm.hr ? ' Letti: FC ' + Math.round(state.auto.rhythm.hr) + '/min, ' + Object.keys(state.auto.leads || {}).length + '/12 derivazioni.' : '') + '<div class="actions"><button class="btn sm primary" id="repApply">✅ Applica i valori letti</button></div></div>';
    if (false) h += '<div class="qbox q-critico"><b>⚠️ REFERTO PROVVISORIO – misure lette automaticamente dalla foto, non ancora verificate.</b><br>La lettura delle foto può sbagliare onde P, durata del QRS, asse e ampiezze (soprattutto con voltaggi alti o foto non frontali). Confronta sul tracciato e con i valori stampati dall\'elettrocardiografo, correggi nelle schede Ritmo e Derivazioni, poi conferma.<div class="actions"><button class="btn sm primary" id="verifyFoto">✔ Ho verificato e corretto le misure</button></div></div>';
    h += '<div class="omi-card ' + os[0] + '"><div class="lbl">Modulo OMI (criteri validati)</div><div class="val">' + os[1] + '</div><div class="sub">' + os[2] + '</div></div>';
    h += '<div class="card"><div class="kv"><b>Ritmo</b><span>' + esc(cleanT(s.ritmo)) + '</span><b>Paziente</b><span>' + esc([d.paziente.codice, d.paziente.eta ? d.paziente.eta + ' anni' : '', d.paziente.sesso].filter(Boolean).join(' · ') || '—') + '</span><b>Data</b><span>' + nowStr() + '</span></div></div>';
    if (state.imgUrl) h += '<div class="card"><h3>Tracciato</h3><img class="report-img" src="' + state.imgUrl + '" alt="ECG"></div>';
    h += '<div class="card"><h3>Misure</h3><table class="meas">' + measureRows(m, d).map(r => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') + '</table></div>';
    h += lvCardHTML(res, d);
    h += aritmieHTML(res.aritmie, 'card');
    h += ondaTHTML(res.ondaT, 'card');
    const cats = {};
    res.reperti.forEach(f => { (cats[f.cat] = cats[f.cat] || []).push(f); });
    const order = Object.values(C.CAT);
    h += '<div class="card"><h3>Reperti</h3><div class="legend"><span><i class="dot critico"></i>critico</span><span><i class="dot alto"></i>rilevante</span><span><i class="dot moderato"></i>anomalia</span><span><i class="dot normale"></i>normale</span><span><i class="dot info"></i>informativo</span></div>';
    if (!res.reperti.length) h += '<p class="hint">Nessun reperto: inserisci dati nelle schede Ritmo, Derivazioni e Pattern.</p>';
    order.forEach(cat => {
      if (!cats[cat]) return;
      h += '<h4>' + esc(cat) + '</h4>';
      cats[cat].forEach(f => {
        h += '<div class="fnd"><i class="dot ' + f.livello + '"></i><div><b>' + esc(f.titolo) + '</b>' +
          (f.tabella ? '<div class="tblwrap"><table class="crit-tab"><thead><tr>' + (f.tabCols || ['Criterio', 'Misura', 'Soglia', 'Esito']).map(c => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' + f.tabella.map(r => '<tr' + (/^(POSITIVO|PREVALE|NON ESCLUDIBILE|NON VALUTABILE|PIÙ PROBABILE)/.test(r.esito) ? ' class="pos"' : '') + '><td>' + esc(r.nome) + '<br><span class="hint">' + esc(r.fonte) + '</span></td><td>' + esc(r.valore) + '</td><td>' + esc(r.soglia) + '</td><td><b>' + esc(r.esito) + '</b></td></tr>').join('') + '</tbody></table></div><ul>' + f.dettagli.slice(f.tabella.length).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' :
            f.dettagli.length ? '<ul>' + f.dettagli.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') +
          (f.azione ? '<div class="act">➜ ' + esc(f.azione) + '</div>' : '') +
          (window.ECGDdx && ['critico', 'alto', 'moderato'].includes(f.livello) && f.cat !== C.CAT.QUALITA ? window.ECGDdx.html(f.id, f.cat) : '') +
          (f.rif ? '<div class="ref">' + esc(f.rif) + '</div>' : '') + '</div></div>';
      });
    });
    h += '<div class="disclaimer">Interpretazione assistita da regole su misure inserite dall\'operatore. Strumento didattico, NON dispositivo medico (MDR 2017/745): non sostituisce la refertazione medica né il giudizio clinico. Criteri v' + C.META.criteriaVersion + '.</div></div>';
    $('#reportView').innerHTML = h;
    const ra = $('#repApply'); if (ra) ra.onclick = () => applyAuto(true);
    const ru = $('#repUndo'); if (ru) ru.onclick = undoAuto;
    const vb = $('#verifyFoto'); if (vb) vb.onclick = () => { delete state.data.fotoDaVerificare; persist(); analyze(); toast('Misure confermate dall\'operatore.'); };
  }


  /* =====================================================================
     1.6.0 – SCHERMATA INIZIALE STILE PMCARDIO (richiesta di Cimox del 30/11/2026)
     Tracciato «Visualizzazione / Originale», poi subito l'interpretazione automatica (STEMI/OMI con
     barra basso / non conclusivo / alto, funzione ventricolare, valutazione complessiva, misure),
     senza diciture «da verificare / da confermare»; la modifica manuale è una pagina a parte.
     ===================================================================== */
  // titoli dei reperti senza le diciture di verifica (restano «possibile», «sospetto», «probabile»)
  function cleanT(t) {
    return String(t == null ? '' : t)
      .replace(/^SOSPETTO da verificare – /, '')
      .replace(/\s*–\s*onde P da verificare\s*$/, '')
      .replace(/\s*–\s*da (verificare|confermare)\b/g, '')
      .replace(/\s*\((da verificare|da confermare)\)/g, '')
      .replace(/:\s*verifica\)/g, ')')
      .replace(/\s*[–:]\s*verifica\s*$/, '')
      .replace(/\s{2,}/g, ' ').trim();
  }
  // 1.6.1 (richiesta di Cimox 30/11): tipo di infarto (STEMI / STEMI-equivalente / OMI / NSTEMI), area e coronaria
  const OMI_TIPO = { stemi: 'STEMI', 'post-v7': 'STEMI', 'smith-sgarbossa': 'STEMI-equivalente', barcelona: 'STEMI-equivalente', 'stdmax-v14': 'STEMI-equivalente', aslanger: 'STEMI-equivalente', dewinter: 'STEMI-equivalente', iperacute: 'STEMI-equivalente' };
  const TIPI = ['STEMI', 'STEMI-equivalente', 'OMI', 'NSTEMI'];
  function tipoOf(f) {
    if (f.tag === 'nstemi') return 'NSTEMI';
    const t = cleanT(f.titolo);
    return OMI_TIPO[f.id] || (/^STEMI-equivalente/i.test(t) ? 'STEMI-equivalente' : /^STEMI\b/.test(t) ? 'STEMI' : 'OMI');
  }
  function omiView(res) {
    if (!res || !res.sintesi) return null;
    const s = res.sintesi, R = res.reperti || [];
    const omiF = R.filter(f => f.tag === 'omi'), nst = R.filter(f => f.tag === 'nstemi'), sosp = R.filter(f => f.tag === 'omiSosp');
    const nonLette = s.nonLette || [];
    let lvl, title, area = null, coronaria = null, conf = null, motivo = null;
    if (omiF.length || nst.length) {
      lvl = 'a';
      const pres = omiF.concat(nst).map(tipoOf);
      title = TIPI.filter(t => pres.indexOf(t) >= 0).join(' · ');
      if (s.arteria) { area = s.arteria.territorio; coronaria = s.arteria.arteria; conf = s.arteria.confidenza; }
      else if (nst.some(f => f.id === 'sei' || f.id === 'std')) area = 'Ischemia subendocardica diffusa (nessun territorio)';
    } else if (sosp.length) {
      lvl = 'n'; title = 'Possibile OMI – non conclusivo';
      // 1.7.3 (caso 25): STE sopra la soglia di voltaggio senza segni di occlusione (variante / pericardite più probabile)
      if (res.ctx && res.ctx.steVariante) { title = 'STE senza segni di occlusione – non conclusivo'; motivo = 'Criteri di voltaggio di STEMI soddisfatti, ma nessun segno di occlusione (' + res.ctx.steVariante.elementi.join('; ') + '): confronta con ECG precedenti, troponina hs seriata, ECG seriati, ecocardiogramma. L\'OMI non è escluso.'; }
    }
    // «basso» solo se nessuna coppia di derivazioni contigue è del tutto non letta (es. V2–V3: STEMI anteriore non escludibile)
    else if (s.omi === 'negativo' || (s.omi === 'nessun criterio' && s.nLette >= 8 && !(C.CONTIG || []).some(c => nonLette.indexOf(c[0]) >= 0 && nonLette.indexOf(c[1]) >= 0))) { lvl = 'b'; title = 'Nessun segno di STEMI · STEMI-equivalente · OMI · NSTEMI'; }
    else if (s.omi === 'non valutabile' && !state.auto) return null;
    else {
      lvl = 'n'; title = 'Non conclusivo';
      motivo = s.omi === 'lettura non affidabile' && !s.nLette ? 'La foto non permette di leggere lo ST in modo affidabile: rifai la foto oppure misura lo ST nella pagina Modifica.'
        : 'Lo ST non è stato letto dalla foto in ' + nonLette.join(', ') + ': un infarto visibile solo in queste derivazioni non si può escludere.' + (s.nLette ? ' Nelle ' + s.nLette + ' derivazioni lette: nessun segno di STEMI · STEMI-equivalente · OMI · NSTEMI.' : '');
    }
    const main = (omiF.length || nst.length ? omiF.concat(nst) : sosp).slice(0, 4).map(f => cleanT(f.titolo));
    const sub = [];
    if (lvl !== 'n' && s.nLette < 12 && s.nLette > 0) sub.push('ST valutato in ' + s.nLette + '/12 derivazioni' + (nonLette.length && nonLette.length <= 6 ? ' (non lette: ' + nonLette.join(', ') + ')' : ''));
    return { lvl, title, main, sub, area, coronaria, conf, motivo, nonLette, arteria: s.arteria || null };
  }
  /* ---------- 1.6.3: DERIVAZIONI CON LA LESIONE e CORONARIA COLPITA (richiesta di Cimox del 07/12) ----------
     Pannelli delle 12 derivazioni ricostruite dalla foto/PDF: nelle derivazioni con la lesione il tratto ST (J → J+80 ms)
     è evidenziato (rosso = sopraslivellamento, blu = sottoslivellamento) con il valore di ST misurato. Schema originale
     delle coronarie con l'arteria colpita probabile (culprit.js) e la confidenza QUALITATIVA dei criteri ECG (nessuna
     percentuale: le regole pubblicate non danno probabilità calibrate). */
  const LEAD_ORDER = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
  const TERR_LEADS = [[/inferior/i, ['II', 'III', 'aVF']], [/posterior/i, ['V1', 'V2', 'V3']], [/anterolateral|laterale alto|anterolaterale alto/i, ['I', 'aVL', 'V2', 'V3', 'V4', 'V5', 'V6']], [/anterior|apicale/i, ['V1', 'V2', 'V3', 'V4']], [/lateral/i, ['I', 'aVL', 'V5', 'V6']], [/tronco|diffus/i, ['aVR']]];
  function lesionLeads(res) {
    const out = {}; if (!res) return out;
    const R = res.reperti || [], s = res.sintesi || {}, cx = res.ctx || {};
    if (!R.some(f => f.tag === 'omi' || f.tag === 'nstemi' || f.tag === 'omiSosp')) return out;
    const les = cx.lesione || { ste: [], std: [] }, stv = cx.stv || {};
    (les.ste || []).forEach(l => { out[l] = 'ste'; });
    // sottoslivellamento: reciproco del territorio (≥ 0,5 mm), altrove solo se ≥ 1 mm; ischemia diffusa (tronco
    // comune, NSTEMI senza territorio) → tutte le derivazioni con STD ≥ 0,5 mm
    const terrTxt = s.arteria ? s.arteria.territorio || '' : '';
    const recip = [].concat.apply([], [[/inferior/i, ['I', 'aVL']], [/posterior/i, ['V1', 'V2', 'V3']], [/anterior|lateral/i, ['II', 'III', 'aVF']]].filter(x => x[0].test(terrTxt)).map(x => x[1]));
    const diffuse = !s.arteria || /tronco|diffus/i.test(terrTxt);
    (les.std || []).forEach(l => { if (!out[l] && (diffuse || recip.indexOf(l) >= 0 || (stv[l] != null && stv[l] <= -1))) out[l] = 'std'; });
    if (stv.aVR != null && stv.aVR >= 1) out.aVR = 'ste';
    // derivazione non letta tra derivazioni contigue con STE (reperti «STEMI probabile / non escludibile»)
    (s.nonLette || []).forEach(l => { if ((C.CONTIG || []).some(c => c.indexOf(l) >= 0 && out[c[0] === l ? c[1] : c[0]] === 'ste')) out[l] = 'nl'; });
    const terr = s.arteria ? [].concat.apply([], TERR_LEADS.filter(x => x[0].test(s.arteria.territorio || '')).map(x => x[1])) : [];
    // nel territorio dell'arteria colpita anche lo STE sotto la soglia STEMI (≥ 0,5 mm) fa parte della lesione
    // (Daily ECG del 07/12: STE III 1,3 mm, II 0,8, aVF 0,9 → II, III, aVF)
    terr.forEach(l => { if (!out[l] && l !== 'aVR' && stv[l] != null && stv[l] >= 0.5) out[l] = 'ste'; });
    // nessun valore di ST utilizzabile (es. Sgarbossa con BBS, T iperacute): derivazioni del territorio indicato
    if (!Object.keys(out).length) terr.forEach(l => { out[l] = 'ter'; });
    return out;
  }
  function stTxt(v) { return v == null || !isFinite(v) ? null : (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), 1); }
  function leadPanelsHTML(res, waves, rel) {
    // valore mostrato = il più deviato tra J e J+60 ms con lo stesso segno (come nella scheda «Coronaria colpita»)
    const stJ = (res.ctx || {}).stv || {}, st60 = (res.ctx || {}).st60v || {}, nonL = (res.sintesi || {}).nonLette || [], stv = {};
    LEAD_ORDER.forEach(l => { const a = stJ[l], b = st60[l]; stv[l] = a == null ? (b == null ? null : b) : b == null ? a : (Math.abs(b) > Math.abs(a) && Math.sign(a) === Math.sign(b) ? b : a); });
    const nRel = Object.keys(rel).length;
    // 1.7.0: con BBS / ritmo stimolato ogni pannello mostra ST, R/S e rapporto ST/S di Smith-Sgarbossa
    const sgb = (res.ctx || {}).sgarb, sgR = {}; if (sgb) sgb.righe.forEach(x => { sgR[x.l] = x; });
    let h = '<div class="pm-sec">Derivazioni' + (nRel ? ' · lesione evidenziata' : '') + (sgb ? ' · Smith-Sgarbossa (' + esc(sgb.label) + ')' : '') + '</div><div class="pm-box"><div class="ld-grid">';
    LEAD_ORDER.forEach(l => {
      const k = rel[l] || '', v = stTxt(stv[l]);
      // 1.7.4 (caso 26): QRS probabilmente non catturato dalla foto (T più ampia del QRS) → dichiarato nel pannello
      const qS = ((res.ctx || {}).qrsSosp || []).indexOf(l) >= 0;
      const tag = (k === 'ste' ? 'STE ' + (v || '') + ' mm' : k === 'std' ? 'STD ' + (v || '') + ' mm' : k === 'nl' ? 'ST non letto' : k === 'ter' ? 'territorio' : v != null ? 'ST ' + v : nonL.indexOf(l) >= 0 ? 'ST n.l.' : '') + (qS ? ' · QRS?' : '');
      h += '<button class="ld' + (k ? ' rel ' + k : '') + '" data-lead="' + l + '" aria-label="Derivazione ' + l + (tag ? ', ' + tag : '') + ': tocca per misurare lo ST"><div class="ld-h"><b>' + l + '</b>' + (k ? '<i>Rilevante</i>' : '') + (tag ? '<span>' + esc(tag) + '</span>' : '') + '</div>' + (sgb && !sgR[l] && (sgb.nonVal || []).indexOf(l) >= 0 ? '<div class="ld-sg inc">R/S non misurate · ST/S non valutabile</div>' : '') + (sgR[l] ? (x => '<div class="ld-sg' + (/^POSITIVO/.test(x.esito) ? ' pos' : /^NON/.test(x.esito) ? ' inc' : '') + '">R ' + fmt(x.r, 1) + ' / S ' + (x.sTipo === 'misurata' ? '' : '≥ ') + fmt(x.s, 1) + (x.sEst ? ' (≈ ' + fmt(x.sEst, 1) + ')' : '') + (x.ratio != null ? ' · ST/S ' + fmt(x.ratio, 2) : '') + ' · ' + esc(x.esito.split(' (')[0]) + '</div>')(sgR[l]) : '') + '<canvas></canvas></button>';
    });
    h += '</div><div class="ld-legend">' + (nRel ? '<span><i class="sw ste"></i>tratto ST sopraslivellato</span><span><i class="sw std"></i>sottoslivellato</span>' + (Object.values(rel).indexOf('nl') >= 0 ? '<span><i class="sw nl"></i>ST non letto (da misurare)</span>' : '') + '<span>intestazione colorata = derivazione rilevante</span>' : '<span>Nessuna derivazione con lesione</span>') +
      '<span><i class="sw bl"></i>linea di base</span><span>ST in mm (il più deviato tra J e J+60 ms) · tocca un pannello per misurarlo</span>' + (((res.ctx || {}).qrsSosp || []).length ? '<span>«QRS?»: QRS incompleto – tratti ripidi persi o tagliati dalla foto (R e S sottostimate, da misurare)</span>' : '') + '</div></div>';
    return h;
  }
  function drawLeadPanels() {
    const waves = state.auto && state.auto.waves; if (!waves || !window.ECGView || !window.ECGView.lead) return;
    $$('#homeCards .ld').forEach(b => {
      const cv = b.querySelector('canvas'), l = b.dataset.lead, k = (b.className.match(/\b(ste|std)\b/) || [])[1] || null;
      const w = waves.leads[l] || (waves.strip && String(waves.strip.name || '').replace(/\s*\(.*\)/, '') === l ? waves.strip : null);
      window.ECGView.lead(cv, w, { width: cv.clientWidth || b.clientWidth - 2, hi: k });
    });
  }
  // schema coronarico ORIGINALE (vista anteriore): segmenti per evidenziare il territorio a valle della lesione
  const COR_SEG = {
    lm: 'M96 70 C104 70 110 70 116 72', lad1: 'M116 72 C120 80 122 88 124 96', d1: 'M123 90 C132 96 142 100 154 104', lad2: 'M124 96 C127 110 130 122 134 134',
    d2: 'M131 124 C140 130 150 134 162 138', lad3: 'M134 134 C138 150 144 166 150 182', wrap: 'M150 182 C146 188 138 190 130 188',
    cx1: 'M116 72 C130 70 144 70 156 74', cx2: 'M156 74 C170 80 182 94 186 112', om1: 'M162 77 C168 90 170 102 168 116', om2: 'M180 92 C182 108 180 122 176 136',
    rca1: 'M86 72 C74 72 62 76 54 86', rca2: 'M54 86 C44 98 40 116 42 132', rv: 'M45 104 C56 110 66 118 72 128', rca3: 'M42 132 C46 152 60 170 82 180', pda: 'M82 180 C96 186 110 189 124 190'
  };
  const COR_DASH = { wrap: 1, pda: 1, cx2: 0 };
  const COR_HI = {
    tc: { seg: ['lm', 'lad1', 'd1', 'lad2', 'd2', 'lad3', 'cx1', 'cx2', 'om1', 'om2'], at: [106, 70] },
    'iva-p': { seg: ['lad1', 'd1', 'lad2', 'd2', 'lad3'], at: [118, 78] }, d1: { seg: ['lad1', 'd1', 'lad2', 'd2', 'lad3'], at: [119, 82] },
    'iva-m': { seg: ['lad2', 'd2', 'lad3'], at: [125, 102] }, 'iva-d': { seg: ['lad3', 'wrap', 'd2'], at: [131, 124] },
    'cdx-p': { seg: ['rca1', 'rca2', 'rv', 'rca3', 'pda'], at: [64, 78] }, 'cdx-m': { seg: ['rca2', 'rca3', 'pda'], at: [42, 116] },
    cx: { seg: ['cx1', 'cx2', 'om1', 'om2'], at: [138, 70] }
  };
  function vesselKey(t) {
    t = String(t || '').toLowerCase();
    if (/tronco/.test(t)) return 'tc';
    if (/iva media\/distale|wrap/.test(t)) return 'iva-d';
    if (/iva media/.test(t)) return 'iva-m';
    if (/iva prossimale alla 1|diagonale/.test(t)) return 'd1';
    if (/iva/.test(t)) return 'iva-p';
    if (/destra prossimale|cdx prossimale/.test(t)) return 'cdx-p';
    if (/destra|cdx/.test(t)) return 'cdx-m';
    if (/circonflessa|\bcx\b/.test(t)) return 'cx';
    return null;
  }
  function vesselGroups(t, alt) {
    t = String(t || '').toLowerCase(); const g = [];
    // il tronco comune come arteria colpita coinvolge IVA e Cx; come diagnosi differenziale non rende la Cx «alternativa»
    if (/tronco/.test(t) && !alt) g.push('iva', 'cx');
    if (alt) t = t.replace(/tronco comune[^|]*/g, '');
    if (/\biva\b|diagonale/.test(t)) g.push('iva');
    if (/circonflessa|\bcx\b/.test(t)) g.push('cx');
    if (/destra|\bcdx\b/.test(t)) g.push('cdx');
    return g.filter((x, i) => g.indexOf(x) === i);
  }
  function culpritHTML(res) {
    const s = res.sintesi || {}, ar = s.arteria || null, R = res.reperti || [];
    const isch = R.some(f => f.tag === 'omi' || f.tag === 'nstemi');
    const key = ar ? vesselKey(String(ar.arteria || '').split(/ oppure | \(o /i)[0]) : null, hi = key ? COR_HI[key] : null;
    const on = hi ? hi.seg : [];
    let svg = '<svg class="cor-svg" viewBox="20 8 186 190" role="img" aria-label="Schema delle coronarie' + (ar ? ': arteria colpita probabile ' + esc(ar.arteria) : '') + '">' +
      '<path class="cor-heart" d="M70 64 C40 66 26 96 34 128 C42 160 84 188 138 186 C170 184 196 158 190 120 C186 92 170 70 146 64 C124 58 92 60 70 64 Z"/>' +
      '<path class="cor-ves" d="M104 66 L110 40 L124 43 L118 68 Z"/><ellipse class="cor-ves" cx="117" cy="41.5" rx="7.2" ry="2.6" transform="rotate(12 117 41.5)"/>' +
      '<path class="cor-ves" d="M82 72 L82 38 L98 38 L98 72 Z"/><ellipse class="cor-ves" cx="90" cy="38" rx="8" ry="3"/>';
    Object.keys(COR_SEG).forEach(k => { svg += '<path class="cor-a' + (on.indexOf(k) >= 0 ? ' on' : '') + (COR_DASH[k] ? ' post' : '') + '" d="' + COR_SEG[k] + '"/>'; });
    if (hi) svg += '<g class="cor-les"><circle cx="' + hi.at[0] + '" cy="' + hi.at[1] + '" r="6.5"/><path d="M' + (hi.at[0] - 3) + ' ' + (hi.at[1] - 3) + 'l6 6m0 -6l-6 6"/></g>';
    svg += '<text x="98" y="128" class="cor-t">IVA</text><text x="160" y="66" class="cor-t">Cx</text><text x="24" y="80" class="cor-t">CDx</text><text x="98" y="80" class="cor-t sm">TC</text></svg>';
    // barre qualitative: arteria colpita = confidenza (alta 3, media 2, bassa 1); arterie in diagnosi differenziale = «alternativa»
    const prim = ar ? vesselGroups(String(ar.arteria || '').split(/ oppure | \(o /i)[0]) : [];
    const alt = ar ? vesselGroups([String(ar.arteria || '').split(/ oppure | \(o /i).slice(1).join(' ')].concat(ar.dd || []).join(' | '), true).filter(g => prim.indexOf(g) < 0) : [];
    const lv = { alta: 3, media: 2, bassa: 1 }[ar && ar.confidenza] || 1;
    const bar = (g, nm, sub) => { const p = prim.indexOf(g) >= 0, a = alt.indexOf(g) >= 0, n = p ? lv : a ? 1 : 0;
      return '<div class="cb' + (p ? ' p' : a ? ' alt' : '') + '"><div class="cb-n"><b>' + nm + '</b><small>' + sub + '</small></div><div class="cb-bar">' + [1, 2, 3].map(i => '<i' + (i <= n ? ' class="f"' : '') + '></i>').join('') + '</div><div class="cb-v">' + (p ? 'confidenza ' + esc(ar.confidenza) : a ? 'alternativa' : '—') + '</div></div>'; };
    let h = '<div class="pm-sec">Coronaria colpita</div><div class="pm-box"><div class="cor-wrap">' + svg + '<div class="cor-bars">' + bar('iva', 'IVA', 'discendente anteriore') + bar('cx', 'Cx', 'circonflessa') + bar('cdx', 'CDx', 'coronaria destra') + '</div></div>';
    if (ar) {
      h += '<div class="cor-txt"><b>' + esc(ar.arteria) + '</b> · ' + esc(ar.territorio) + '</div>';
      if (ar.motivi && ar.motivi.length) h += '<ul class="lv-segni cor-mot">' + ar.motivi.slice(0, 3).map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>';
      if (ar.azione) h += '<div class="cor-az">' + esc(ar.azione) + '</div>';
    } else h += '<div class="cor-txt">' + (isch ? 'Arteria colpita non localizzabile dall\'ECG (es. ischemia subendocardica diffusa).' : 'Nessuna occlusione coronarica acuta indicata dall\'ECG: arteria colpita non indicata.') + '</div>';
    h += '<p class="pm-note">Confidenza qualitativa dei criteri ECG pubblicati (alta / media / bassa): non è una probabilità e non predice la sede della stenosi; la dominanza coronarica non è nota dall\'ECG.</p></div>';
    return h;
  }
  const LV_LBL = { improbabile: 'Disfunzione VS poco probabile', possibile: 'Disfunzione VS possibile', indeterminata: 'Non determinabile dall\'ECG', nv: 'Non valutabile' };
  function homeRows(res) {
    const R = res.reperti || [], C2 = C.CAT, ANOM = ['critico', 'alto', 'moderato'];
    const pick = (cats, extra) => R.filter(f => cats.indexOf(f.cat) >= 0 && (ANOM.indexOf(f.livello) >= 0 || (extra && extra.indexOf(f.id) >= 0)) && f.id !== 'ipertrofia-pannello').map(f => cleanT(f.titolo).split(' — ')[0] + (f.id === 'st-t-aspec' && f.breve ? ': ' + f.breve : ''));
    const cond = pick([C2.COND], ['pr-corto']);
    const cam = pick([C2.CAMERE], ['ivs', 'ivs-bbs', 'ivs-bbs-poss', 'ivd', 'ivd-poss']);
    const rip = pick([C2.RIPOL, C2.QT], ['ripol-sec-bbs', 'st-t-aspec']);
    const isch = R.filter(f => f.cat === C2.OMI && !f.tag && f.id !== 'arteria' && ANOM.indexOf(f.livello) >= 0).map(f => cleanT(f.titolo));
    const asse = R.filter(f => f.cat === C2.ASSE && f.livello !== 'info' && !/^asse-t/.test(f.id)).map(f => cleanT(f.titolo))[0];
    return { cond, cam, rip, isch, asse };
  }
  function vOf(x, u, d) { return x == null || !isFinite(x) ? '—' : fmt(x, d || 0) + (u ? '<small> ' + u + '</small>' : ''); }
  function vApprox(x, foto) { return x != null && isFinite(x) ? vOf(x, 'ms') : foto ? '<span class="approx">≈ ' + fmt(foto) + '<small> ms</small></span>' : '—'; }
  let homeView = null; // 'vis' | 'orig'
  function renderHome() {
    const empty = $('#homeEmpty'), rep = $('#homeReport'); if (!empty || !rep) return;
    const res = state.result, has = !!(state.img || state.auto);
    empty.classList.toggle('hidden', has); rep.classList.toggle('hidden', !has);
    if (!has || !res) return;
    const ae = document.activeElement;
    if (ae && ae.closest && ae.closest('#homeCards') && ae.tagName === 'INPUT') { state.homeDirty = true; return; }
    const d = state.data, A = state.auto, s = res.sintesi, m = res.misure, mf = d.autoMisFoto || {};
    const when = (d.autoApplied && d.autoApplied.quando) || (d.refertoAuto && d.refertoAuto.quando);
    $('#repMeta').textContent = [when ? new Date(when).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : nowStr(), A ? (A.source === 'foto' ? 'foto/screenshot' : 'PDF') : null, A && A.profile ? A.profile : null, d.paziente.codice || null].filter(Boolean).join(' · ');
    // tracciato
    const waves = A && A.waves;
    if (!homeView || (homeView === 'vis' && !waves && state.imgUrl)) homeView = waves ? 'vis' : 'orig';
    $$('.pm-tabs [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === homeView));
    drawHomeView();
    // schede
    let h = '';
    const ov = omiView(res);
    h += '<div class="pm-sec">Infarto · STEMI / OMI</div><div class="pm-box"><div class="pm-in">';
    if (ov) {
      h += '<div class="pm-title' + (ov.lvl === 'a' ? ' alto' : ov.lvl === 'n' ? ' nc' : '') + '">' + esc(ov.title) + '</div>';
      h += '<div class="pm-bar" aria-label="Livello"><div class="b' + (ov.lvl === 'b' ? ' on' : '') + '">Basso</div><div class="n' + (ov.lvl === 'n' ? ' on' : '') + '">Non conclusivo</div><div class="a' + (ov.lvl === 'a' ? ' on' : '') + '">Alto</div></div>';
      if (ov.lvl === 'a') h += '<div class="omi-kv"><span>Area dell\'infarto</span><b>' + esc(ov.area || 'non localizzabile dall\'ECG') + '</b><span>Coronaria colpita probabile</span><b>' + esc(ov.coronaria || 'non localizzabile dall\'ECG') + (ov.conf ? '<small>confidenza ' + esc(ov.conf) + '</small>' : '') + '</b></div>';
      if (ov.main.length) h += '<div class="pm-sub">' + (ov.title.indexOf('senza segni di occlusione') >= 0 ? 'Valutazione:' : 'Criteri soddisfatti:') + '</div><ul class="lv-segni">' + ov.main.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>';
      if (ov.motivo) h += '<div class="pm-sub">' + esc(ov.motivo) + '</div>' + (ov.nonLette.length ? '<div class="actions one"><button class="btn sm" id="homeMeasureST">📏 Misura lo ST in ' + esc(ov.nonLette[0]) + (ov.nonLette.length > 1 ? ' e nelle altre' : '') + '</button></div>' : '');
      if (ov.sub.length) h += '<div class="pm-sub">' + ov.sub.map(esc).join('<br>') + '</div>';
    } else h += '<div class="pm-title">—</div>';
    h += '</div><div class="pm-caution">Attenzione: l\'ECG non è un test per escludere l\'infarto. Con sintomi: troponina ed ECG seriati.</div></div>';
    // 1.6.3: derivazioni con la lesione (pannelli) e coronaria colpita, con e senza infarto
    if (A && A.waves && A.waves.leads && Object.keys(A.waves.leads).length) h += leadPanelsHTML(res, A.waves, lesionLeads(res));
    if (ov) h += culpritHTML(res);
    // valutazione complessiva
    const rw = homeRows(res);
    const row = (k, v, sm) => '<div class="pm-row"><div class="k">' + k + '</div><div class="v">' + v + (sm ? '<small>' + sm + '</small>' : '') + '</div></div>';
    const list = (a, none) => a.length ? a.map(esc).join('<br>') : none;
    h += '<div class="pm-sec">Valutazione complessiva dell\'ECG</div><div class="pm-box">';
    if (s.conclusione && s.conclusione.length) h += '<div class="pm-row"><div class="k">Conclusione</div><ol>' + s.conclusione.map(t => '<li>' + esc(cleanT(t)) + '</li>').join('') + '</ol></div>';
    h += row('Ritmo', esc(cleanT(s.ritmo)));
    h += row('Disturbi di conduzione', list(rw.cond, 'Nessun disturbo di conduzione'));
    h += row('Ipertrofia e camere', list(rw.cam, 'Nessun segno di ipertrofia o ingrandimento'));
    if (rw.isch.length) h += row('Altri reperti ischemici / necrosi', list(rw.isch, ''));
    h += row('Ripolarizzazione e QT', list(rw.rip, 'Nessuna alterazione rilevante'));
    // 1.7.6: asse della T e angolo QRS-T frontale accanto all'asse del QRS
    const tCls = m.asseT == null ? '' : (m.asseT >= 15 && m.asseT <= 75 ? 'normale' : (m.asseT >= -15 && m.asseT <= 105 ? 'ai limiti' : 'anormale'));
    const aCls = m.angoloQRST == null ? '' : m.angoloQRST <= 45 ? 'normale' : m.angoloQRST <= 90 ? 'ai limiti' : 'ampio';
    h += row('Asse', (m.asse != null ? fmt(m.asse) + '°' : '—') + (rw.asse ? ' · ' + esc(rw.asse) : ''),
      (m.asseT != null ? 'Asse T ' + fmt(m.asseT) + '° (' + tCls + ') · angolo QRS-T ' + (m.angoloQRST != null ? fmt(m.angoloQRST) + '° (' + aCls + ')' : '—') : (/indeterminato/.test(m.asseTFonte || '') ? 'Asse T indeterminato (T piccole nelle periferiche)' : '')) +
      '<br><button class="btn sm" data-goto="axis">🧭 Calcolo manuale dell\'asse</button>');
    h += '</div>';
    // 1.9.0: modulo «Aritmie»
    h += aritmieHTML(res.aritmie, 'home');
    // 1.8.3: modulo «Onda T»
    h += ondaTHTML(res.ondaT);
    // misure
    h += '<div class="pm-sec">Misure</div><div class="pm-box"><div class="meas-grid">' +
      // 1.6.3: griglia 3×3 come i visualizzatori (FC, asse, P, PR, QRS, QT, QTc, QTc Bazett, RR); «≈» = letto dalla foto
      // ma non usato per la diagnosi (vedi autoMisFoto in autoread.js)
      '<div><span>FC</span><b>' + vOf(m.fc, '/min') + '</b></div><div><span>Asse QRS</span><b>' + vOf(m.asse, '°') + '</b></div>' +
      '<div><span>Onda P</span><b>' + vApprox(m.p, mf.p != null && mf.p < 150 ? mf.p : null) + '</b></div><div><span>PR</span><b>' + vApprox(m.pr, mf.pr) + '</b></div><div><span>QRS</span><b>' + vOf(m.qrs, 'ms') + '</b></div>' +
      // 1.6.2: con QRS ≥ 120 ms il QTc mostrato è quello del QT modificato di Bogossian (QT − 0,485 × QRS), Framingham
      '<div><span>QT</span><b>' + vOf(m.qt, 'ms') + '</b></div>' + (m.qtcModificato ? '<div><span>QTc (QT mod., QRS largo)</span><b>' + vOf(m.qtcModificato, 'ms') + '</b></div>' : '<div><span>QTc (Fridericia)</span><b>' + vOf(m.qtcFridericia, 'ms') + '</b></div>') +
      '<div><span>QTc (Bazett)</span><b>' + vOf(m.qtcBazett, 'ms') + '</b></div><div><span>RR</span><b>' + vOf(m.rr, 'ms') + '</b></div>' +
      '<div><span>Asse T</span><b>' + vOf(m.asseT, '°') + '</b></div><div><span>Angolo QRS-T</span><b>' + vOf(m.angoloQRST, '°') + '</b></div><div><span>QTc (Framingham)</span><b>' + vOf(m.qtc, 'ms') + '</b></div>' +
      '</div>' + (mf.p || mf.pr ? '<p class="pm-note">≈ letto dalla foto ma non usato per l\'interpretazione' + (mf.p ? ' (durata P ≥ 120 ms: la foto tende a sovrastimarla)' : '') + (mf.pr ? ' (PR con foto di qualità &lt; 70)' : '') + ': misuralo nella pagina Modifica.</p>' : '') + '</div>';
    h += '<div class="home-actions"><button class="btn primary big" data-goto="ecg">✏️ Modifica manualmente</button><button class="btn big" data-goto="ref">📋 Referto completo e PDF</button></div>';
    h += '<p class="home-foot">Interpretazione automatica a regole · criteri v' + esc(C.META.criteriaVersion) + ' · strumento didattico, non dispositivo medico.</p>';
    $('#homeCards').innerHTML = h;
    state.homeDirty = false;
    drawLeadPanels();
    $$('#homeCards .ld').forEach(b => b.addEventListener('click', () => { state.gLead = b.dataset.lead; go('ecg'); setMode('g-st'); toast('Strumento ST su ' + b.dataset.lead + ': linea di base, punto J, poi J+60 ms.', 3000); }));
    const ms = $('#homeMeasureST'); if (ms) ms.onclick = () => { state.gLead = ov.nonLette[0]; go('ecg'); setMode('g-st'); toast('Strumento ST su ' + ov.nonLette[0] + ': cambia derivazione dal menu dello strumento.', 3500); };
  }
  function drawHomeView() {
    const cvh = $('#visCv'), img = $('#origImg'), box = $('#ecgView'); if (!cvh || !box) return;
    const waves = state.auto && state.auto.waves;
    const old = box.querySelector('.view-note'); if (old) old.remove();
    if (homeView === 'vis') {
      img.classList.add('hidden');
      if (waves && window.ECGView) { cvh.classList.remove('hidden'); window.ECGView.render(cvh, waves, { width: box.clientWidth }); }
      else { cvh.classList.add('hidden'); box.insertAdjacentHTML('afterbegin', '<div class="view-note">Ricostruzione non disponibile per questo tracciato: apri «Originale».</div>'); }
    } else {
      cvh.classList.add('hidden');
      if (state.imgUrl) { img.src = state.imgUrl; img.classList.remove('hidden'); } else { img.classList.add('hidden'); box.insertAdjacentHTML('afterbegin', '<div class="view-note">Immagine non disponibile.</div>'); }
    }
  }
  $$('.pm-tabs [data-view]').forEach(b => b.addEventListener('click', () => { homeView = b.dataset.view; $$('.pm-tabs [data-view]').forEach(x => x.classList.toggle('active', x === b)); drawHomeView(); }));
  document.addEventListener('focusout', e => { if (state.homeDirty && e.target.closest && e.target.closest('#homeCards')) setTimeout(renderHome, 0); if (state.repDirty && e.target.closest && e.target.closest('#reportView')) setTimeout(renderReport, 0); });
  // tracciato a tutto schermo (ricostruzione o originale): orizzontale se il telefono lo consente
  async function enterFull(el) {
    try { if (el.requestFullscreen && !document.fullscreenElement) await el.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { }
    try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch (e) { }
  }
  async function exitFull() {
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { }
    try { if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen(); } catch (e) { }
  }
  function drawVisFull() {
    const ov = $('#visFull'); if (ov.classList.contains('hidden')) return;
    const c = $('#visFullCv'), W = state.auto && state.auto.waves, sc = ov.querySelector('.vis-scroll');
    const rot = sc.clientHeight > sc.clientWidth * 1.15; // telefono in verticale: tracciato ruotato di 90°
    c.classList.toggle('rot', rot);
    const w = Math.max(320, (rot ? sc.clientHeight : sc.clientWidth) - 16), hMax = Math.max(200, (rot ? sc.clientWidth : sc.clientHeight) - 16);
    if (homeView === 'vis' && W && window.ECGView) { c.style.width = w + 'px'; window.ECGView.render(c, W, { width: w, maxHeight: hMax }); }
    else if (state.img) {
      const k = Math.min(w / state.img.width, hMax / state.img.height), D = dpr();
      c.style.width = Math.round(state.img.width * k) + 'px'; c.style.height = Math.round(state.img.height * k) + 'px';
      c.width = Math.round(state.img.width * k * D); c.height = Math.round(state.img.height * k * D);
      c.getContext('2d').drawImage(state.img, 0, 0, c.width, c.height);
    }
  }
  $('#viewFull').onclick = async () => { $('#visFull').classList.remove('hidden'); await enterFull($('#visFull')); setTimeout(drawVisFull, 250); drawVisFull(); };
  $('#visClose').onclick = async () => { await exitFull(); $('#visFull').classList.add('hidden'); setTimeout(drawHomeView, 250); };
  let homeRsz = null;
  window.addEventListener('resize', () => { clearTimeout(homeRsz); homeRsz = setTimeout(() => { if ($('#tab-home').classList.contains('active')) { drawHomeView(); drawLeadPanels(); } drawVisFull(); }, 150); });
  // 1.6.0: conferma facoltativa delle misure (prima nel riquadro rosso «REFERTO PROVVISORIO» del referto)
  function confirmFoto() { delete state.data.fotoDaVerificare; persist(); analyze(); renderAuto(); toast('Misure segnate come controllate.'); }

  /* =====================================================================
     VISUALIZZATORE / CALIBRO
     ===================================================================== */
  const cv = $('#cv'); const g = cv.getContext('2d');
  function dpr() { return window.devicePixelRatio || 1; }
  // 1.6.0: niente più «finestra nera» fissa al 58% dello schermo: il riquadro prende le proporzioni del tracciato
  // (tutta la larghezza, altezza = larghezza × rapporto dell'immagine, max 72% dello schermo); schermo intero con ⛶
  let needsFit = true, lastWrap = '';
  function sizeWrap() {
    const wrap = $('#cvWrap'); if (!wrap) return false;
    if ($('#viewerCard').classList.contains('fs')) { wrap.style.height = ''; return true; }
    const w = wrap.clientWidth; if (!w) return false;
    if (!state.img) { wrap.style.height = '220px'; return true; }
    const ar = state.img.height / state.img.width;
    wrap.style.height = Math.round(Math.min(Math.max(w * ar, 240), window.innerHeight * 0.72)) + 'px';
    return true;
  }
  function resize() {
    if (!sizeWrap()) { needsFit = true; return; }
    const r = cv.getBoundingClientRect();
    if (!r.width || !r.height) { needsFit = true; return; }
    const key = Math.round(r.width) + 'x' + Math.round(r.height);
    if (key !== lastWrap) { lastWrap = key; if (state.img) needsFit = true; }
    cv.width = Math.max(1, Math.round(r.width * dpr())); cv.height = Math.max(1, Math.round(r.height * dpr()));
    if (needsFit && state.img) { needsFit = false; fit(); return; }
    draw();
  }
  window.addEventListener('resize', resize);
  // 1.6.0: modifica a schermo intero (tracciato più grande, orizzontale se il telefono lo consente)
  async function setEditFull(on) {
    const vc = $('#viewerCard'); if (vc.classList.contains('fs') === on) return;
    vc.classList.toggle('fs', on); document.body.classList.toggle('fs-on', on); $('#fsBtn').classList.toggle('active', on);
    if (on) await enterFull(document.documentElement); else await exitFull();
    if (on && window.innerHeight > window.innerWidth) toast('Ruota il telefono in orizzontale per un tracciato più grande.', 3000);
    needsFit = true; requestAnimationFrame(resize); setTimeout(() => { needsFit = true; resize(); }, 300);
  }
  $('#fsBtn').onclick = () => setEditFull(!$('#viewerCard').classList.contains('fs'));
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && $('#viewerCard').classList.contains('fs')) setEditFull(false); });
  function fit() {
    if (!state.img) return;
    const r = cv.getBoundingClientRect();
    if (!r.width || !r.height) { needsFit = true; return; }
    const s = Math.min(r.width / state.img.width, r.height / state.img.height);
    state.v = { s, tx: (r.width - state.img.width * s) / 2, ty: (r.height - state.img.height * s) / 2 };
    draw();
  }
  function pxPerMm() { return state.data.cal && state.data.cal.pxPerMm; }
  function msPerMm() { return 1000 / (num(state.data.tecnica.velocita) || 25); }
  function mmScale() { return 10 / (num(state.data.tecnica.guadagno) || 10); } // normalizza a 10 mm/mV
  function toMs(dxPx) { return Math.abs(dxPx) / pxPerMm() * msPerMm(); }
  function toMm(dyPx) { return -dyPx / pxPerMm() * mmScale(); }

  function draw() {
    const D = dpr();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    $('#cvEmpty').classList.toggle('hidden', !!state.img);
    if (!state.img) return;
    const v = state.v;
    g.setTransform(D * v.s, 0, 0, D * v.s, D * v.tx, D * v.ty);
    g.imageSmoothingQuality = 'high';
    if (state.enh) { try { g.filter = 'grayscale(1) contrast(1.9) brightness(1.08)'; } catch (e) { } }
    g.drawImage(state.img, 0, 0);
    g.filter = 'none';
    const lw = 2 / v.s, fs = 14 / v.s;
    g.font = '700 ' + fs + 'px system-ui, sans-serif';
    const H = state.img.height;
    // marker R e P
    [['rMarks', '#e5484d', 'R'], ['pMarks', '#16a34a', 'P']].forEach(([k, col, lab]) => {
      const pts = state[k].slice().sort((a, b) => a.x - b.x);
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = lw;
      pts.forEach((p, i) => {
        g.beginPath(); g.moveTo(p.x, p.y - 40 / v.s); g.lineTo(p.x, p.y + 40 / v.s); g.stroke();
        g.fillText(lab, p.x + 3 / v.s, p.y - 44 / v.s);
        if (i > 0 && pxPerMm()) {
          const ms = toMs(p.x - pts[i - 1].x);
          g.fillText(Math.round(ms) + '', (p.x + pts[i - 1].x) / 2 - fs, p.y + (lab === 'R' ? 58 : 74) / v.s);
        }
      });
    });
    // sovrapposizione della lettura automatica
    (state.overlay || []).forEach(o => {
      if (o.t === 'label') { g.fillStyle = '#2563eb'; g.fillText(o.s, o.x, o.y); }
      else if (o.t === 'j') { g.fillStyle = '#f76b15'; g.beginPath(); g.arc(o.x, o.y, 1.4 * lw, 0, Math.PI * 2); g.fill(); }
      else if (o.t === 'base') { g.strokeStyle = '#16a34a'; g.lineWidth = lw * 1.4; g.beginPath(); g.moveTo(o.x0, o.y); g.lineTo(o.x1, o.y); g.stroke(); }
      else if (o.t === 'r') { g.strokeStyle = '#e5484d'; g.lineWidth = lw; g.beginPath(); g.moveTo(o.x, o.y - 14 * lw); g.lineTo(o.x, o.y - 4 * lw); g.stroke(); }
    });
    // calibrazione
    drawPair(state.calPts, '#3b82f6', lw, fs, false);
    drawPair(state.misPts, '#d946ef', lw, fs, true);
    drawGuide(lw, fs);
    drawApex(lw, fs);
    drawCal2(lw, fs);
    void H;
  }
  function drawPair(pts, col, lw, fs, label) {
    if (!pts.length) return;
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = lw;
    pts.forEach(p => { g.beginPath(); g.arc(p.x, p.y, 6 * lw, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(p.x - 12 * lw, p.y); g.lineTo(p.x + 12 * lw, p.y); g.moveTo(p.x, p.y - 12 * lw); g.lineTo(p.x, p.y + 12 * lw); g.stroke(); });
    if (pts.length === 2) {
      const [a, b] = pts;
      g.setLineDash([8 * lw, 5 * lw]);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      g.setLineDash([]);
      if (label && pxPerMm()) {
        g.fillText(Math.round(toMs(b.x - a.x)) + ' ms', (a.x + b.x) / 2, a.y - 10 * lw);
        g.fillText(fmt(toMm(b.y - a.y), 1) + ' mm', b.x + 8 * lw, (a.y + b.y) / 2);
      }
    }
  }

  // gestione puntatori: pan, pinch, tap
  const ptrs = new Map(); let gest = null;
  function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  cv.addEventListener('pointerdown', e => {
    if (!state.img) return;
    cv.setPointerCapture(e.pointerId);
    const p = pos(e); ptrs.set(e.pointerId, p);
    if (ptrs.size === 2) {
      const [a, b] = Array.from(ptrs.values());
      gest = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), s0: state.v.s, m0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, tx0: state.v.tx, ty0: state.v.ty };
    } else {
      const c2 = state.mode === 'cal2' && hitCal2(p);
      const h = !c2 && (state.mode === 'pan' || state.mode === 'mis') && hitApex(p);
      gest = c2 ? { type: 'cal2', part: c2, p0: p, start: Object.assign({}, state.cal2) } : h ? { type: 'drag', h, p0: p } : { type: 'tap', p0: p, tx0: state.v.tx, ty0: state.v.ty };
    }
  });
  cv.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId) || !gest) return;
    const p = pos(e); ptrs.set(e.pointerId, p);
    if (gest.type === 'cal2') { moveCal2(gest.part, gest.start, p.x - gest.p0.x, p.y - gest.p0.y); gest.moved = true; draw(); const r = $('#c2res'); if (r) { const V = cal2Vals(); if (V) r.innerHTML = 'Δt <b>' + fmt(V.ms) + ' ms</b> (' + fmt(V.mmT, 1) + ' mm) · <b>' + fmt(V.hr) + '/min</b>' + (state.cal2.horiz ? ' · ampiezza <b>' + fmt(V.mm, 1) + ' mm</b> = ' + fmt(V.mv, 2) + ' mV' : ''); } return; }
    if (gest.type === 'drag') {
      const v = state.v, ix = (p.x - v.tx) / v.s, iy = (p.y - v.ty) / v.s, o = gest.h.o;
      if (gest.h.part === 'apex') { o.x = ix; o.y = iy; } else { o.bx = ix; o.by = iy; }
      gest.moved = true; draw(); return;
    }
    if (gest.type === 'pinch' && ptrs.size === 2) {
      const [a, b] = Array.from(ptrs.values());
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const s = Math.min(40, Math.max(0.05, gest.s0 * d / gest.d0));
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const ix = (gest.m0.x - gest.tx0) / gest.s0, iy = (gest.m0.y - gest.ty0) / gest.s0;
      state.v = { s, tx: m.x - ix * s, ty: m.y - iy * s };
      draw();
    } else if (gest.type === 'tap' || gest.type === 'pan') {
      const dx = p.x - gest.p0.x, dy = p.y - gest.p0.y;
      if (gest.type === 'tap' && Math.hypot(dx, dy) > 8) gest.type = 'pan';
      if (gest.type === 'pan') { state.v.tx = gest.tx0 + dx; state.v.ty = gest.ty0 + dy; draw(); }
    }
  });
  function endPtr(e) {
    if (!ptrs.has(e.pointerId)) return;
    const p = pos(e);
    ptrs.delete(e.pointerId);
    if (gest && gest.type === 'tap' && ptrs.size === 0 && e.type === 'pointerup') onTap(p);
    if (gest && gest.type === 'drag' && gest.moved && pxPerMm()) applyApexDrag(gest.h.o, gest.h.part);
    if (gest && gest.type === 'cal2') renderPanel();
    if (ptrs.size === 0) gest = null;
    else if (gest && gest.type === 'pinch') gest = { type: 'none' };
  }
  cv.addEventListener('pointerup', endPtr);
  cv.addEventListener('pointercancel', endPtr);
  cv.addEventListener('wheel', e => {
    if (!state.img) return; e.preventDefault();
    zoomAt(pos(e), e.deltaY < 0 ? 1.15 : 1 / 1.15);
  }, { passive: false });
  function zoomAt(p, k) {
    const v = state.v; const s = Math.min(40, Math.max(0.05, v.s * k));
    const ix = (p.x - v.tx) / v.s, iy = (p.y - v.ty) / v.s;
    state.v = { s, tx: p.x - ix * s, ty: p.y - iy * s }; draw();
  }

  function onTap(p) {
    const v = state.v;
    const ip = { x: (p.x - v.tx) / v.s, y: (p.y - v.ty) / v.s };
    if (ip.x < 0 || ip.y < 0 || ip.x > state.img.width || ip.y > state.img.height) return;
    const m = state.mode;
    if (m === 'pan') return;
    if (m !== 'cal' && !pxPerMm()) { toast('Prima calibra sulla griglia'); setMode('cal'); return; }
    if (m === 'cal') { if (state.calPts.length >= 2) state.calPts = []; state.calPts.push(ip); }
    else if (m === 'mis') { if (state.misPts.length >= 2) state.misPts = []; state.misPts.push(ip); }
    else if (m === 'cal2' && state.cal2) { const c = state.cal2; if (Math.abs(ip.x - c.x1) <= Math.abs(ip.x - c.x2)) c.x1 = ip.x; else c.x2 = ip.x; }
    else if (m === 'r') state.rMarks.push(ip);
    else if (m === 'p') state.pMarks.push(ip);
    else if (GUIDE[m]) { if (state.gPts.length >= GUIDE[m].steps.length) state.gPts = []; state.gPts.push(ip); }
    if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) { }
    draw(); renderPanel(); persist();
  }

  function setMode(m) {
    if (m !== state.mode) state.gPts = [];
    state.mode = m;
    if (m === 'cal2' && !state.cal2) cal2Init();
    $$('#toolbar .tool').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
    renderPanel(); draw();
  }
  $('#toolbar').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); });
  $('#zoomIn').onclick = () => { const r = cv.getBoundingClientRect(); zoomAt({ x: r.width / 2, y: r.height / 2 }, 1.3); };
  $('#zoomOut').onclick = () => { const r = cv.getBoundingClientRect(); zoomAt({ x: r.width / 2, y: r.height / 2 }, 1 / 1.3); };
  $('#fitBtn').onclick = fit;
  $('#enhBtn').onclick = () => { state.enh = !state.enh; $('#enhBtn').classList.toggle('active', state.enh); draw(); persist(); };
  $('#rotBtn').onclick = () => {
    if (!state.img) return;
    const src = state.img; const c = document.createElement('canvas'); c.width = src.height; c.height = src.width;
    const x = c.getContext('2d'); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(src, 0, 0);
    state.img = c; state.calPts = []; state.misPts = []; state.rMarks = []; state.pMarks = []; state.cal2 = null; state.overlay = [];
    state.imgUrl = c.toDataURL('image/jpeg', 0.88); storeImage();
    toast('Immagine ruotata solo nella visualizzazione (la lettura automatica non cambia): se il tracciato è letto capovolto usa «🔃 Rileggi ruotato di 180°» nella scheda della lettura automatica.', 6000);
    fit(); renderPanel(); renderReport();
  };
  $('#undoBtn').onclick = () => {
    const k = GUIDE[state.mode] ? 'gPts' : { cal: 'calPts', mis: 'misPts', r: 'rMarks', p: 'pMarks' }[state.mode]; if (k) { state[k].pop(); draw(); renderPanel(); persist(); }
  };
  $('#clearBtn').onclick = () => {
    const k = GUIDE[state.mode] ? 'gPts' : { cal: 'calPts', mis: 'misPts', r: 'rMarks', p: 'pMarks' }[state.mode];
    if (k) state[k] = []; else { state.misPts = []; state.rMarks = []; state.pMarks = []; state.cal2 = null; state.gPts = []; }
    draw(); renderPanel(); persist();
  };

  /* =====================================================================
     1.4.0 – CALIBRO MOBILE (due linee verticali trascinabili, singolarmente o come coppia rigida;
     a richiesta due linee orizzontali per le ampiezze) con MARCIA (march-out): l'intervallo fissato si
     ripete lungo il tracciato come linee "fantasma" a passi uguali → regolarità di RR/PP, P nascoste
     nella T, P bloccate, Wenckebach, dissociazione AV. Calibrato dalla griglia/impulso (lettura
     automatica) o dal calibro manuale. Maniglie ≥ 44 px sullo schermo.
     ===================================================================== */
  const HANDLE = 22; // raggio in px sullo schermo (diametro 44)
  function cal2Init() {
    if (!state.img) return;
    const r = cv.getBoundingClientRect(), v = state.v;
    const cx = (r.width / 2 - v.tx) / v.s, cy = (r.height / 2 - v.ty) / v.s;
    const ppm = pxPerMm() || 8;
    const rr = rrNow(); const w = (rr ? rr / msPerMm() : 20) * ppm;
    state.cal2 = Object.assign({ x1: cx - w / 2, x2: cx + w / 2, y1: cy - 5 * ppm, y2: cy + 5 * ppm, horiz: false, march: false, series: { RR: [], PP: [] }, kind: 'RR' }, state.cal2 && state.cal2.series ? { series: state.cal2.series, kind: state.cal2.kind } : {});
  }
  function cal2Vals() {
    const c = state.cal2; if (!c || !pxPerMm()) return null;
    const ms = toMs(c.x2 - c.x1), mm = Math.abs(toMm(c.y2 - c.y1));
    return { ms, mm, mv: mm / 10, hr: ms > 0 ? 60000 / ms : null, mmT: Math.abs(c.x2 - c.x1) / pxPerMm() };
  }
  function drawCal2(lw, fs) {
    const c = state.cal2; if (state.mode !== 'cal2' || !c || !state.img) return;
    const v = state.v, r = cv.getBoundingClientRect();
    const top = (0 - v.ty) / v.s, bot = (r.height - v.ty) / v.s, left = (0 - v.tx) / v.s, right = (r.width - v.tx) / v.s;
    const hy = (r.height - HANDLE - 8 - v.ty) / v.s, hr = HANDLE / v.s;
    const d = c.x2 - c.x1;
    // marcia: linee fantasma a passi uguali
    if (c.march && Math.abs(d) > 2) {
      g.strokeStyle = 'rgba(217,70,239,.55)'; g.lineWidth = lw; g.setLineDash([6 * lw, 6 * lw]);
      const k0 = Math.floor((left - c.x1) / d) - 1, k1 = Math.ceil((right - c.x1) / d) + 1;
      for (let k = Math.max(-400, Math.min(k0, k1)); k <= Math.min(400, Math.max(k0, k1)); k++) { if (k === 0 || k === 1) continue; const x = c.x1 + k * d; g.beginPath(); g.moveTo(x, top); g.lineTo(x, bot); g.stroke(); }
      g.setLineDash([]);
    }
    // fascia tra le linee
    g.fillStyle = 'rgba(217,70,239,.08)'; g.fillRect(Math.min(c.x1, c.x2), top, Math.abs(d), bot - top);
    g.strokeStyle = '#d946ef'; g.lineWidth = 2 * lw;
    [c.x1, c.x2].forEach(x => { g.beginPath(); g.moveTo(x, top); g.lineTo(x, bot); g.stroke(); });
    // maniglie (cerchi) e maniglia della coppia (rettangolo al centro)
    g.fillStyle = 'rgba(217,70,239,.85)';
    [c.x1, c.x2].forEach(x => { g.beginPath(); g.arc(x, hy, hr, 0, Math.PI * 2); g.fill(); });
    const mx = (c.x1 + c.x2) / 2;
    g.fillStyle = 'rgba(124,58,237,.85)'; g.fillRect(mx - hr, hy - hr * 0.7, hr * 2, hr * 1.4);
    g.fillStyle = '#fff'; g.font = '700 ' + (13 / v.s) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('⇔', mx, hy); g.fillText('1', c.x1, hy); g.fillText('2', c.x2, hy);
    g.textAlign = 'start'; g.textBaseline = 'alphabetic';
    if (c.horiz) {
      const hx = (HANDLE + 8 - v.tx) / v.s;
      g.strokeStyle = '#0ea5e9'; g.lineWidth = 2 * lw;
      [c.y1, c.y2].forEach(y => { g.beginPath(); g.moveTo(left, y); g.lineTo(right, y); g.stroke(); });
      g.fillStyle = 'rgba(14,165,233,.85)'; [c.y1, c.y2].forEach(y => { g.beginPath(); g.arc(hx, y, hr, 0, Math.PI * 2); g.fill(); });
      const mh = (c.y1 + c.y2) / 2; g.fillStyle = 'rgba(3,105,161,.85)'; g.fillRect(hx - hr * 0.7, mh - hr, hr * 1.4, hr * 2);
    }
    const V = cal2Vals();
    if (V) {
      const txt = fmt(V.ms) + ' ms · ' + fmt(V.hr) + '/min' + (c.horiz ? ' · ' + fmt(V.mm, 1) + ' mm (' + fmt(V.mv, 2) + ' mV)' : '');
      g.font = '700 ' + (15 / v.s) + 'px system-ui, sans-serif';
      const tw = g.measureText(txt).width, tx = Math.max(left + 4 / v.s, Math.min(mx - tw / 2, right - tw - 4 / v.s)), ty = top + 24 / v.s;
      g.fillStyle = 'rgba(255,255,255,.88)'; g.fillRect(tx - 4 / v.s, ty - 17 / v.s, tw + 8 / v.s, 23 / v.s);
      g.fillStyle = '#86198f'; g.fillText(txt, tx, ty);
    }
  }
  // individua la parte del calibro sotto il dito (coordinate dello schermo)
  function hitCal2(p) {
    const c = state.cal2; if (state.mode !== 'cal2' || !c) return null;
    const v = state.v, r = cv.getBoundingClientRect();
    const sx = x => x * v.s + v.tx, sy = y => y * v.s + v.ty;
    const hyS = r.height - HANDLE - 8;
    const near = (a, b) => Math.abs(a - b) <= HANDLE;
    const mx = (sx(c.x1) + sx(c.x2)) / 2;
    if (near(p.y, hyS)) {
      if (Math.abs(p.x - mx) <= HANDLE && Math.abs(sx(c.x2) - sx(c.x1)) > HANDLE * 1.2) return 'pair';
      if (near(p.x, sx(c.x1))) return 'x1';
      if (near(p.x, sx(c.x2))) return 'x2';
      if (Math.abs(p.x - mx) <= HANDLE) return 'pair';
    }
    if (c.horiz && near(p.x, HANDLE + 8)) {
      const mh = (sy(c.y1) + sy(c.y2)) / 2;
      if (near(p.y, sy(c.y1)) && Math.abs(sy(c.y2) - sy(c.y1)) > HANDLE) return 'y1';
      if (near(p.y, sy(c.y2)) && Math.abs(sy(c.y2) - sy(c.y1)) > HANDLE) return 'y2';
      if (Math.abs(p.y - mh) <= HANDLE) return 'hpair';
      if (near(p.y, sy(c.y1))) return 'y1';
      if (near(p.y, sy(c.y2))) return 'y2';
    }
    // le linee stesse (tolleranza ridotta per non impedire lo spostamento del tracciato)
    if (Math.abs(p.x - sx(c.x1)) <= 12) return 'x1';
    if (Math.abs(p.x - sx(c.x2)) <= 12) return 'x2';
    if (c.horiz && Math.abs(p.y - sy(c.y1)) <= 12) return 'y1';
    if (c.horiz && Math.abs(p.y - sy(c.y2)) <= 12) return 'y2';
    return null;
  }
  function moveCal2(part, start, dx, dy) {
    const c = state.cal2, s = state.v.s;
    if (part === 'x1') c.x1 = start.x1 + dx / s;
    else if (part === 'x2') c.x2 = start.x2 + dx / s;
    else if (part === 'pair') { c.x1 = start.x1 + dx / s; c.x2 = start.x2 + dx / s; }
    else if (part === 'y1') c.y1 = start.y1 + dy / s;
    else if (part === 'y2') c.y2 = start.y2 + dy / s;
    else if (part === 'hpair') { c.y1 = start.y1 + dy / s; c.y2 = start.y2 + dy / s; }
  }
  function seriesStats(a) {
    if (!a.length) return null;
    const mean = a.reduce((x, y) => x + y, 0) / a.length, mn = Math.min.apply(null, a), mx = Math.max.apply(null, a);
    return { n: a.length, mean, mn, mx, var: mx - mn, irr: a.length >= 3 && mx - mn > Math.max(120, 0.15 * mean) };
  }
  function renderCal2(P) {
    if (!pxPerMm()) { P.innerHTML = '<div class="hint">Calibro mobile: serve la calibrazione. Carica una foto/PDF letto automaticamente oppure usa <b>Calibra</b> sulla griglia.</div>'; return; }
    if (!state.cal2) cal2Init();
    const c = state.cal2, V = cal2Vals();
    let h = '<div class="res" id="c2res">Δt <b>' + fmt(V.ms) + ' ms</b> (' + fmt(V.mmT, 1) + ' mm) · <b>' + fmt(V.hr) + '/min</b>' + (c.horiz ? ' · ampiezza <b>' + fmt(V.mm, 1) + ' mm</b> = ' + fmt(V.mv, 2) + ' mV' : '') + '</div>';
    h += '<div class="actions"><button class="btn sm' + (c.march ? ' primary' : '') + '" id="c2march">' + (c.march ? '✔ ' : '') + 'Marcia</button><button class="btn sm' + (c.horiz ? ' primary' : '') + '" id="c2horiz">' + (c.horiz ? '✔ ' : '') + 'Linee orizzontali</button><button class="btn sm" id="c2center">Centra</button><button class="btn sm" id="c2help">❓ Come si usa</button></div>';
    h += '<div class="actions"><button class="btn sm" data-c2use="RR">Usa come RR</button><button class="btn sm" data-c2use="PP">Usa come PP</button><button class="btn sm" data-c2use="PR">PR</button><button class="btn sm" data-c2use="QRS">QRS</button><button class="btn sm" data-c2use="QT">QT</button>' + (c.horiz ? '<button class="btn sm" id="c2amp">Ampiezza → Derivazioni</button>' : '') + '</div>';
    const st = seriesStats(c.series[c.kind]);
    h += '<div class="gl-row"><select id="c2kind" aria-label="Serie">' + ['RR', 'PP'].map(k => '<option' + (k === c.kind ? ' selected' : '') + '>' + k + '</option>').join('') + '</select><button class="btn sm" id="c2add">＋ Aggiungi battito alla serie</button><button class="btn sm" id="c2reset">Azzera</button></div>';
    if (st) h += '<div class="hint" id="c2stats">Serie ' + c.kind + ': n = ' + st.n + ' · media ' + fmt(st.mean) + ' ms (' + fmt(60000 / st.mean) + '/min) · min ' + fmt(st.mn) + ' – max ' + fmt(st.mx) + ' · variabilità ' + fmt(st.var) + ' ms' + (st.n >= 3 ? ' → <b>' + (st.irr ? 'irregolare' : 'regolare') + '</b>' : '') + ' <button class="btn sm primary" id="c2apply">Applica media</button></div>';
    h += '<div id="c2helpBox" class="hint hidden">' + CAL2_HELP + '</div>';
    P.innerHTML = h;
    $('#c2march').onclick = () => { c.march = !c.march; draw(); renderPanel(); };
    $('#c2horiz').onclick = () => { c.horiz = !c.horiz; draw(); renderPanel(); };
    $('#c2center').onclick = () => { const s = c.series; state.cal2 = null; cal2Init(); state.cal2.series = s; draw(); renderPanel(); };
    $('#c2help').onclick = () => $('#c2helpBox').classList.toggle('hidden');
    $('#c2kind').onchange = e => { c.kind = e.target.value; renderPanel(); };
    $('#c2add').onclick = () => { c.series[c.kind].push(Math.round(V.ms)); toast(c.kind + ' ' + Math.round(V.ms) + ' ms aggiunto (sposta la coppia sul battito successivo)'); renderPanel(); };
    $('#c2reset').onclick = () => { c.series[c.kind] = []; renderPanel(); };
    const ca = $('#c2apply'); if (ca) ca.onclick = () => {
      const s = seriesStats(c.series[c.kind]);
      if (c.kind === 'RR') { state.data.ritmo.rrList = c.series.RR.slice(); cal2Set('ritmo.rr', s.mean); cal2Set('ritmo.fc', 60000 / s.mean); if (s.n >= 3) setField('ritmo.regolarita', s.irr ? 'irregolare' : 'regolare'); }
      else { state.data.ritmo.ppList = c.series.PP.slice(); cal2Set('ritmo.pp', s.mean); cal2Set('ritmo.fcAtriale', 60000 / s.mean); }
      toast('Media ' + c.kind + ' applicata nella scheda Ritmo (valore manuale)');
    };
    P.querySelectorAll('[data-c2use]').forEach(b => b.onclick = () => {
      const k = b.dataset.c2use, ms = V.ms;
      if (k === 'RR') { cal2Set('ritmo.rr', ms); cal2Set('ritmo.fc', 60000 / ms); }
      else if (k === 'PP') { cal2Set('ritmo.pp', ms); cal2Set('ritmo.fcAtriale', 60000 / ms); }
      else cal2Set('intervalli.' + k.toLowerCase(), ms);
      toast(k + ' = ' + Math.round(ms) + ' ms inserito come valore manuale');
    });
    const am = $('#c2amp'); if (am) am.onclick = () => { setMode('mis'); state.misPts = [{ x: c.x1, y: c.y1 }, { x: c.x1, y: c.y2 }]; draw(); renderPanel(); toast('Scegli la derivazione e l\'onda e premi «Assegna»'); };
  }
  function cal2Set(p, v) { setField(p, String(Math.round(v))); markManual(p); }
  const CAL2_HELP = '<b>Come si usa il calibro mobile</b><ol><li>Le due linee viola compaiono al centro del tracciato. Trascina la maniglia <b>1</b> o <b>2</b> (in basso) per spostare una linea; trascina la maniglia <b>⇔</b> al centro per spostare la <b>coppia rigida</b> (intervallo invariato).</li><li>Il riquadro in alto mostra subito l\'intervallo in ms e mm e la frequenza corrispondente (/min). Con «Linee orizzontali» compaiono due linee azzurre (maniglie a sinistra) per l\'ampiezza in mm e mV (secondo il guadagno).</li><li><b>Marcia</b>: fissa un intervallo (es. un RR o un PP) e attiva «Marcia»: l\'intervallo si ripete lungo il tracciato con linee tratteggiate. Trascina la coppia per far scorrere la marcia: se le P (o le R) cadono tutte sulle linee il ritmo è regolare; una P sulla linea dentro la T = P nascosta; una P «in più» non seguita dal QRS = P bloccata; PR che si allunga fino a un QRS mancante = Wenckebach; pausa = multiplo esatto del PP → blocco SA; P regolari che «scorrono» indipendenti dai QRS = dissociazione AV.</li><li>«Usa come RR/PP/PR/QRS/QT» inserisce il valore nella scheda Ritmo come valore manuale (prevale sulla lettura automatica). Per la regolarità: scegli RR o PP, premi «＋ Aggiungi battito» su più battiti consecutivi (sposta la coppia), poi «Applica media» (media, min, max, variabilità; irregolare se la variabilità supera 120 ms o il 15% della media).</li><li>Funziona con zoom e spostamento: ingrandisci con due dita per posizionare con precisione. La calibrazione viene dalla griglia/impulso della lettura automatica o dal calibro manuale («Calibra»).</li></ol>';
  /* =====================================================================
     1.3.0 – STRUMENTI DI MISURA GUIDATA (PR, QRS, onda R/P/Q/S/T, ST, QT, PP, RR, RP)
     ===================================================================== */
  const GUIDE = {
    'g-pr': { nome: 'PR', kind: 'time', steps: ['Tocca l\'inizio dell\'onda P', 'Tocca l\'inizio del QRS (prima deflessione, Q o R)'], target: 'intervalli.pr', norm: 'normale 120–200 ms (BAV I > 200; corto < 120)' },
    'g-qrs': { nome: 'QRS', kind: 'time', steps: ['Tocca l\'inizio del QRS', 'Tocca la fine del QRS (punto J)'], target: 'intervalli.qrs', norm: 'normale < 110 ms; incompleto 110–119; blocco ≥ 120 ms' },
    'g-qt': { nome: 'QT', kind: 'time', steps: ['Tocca l\'inizio del QRS', 'Tocca la fine dell\'onda T (dove la tangente alla branca discendente incontra la linea di base)'], target: 'intervalli.qt' },
    'g-pp': { nome: 'PP', kind: 'time', steps: ['Tocca l\'inizio di un\'onda P', 'Tocca l\'inizio dell\'onda P successiva'], target: 'ritmo.pp', rate: 'ritmo.fcAtriale' },
    'g-rr': { nome: 'RR', kind: 'time', steps: ['Tocca il picco di un\'onda R', 'Tocca il picco dell\'onda R successiva'], target: 'ritmo.rr', rate: 'ritmo.fc' },
    'g-rp': { nome: 'RP', kind: 'time', steps: ['Tocca l\'inizio del QRS della tachicardia', 'Tocca l\'inizio della P retrograda che segue il QRS'], target: 'ritmo.rp' },
    'g-r': { nome: 'Onda', kind: 'wave', lead: true, steps: ['Tocca la linea di base (segmento PR o TP)', 'Tocca l\'apice dell\'onda (picco della R / nadir di Q o S)', 'Facoltativo: tocca l\'inizio dell\'onda (sulla linea di base)', 'Facoltativo: tocca la fine dell\'onda (sulla linea di base)'] },
    'g-st': { nome: 'ST', kind: 'st', lead: true, steps: ['Tocca la linea di base (segmento PR, o TP) prima del QRS', 'Tocca il punto J (fine del QRS)', 'Tocca la traccia sulla linea viola (J + 60 ms)'] }
  };
  const WAVE_OPTS = [['r', 'R'], ['s', 'S'], ['q', 'Q'], ['p', 'P'], ['t', 'T']];
  function sexAgeTxt() { const p = state.data.paziente || {}; return (p.sesso === 'F' ? 'donna' : p.sesso === 'M' ? 'uomo' : 'sesso n.d.') + (num(p.eta) != null ? ' ' + num(p.eta) + ' a' : ''); }
  function rrNow() { const r = num(state.data.ritmo.rr); if (r) return r; const f = num(state.data.ritmo.fc); return f ? 60000 / f : null; }
  function j60x(j) { return j.x + 60 / msPerMm() * pxPerMm(); }
  function guideResult(m) {
    const G = GUIDE[m], P = state.gPts, out = { ok: false };
    if (G.kind === 'time') {
      if (P.length < 2) return out;
      out.ms = Math.round(toMs(P[1].x - P[0].x)); out.ok = true;
      return out;
    }
    if (G.kind === 'wave') {
      if (P.length < 2) return out;
      out.mm = toMm(P[1].y - P[0].y); out.ok = true;
      if (P.length >= 4) out.dur = Math.round(toMs(P[3].x - P[2].x));
      return out;
    }
    if (G.kind === 'st') {
      if (P.length < 2) return out;
      out.st = toMm(P[1].y - P[0].y); out.ok = true;
      if (P.length >= 3) out.st60 = toMm(P[2].y - P[0].y);
      return out;
    }
    return out;
  }
  function renderGuide(P, m) {
    const G = GUIDE[m], pts = state.gPts;
    if (!pxPerMm()) { P.innerHTML = '<div class="hint">Prima calibra (strumento <b>Calibra</b>) oppure carica un PDF/foto letto automaticamente.</div>'; return; }
    let h = '<div class="hint"><b>' + (G.kind === 'wave' ? 'Onda: ampiezza e durata' : G.kind === 'st' ? 'Tratto ST (J e J+60)' : 'Intervallo ' + G.nome) + '</b> – ingrandisci con due dita per toccare con precisione.</div>';
    if (G.lead) {
      h += '<div class="gl-row"><select id="gLead" aria-label="Derivazione">' + C.LEADS.map(l => '<option' + (l === state.gLead ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>';
      if (G.kind === 'wave') h += '<select id="gWave" aria-label="Onda">' + WAVE_OPTS.map(o => '<option value="' + o[0] + '"' + (o[0] === state.gWave ? ' selected' : '') + '>Onda ' + o[1] + '</option>').join('') + '</select>';
      h += '</div>';
    }
    h += '<ol class="steps">' + G.steps.map((t, i) => '<li class="' + (i < pts.length ? 'done' : i === pts.length ? 'now' : '') + '">' + esc(t) + '</li>').join('') + '</ol>';
    const r = guideResult(m);
    let apply = '';
    if (r.ok) {
      if (G.kind === 'time') {
        let extra = '';
        if (m === 'g-qt') {
          const rr = rrNow();
          if (rr) { const q = TL.qtc({ qt: r.ms, rr, qrs: state.data.intervalli.qrs, sesso: state.data.paziente.sesso }); extra = '<br><small>QTc Framingham ' + fmt(q.framingham) + ' · Fridericia ' + fmt(q.fridericia) + ' · Bazett ' + fmt(q.bazett) + ' ms (RR ' + fmt(rr) + ' ms)</small>'; }
          else extra = '<br><small>Inserisci RR o FC per il QTc</small>';
        }
        if (G.rate) extra = '<br><small>Frequenza ' + fmt(60000 / r.ms) + '/min</small>';
        if (m === 'g-rp') { const pr = num(state.data.intervalli.pr); extra = '<br><small>' + (r.ms < 70 ? 'RP < 70 ms: favorisce TRNAV tipica' : pr && r.ms > pr ? 'RP > PR (RP lungo): tachicardia atriale, TRNAV atipica, PJRT' : 'RP ≥ 70 ms (RP corto < PR): favorisce TRAV ortodromica') + '</small>'; }
        if (G.norm) extra += '<br><small>' + esc(G.norm) + '</small>';
        h += '<div class="res">' + G.nome + ' = ' + r.ms + ' ms' + extra + '</div>';
        apply = '<button class="btn sm primary" id="gApply">✔ Applica ' + G.nome + ' = ' + r.ms + ' ms</button>';
      } else if (G.kind === 'wave') {
        const w = state.gWave, g = gainNow();
        let v = r.mm; const signed = (w === 'p' || w === 't');
        const shown = signed ? v : Math.abs(v);
        h += '<div class="res">' + w.toUpperCase() + ' ' + state.gLead + ' = ' + fmt(shown, 1) + ' mm · ' + fmt(shown / 10, 2) + ' mV<br><small>sulla carta ' + fmt(Math.abs(shown) * g / 10, 1) + ' mm a ' + g + ' mm/mV' + (r.dur != null ? ' · durata ' + r.dur + ' ms' : ' · tocca inizio e fine dell\'onda per la durata') + '</small></div>';
        const vr = TL.validate(w, shown, state.gLead); if (vr) h += '<div class="hint ' + (vr.lv === 'err' ? 'st-bad' : 'warn') + '">' + esc(vr.msg) + '</div>';
        apply = '<button class="btn sm primary" id="gApply">✔ Applica ' + w.toUpperCase() + ' ' + state.gLead + (r.dur != null ? ' (ampiezza + durata)' : '') + '</button>';
      } else {
        const l = state.gLead, thr = l === 'aVR' ? 1 : C.sogliaSTE(l, state.data.paziente.sesso, num(state.data.paziente.eta));
        const st = Math.round(r.st * 10) / 10;
        const ste = st >= thr, std = st <= -0.5;
        h += '<div class="res">ST ' + l + ' (J) = ' + (st > 0 ? '+' : '') + fmt(st, 1) + ' mm · ' + fmt(st / 10, 2) + ' mV' + (r.st60 != null ? '<br>J+60 = ' + (r.st60 > 0 ? '+' : '') + fmt(r.st60, 1) + ' mm' : '') + '</div>';
        h += '<div class="hint">Soglia STE ' + l + ': <b>≥ ' + fmt(thr, 1) + ' mm</b> (' + esc(sexAgeTxt()) + ', ' + (l === 'aVR' ? 'aVR' : 'IV/V UDMI') + ') → ' + (ste ? '<span class="st-bad">SOPRA SOGLIA</span>' : std ? '<span class="st-bad">sottoslivellamento ≥ 0,5 mm</span>' : '<span class="st-ok">sotto soglia</span>') + (ste ? ' – conta solo se presente in 2 derivazioni contigue.' : '') + '</div>';
        apply = '<button class="btn sm primary" id="gApply">✔ Applica ST ' + l + (r.st60 != null ? ' (J e J+60)' : '') + '</button>';
      }
    }
    h += '<div class="actions">' + apply + '<button class="btn sm" id="gReset">↺ Ricomincia</button>' + (G.lead && r.ok ? '<button class="btn sm" id="gNext">Applica e passa alla derivazione successiva</button>' : '') + '</div>';
    P.innerHTML = h;
    const gl = $('#gLead'); if (gl) gl.onchange = () => { state.gLead = gl.value; renderPanel(); };
    const gw = $('#gWave'); if (gw) gw.onchange = () => { state.gWave = gw.value; renderPanel(); };
    $('#gReset').onclick = () => { state.gPts = []; draw(); renderPanel(); };
    const doApply = () => {
      if (G.kind === 'time') {
        setField(G.target, String(r.ms)); markManual(G.target);
        if (G.rate) { setField(G.rate, String(Math.round(60000 / r.ms))); markManual(G.rate); }
        toast(G.nome + ' = ' + r.ms + ' ms applicato');
      } else if (G.kind === 'wave') {
        const w = state.gWave, l = state.gLead; let v = Math.round(r.mm * 10) / 10; if (!(w === 'p' || w === 't')) v = Math.abs(v);
        setField('leads.' + l + '.' + w, String(v)); markManual('leads.' + l + '.' + w);
        if (r.dur != null) { setField('leads.' + l + '.' + w + 'd', String(r.dur)); markManual('leads.' + l + '.' + w + 'd'); }
        toast(w.toUpperCase() + ' ' + l + ' = ' + fmt(v, 1) + ' mm' + (r.dur != null ? ', ' + r.dur + ' ms' : ''));
      } else {
        const l = state.gLead;
        setField('leads.' + l + '.st', String(Math.round(r.st * 10) / 10)); markManual('leads.' + l + '.st');
        if (r.st60 != null) { setField('leads.' + l + '.st60', String(Math.round(r.st60 * 10) / 10)); markManual('leads.' + l + '.st60'); if (l === 'V3') setField('extra.ste60V3', String(Math.round(r.st60 * 10) / 10)); }
        toast('ST ' + l + ' applicato');
      }
      refreshLeadCell('leads.' + state.gLead + '.st');
      persist();
    };
    const ga = $('#gApply'); if (ga) ga.onclick = () => { doApply(); };
    const gn = $('#gNext'); if (gn) gn.onclick = () => { doApply(); const i = C.LEADS.indexOf(state.gLead); state.gLead = C.LEADS[(i + 1) % 12]; state.gPts = []; draw(); renderPanel(); };
  }
  function drawGuide(lw, fs) {
    const G = GUIDE[state.mode]; const P = state.gPts; if (!G || !P.length) return;
    const col = '#7c3aed';
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = lw;
    P.forEach((p, i) => { g.beginPath(); g.arc(p.x, p.y, 5 * lw, 0, Math.PI * 2); g.stroke(); g.fillText(String(i + 1), p.x + 6 * lw, p.y - 6 * lw); });
    const mmPx = pxPerMm() || 6;
    if (G.kind === 'time' && P.length >= 2) {
      g.setLineDash([6 * lw, 4 * lw]); g.beginPath(); g.moveTo(P[0].x, P[0].y); g.lineTo(P[1].x, P[0].y); g.lineTo(P[1].x, P[1].y); g.stroke(); g.setLineDash([]);
      if (pxPerMm()) g.fillText(Math.round(toMs(P[1].x - P[0].x)) + ' ms', (P[0].x + P[1].x) / 2, P[0].y - 10 * lw);
    }
    if (G.kind === 'wave' || G.kind === 'st') {
      // linea di base estesa
      g.setLineDash([6 * lw, 4 * lw]); g.beginPath(); g.moveTo(P[0].x - mmPx * 8, P[0].y); g.lineTo(P[0].x + mmPx * 14, P[0].y); g.stroke(); g.setLineDash([]);
      if (P.length >= 2) { g.beginPath(); g.moveTo(P[1].x, P[0].y); g.lineTo(P[1].x, P[1].y); g.stroke(); if (pxPerMm()) g.fillText(fmt(toMm(P[1].y - P[0].y), 1) + ' mm', P[1].x + 8 * lw, (P[0].y + P[1].y) / 2); }
      if (G.kind === 'st' && P.length >= 2 && pxPerMm()) {
        const x = j60x(P[1]);
        g.strokeStyle = '#d946ef'; g.lineWidth = lw * 1.5; g.beginPath(); g.moveTo(x, P[0].y - mmPx * 12); g.lineTo(x, P[0].y + mmPx * 12); g.stroke();
        g.fillStyle = '#d946ef'; g.fillText('J+60', x + 4 * lw, P[0].y - mmPx * 12);
      }
      if (G.kind === 'wave' && P.length >= 4) { g.beginPath(); g.moveTo(P[2].x, P[2].y + 8 * lw); g.lineTo(P[3].x, P[2].y + 8 * lw); g.stroke(); if (pxPerMm()) g.fillText(Math.round(toMs(P[3].x - P[2].x)) + ' ms', (P[2].x + P[3].x) / 2, P[2].y + 22 * lw); }
    }
  }
  // punti usati dalla lettura automatica per R e S: base (quadrato) e apice/nadir (rombo), trascinabili
  function drawApex(lw, fs) {
    (state.overlay || []).forEach(o => {
      if (o.t !== 'apex') return;
      const col = o.k === 'r' ? '#e5484d' : '#2b6cdf', r = (pxPerMm() && pxPerMm() * state.v.s < 3 ? 3 : 5) * lw;
      g.strokeStyle = col; g.lineWidth = lw;
      g.setLineDash([3 * lw, 3 * lw]); g.beginPath(); g.moveTo(o.bx, o.by); g.lineTo(o.x, o.by); g.lineTo(o.x, o.y); g.stroke(); g.setLineDash([]);
      g.fillStyle = col; g.beginPath(); g.moveTo(o.x, o.y - r); g.lineTo(o.x + r, o.y); g.lineTo(o.x, o.y + r); g.lineTo(o.x - r, o.y); g.closePath(); g.fill();
      g.fillStyle = '#16a34a'; g.fillRect(o.bx - r * 0.8, o.by - r * 0.8, r * 1.6, r * 1.6);
      // etichette solo quando l'ingrandimento le rende leggibili (≥ 3 px/mm sullo schermo)
      if (pxPerMm() && pxPerMm() * state.v.s >= 3) { g.fillStyle = col; g.fillText((o.k === 'r' ? 'R ' : 'S ') + o.lead + (o.lim ? ' ≥' : ' ') + fmt(Math.abs(toMm(o.y - o.by)), 1), o.x + 7 * lw, o.y + (o.k === 'r' ? -4 : 12) * lw); }
    });
  }
  function hitApex(p) {
    // p in coordinate dello schermo; restituisce la maniglia più vicina entro 18 px
    const v = state.v; let best = null, bd = 18;
    (state.overlay || []).forEach(o => {
      if (o.t !== 'apex') return;
      [['apex', o.x, o.y], ['base', o.bx, o.by]].forEach(([part, x, y]) => { const d = Math.hypot(x * v.s + v.tx - p.x, y * v.s + v.ty - p.y); if (d < bd) { bd = d; best = { o, part }; } });
    });
    return best;
  }
  function applyApexDrag(o, part) {
    const lead = o.lead;
    const items = (state.overlay || []).filter(q => q.t === 'apex' && q.lead === lead);
    if (part === 'base') items.forEach(q => { q.by = o.by; });
    items.forEach(q => {
      if (part === 'apex' && q !== o) return;
      const v = Math.round(Math.abs(toMm(q.y - q.by)) * 10) / 10;
      const p = 'leads.' + lead + '.' + q.k; q.lim = false;
      setField(p, String(v)); markManual(p);
    });
    toast((part === 'base' ? 'Linea di base ' : (o.k === 'r' ? 'R ' : 'S ')) + lead + ' corretta' + (part === 'base' ? '' : ': ' + fmt(Math.abs(toMm(o.y - o.by)), 1) + ' mm'));
    persist();
  }

  // pannello strumenti
  const TIME_TARGETS = [['intervalli.pr', 'PR'], ['intervalli.qrs', 'QRS'], ['intervalli.qt', 'QT'], ['intervalli.p', 'Durata P'], ['ritmo.rr', 'RR'], ['ritmo.pp', 'PP'], ['ritmo.rp', 'RP'], ['ritmo.pausaMax', 'Pausa massima'], ['atri.ptfDur', 'PTFV1 durata']];
  function ampTargets() {
    const o = [];
    C.LEADS.forEach(l => { o.push(['leads.' + l + '.st', 'ST ' + l]); });
    C.LEADS.forEach(l => { o.push(['leads.' + l + '.r', 'R ' + l], ['leads.' + l + '.s', 'S ' + l], ['leads.' + l + '.t', 'T ' + l]); });
    o.push(['extra.ste60V3', 'STE60 V3'], ['extra.stV4R', 'ST V4R'], ['extra.stPost', 'ST V7–V9'], ['atri.pAmpII', 'P in II'], ['atri.pAmpV1', 'P+ in V1'], ['atri.ptfDepth', 'PTFV1 profondità']);
    return o;
  }
  function renderPanel() {
    const P = $('#toolPanel'); const m = state.mode;
    if (!state.img) { P.innerHTML = GUIDE[m] ? '<div class="hint">Carica una foto o un PDF dell\'ECG per usare lo strumento ' + GUIDE[m].nome + '.</div>' : ''; return; }
    if (GUIDE[m]) return renderGuide(P, m);
    if (m === 'cal2') return renderCal2(P);
    if (m === 'pan') { P.innerHTML = '<div class="hint">Trascina per spostare, pizzica per ingrandire. Seleziona uno strumento per misurare.</div>'; return; }
    if (m === 'cal') {
      let h = '<div class="hint"><b>Calibrazione:</b> tocca due punti della griglia a distanza nota (es. 5 quadrati grandi = 25 mm in orizzontale, oppure il segnale di taratura da 10 mm). Ingrandisci per precisione.</div>';
      if (state.calPts.length === 2) {
        const [a, b] = state.calPts; const dist = Math.hypot(b.x - a.x, b.y - a.y);
        h += '<div class="assign"><input id="calMm" inputmode="decimal" value="25" aria-label="mm"><button class="btn sm primary" id="calOk">Conferma mm</button></div><div class="hint">Distanza: ' + fmt(dist) + ' px</div>';
        P.innerHTML = h;
        $('#calOk').onclick = () => {
          const mm = num($('#calMm').value); if (!mm || mm <= 0) return toast('mm non validi');
          state.data.cal = { pxPerMm: dist / mm, fonte: 'manuale', data: new Date().toISOString() };
          state.calPts = []; updateCalStatus(); draw(); persist(); toast('Calibrato: ' + fmt(dist / mm, 1) + ' px/mm'); setMode('mis');
        };
        return;
      }
      P.innerHTML = h + '<div class="hint">Punti: ' + state.calPts.length + '/2</div>';
      return;
    }
    if (m === 'mis') {
      let h = '<div class="hint"><b>Calibro:</b> 1° tocco = inizio (per le ampiezze: linea di base PR/TP), 2° tocco = fine (punto J, apice R, nadir S…).</div>';
      if (state.misPts.length === 2) {
        const [a, b] = state.misPts;
        const ms = toMs(b.x - a.x), mm = toMm(b.y - a.y);
        h += '<div class="res">Δt ' + fmt(ms) + ' ms · Δ ' + fmt(mm, 1) + ' mm (' + fmt(mm / 10, 2) + ' mV)</div>';
        h += '<div class="assign"><select id="tTarget">' + TIME_TARGETS.map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join('') + '</select><button class="btn sm" id="tAssign">Assegna ' + fmt(ms) + ' ms</button></div>';
        h += '<div class="assign"><select id="aTarget">' + ampTargets().map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join('') + '</select><button class="btn sm" id="aAssign">Assegna ' + fmt(mm, 1) + ' mm</button></div>';
        P.innerHTML = h;
        const sel = $('#aTarget'); if (renderPanel.lastA) sel.value = renderPanel.lastA;
        const tsel = $('#tTarget'); if (renderPanel.lastT) tsel.value = renderPanel.lastT;
        $('#tAssign').onclick = () => { renderPanel.lastT = tsel.value; setField(tsel.value, String(Math.round(ms))); toast(tsel.options[tsel.selectedIndex].text + ' = ' + Math.round(ms) + ' ms'); };
        $('#aAssign').onclick = () => {
          const p = sel.value; renderPanel.lastA = p;
          let val = Math.round(mm * 2) / 2; // risoluzione 0,5 mm
          if (/\.(r|s)$/.test(p) || /pAmp|ptfDepth/.test(p)) val = Math.abs(val);
          setField(p, String(val)); toast(sel.options[sel.selectedIndex].text + ' = ' + val + ' mm');
          if (sel.selectedIndex < sel.options.length - 1 && /^leads\.\w+\.st$/.test(p)) { sel.selectedIndex++; renderPanel.lastA = sel.value; }
        };
        return;
      }
      P.innerHTML = h + '<div class="hint">Punti: ' + state.misPts.length + '/2</div>';
      return;
    }
    if (m === 'r' || m === 'p') {
      const k = m === 'r' ? 'rMarks' : 'pMarks';
      const xs = state[k].map(p => p.x).sort((a, b) => a - b);
      const iv = []; for (let i = 1; i < xs.length; i++) iv.push(toMs(xs[i] - xs[i - 1]));
      let h = '<div class="hint"><b>' + (m === 'r' ? 'Marca il picco di ogni onda R' : 'Marca l\'inizio di ogni onda P') + '</b> su una striscia di ritmo (idealmente DII lungo). Marker: ' + xs.length + '.</div>';
      if (iv.length) {
        const mean = iv.reduce((a, b) => a + b, 0) / iv.length, mn = Math.min.apply(null, iv), mx = Math.max.apply(null, iv);
        h += '<div class="res">' + (m === 'r' ? 'FC ' : 'F. atriale ') + fmt(60000 / mean) + '/min · ' + (m === 'r' ? 'RR' : 'PP') + ' ' + fmt(mean) + ' ms</div><div class="hint">min ' + fmt(mn) + ' – max ' + fmt(mx) + ' ms · variabilità ' + fmt(mx - mn) + ' ms' + (iv.length >= 3 ? (mx - mn > Math.max(120, 0.15 * mean) ? ' → irregolare' : ' → regolare') : '') + '</div>';
        if (m === 'p' && mean < 170) h += '<div class="disclaimer">PP medio ' + fmt(mean) + ' ms: troppo breve (FC atriale > 350/min). Hai marcato inizio e fine della stessa P? Metti <b>un solo marker per ogni P</b>, sull\'inizio di P consecutive.</div>';
        if (m === 'r' && mean < 200) h += '<div class="disclaimer">RR medio ' + fmt(mean) + ' ms: troppo breve. Metti <b>un solo marker per ogni QRS</b>, sul picco della R.</div>';
        h += '<div class="actions"><button class="btn sm primary" id="applyMarks">Applica ' + (m === 'r' ? 'FC/RR' : 'PP/f. atriale') + '</button>' + (m === 'r' ? '<button class="btn sm" id="applyPause">Pausa max = ' + fmt(mx) + ' ms</button>' : '') + '</div>';
        P.innerHTML = h;
        $('#applyMarks').onclick = () => {
          if (m === 'r') { state.data.ritmo.rrList = iv.map(Math.round); setField('ritmo.rr', String(Math.round(mean))); setField('ritmo.fc', String(Math.round(60000 / mean))); }
          else { state.data.ritmo.ppList = iv.map(Math.round); setField('ritmo.pp', String(Math.round(mean))); setField('ritmo.fcAtriale', String(Math.round(60000 / mean))); }
          toast('Valori applicati');
        };
        if (m === 'r') $('#applyPause').onclick = () => { setField('ritmo.pausaMax', String(Math.round(mx))); toast('Pausa massima impostata'); };
        return;
      }
      P.innerHTML = h;
    }
  }
  function updateCalStatus() {
    const c = state.data.cal;
    $('#calStatus').innerHTML = c && c.pxPerMm ? 'Calibrato: <b>' + fmt(c.pxPerMm, 2) + ' px/mm</b> (' + c.fonte + ') · 1 mm = ' + fmt(msPerMm()) + ' ms · ampiezze normalizzate a 10 mm/mV.' : 'Non calibrato: usa lo strumento Calibra sulla griglia.';
  }

  /* ---------------- lettura automatica del PDF ---------------- */
  async function readPdf(pageNo) {
    toast('Lettura del PDF in corso…', 8000);
    let res;
    try { res = await window.ECGPdf.analyzePdf(state.pdfBuf.slice(0), { page: pageNo, profilo: state.data.tecnica.profilo || 'auto', velocita: num(state.data.tecnica.velocita), guadagno: num(state.data.tecnica.guadagno) }); }
    catch (e) { console.error(e); toast('PDF non leggibile: ' + e.message, 5000); return null; }
    const RS = res.renderScale;
    state.data.cal = { pxPerMm: res.pxPerMm, fonte: 'PDF – ' + res.calMethod, data: new Date().toISOString() };
    state.data.tecnica.velocita = String(res.speed); state.data.tecnica.guadagno = String(res.gain);
    ['tecnica.velocita', 'tecnica.guadagno'].forEach(p => { const el = document.querySelector('[data-p="' + p + '"]'); if (el) el.value = get(state.data, p); });
    state.overlay = (res.overlay || []).map(o => Object.assign({}, o, { x: o.x != null ? o.x * RS : null, y: o.y * RS, x0: o.x0 != null ? o.x0 * RS : null, x1: o.x1 != null ? o.x1 * RS : null, bx: o.bx != null ? o.bx * RS : undefined, by: o.by != null ? o.by * RS : undefined }));
    state.auto = summarizeAuto(res);
    autoApply();
    renderAuto();
    toast(res.ok ? 'PDF letto: interpretazione pronta.' : 'PDF caricato: ' + (res.warnings[0] || 'lettura automatica non disponibile'), 4000);
    return res.canvas;
  }
  async function readPhoto(file) {
    toast('Lettura della foto in corso…', 10000);
    let res;
    try {
      res = await window.ECGPhoto.analyzeImageFile(file, { profilo: state.data.tecnica.profilo || 'auto', velocita: num(state.data.tecnica.velocita), guadagno: num(state.data.tecnica.guadagno), flip: state.flipOverride });
    } catch (e) { console.error(e); toast('Foto non leggibile: ' + e.message, 5000); return null; }
    if (res.ok && res.pxPerMm) {
      state.data.cal = { pxPerMm: res.pxPerMm, fonte: 'foto raddrizzata – ' + res.calMethod, data: new Date().toISOString() };
      state.data.tecnica.guadagno = String(res.gain);
      const el = document.querySelector('[data-p="tecnica.guadagno"]'); if (el) el.value = state.data.tecnica.guadagno;
      state.overlay = res.overlay || [];
    } else { state.data.cal = null; state.overlay = []; }
    state.auto = summarizeAuto(res);
    autoApply();
    renderAuto();
    const q = res.quality || {};
    const cf = state.data.autoConf || {};
    toast(res.ok ? (cf.livello === 'insufficiente' ? 'Foto letta con qualità bassa (' + (cf.motivo || q.score + '/100') + '): interpretazione parziale – rifai la foto o completa in «Modifica».' : 'Foto letta (qualità ' + q.level + ', ' + q.score + '/100): interpretazione pronta.') : (res.warnings[0] || 'Lettura automatica non riuscita') + ' — puoi misurare con calibro e marker in «Modifica».', 5000);
    return res.ok ? res.canvas : (res.original || res.canvas);
  }
  function summarizeAuto(res) {
    const L = {};
    Object.keys(res.leads || {}).forEach(k => { const l = res.leads[k]; L[k] = { R: l.R, S: l.S, Q: l.Q, st: l.st, st60: l.st60, T: l.T, qrs: l.qrs, qt: l.qt, n: l.n, rLim: !!l.rLim, sLim: !!l.sLim, stLim: !!l.stLim, rVar: !!l.rVar, sVar: !!l.sVar, prDep: l.prDep, stTP: l.stTP, rpt: l.rpt, rW: l.rW, qW: l.qW, Rp: l.Rp, sW: l.sW, unrel: !!l.unrel, stRobust: !!l.stRobust, sEst: l.sEst, rEst: l.rEst, notch: l.notch || null, jw: l.jw || 0, stShape: l.stShape || null, tpDrop: l.tpDrop, nSpike: l.nSpike || 0, jGlob: !!l.jGlob, tSym: l.tSym, tArea: l.tArea, tW50: l.tW50, tUp: l.tUp, tDown: l.tDown, qPP: l.qPP, tBif: l.tBif || null, rsI: l.rsI, ttfp: l.ttfp, vi: l.vi, vt: l.vt, iPol: l.iPol || 0, iDur: l.iDur, iAmp: l.iAmp, nDesc: !!l.nDesc }; });
    const prDep = {}; Object.keys(L).forEach(k => { if (L[k].prDep != null) prDep[k] = L[k].prDep; });
    const r = res.rhythm;
    return {
      ok: res.ok, source: res.source || 'pdf', profileNote: res.profileNote || null, leadsUnreliable: res.leadsUnreliable || null, quality: res.quality || null, profile: res.profile || null, rotation: res.rotation, pxPerMm: res.pxPerMm,
      calMethod: res.calMethod, speed: res.speed, gain: res.gain, layout: res.layout, page: res.page, numPages: res.numPages, pxOrig: res.pxOrig != null ? res.pxOrig : null,
      warnings: res.warnings || [], machine: res.machine || {}, textLines: res.textLines || [], leads: L, glob: res.glob || {}, prDep, waves: res.waves || null,
      rhythm: r ? { hr: r.hr, rr: r.rr, rrMean: r.rrMean, rrVar: r.rrVar, pPresenti: r.pPresenti, pSrc: r.pSrc, pr: r.pr, prSpread: r.prSpread, pDur: r.pDur, lead: r.lead, ectopic: r.ectopic || 0, pvc: r.pvc || 0, esv: r.esv || 0, bigem: !!r.bigem, interp: r.interp || 0, paced: r.paced || null, nP: r.nP } : null
    };
  }
  const r1 = x => x == null || !isFinite(x) ? null : Math.round(x * 10) / 10;
  function renderAuto() {
    const el = $('#autoCard'); const A = state.auto;
    if (!A) { el.classList.add('hidden'); el.innerHTML = ''; return; }
    el.classList.remove('hidden');
    const M = A.machine, G = A.glob, R = A.rhythm;
    const photo = A.source === 'foto';
    let h = '<h3>🤖 Lettura automatica ' + (photo ? 'della foto' : 'del PDF') + '</h3>';
    if (photo && A.quality) {
      const Q = A.quality, cls = Q.level === 'buona' ? 'normale' : Q.level === 'accettabile' ? 'moderato' : 'critico';
      h += '<div class="qbox q-' + cls + '"><b>Qualità della foto: ' + Q.score + '/100 – ' + esc(Q.level) + '</b>' +
        (Q.items && Q.items.length ? '<ul>' + Q.items.map(it => '<li><i class="dot ' + (it.punti >= 10 || (it.nome === 'Nitidezza' && it.punti >= 18) ? 'normale' : it.punti > 0 ? 'moderato' : 'critico') + '"></i>' + esc(it.nome) + ': ' + esc(it.nota) + '</li>').join('') + '</ul>' : '') + '</div>';
    }
    h += '<div class="kv"><b>Esito</b><span>' + (A.ok ? (photo ? 'tracciato letto (' : 'traccia vettoriale letta (') + Object.keys(A.leads).length + '/12 derivazioni)' : 'lettura automatica non disponibile') + '</span>' +
      (A.calMethod ? '<b>Calibrazione</b><span>' + esc(A.calMethod) + '</span>' : '') + (A.speed ? '<b>Velocità / guadagno</b><span>' + A.speed + ' mm/s · ' + A.gain + ' mm/mV</span>' : '') +
      (photo && A.rotation != null ? '<b>Raddrizzamento</b><span>rotazione ' + A.rotation + '°</span>' : '') +
      (A.layout ? '<b>Derivazioni</b><span>' + esc(A.layout === 'etichette' ? 'riconosciute dalle etichette' : A.layout === 'presunto' ? 'disposizione standard presunta' : A.layout) + '</span>' : '') + '</div>';
    if (photo) h += '<div class="actions"><button class="btn sm" id="reFlip">🔃 Tracciato capovolto? Rileggi ruotato di 180°</button></div>';
    if (photo) h += '<div class="actions"><select id="reProfile" class="btn sm">' + PROFILE_OPTS.map(o => '<option value="' + o[0] + '"' + ((state.data.tecnica.profilo || 'auto') === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select><button class="btn sm" id="reRead">🔄 Rileggi con questo formato</button></div>';
    if (A.numPages > 1) h += '<div class="actions">' + Array.from({ length: Math.min(A.numPages, 6) }, (_, i) => '<button class="btn sm' + (i + 1 === A.page ? ' primary' : '') + '" data-pdfpage="' + (i + 1) + '">Pagina ' + (i + 1) + '</button>').join('') + '</div>';
    if (A.warnings.length) h += '<div class="disclaimer">' + A.warnings.map(esc).join('<br>') + '</div>';
    if (A.ok) {
      // 1.4.0: con le misure stampate inserite la colonna «Stampate» mostra il confronto (differenze evidenziate)
      const SP = state.data.stampate || {}; const sp = k => num(SP[k]);
      const showSp = photo && STAMP_F.some(f => sp(f[0]) != null);
      const tolOf = { ' /min': 3, ' ms': 20, '°': 20 };
      const row = (lab, tr, mc, u) => { const off = mc != null && tr != null && Math.abs(tr - mc) > (tolOf[u] || 20); return '<tr><td>' + lab + '</td><td' + (off ? ' class="lim" title="differenza dal valore stampato"' : '') + '>' + (tr == null ? '—' : fmt(tr) + (u || '')) + '</td>' + (photo && !showSp ? '' : '<td>' + (mc == null ? '—' : fmt(mc) + (u || '')) + '</td>') + '</tr>'; };
      const Mx = showSp ? { fc: sp('fc'), pr: sp('pr'), qrs: sp('qrs'), qt: sp('qt'), qtc: sp('qtc'), assi: { qrs: sp('ar') }, p: null } : M;
      h += '<h4>Misure</h4><table class="meas auto"><tr><td></td><td><b>' + (photo ? 'Dalla foto' : 'Traccia') + '</b></td>' + (photo && !showSp ? '' : '<td><b>' + (showSp ? 'Stampate' : 'Elettrocardiografo') + '</b></td>') + '</tr>' +
        row('FC', R && R.hr, Mx.fc, ' /min') + row(photo ? 'PR (dalla foto: da verificare' + (R && R.pPresenti ? ')' : ', non applicato)') : 'PR', G.pr, Mx.pr, ' ms') + row('QRS', G.qrs, Mx.qrs, ' ms') + row('QT', G.qt, Mx.qt, ' ms') +
        row('QTc', null, Mx.qtc, ' ms') + row('Asse QRS', A.leadsUnreliable ? null : G.asse, Mx.assi && Mx.assi.qrs, '°') + row(photo ? 'Durata P (indicativa, non applicata)' : 'Durata P', G.p, Mx.p, ' ms') + '</table>';
      if (photo && G.qrs != null && G.qrs >= 120) h += '<div class="disclaimer">QRS ' + fmt(G.qrs) + ' ms letto dalla foto: nei tracciati con voltaggi alti o tracce sovrapposte la foto tende a sovrastimarlo. Confrontalo con il valore stampato prima di applicarlo.</div>';
      if (R) h += '<p class="hint">Ritmo (' + esc(R.lead) + '): RR medio ' + fmt(R.rrMean) + ' ms, variabilità ' + fmt(R.rrVar) + ' ms → ' + (isIrregular(R) ? '<b>irregolare</b>' : 'regolare') + '; onde P ' + (R.pPresenti ? 'riconosciute prima di ogni QRS (PR ' + fmt(R.pr) + ' ms)' : '<b>non riconosciute</b> con certezza') + '.</p>';
      const man = state.data.manual || {};
      h += '<h4>Derivazioni (mm)</h4><div class="lead-table-wrap"><table class="lead-table auto"><tr><th></th><th>R</th><th>S</th><th>ST J</th><th>ST60</th><th>T</th><th>batt.</th></tr>' +
        C.LEADS.map(k => { const l = A.leads[k]; if (!l) return '<tr><td class="ln">' + k + '</td><td colspan="6" class="hint">non letta</td></tr>'; const stc = l.st > 0.05 ? 'pos' : l.st < -0.05 ? 'neg' : ''; const mk = q => man['leads.' + k + '.' + q] ? ' ✎' : ''; return '<tr><td class="ln">' + k + '</td><td' + (l.rLim ? ' class="lim" title="tracce sovrapposte: valore minimo"' : '') + '>' + (l.rLim ? '≥' : '') + fmt(l.R, 1) + mk('r') + '</td><td' + (l.sLim ? ' class="lim"' : '') + '>' + (l.sLim ? '≥' : '') + fmt(l.S, 1) + mk('s') + '</td><td class="' + stc + '">' + (l.stLim ? '<span class="lim">n.m.</span>' : fmt(l.st, 1)) + mk('st') + '</td><td>' + fmt(l.st60, 1) + '</td><td>' + fmt(l.T, 1) + mk('t') + '</td><td>' + l.n + '</td></tr>'; }).join('') + '</table></div>';
      if (C.LEADS.some(k => A.leads[k] && (A.leads[k].rLim || A.leads[k].sLim || A.leads[k].stLim))) h += '<div class="disclaimer"><b>≥</b> = traccia sovrapposta a quella della riga vicina (R alte / S profonde, tipico dell\'IVS nel formato 6×2): il valore è misurato fino al punto di contatto ed è di norma un <b>minimo</b> (se le tracce si incrociano oltre la linea di base della riga vicina può essere del tutto inattendibile): <b>va sempre verificato</b>. <b>n.m.</b> = ST non misurabile per lo stesso motivo. Trascina il rombo dell\'apice sul tracciato oppure usa lo strumento «Onda R» / «ST».</div>';
      const pdl = ['I', 'II', 'aVF', 'V2', 'V3', 'V4', 'V5', 'V6'].filter(k => A.prDep && A.prDep[k] != null && A.prDep[k] <= -0.4);
      if (pdl.length >= 3) h += '<div class="disclaimer"><b>PR sottoslivellato</b> rispetto al tratto TP in ' + pdl.map(k => k + ' ' + fmt(A.prDep[k], 1)).join(', ') + ' mm' + (A.prDep.aVR >= 0.3 ? '; PR sopraslivellato in aVR +' + fmt(A.prDep.aVR, 1) + ' mm' : '') + ': segno a favore di pericardite, proposto nella scheda Pattern (verifica). ST rispetto al TP: ' + C.LEADS.filter(k => A.leads[k] && A.leads[k].stTP != null).map(k => k + ' ' + fmt(A.leads[k].stTP, 1)).join(', ') + ' mm.</div>';
      h += '<p class="hint">Sul tracciato: <span style="color:#16a34a">▬ ■</span> linea di base, <span style="color:#f76b15">●</span> punto J, <span style="color:#e5484d">◆</span> apice della R e <span style="color:#2b6cdf">◆</span> nadir della S usati per le ampiezze (<b>trascinali</b> con il dito per correggerli: il valore viene aggiornato e registrato come correzione manuale), <span style="color:#e5484d">|</span> onde R della striscia del ritmo.</p>';
      if (photo) h += '<p class="hint">Le misure stampate dall\'elettrocardiografo (FC, PR, QRS, QT/QTc, assi) restano le più affidabili: se le leggi sul foglio, inseriscile nel riquadro «Misure stampate» qui sotto (prevalgono sulla foto). Con voltaggi molto alti (QRS che invadono la riga vicina, tipico dell\'IVS) R e S non sono misurabili dalla foto: misurale con il calibro.</p>';
      h += '<div class="actions">' + (state.preAuto ? '<button class="btn" id="autoUndo">↩️ Annulla lettura automatica</button>' : '<button class="btn primary" id="autoApply">🤖 Applica di nuovo la lettura</button>') + '</div>';
    }
    h += '<div class="actions">' + (state.data.fotoDaVerificare && A.ok ? '<button class="btn sm" id="autoVerify">✔ Ho controllato le misure</button>' : '') + '<button class="btn sm" id="reportBad">📨 Segnala una lettura errata</button></div>';
    if (A.textLines.length) h += '<details style="margin-top:10px"><summary class="hint">Testo stampato nel PDF (' + A.textLines.length + ' righe – non viene inserito nel referto)</summary><pre class="pdftext">' + esc(A.textLines.join('\n')) + '</pre></details>';
    el.innerHTML = h;
    const ap = $('#autoApply'); if (ap) ap.onclick = () => applyAuto(true);
    const rr = $('#reRead'); if (rr) rr.onclick = async () => {
      if (!state.photoFile) return toast('Ricarica la foto per rileggerla con un altro formato');
      setField('tecnica.profilo', $('#reProfile').value);
      const c = await readPhoto(state.photoFile); if (!c) return;
      state.img = c; state.imgUrl = c.toDataURL('image/jpeg', 0.88); storeImage(); updateCalStatus(); fit(); persist();
    };
    const rf = $('#reFlip'); if (rf) rf.onclick = async () => {
      if (!state.photoFile) return toast('Ricarica la foto per rileggerla capovolta');
      const cur = A.rotation === 180 || A.rotation === 270; // la lettura attuale è già capovolta?
      state.flipOverride = !cur;
      const c = await readPhoto(state.photoFile); state.flipOverride = undefined; if (!c) return;
      state.img = c; state.imgUrl = c.toDataURL('image/jpeg', 0.88); storeImage(); updateCalStatus(); fit(); persist();
      toast('Tracciato riletto ruotato di 180°: controlla le derivazioni e premi «Applica».', 5000);
    };
    const rb = $('#reportBad'); if (rb) rb.onclick = exportCaseReport;
    const av = $('#autoVerify'); if (av) av.onclick = confirmFoto;
    const au = $('#autoUndo'); if (au) au.onclick = undoAuto;
  }
  /* =====================================================================
     1.4.0 – MISURE STAMPATE dall'elettrocardiografo (riquadro in alto sul foglio dell'ELI 280):
     compilazione rapida (≈ 10 s), prevalgono sulla lettura della foto (valori manuali ✎)
     ===================================================================== */
  const STAMP_F = [['fc', 'FC', '/min'], ['pr', 'PR', 'ms'], ['qrs', 'QRS', 'ms'], ['qt', 'QT', 'ms'], ['qtc', 'QTc', 'ms'], ['ap', 'Asse P', '°'], ['ar', 'Asse R', '°'], ['at', 'Asse T', '°']];
  function renderStamp() {
    const el = $('#stampCard'); if (!el) return;
    const s = state.data.stampate || {};
    let h = '<h3>🖨 Misure stampate dall\'elettrocardiografo</h3><p class="hint">Copia i valori del riquadro stampato (ELI 280: Freq Vent, Int PR, Dur QRS, QT/QTc, Assi P-R-T). Sono più affidabili della lettura della foto e, applicati, <b>prevalgono</b> su di essa.</p>';
    h += '<div class="stamp-grid">' + STAMP_F.map(f => '<label><span>' + f[1] + '</span><input data-st="' + f[0] + '" inputmode="numeric" placeholder="' + f[2] + '" value="' + esc(s[f[0]] != null ? s[f[0]] : '') + '" aria-label="' + f[1] + ' stampato"></label>').join('') + '</div>';
    h += '<label class="chk"><input type="checkbox" data-st="ivs"' + (s.ivs ? ' checked' : '') + '> L\'apparecchio segnala «criteri di voltaggio per IVS»</label>';
    h += '<div class="actions"><button class="btn primary sm" id="stampApply">✅ Applica misure stampate</button><button class="btn sm" id="stampClear">Cancella</button></div>';
    if (s.applicate) h += '<p class="hint">Applicate: ' + STAMP_F.filter(f => s[f[0]] != null && s[f[0]] !== '').map(f => f[1] + ' ' + s[f[0]]).join(' · ') + '.</p>';
    el.innerHTML = h;
    el.querySelectorAll('[data-st]').forEach(inp => inp.addEventListener('input', () => {
      state.data.stampate = state.data.stampate || {};
      const k = inp.dataset.st; if (k === 'ivs') state.data.stampate.ivs = inp.checked; else { const v = inp.value.replace(',', '.').replace(/[^0-9.\-]/g, ''); state.data.stampate[k] = v === '' ? null : v; }
      persist(); if (k === 'ivs') schedule();
    }));
    $('#stampApply').onclick = applyStamp;
    $('#stampClear').onclick = () => { state.data.stampate = {}; renderStamp(); schedule(); };
  }
  function applyStamp() {
    const s = state.data.stampate || {}; const n = k => num(s[k]);
    const bad = [];
    if (n('fc') != null && (n('fc') < 15 || n('fc') > 300)) bad.push('FC');
    if (n('pr') != null && (n('pr') < 60 || n('pr') > 600)) bad.push('PR');
    if (n('qrs') != null && (n('qrs') < 40 || n('qrs') > 300)) bad.push('QRS');
    if (n('qt') != null && (n('qt') < 180 || n('qt') > 800)) bad.push('QT');
    ['ap', 'ar', 'at'].forEach(k => { if (n(k) != null && (n(k) < -180 || n(k) > 360)) bad.push('asse'); });
    if (bad.length) return toast('Valori non plausibili: ' + bad.join(', ') + '. Controlla e riprova.', 5000);
    const put = (p, v) => { if (v == null) return; setField(p, String(Math.round(v))); markManual(p); };
    if (n('fc') != null) { put('ritmo.fc', n('fc')); put('ritmo.rr', 60000 / n('fc')); }
    put('intervalli.pr', n('pr')); put('intervalli.qrs', n('qrs')); put('intervalli.qt', n('qt'));
    if (n('ar') != null) put('asse.gradi', n('ar') > 180 ? n('ar') - 360 : n('ar'));
    if (n('at') != null) put('asse.t', n('at') > 180 ? n('at') - 360 : n('at')); // 1.7.6: asse della T stampato
    s.applicate = new Date().toISOString(); state.data.stampate = s;
    renderStamp(); schedule();
    toast('Misure stampate applicate (valori manuali ✎: prevalgono sulla lettura della foto).', 5000);
  }
  function isIrregular(R) { return R && R.rr && R.rr.length >= 3 && R.rrVar > Math.max(120, 0.15 * R.rrMean); }
  // 1.5.0 – FLUSSO TUTTO AUTOMATICO: la lettura viene applicata subito e il referto generato; resta
  // «Annulla lettura automatica»; i valori a bassa affidabilità sono evidenziati e tutto resta modificabile
  function autoApply() {
    const A = state.auto; if (!A) return;
    // rilettura (altro profilo / capovolta): i valori della lettura precedente non corretti a mano vengono tolti
    const man = state.data.manual || {};
    if (state.data.autoVals) Object.keys(state.data.autoVals).forEach(p => { if (!man[p]) set(state.data, p, ''); });
    if (!state.preAuto) state.preAuto = JSON.stringify(state.data);
    applyAuto(true, true);
  }
  function undoAuto() {
    if (!state.preAuto) return toast('Nessuna lettura automatica da annullare.');
    const keepPaz = state.data.paziente, keepCtx = state.data.contesto;
    state.data = JSON.parse(state.preAuto); state.data.paziente = keepPaz; state.data.contesto = keepCtx;
    state.preAuto = null; state.overlay = [];
    renderAllForms(); analyze(); persist(); draw(); renderAuto();
    toast('Lettura automatica annullata: valori del tracciato rimossi (dati del paziente mantenuti).', 5000);
  }
  function applyAuto(all, silent) {
    const A = state.auto; if (!A) return;
    // 1.3.0: i valori corretti a mano prevalgono sulla lettura automatica
    const man = state.data.manual || {}; let kept = 0;
    const av = {};
    const put = (p, v) => { if (man[p]) { kept++; return; } av[p] = v; setFieldRaw(p, v); };
    const out = window.ECGAuto.apply(A, state.data, put, { all });
    A.stEsclusi = out.stEsclusi;
    state.data.lowConf = out.lowConf; state.data.autoVals = av; state.data.correzioni = state.data.correzioni || [];
    if (A.source === 'foto') state.data.fotoDaVerificare = true;
    state.data.refertoAuto = { src: A.source, quando: new Date().toISOString(), conf: out.conf.livello };
    state.data.autoApplied = { src: A.source, profilo: state.data.tecnica.profilo || 'auto', qualita: A.quality ? A.quality.score : null, quando: new Date().toISOString(), valori: snapshotValues() };
    renderLeadTable(); markLowConf(); analyze(); persist();
    if (silent) return;
    const noP = all && A.rhythm && !A.rhythm.pPresenti;
    toast('Valori applicati.' + (kept ? ' ' + kept + ' valori corretti a mano sono stati mantenuti.' : '') + (noP ? ' Onde P non riconosciute: specificale nella scheda Ritmo.' : '') + (A.stEsclusi && A.stEsclusi.length ? ' ST non applicato in ' + A.stEsclusi.join(', ') + ' (battiti troppo diversi): misuralo con lo strumento «ST».' : ''), 7000);
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-pdfpage]'); if (!b || !state.pdfBuf) return;
    const c = await readPdf(+b.dataset.pdfpage); if (!c) return;
    state.img = c; state.imgUrl = c.toDataURL('image/jpeg', 0.88); storeImage(); updateCalStatus(); fit(); renderAuto(); persist();
  });

  /* ---------------- registro di precisione ---------------- */
  function snapshotValues() {
    const d = state.data, v = { leads: {} };
    C.LEADS.forEach(k => { const l = d.leads[k] || {}; v.leads[k] = { r: num(l.r), s: num(l.s), q: num(l.q), st: num(l.st), st60: num(l.st60), t: num(l.t) }; });
    v.pr = num(d.intervalli.pr); v.qrs = num(d.intervalli.qrs); v.qt = num(d.intervalli.qt); v.fc = num(d.ritmo.fc); v.asse = num(d.asse.gradi);
    return v;
  }
  function precisionDiff() {
    const a = state.data.autoApplied; if (!a) return null;
    const cur = snapshotValues(), out = { src: a.src, profilo: a.profilo, qualita: a.qualita, diff: { st: [], r: [], s: [], t: [], st60: [] }, bias: { r: [], s: [], st: [] }, glob: {}, corretti: 0, totale: 0, manuali: Object.keys(state.data.manual || {}).length, lim: (state.auto && state.auto.leads) ? Object.keys(state.auto.leads).filter(k => state.auto.leads[k].rLim || state.auto.leads[k].sLim || state.auto.leads[k].stLim) : [] };
    C.LEADS.forEach(k => ['r', 's', 'st'].forEach(q => { const x = a.valori.leads[k] && a.valori.leads[k][q], y = cur.leads[k][q]; if (x != null && y != null && Math.abs(y - x) >= 0.1) out.bias[q].push(Math.round((x - y) * 10) / 10); }));
    C.LEADS.forEach(k => ['st', 'r', 's', 't', 'st60'].forEach(q => {
      const x = a.valori.leads[k] && a.valori.leads[k][q], y = cur.leads[k][q];
      if (x == null || y == null) return; out.totale++; const dlt = Math.abs(y - x); out.diff[q].push(Math.round(dlt * 10) / 10); if (dlt >= 0.1) out.corretti++;
    }));
    ['pr', 'qrs', 'qt', 'fc', 'asse'].forEach(q => { const x = a.valori[q], y = cur[q]; if (x != null && y != null) { out.glob[q] = Math.abs(y - x); out.totale++; if (Math.abs(y - x) >= 1) out.corretti++; } });
    return out;
  }
  function downloadJSON(obj, name) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  async function shareOrDownloadJSON(obj, name, title) {
    try {
      const file = new File([JSON.stringify(obj, null, 2)], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
    downloadJSON(obj, name);
  }
  function exportCaseReport() {
    const A = state.auto || {};
    const rep = {
      tipo: 'segnalazione-lettura', app: C.META.version, criteri: C.META.criteriaVersion, data: new Date().toISOString(),
      sorgente: A.source, profilo: state.data.tecnica.profilo, qualita: A.quality, rotazione: A.rotation, pxPerMm: A.pxPerMm, avvisi: A.warnings,
      proposti: { derivazioni: A.leads, misure: A.glob, ritmo: A.rhythm && { hr: A.rhythm.hr, rrVar: A.rhythm.rrVar, pPresenti: A.rhythm.pPresenti } },
      confermati: snapshotValues(), confronto: precisionDiff(),
      nota: 'Nessun dato del paziente e nessuna immagine inclusi. Allega la foto (anonimizzata) nella chat della revisione.'
    };
    shareOrDownloadJSON(rep, 'ecgcheck-segnalazione-' + today() + '.json', 'Segnalazione lettura ECGcheck');
  }
  async function exportPrecision() {
    let all = [];
    try { all = await DB.all('cases'); } catch (e) { }
    const recs = all.filter(r => r.precisione).map(r => ({ data: (r.salvato || '').slice(0, 10), ...r.precisione }));
    shareOrDownloadJSON({ tipo: 'registro-precisione', app: C.META.version, criteri: C.META.criteriaVersion, esportato: new Date().toISOString(), casi: recs }, 'ecgcheck-precisione-' + today() + '.json', 'Registro precisione ECGcheck');
  }
  async function renderPrecision() {
    const el = $('#precView'); if (!el) return;
    let all = [];
    try { all = await DB.all('cases'); } catch (e) { el.innerHTML = '<p class="hint">Archivio non disponibile.</p>'; return; }
    const recs = all.filter(r => r.precisione);
    if (!recs.length) { el.innerHTML = '<p class="hint">Nessun dato ancora: dopo «Applica» e «Salva in archivio» l\'app confronta i valori letti automaticamente con quelli che hai confermato o corretto.</p>'; return; }
    const agg = { st: [], r: [], s: [], t: [] }, g = { qrs: [], qt: [], fc: [], pr: [] }; let corr = 0, tot = 0;
    const bias = { r: [], s: [], st: [] };
    recs.forEach(r => { const p = r.precisione; if (p.bias) Object.keys(bias).forEach(k => bias[k].push.apply(bias[k], p.bias[k] || [])); Object.keys(agg).forEach(k => agg[k].push.apply(agg[k], p.diff[k] || [])); Object.keys(g).forEach(k => { if (p.glob && p.glob[k] != null) g[k].push(p.glob[k]); }); corr += p.corretti || 0; tot += p.totale || 0; });
    const m = a => a.length ? fmt(a.reduce((x, y) => x + y, 0) / a.length, 2) : '—';
    el.innerHTML = '<table class="meas"><tr><td>Referti con lettura automatica</td><td>' + recs.length + ' (foto ' + recs.filter(r => r.precisione.src === 'foto').length + ', PDF ' + recs.filter(r => r.precisione.src !== 'foto').length + ')</td></tr>' +
      '<tr><td>Valori corretti a mano</td><td>' + corr + ' / ' + tot + ' (' + (tot ? Math.round(corr / tot * 100) : 0) + '%)</td></tr>' +
      '<tr><td>Correzione media ST</td><td>' + m(agg.st) + ' mm</td></tr><tr><td>Correzione media R / S</td><td>' + m(agg.r) + ' / ' + m(agg.s) + ' mm</td></tr><tr><td>Correzione media T</td><td>' + m(agg.t) + ' mm</td></tr>' +
      (bias.r.length || bias.s.length || bias.st.length ? '<tr><td>Errore sistematico (letto − corretto) R / S / ST</td><td>' + m(bias.r) + ' / ' + m(bias.s) + ' / ' + m(bias.st) + ' mm</td></tr>' : '') +
      '<tr><td>Correzione media QRS / QT</td><td>' + m(g.qrs) + ' / ' + m(g.qt) + ' ms</td></tr><tr><td>Correzione media FC</td><td>' + m(g.fc) + ' /min</td></tr></table>';
  }

  /* ---------------- caricamento immagine / PDF ---------------- */
  // nuovo tracciato: le misure del tracciato precedente non devono "contaminare" il nuovo referto
  function resetMeasurements() {
    const d = state.data;
    const had = ['ritmo', 'intervalli', 'asse', 'atri', 'morfologia', 'leads', 'extra', 'pattern', 'tcl'].some(k => d[k] && Object.keys(d[k]).length);
    const b = blank();
    ['ritmo', 'intervalli', 'asse', 'atri', 'morfologia', 'leads', 'extra', 'pattern', 'tcl'].forEach(k => { d[k] = b[k]; });
    d.cal = null; delete d.autoApplied; delete d.fotoDaVerificare; d.manual = {}; d.asseCalc = {};
    delete d.refertoAuto; delete d.autoConf; delete d.lowConf; delete d.autoVals; d.correzioni = [];
    d.tecnica = { velocita: d.tecnica.velocita || '25', guadagno: '10', profilo: d.tecnica.profilo || 'auto' };
    d.id = null; d.creato = null;
    state.overlay = []; state.auto = null;
    return had;
  }
  async function handleFile(file) {
    if (!file) return;
    try {
      state.preAuto = null;
      const had = resetMeasurements();
      renderAllForms();
      if (had) toast('Nuovo tracciato: misure del tracciato precedente azzerate (dati paziente mantenuti).', 3500);
      let canvas;
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        state.pdfBuf = await file.arrayBuffer();
        canvas = await readPdf(1);
        if (!canvas) return;
            } else {
        state.pdfBuf = null; state.photoFile = file;
        canvas = await readPhoto(file);
        if (!canvas) return;
      }
      state.img = canvas; state.imgUrl = canvas.toDataURL('image/jpeg', 0.88);
      state.calPts = []; state.misPts = []; state.rMarks = []; state.pMarks = []; state.cal2 = null;
      storeImage(); updateCalStatus();
      needsFit = true; homeView = null;
      setMode(state.auto && state.auto.ok ? 'pan' : state.data.cal ? 'mis' : 'cal');
      persist(); renderReport();
      // 1.6.0: dopo la lettura si apre subito la schermata dell'interpretazione (la modifica manuale è a parte)
      go(state.auto && state.auto.ok ? 'home' : 'ecg');
    } catch (err) { console.error(err); toast('Errore: ' + err.message, 4000); }
  }
  $('#fileCam').addEventListener('change', e => { handleFile(e.target.files[0]); e.target.value = ''; });
  $('#fileUp').addEventListener('change', e => { handleFile(e.target.files[0]); e.target.value = ''; });
  function storeImage() { DB.put('kv', state.imgUrl, 'currentImage').catch(() => { }); }
  async function imgFromUrl(url) {
    const i = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
    const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); return c;
  }

  /* =====================================================================
     PDF, CONDIVISIONE, STAMPA
     ===================================================================== */
  function pdfTxt(s) {
    const map = { '≥': '>=', '≤': '<=', '→': '->', '➜': '->', '—': '-', '–': '-', '′': "'", '″': '"', '✓': 'si', '·': '-', '×': 'x', 'Σ': 'Somma ', '±': '+/-', '≈': '~', '“': '"', '”': '"', '‘': "'", '’': "'", '…': '...', '−': '-', '²': '2', '⁺': '+', ' ': ' ' };
    return String(s == null ? '' : s).replace(/[^\x00-\xff]/g, c => map[c] != null ? map[c] : '');
  }
  const LV_RGB = { critico: [229, 72, 77], alto: [247, 107, 21], moderato: [230, 167, 0], normale: [48, 164, 108], info: [139, 147, 167] };
  async function buildPDF() {
    if (!state.result) analyze();
    const doc = new window.MiniPDF();
    const W = 210, H = 297, M = 12, CW = W - 2 * M;
    const res = state.result, d = state.data, s = res.sintesi;
    let y = 0;
    const need = h => { if (y + h > H - 16) { doc.addPage(); y = M; } };
    const text = (t, x, size, style, color, maxW) => {
      doc.setFont('helvetica', style || 'normal'); doc.setFontSize(size); doc.setTextColor.apply(doc, color || [20, 24, 35]);
      const lines = doc.splitTextToSize(pdfTxt(t), maxW || CW);
      lines.forEach(l => { need(size * 0.42); doc.text(l, x, y); y += size * 0.42; });
    };
    // intestazione
    doc.setFillColor(14, 23, 38); doc.rect(0, 0, W, 24, 'F');
    doc.setFillColor(229, 72, 77); doc.roundedRect(M, 5, 14, 14, 3, 3, 'F');
    doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.9);
    doc.polyline([[M + 1, 13], [M + 4, 13], [M + 5.2, 10], [M + 7, 16], [M + 8.5, 8.5], [M + 10, 13], [M + 13, 13]]);
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text('ECGcheck - Referto ECG assistito', M + 18, 11.5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(pdfTxt('Analisi a regole su criteri validati in letteratura - criteri v' + C.META.criteriaVersion + ' (rev. ' + itDate(C.META.lastReview) + ')'), M + 18, 17);
    doc.text(pdfTxt(nowStr()), W - M, 11.5, { align: 'right' });
    y = 31;
    const pz = [d.paziente.codice ? 'Paziente: ' + d.paziente.codice : 'Paziente: -', d.paziente.eta ? d.paziente.eta + ' anni' : '', d.paziente.sesso === 'M' ? 'maschio' : d.paziente.sesso === 'F' ? 'femmina' : '',
      d.contesto.postCCH ? 'post-cardiochirurgia' : '', d.contesto.dolore ? 'dolore toracico' : ''].filter(Boolean).join('  |  ');
    text(pz, M, 10, 'bold');
    text('Registrazione: ' + d.tecnica.velocita + ' mm/s, ' + d.tecnica.guadagno + ' mm/mV' + (d.operatore ? '   |   Operatore: ' + d.operatore : ''), M, 9, 'normal', [90, 100, 117]);
    y += 2;
    // banner OMI
    const os = OMI_STYLE[s.omi];
    const col = s.omi === 'positivo' ? [229, 72, 77] : s.omi === 'negativo' ? [48, 164, 108] : s.omi === 'NSTEMI ad alto rischio' || /^sospetto/.test(s.omi) ? [247, 107, 21] : [91, 100, 117];
    doc.setFillColor.apply(doc, col); doc.roundedRect(M, y, CW, 17, 3, 3, 'F');
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text(pdfTxt(os[1]), M + 4, y + 7.5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(doc.splitTextToSize(pdfTxt(os[2]), CW - 8)[0], M + 4, y + 13);
    y += 23;
    if (d.fotoDaVerificare) { text('Misure lette automaticamente dalla foto (lettura automatica ECGcheck).', M, 9, 'normal', [100, 110, 125]); y += 1; }
    text('Ritmo: ' + s.ritmo, M, 11, 'bold');
    y += 1;
    if (s.conclusione && s.conclusione.length > 1) { text('Conclusione: ' + s.conclusione.map(cleanT).join('; ') + '.', M, 9.5, 'bold'); y += 1; }
    // misure (2 colonne)
    const rows = measureRows(res.misure, d);
    const half = Math.ceil(rows.length / 2);
    const y0 = y;
    doc.setFontSize(9);
    rows.forEach((r, i) => {
      const cx = i < half ? M : M + CW / 2 + 2, cy = y0 + (i % half) * 5.2;
      doc.setFont('helvetica', 'normal'); doc.setTextColor(90, 100, 117); doc.text(pdfTxt(r[0]), cx, cy);
      doc.setFont('helvetica', 'bold'); doc.setTextColor(20, 24, 35); doc.text(pdfTxt(r[1]), cx + CW / 2 - 4, cy, { align: 'right' });
      doc.setDrawColor(226, 230, 238); doc.setLineWidth(0.2); doc.line(cx, cy + 1.6, cx + CW / 2 - 4, cy + 1.6);
    });
    y = y0 + half * 5.2 + 4;
    // immagine
    if (state.img) {
      const c = state.img; const k = Math.min(1, 2200 / c.width);
      const tmp = document.createElement('canvas'); tmp.width = Math.round(c.width * k); tmp.height = Math.round(c.height * k);
      const tx = tmp.getContext('2d'); tx.drawImage(c, 0, 0, tmp.width, tmp.height);
      const url = tmp.toDataURL('image/jpeg', 0.82);
      let iw = CW, ih = CW * tmp.height / tmp.width;
      if (ih > 120) { ih = 120; iw = ih * tmp.width / tmp.height; }
      need(ih + 4);
      doc.addImage(url, 'JPEG', M + (CW - iw) / 2, y, iw, ih); y += ih + 5;
    }
    // reperti
    const cats = {}; res.reperti.forEach(f => (cats[f.cat] = cats[f.cat] || []).push(f));
    need(10); text('Reperti', M, 12, 'bold'); y += 1;
    Object.values(C.CAT).forEach(cat => {
      if (!cats[cat]) return;
      need(9); y += 1.5; text(cat.toUpperCase(), M, 8.5, 'bold', [90, 100, 117]); y += 0.5;
      cats[cat].forEach(f => {
        need(8);
        doc.setFillColor.apply(doc, LV_RGB[f.livello]); doc.circle(M + 1.6, y - 1.2, 1.4, 'F');
        const sx = M + 5, sw = CW - 5;
        text(f.titolo, sx, 10, 'bold', [20, 24, 35], sw);
        f.dettagli.forEach(dt => text('- ' + dt, sx, 8.6, 'normal', [40, 46, 60], sw));
        if (f.azione) text('-> ' + f.azione, sx, 8.6, 'bold', [150, 40, 45], sw);
        if (window.ECGDdx && ['critico', 'alto', 'moderato'].includes(f.livello) && f.cat !== C.CAT.QUALITA) text(window.ECGDdx.shortTxt(window.ECGDdx.get(f.id, f.cat)), sx, 8, 'italic', [70, 80, 100], sw);
        if (f.rif) text(f.rif, sx, 7.6, 'italic', [110, 118, 135], sw);
        y += 2;
      });
    });
    if (d.note) { need(12); y += 2; text('Note cliniche', M, 11, 'bold'); text(d.note, M, 9.5); }
    need(16); y += 6;
    doc.setDrawColor(150, 155, 165); doc.line(W - M - 70, y, W - M, y); y += 4;
    text('Firma / timbro del medico refertante', W - M - 70, 8, 'normal', [90, 100, 117], 70);
    // piè di pagina
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(120, 128, 145);
      doc.text(doc.splitTextToSize(pdfTxt('Strumento didattico/di supporto, NON dispositivo medico (MDR 2017/745). Interpretazione basata su misure inserite dall\'operatore; non sostituisce la refertazione medica. ECGcheck v' + C.META.version), CW - 20), M, H - 8);
      doc.text(i + '/' + n, W - M, H - 8, { align: 'right' });
    }
    return doc;
  }
  function pdfName() { return 'ECG_' + (state.data.paziente.codice || 'referto').replace(/[^\w-]+/g, '_') + '_' + today() + '.pdf'; }
  $('#pdfBtn').onclick = async () => {
    try { toast('Creazione PDF…'); const doc = await buildPDF(); doc.save(pdfName()); }
    catch (e) { console.error(e); toast('PDF non creato: ' + e.message, 5000); }
  };
  $('#shareBtn').onclick = async () => {
    try {
      const doc = await buildPDF();
      const file = new File([doc.output('blob')], pdfName(), { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Referto ECG', text: 'Referto ECGcheck - ' + state.result.sintesi.ritmo });
      } else { doc.save(pdfName()); toast('Condivisione non supportata: PDF scaricato'); }
    } catch (e) { if (e.name !== 'AbortError') toast('Errore: ' + e.message, 4000); }
  };
  $('#printBtn').onclick = () => { analyze(); setTimeout(() => window.print(), 100); };

  /* =====================================================================
     ARCHIVIO
     ===================================================================== */
  function thumb() {
    if (!state.img) return null;
    const c = state.img; const k = Math.min(1, 320 / c.width);
    const t = document.createElement('canvas'); t.width = Math.round(c.width * k); t.height = Math.round(c.height * k);
    t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.75);
  }
  $('#saveBtn').onclick = async () => {
    analyze();
    if (!state.data.id) { state.data.id = 'ecg_' + Date.now(); state.data.creato = new Date().toISOString(); }
    const rec = { id: state.data.id, creato: state.data.creato, salvato: new Date().toISOString(), data: JSON.parse(JSON.stringify(state.data)), img: thumb(), full: state.imgUrl, sintesi: state.result.sintesi, marks: { r: state.rMarks, p: state.pMarks }, precisione: precisionDiff() };
    try { await DB.put('cases', rec); toast('Salvato in archivio'); persist(); }
    catch (e) { toast('Salvataggio non riuscito: ' + e.message); }
  };
  async function renderArchive() {
    const el = $('#archList');
    let all = [];
    try { all = await DB.all('cases'); } catch (e) { el.innerHTML = '<p class="hint">Archivio non disponibile su questo browser.</p>'; return; }
    all.sort((a, b) => (b.salvato || '').localeCompare(a.salvato || ''));
    if (!all.length) { el.innerHTML = '<p class="hint">Nessun referto salvato.</p>'; return; }
    el.innerHTML = all.map(r => '<div class="arch-item">' + (r.img ? '<img src="' + r.img + '" alt="">' : '<img alt="">') +
      '<div class="t"><b>' + esc(r.data.paziente.codice || 'Senza codice') + ' · ' + esc(r.sintesi.ritmo) + '</b><span class="hint">' + new Date(r.salvato).toLocaleString('it-IT') + ' · OMI ' + esc(r.sintesi.omi) + '</span></div>' +
      '<button class="btn sm" data-open="' + r.id + '">Apri</button><button class="btn sm danger" data-del="' + r.id + '">✕</button></div>').join('');
  }
  $('#archList').addEventListener('click', async e => {
    const o = e.target.closest('[data-open]'), dl = e.target.closest('[data-del]');
    if (o) {
      const r = await DB.get('cases', o.dataset.open); if (!r) return;
      state.data = Object.assign(blank(), r.data);
      state.rMarks = (r.marks && r.marks.r) || []; state.pMarks = (r.marks && r.marks.p) || [];
      state.calPts = []; state.misPts = []; state.overlay = []; state.auto = null; state.pdfBuf = null; renderAuto();
      const src = r.full || r.img;
      if (src) { state.img = await imgFromUrl(src); state.imgUrl = src; if (!r.full) { state.data.cal = null; state.rMarks = []; state.pMarks = []; state.cal2 = null; } }
      else { state.img = null; state.imgUrl = null; }
      toast('Referto aperto');
      renderAllForms(); updateCalStatus(); analyze(); storeImage(); persist(); go('ref'); requestAnimationFrame(() => { resize(); fit(); });
    }
    if (dl && confirm('Eliminare questo referto dall\'archivio?')) { await DB.del('cases', dl.dataset.del); renderArchive(); }
  });

  function newCase() {
    if (!confirm('Iniziare un nuovo ECG? I dati non salvati in archivio andranno persi.')) return;
    const keep = { velocita: state.data.tecnica.velocita, guadagno: '10', profilo: state.data.tecnica.profilo || 'auto' };
    state.data = blank(); state.data.tecnica = keep; state.data.operatore = '';
    state.img = null; state.imgUrl = null; state.calPts = []; state.misPts = []; state.rMarks = []; state.pMarks = []; state.cal2 = null;
    state.overlay = []; state.auto = null; state.pdfBuf = null; state.photoFile = null; renderAuto(); renderStamp();
    DB.del('kv', 'currentImage').catch(() => { });
    homeView = null; needsFit = true;
    renderAllForms(); updateCalStatus(); analyze(); persist(); draw(); renderPanel(); go('home');
  }
  $('#newBtn').onclick = newCase;
  $('#menuNew').onclick = () => { closeMenu(); newCase(); };

  /* =====================================================================
     NAVIGAZIONE, CATALOGO, INFO
     ===================================================================== */
  function go(tab) {
    $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + tab));
    $$('#bottomnav button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    window.scrollTo(0, 0);
    if (tab === 'ecg') requestAnimationFrame(resize);
    if (tab === 'home') renderHome();
    if (tab === 'arch') renderArchive();
    if (tab === 'info') renderPrecision();
    if (tab === 'ref') analyze();
    if (tab === 'calc') renderCalc();
    if (tab === 'axis') renderAxisPage();
    if (tab === 'arit') renderAritPage();
    if (tab === 'crit' && window.ECGCriteri && !$('#critView').innerHTML) window.ECGCriteri.render($('#critView'));
    if (tab === 'der') renderLeadTable();
  }
  // 1.7.7 – pagina «Asse elettrico: calcolo manuale» (asse.js): QRS, T e P dalle 6 periferiche, metodi, controlli di
  // coerenza e regole di inserimento; «Usa nel referto» scrive asse.gradi / asse.t come valore manuale (✎)
  const AX_H = {
    setField: (p, v) => { setField(p, v); if (v === '' || v == null) { if (state.data.manual) delete state.data.manual[p]; } else markManual(p); },
    toast: (m) => toast(m), save: () => schedule(), misure: () => (state.result && state.result.misure) || {}
  };
  function renderAxisPage() { if (window.ECGAxis && $('#axisPage')) window.ECGAxis.render($('#axisPage'), state.data, AX_H); }
  // calcolatori (asse, ST, QTc): ridisegnati a ogni apertura con i dati correnti
  const CALC_H = { setField: (p, v) => setField(p, v), toast: (m) => toast(m) };
  function renderCalc() {
    if (!TL) return;
    TL.renderAxis($('#calcAxis'), state.data, CALC_H);
    TL.renderST($('#calcST'), state.data, CALC_H);
    renderDDste();
    TL.renderQTc($('#calcQTc'), state.data, CALC_H);
    if (window.ECGTwave) window.ECGTwave.render($('#calcTwave'), state.data, { persist, schedule, applied: () => { renderAllForms(); toast('Esito dell\'onda T riportato nella scheda Pattern e nel referto.', 4000); } });
  }
  /* 1.7.0 – CALCOLATORE «DD DEL SOPRASLIVELLAMENTO ST» (richiesta C): segni a favore di STEMI/OMI, ripolarizzazione
     precoce e pericardite (proposti dalla lettura automatica, modificabili qui o nella scheda Pattern) e tabella della
     diagnosi differenziale calcolata dal motore (reperto «ddx-ste»), con la regola di sicurezza «l'OMI prevale» */
  const DD_SEGNI = [['pattern.prDep', 'PR sottoslivellato (II, aVF, V4–V6)'], ['pattern.prAVR', 'PR sopraslivellato in aVR'], ['pattern.spodick', 'Segno di Spodick (TP discendente)'],
    ['pattern.ripolPrecoce', 'Onda J (notch/slurring) inferolaterale'], ['pattern.stConvesso', 'ST a convessità superiore'], ['pattern.distorsioneTerminale', 'Distorsione terminale del QRS in V2–V3'],
    ['pattern.qPatologiche', 'Onde Q patologiche'], ['pattern.tIperAnt', 'T iperacute anteriori'], ['pattern.tIperInf', 'T iperacute inferiori']];
  function renderDDste() {
    const el = $('#calcDDste'); if (!el) return;
    const res = state.result, f = res && res.reperti.find(x => x.id === 'ddx-ste'), lc = state.data.lowConf || {};
    let h = '<div class="card"><h3>DD del sopraslivellamento ST: STEMI/OMI – ripolarizzazione precoce – pericardite</h3>' +
      '<p class="hint">Segni letti dal tracciato (★ = proposto dalla lettura automatica) o indicati a mano: il referto si ricalcola subito. Segni di pericardite o di ripolarizzazione precoce non declassano mai uno STEMI/OMI con segni di occlusione; con i soli criteri di voltaggio e nessun segno di occlusione la scheda Infarto diventa «non conclusivo» (1.7.3).</p><div class="dd-chk">';
    DD_SEGNI.forEach(([p, l]) => { const v = !!get(state.data, p); h += '<label class="chk"><input type="checkbox" data-dd="' + p + '"' + (v ? ' checked' : '') + '> ' + esc(l) + (lc[p] ? ' <span class="hint" title="' + esc(lc[p]) + '">★</span>' : '') + '</label>'; });
    h += '</div>';
    if (f) h += '<div class="tblwrap"><table class="crit-tab"><thead><tr>' + f.tabCols.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' + f.tabella.map(r => '<tr' + (/^(PREVALE|PIÙ PROBABILE|NON ESCLUDIBILE)/.test(r.esito) ? ' class="pos"' : '') + '><td>' + esc(r.nome) + '</td><td>' + esc(r.valore) + '</td><td>' + esc(r.soglia) + '</td><td><b>' + esc(r.esito) + '</b></td></tr>').join('') + '</tbody></table></div><p><b>Conclusione:</b> ' + esc(f.conclusioneDD) + '.</p>';
    else h += '<p class="hint">Nessun sopraslivellamento ST ≥ 1 mm in ≥ 2 derivazioni (né segni di pericardite o ripolarizzazione precoce): diagnosi differenziale non necessaria.</p>';
    h += '<div class="ref">ESC 2025 Miocarditi e Pericarditi; Macfarlane 2015; Ginzton & Laks 1982; Witting 2020; Porela 2012; Bischof 2016; Lee/Smith 2016; Driver 2017; Aslanger 2018</div></div>';
    el.innerHTML = h;
    el.querySelectorAll('[data-dd]').forEach(cb => cb.addEventListener('change', () => { setField(cb.dataset.dd, cb.checked); markManual(cb.dataset.dd); clearTimeout(renderDDste._t); renderDDste._t = setTimeout(() => { analyze(); persist(); renderDDste(); }, 300); }));
  }
  $('#bottomnav').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });
  document.addEventListener('click', e => { const b = e.target.closest('[data-goto]'); if (b) { closeMenu(); go(b.dataset.goto); } });
  // 1.8.3: apre la pagina Criteri sulla sezione indicata (es. «Onda T»)
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-critsec]'); if (!b) return;
    closeMenu(); go('crit');
    const sec = document.getElementById('crit-' + b.dataset.critsec);
    if (sec) { sec.open = true; setTimeout(() => sec.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }
  });
  $('#menuBtn').onclick = () => $('#menu').classList.remove('hidden');
  function closeMenu() { $('#menu').classList.add('hidden'); }
  $('#menuClose').onclick = closeMenu;
  $('#menu').addEventListener('click', e => { if (e.target.id === 'menu') closeMenu(); });

  function renderCatalog() {
    let tot = 0; C.CATALOGO.forEach(c => tot += c[1].length);
    let h = '<div class="card"><h3>' + tot + ' condizioni / misure supportate</h3><p class="hint">Include tutte le 55 voci dell\'elenco PMcardio (ritmo, Queen of Hearts, conduzione, asse, misure, altro) più criteri aggiuntivi. La stima AI della FE (LVsense) non è riproducibile con regole: è sostituita dall\'inserimento della FE ecocardiografica.</p><div class="legend" style="margin-top:8px"><span><i class="dot critico"></i>critico</span><span><i class="dot alto"></i>rilevante</span><span><i class="dot moderato"></i>anomalia</span><span><i class="dot normale"></i>normale</span><span><i class="dot info"></i>misura/info</span></div></div>';
    C.CATALOGO.forEach(c => {
      h += '<div class="card"><h3>' + esc(c[0]) + ' <small class="hint">(' + c[1].length + ')</small></h3>' + c[1].map(x => '<div class="fnd" style="padding:6px 2px"><i class="dot ' + x[1] + '"></i><div>' + esc(x[0]) + '</div></div>').join('') + '</div>';
    });
    $('#catView').innerHTML = h;
  }
  function renderInfo() {
    const M = C.META; const due = today() >= M.nextReview;
    const perm = ('Notification' in window) ? Notification.permission : 'non supportate';
    let h = '<div class="card"><h3>Versione e revisione dei criteri</h3><div class="kv"><b>App</b><span>' + M.version + '</span><b>Criteri</b><span>' + M.criteriaVersion + '</span><b>Ultima revisione</b><span>' + itDate(M.lastReview) + '</span><b>Prossima revisione</b><span>' + itDate(M.nextReview) + (due ? ' ⚠️ scaduta' : '') + '</span><b>Notifiche</b><span>' + perm + '</span></div>' +
      '<div class="actions"><button class="btn sm primary" id="notifBtn">🔔 Attiva notifiche</button><button class="btn sm" id="updCheck">🔄 Verifica aggiornamenti</button></div>' +
      '<p class="hint">Revisione settimanale nella fase iniziale (poi mensile): i criteri vengono confrontati con le nuove linee guida (ESC, ACC/AHA, HRS) e la letteratura OMI. Quando la data è superata l\'app mostra un avviso e, se consentito, una notifica.</p></div>';
    h += '<div class="card"><h3>Avvertenze</h3><p>ECGcheck legge automaticamente foto e PDF dell\'ECG (visione artificiale sul dispositivo, senza intelligenza artificiale "a scatola nera") e applica criteri ECG pubblicati alle misure. I valori letti sono <b>proposte da verificare</b>: lo ST da foto ha un errore tipico di ±0,2–0,5 mm. <b>Non</b> riproduce l\'algoritmo proprietario Queen of Hearts™ (rete neurale non pubblicata). È uno strumento didattico e di supporto, non un dispositivo medico (MDR 2017/745, AI Act): la diagnosi resta medica.</p><p class="hint">I dati restano sul dispositivo (localStorage/IndexedDB). Non inserire dati identificativi.</p></div>';
    h += '<div class="card"><h3>Precisione della lettura automatica</h3><div id="precView"><p class="hint">Calcolo…</p></div><div class="actions"><button class="btn sm" id="precExport">📤 Esporta registro di precisione</button></div><p class="hint">Il registro (senza dati del paziente né immagini) serve alle revisioni periodiche per correggere e migliorare la lettura automatica.</p></div>';
    h += '<div class="card"><h3>Fonti</h3><ol class="refs">' + M.riferimenti.map(r => '<li>' + esc(r) + '</li>').join('') + '</ol></div>';
    h += '<div class="card"><h3>Registro modifiche</h3><ul class="refs"><li><b>1.9.5 (29/12/2026)</b> – Daily ECG 35 (ELI 280 «occasionali extrasistoli ventricolari, sopraslivellamento marcato di ST, considerare lesione anteriore»). (1) EXTRASISTOLE VENTRICOLARE INTERPOLATA: senza pausa compensatoria (battito sinusale successivo in orario con PR allungato per conduzione retrograda occulta, poi ciclo più breve) non era riconosciuta; ora candidata se accoppiamento < 75% e ciclo successivo < 85% dell\'RR, somma 0,9–1,45 × RR e somma + ciclo seguente ≈ 2 RR, accoppiamento ≥ 400 ms e ≥ 90% del QT, sincrona in ≥ 3 derivazioni, dichiarata solo con QRS ventricolare; nel consenso della colonna basta anche una derivazione forte con ≥ 3 deboli simultanee. La FC resta quella sinusale (62–63 contro 70 stampata: l\'elettrocardiografo conta anche il QRS interpolato nella FC media dei 10 s). (2) FALSO STEMI ANTEROLATERALE: con QRS piccolo in V2–V3 il rapporto T/QRS di V2 oscillava intorno a 1,0 con la risoluzione (1700 px: «T iperacute anteriori» → STEMI «IVA prossimale»; 2000–2600 px: STE diffuso non conclusivo); la regola di ampiezza ora non conta le T ASIMMETRICHE (picco > 72% di J–fine T dalla foto), come la definizione oggettiva di T iperacuta (Meyers, Smith 2025): nuovo reperto informativo «T ampie ma asimmetriche». Regressione su 30 letture reali: cambiano solo le due del caso 35. Test: onda T 43/43, foto sintetiche 69/69.</li><li><b>1.9.4 (28/12/2026)</b> – Limiti aperti dopo i Daily ECG 32–34. (1) QT DALLA FOTO: fine della T solo dalle derivazioni con T ampia (|T| ≥ 1,5 mm e ≥ 30% della T più ampia) e +25 ms (il metodo della tangente anticipa la fine della T rispetto al ritorno alla linea di base usato dagli elettrocardiografi, Postema & Wilde 2014): scarto medio dal QT stampato sui casi reali 21–34 da 17,6 a 5,5 ms (caso 32: 414 → 431 contro 437, QTc lungo riconosciuto; caso 33: 348 → 371 contro 371); in FA/flutter nessuna correzione; formula IVA con QT dalla foto: margine ± 10 ms (prima + 30) e positiva solo entro il margine con Aslanger negativa = «al limite» (caso 28: niente falso «OMI della IVA non escludibile»). (2) EXTRASISTOLI VENTRICOLARI LARGHE nelle periferiche (forti solo in III e aVL, deboli in I, II, aVR, aVF): ora entrano nel consenso della colonna e vengono cercate in tutte le derivazioni (caso 34: 3 extrasistoli riconosciute invece di 2). (3) PR: se l\'inizio della P è misurato in almeno 3 battiti il PR si calcola solo su quelli (caso 33 a 2600 px: 132 → 176 ms). Test: criteria 155/155, foto sintetiche 66/66.</li><li><b>1.9.3 (28/12/2026)</b> – Daily ECG 34 (ELI 280: «ritmo sinusale con frequenti extrasistoli ventricolari»): l\'app diceva «Distorsione terminale del QRS in V2–V3 – STEMI anterolaterale, IVA prossimale – attivare la rete STEMI» (falso positivo) e non vedeva le extrasistoli. (1) BIGEMINISMO VENTRICOLARE: i battiti prematuri alternati ai sinusali (accoppiamenti e pause coerenti) con QRS ventricolare in tutti sono riconosciuti, esclusi dalle misure di V1–V6 e dichiarati («complessi prematuri ventricolari frequenti (bigeminismo ventricolare)»); prima, con più di 1/3 di battiti prematuri, la colonna veniva scartata e le R alte senza S delle extrasistoli entravano nelle misure. FC dagli intervalli N–N (60 → 75/min). (2) DISTORSIONE TERMINALE (assenza di S E di onda J in V2 o V3 con STE anteriore, Lee/Smith 2016): proposta automatica solo con ST ≥ 1,5 mm (o ≥ 25% della R) nella derivazione senza S e ST alla soglia di STEMI per sesso ed età in almeno una tra V2–V4; una S assente in V3 con R alta e ST ~1 mm (transizione precoce, spesso con incisura J non visibile dalla foto) è solo una nota informativa. (3) Daily ECG 33: STE sotto soglia solo in V2–V3 → DD dello STE informativa (niente più «ECG non normale» nella scheda Funzione VS su un ECG normale); durata della P dalla foto ≥ 150 ms non mostrata; asse della lettura automatica non più «inserito». Test: criteria 152/152.</li><li><b>1.9.2 (28/12/2026)</b> – Daily ECG 32 (ELI 280: «moderata anomalia dell\'onda T, considerare ischemia inferiore [T −0,1+ mV in DII/aVF]», assi P-R-T 49/−4/−67): l\'app leggeva bene T II −1,3, III −2,1, aVF −1,9 mm e asse della T −64°, ma concludeva «T normale» perché III e aVF (con QRS rS) erano considerate derivazioni a T variabile e l\'inversione «con R prominente» della UDMI scattava solo in II. Nuovo reperto «T negative inferiori» (T ≤ −1 mm in II e in III o aVF, QRS stretto, senza blocchi di branca, onde Q inferiori, OMI o strain): in II la T deve essere positiva (AHA 2009) e con II negativa anche III e aVF fanno parte del quadro; titolo con l\'asse della T se < −15° (Kors 1998), criterio UDMI indicato, diagnosi differenziale (ischemia/riperfusione inferiore, IM non Q, pericardite/miocardite, post-cardiochirurgia, memoria cardiaca, farmaci/elettroliti) e azioni. Modulo Onda T: classe «T patologiche», III e aVF «negativa (territorio inferiore)». «Inversione dell\'onda T» ora con le derivazioni. Test: Onda T 40/40.</li><li><b>1.9.1 (28/12/2026)</b> – Revisione settimanale sui tracciati reali (33 foto, 4 risoluzioni, lettura in Chromium come sul telefono). (1) «STE III > II» dalla foto solo se III supera II di almeno 0,2 mm e lo ST di III resta ≥ 0,5 mm a J+60 (caso 1 a 2200 px: punto J di III 1,0 mm con ST60 0,4 contro II 0,9 → falso «favorire OMI» e STEMI «alto»); STD in aVL con STE inferiore resta un segno forte contro la pericardite (Bischof 2016). (2) Smith-Sgarbossa: con la S della derivazione precedente ≥ 15 mm (tratto d\'inchiostro condiviso con la riga sopra) la R letta dalla foto non decide la «concordanza» (caso 14 a 1800 px: R di V4 21,5 mm invece di 6,7 → falso STEMI-equivalente). (3) Bradicardia sinusale ≥ 40/min senza altri reperti → «ECG ai limiti della norma», come l\'ELI 280 (caso 29). (4) Con onde Q patologiche inferiori l\'emiblocco anteriore sinistro non è diagnosticabile (AHA 2009): nota nella deviazione assiale e nella scheda Funzione VS (Daily ECG 30, caso 12). (5) Nuova nota «rSr′ in V1 con QRS stretto: ritardo di conduzione destro minore / variante normale» (QRS < 110 ms, mai BBDx incompleto). (6) Criteri: definizione HATW pubblicata (JACC Adv 2025;4:102120: eleggibilità per derivazione, media ≥ 0,7 in 2 contigue, specificità 98,4%; coefficienti solo nella figura) e anteprima dei criteri internazionali 2026 dell\'ECG dell\'atleta. (7) Meno valori «gialli»: con foto di buona qualità (≥ 80/100) non sono più evidenziati i valori che dalla foto sono sempre stimati (PR, P, QRS, QT globali, asse calcolato, P riconosciute in II, piccole q &lt; 1 mm); restano evidenziate le incertezze vere (caso 29: da 14 a 3, caso 26: da 9 a 3). (8) Screenshot 3×4 senza striscia del ritmo: le P riconosciute non vengono più dichiarate «spurie» per gli RR irregolari dovuti ai battiti tagliati ai bordi delle colonne (caso 18: «fibrillazione atriale» falsa → «ritmo sinusale»). Test: criteria 141/141 (13 nuovi).</li><li><b>1.9.0 (27/12/2026)</b> – Richiesta di Cimox: MODULO «ARITMIE» con diagnosi automatica e criteri validati. (1) Nella schermata iniziale, nel referto e nella nuova pagina (menu ☰ → «Aritmie») il ritmo è classificato con un albero decisionale (frequenza → QRS → regolarità → attività atriale → relazione P–QRS) e 29 voci (tachicardia sinusale, extrasistoli atriali/giunzionali/ventricolari, aritmia sinusale respiratoria e ventricolofasica, blocchi seno-atriali, tachiaritmie sopraventricolari, flutter, FA, TPSV, TRAV, TRNAV, ritmi e tachicardie giunzionali, BAV I–III, TV, torsione di punta, FV, flutter ventricolare, TV fascicolari/idiopatiche, Brugada, blocchi di branca, emiblocchi, varianti normali, pacemaker, WPW e altre pre-eccitazioni, parasistolia, altro) hanno uno stato (presente / probabile / possibile / esclusa / non valutabile) con il motivo, i criteri e le fonti (ESC 2019 SVT, ESC 2024 FA, ESC 2022 VA, ACC/AHA/HRS 2018, ESC 2021, ERC 2025, AHA/ACCF/HRS 2009). (2) TACHICARDIA A QRS LARGO: criteri calcolati dalla lettura automatica (intervallo RS, tempo al primo picco in II e aVR, vi/vt, r/q iniziale, R iniziale in aVR e V1, incisura della S, concordanza, asse) per gli algoritmi di Brugada, Vereckei aVR, Pava, Basilea, VT score e Wellens; i criteri inseriti o tolti a mano nella scheda Ritmo prevalgono; morfologie di TV fascicolare e del tratto di efflusso; durante la TV ST, onde Q, blocchi di branca e ipertrofia non vengono riportati. (3) Sicurezza: tachicardia a QRS largo con P lette dalla foto → avviso «verifica che siano P vere» con la diagnosi differenziale TV/TSV. (4) Nuove regole: flutter ventricolare, tachicardia giunzionale (JET), TRNAV/TRAV dall\'RP o dalla pseudo-r′, aritmia ventricolofasica, extrasistoli giunzionali, parasistolia. Test: aritmie 32/32, foto sintetiche 61/61.</li><li><b>1.8.5 (27/12/2026)</b> – Daily ECG 31 (ELI 280: ritmo sinusale con occasionali extrasistoli ventricolari, sopraslivellamento ST compatibile con lesione, pericardite o ripolarizzazione precoce). (1) Niente più «STEMI anterolaterale (esteso) – IVA prossimale – alto» da sola formula IVA positiva quando lo STE è DIFFUSO e diretto verso l\'apice (ST ≥ 0,5 mm in I, II e V5–V6, STE in tutti e 3 i territori, ST sottoslivellato solo in aVR, nessuna reciprocità, II ≥ III, ST concavo): la formula (Driver/Smith 2017) distingue l\'occlusione subdola della IVA dalla variante normale con STE in V2–V4 e non è validata per la pericardite; QRS piccolo e QTc lungo la spostano verso il positivo → «Formula IVA positiva ma non applicabile» e scheda Infarto «STE senza segni di occlusione – non conclusivo» (pericardite o ripolarizzazione precoce più probabile, OMI NON escluso: troponina hs seriata, ECG seriati, ecocardiogramma, confronto con ECG precedenti). Reciprocità, STD in aVL, STE III > II, convessità, onde Q, T iperacute o distorsione terminale fanno prevalere l\'OMI come prima. (2) Extrasistole ventricolare riconosciuta anche quando è l\'ULTIMO battito di una colonna (prematura, QRS diverso, pausa compensatoria cercata nella colonna successiva). Test: criteria 128/128, foto sintetiche 56/56.</li><li><b>1.8.4 (27/12/2026)</b> – Daily ECG 30 (ELI 280: bradicardia sinusale, infarto inferiore con estensione posteriore, epoca non determinabile). (1) Niente più «Pattern ECG di pericardite acuta» FALSO: il segno di Spodick proposto dalla lettura della foto (TP discendente, non confermato a mano) da solo non trasforma uno STE lieve (< 1 mm, < 2 mm in V2–V3) nel pattern di pericardite; servono STE diffuso marcato o PR sottoslivellato (ESC 2025); confermato a mano nella scheda Pattern conta come prima. (2) Modulo «Onda T»: le T negative nelle derivazioni con onde Q patologiche (es. III e aVF nell\'IM inferiore) non sono più «ammesse» ma «negative nel territorio delle onde Q» → classe «T patologiche» con spiegazione e DD (IM pregresso, IM recente se nuove, ischemia residua). (3) Onde Q patologiche inferiori o laterali con R/S ≥ 1 in V1 o V2 e T positiva, QRS < 120 ms, senza BBDx/WPW → «con possibile estensione posteriore (R prominente in V2)» (IV UDMI 2018), con DD e conferma (V7–V9, ecocardiogramma). tests/ondat_test.js 35/35.</li><li><b>1.8.3 (22/12/2026)</b> – Richiesta di Cimox (Daily ECG 29): nuovo MODULO «ONDA T» con CLASSIFICAZIONE AUTOMATICA e spiegazione, nella schermata iniziale e nel referto. Classi: T normale, variante normale, alterazioni aspecifiche, T patologiche, T iperacute (e, a parte, alterazioni secondarie a QRS largo, blocchi di branca, stimolazione, WPW, strain; non valutabile con meno di 8 derivazioni). Per ogni derivazione: ampiezza, rapporto T/QRS, forma (positiva, negativa, piatta, bifasica, simmetrica/asimmetrica), posizione del picco nell\'intervallo J–fine T e giudizio (normale, variabile, piatta, bassa, alta, negativa, profonda, gigante, secondaria, iperacuta?). Segni da confrontare: T in V1 più ampia della T in V6 (perdita del bilanciamento precordiale), T oltre il limite femminile con sesso non indicato, T positiva in aVR, asse della T, QT, contesto post-cardiochirurgico; con un infarto in scheda l\'avviso che la classe della T non lo esclude. La lettura della foto/PDF misura ora anche la MORFOLOGIA della T (simmetria, area, base, bifasicità, ampiezza totale del QRS). NUOVA regola «T iperacute dalla morfologia» con la struttura della definizione oggettiva di Meyers/Smith 2025 (T voluminosa rispetto al QRS E simmetrica in ≥ 2 derivazioni contigue, QRS ≤ 110 ms; soglie operative dichiarate non validate): OMI anteriore del caso 18 riconosciuto, nessun falso positivo sulle T alte da variante (casi 1, 19, 25, 28, 29). NUOVA regola «T negative anteriori» (V2–V4 con QRS rS, non coperte dall\'inversione T con R prominente) secondo i criteri internazionali dell\'atleta 2017/IC25 (normali solo in V1–V2, in V1–V3 sotto i 16 anni o precedute da sopraslivellamento J/ST). Le T iperacute rilevate automaticamente contano come segno di occlusione nella diagnosi differenziale dello STE. Pagina Criteri: sezione «Onda T» con tabella delle classi, valori normali e regole.</li><li><b>1.8.2 (22/12/2026)</b> – Daily ECG 28 di Cimox (stampato ritmo sinusale, QT allungato 463/465). ALTERAZIONI ASPECIFICHE DI ST-T: dalla foto la T è piatta solo se |T| < 0,5 mm (errore di lettura), T bassa solo se T + 0,5 mm < 10% della R; aVL (T variabile, AHA 2009) valutata solo con R ≥ 5 mm e solo a supporto, mai come una delle 2 derivazioni richieste → niente più «T piatte in aVL, V6» con T di 0,6–0,7 mm. QTc ai limiti superiori dalla foto ora in conclusione con l\'invito a inserire il QT stampato. Pagina Criteri aggiornata.</li><li><b>1.8.1 (21/12/2026)</b> – AGGIORNAMENTO DELL\'APP: «Verifica aggiornamenti» (pagina Info e avviso di revisione scaduta) ora scarica, attiva e carica subito la nuova versione (prima controllava soltanto e la versione nuova restava in attesa); controllo automatico anche quando l\'app torna in primo piano; i file sono sempre riconvalidati con il server (prima la cache del browser poteva restituire per 10 minuti i file vecchi). Criteri invariati.</li><li><b>1.8.0 (21/12/2026)</b> – Revisione settimanale. RICOSTRUZIONE DEL TRACCIATO 6×2 rifatta (nuovo file ecgtrace.js): la griglia è sottratta prima di cercare la traccia, le S profonde e le R alte che entrano nella riga vicina sono lette per intero (casi 23–27), i battiti simultanei si confermano tra loro, la scala dei tempi è uniforme su tutto il foglio (passo locale della griglia), le righe finiscono alla stessa ascissa. Pannelli «Derivazioni» e «Visualizzazione» con altezza adattata alle onde (prima S > 9 mm e R > 15 mm erano tagliate). INTERVALLI globali come negli elettrocardiografi (QRS, QT; PR fino all\'inizio globale del QRS nel QRS largo). PUNTO J: con un\'onda J lo ST si misura dopo l\'incisura (Jt), nelle periferiche il J è controllato con la legge di Einthoven. BBS (AHA 2009): RS in V6 ammesso, un\'onda J non simula più un QRS largo. SCHEDA INFARTO: STE da variante con onde J in ≥ 2 derivazioni inferolaterali → «non conclusivo» anche con una sola derivazione a ST concavo; STE < 2 mm con onde atriali (FA/flutter) sovrapposte → «non escludibile»; formula IVA sotto la soglia di STE come unico elemento → «non escludibile»; Barcellona e Sgarbossa: elementi singoli al limite dell\'errore della foto solo informativi. QT: tangente sulla linea TP se il PR è sottoslivellato; QTc 480–499 ms da una sola foto = «prolungato», non «sospetta sindrome». Nessuna conclusione «ECG normale» se mancano derivazioni contigue. V DEFINIZIONE UNIVERSALE di infarto (2026): soglie di STE invariate, Q ≥ 40 ms o ≥ 25% della R, IM correlato a procedura (> 35 × URL a 24 h dopo cardiochirurgia). Pagina «Asse manuale»: il valore del referto si aggiorna subito dopo «Torna al calcolo automatico».</li><li><b>1.7.7 (15/12/2026)</b> – Richiesta di Cimox: nuova pagina «ASSE ELETTRICO: CALCOLO MANUALE» (menu ☰, riga «Asse» della schermata iniziale, tabella delle derivazioni), separata dal calcolo automatico. Asse QRS (R, Q, S separate o QRS netto), asse T e asse P dalle 6 periferiche; metodi dei quadranti, I/aVF, isodifasica e minimi quadrati; controlli di Einthoven e Goldberger, avviso di inversione dei cavi, asse indeterminato con netti < 1 mm; classi AHA 2009 (QRS), Kors 1998 (T), 0°/+75° (P) e angolo QRS-T; «Usa nel referto» come valore manuale e «Torna al calcolo automatico»; regole e modalità di inserimento in 9 sezioni con esempio guidato.</li><li><b>1.7.6 (15/12/2026)</b> – Richiesta di Cimox: ASSE DELL\'ONDA T calcolato automaticamente come l\'asse del QRS (vettore ai minimi quadrati sulle ampiezze della T nelle 6 periferiche; indeterminato con T < 0,8 mm in tutte) oppure inserito dal valore stampato «Assi P-R-T» (Modifica, Misure stampate, PDF); ANGOLO QRS-T FRONTALE = |asse QRS − asse T|. Classi: asse T normale +15°/+75°, ai limiti fino a −15° e +105°, anormale oltre (Kors 1998); angolo ≤ 45° normale, 45–90° ai limiti, > 90° ampio (Chua 2016); atteso con QRS largo, blocchi di branca, stimolazione, WPW, strain. Misure e riga «Asse» con asse T e angolo QRS-T; pagina Criteri aggiornata.</li><li><b>1.7.5 (15/12/2026)</b> – Daily ECG 27 di Cimox (ELI 280; stampato ritmo sinusale 95/min, anomalie di ST e dell\'onda T aspecifiche, ECG ai limiti della norma). OMI POSTERIORE: uno STD letto dalla foto solo in V4 (−0,5 mm) dava «OMI posteriore non escludibile»; ora lo STD solo in V4 non è mai OMI posteriore (la parete posteriore si vede in V1–V3), uno STD < 1 mm in una sola derivazione dalla foto è una nota, e dalla foto lo STD in V1–V3 conta se presente anche a J+60. NUOVO: alterazioni aspecifiche della ripolarizzazione (ST-T) calcolate per derivazione (T piatte, T basse < 10% della R, T negative isolate, ST minore – AHA 2009 e Minnesota Code), solo senza cause specifiche o secondarie, con asse della T, angolo QRS-T, significato e cause; conclusione «ECG normale» / «ECG ai limiti della norma». BASSI VOLTAGGI dalla foto con margine di 0,5 mm (periferici < 4,5 mm). Pagina Criteri: nuova sezione ST-T.</li><li><b>1.7.4 (15/12/2026)</b> – Daily ECG 26 di Cimox (ELI 280, luce rossa, traccia chiara; stampato ritmo sinusale 78/min, ECG normale). FOTO CAPOVOLTA PER ERRORE: a 2600 px D1 quasi piatta (basso voltaggio) veniva scartata come linea della griglia → 5 righe, impulsi non trovati e foto ruotata di 180° (asse 146°, QT 249 ms, PR 100, falsi bassi voltaggi e T negative); ora una riga piatta sulla catena di righe a passo costante, o che la prolunga di un passo quando ne manca una, resta → FC 76–79, PR 163–184, QRS 88–104, QT 357–388, asse 38–57° da 1800 a 4000 px. FALSI BASSI VOLTAGGI: con T più ampia del QRS dalla foto in ≥ 2 derivazioni del gruppo (QRS non catturato) non vengono dichiarati; nota e pannello «QRS?». Limite: i QRS precordiali che invadono le righe vicine non sono ancora ricostruiti per intero (nuovo tracciatore in revisione).</li><li><b>1.7.3 (15/12/2026)</b> – Daily ECG 25 di Cimox (donna di 70 anni; stampato «ripolarizzazione precoce»; l\'app diceva STEMI con IVA prossimale e rete STEMI). Regola approvata da Cimox: con i SOLI criteri di voltaggio di STEMI, nessun segno di occlusione (reciprocità fuori da aVR/V1, STD in aVL con STE inferiore, STE III > II, convessità, onde Q, T iperacute, distorsione terminale, formula IVA positiva), STE < 5 mm, ST concavo e almeno uno tra onde J, formula IVA negativa, PR alterato o Spodick con STE diffuso, STE sia in I sia in II con ≥ 3 territori → scheda Infarto «STE senza segni di occlusione – non conclusivo» (ripolarizzazione precoce / variante o pericardite più probabile, OMI non escluso), senza arteria colpita né rete STEMI; azioni: ECG precedenti, troponina hs seriata, ECG seriati, ecocardiogramma. Formula IVA con QT dalla foto: negativa solo se lo resta con QT + 30 ms. STEMI veri dei casi 8, 12, 18, 22 invariati.</li><li><b>1.7.2 (15/12/2026)</b> – Caso 24 di Cimox (ELI 280: QRS 136, «blocco intraventricolare aspecifico»; QS/rS in V1–V3, nessuna q laterale): BLOCCO DI BRANCA SINISTRA secondo i criteri AHA/ACCF/HRS 2009 – completo con QRS ≥ 120 ms (non 140: quella è la soglia dei criteri «stretti» di Strauss), incompleto con QRS 110–119 ms. Lettura automatica: QS/rS in V1–V2, nessun segno di BBDx, nessuna q in I, V5, V6 e R monofasiche a picco tardivo (≥ 55 ms) senza q in ≥ 2 tra I, aVL, V5, V6 (in I e aVL basta R ≥ 2 mm, basso voltaggio periferico); RS in V5–V6 ammesso come transizione spostata a sinistra (nota: registrare V7–V8, valutare la dilatazione del VS). BBS incompleto proposto dalla lettura automatica (picco della R ≥ 60 ms in V4–V6, nessuna q in I, V5, V6); con il QRS letto dalla foto solo una nota. Testo dei criteri di Strauss preciso (140 ms uomo / 130 ms donna, «solo in una donna» se il sesso non è indicato). Caso 24 → BBS completo.</li><li><b>1.7.1 (15/12/2026)</b> – Caso 23 di Cimox (ELI 280 6×2, griglia rossa marcata; stampato: ritmo sinusale, PR 148, QRS 154, blocco di branca sinistra con deviazione assiale sinistra) letto con ricostruzione sbagliata, «PR corto», asse non letto e «ritardo aspecifico». (1) LINEE DELLA GRIGLIA prese per righe: le linee spesse orizzontali (ogni 5 mm) diventavano righe a metà strada → passo dimezzato e foto capovolta di 180° per errore; ora le righe «piatte» (≥ 62% dei punti entro ± 0,3 mm dalla mediana locale) fuori dal passo delle righe vere vengono scartate. (2) INIZIO DEL QRS nei complessi rS: l\'apice della piccola r iniziale era preso per il segmento PR (PR 202 vs 148, falso BAV I possibile in ogni rS di II, es. emiblocco anteriore sinistro); ora si risale al segmento PR (livello isoelettrico del ciclo), senza cambiare le linee di base dello ST. (3) BBS con criteri di Strauss: QS/rS in V1–V2, QRS ≥ 140 ms e R larghe a picco tardivo senza q in ≥ 2 derivazioni laterali. Caso 23: ritmo sinusale, PR 146–152, QRS 146, asse −40°, BBS completo. Test: onset_test 9/9 (nuovo), criteria_test 77/77, lvfunc 22/22, foto sintetiche 52/52; casi reali 19–23 senza peggioramenti.</li><li><b>1.7.0 (14/12/2026)</b> – Richieste di Cimox del 07/12 (A, B, C) e caso 22. (0) SCREENSHOT A GRIGLIA AZZURRA SALVATI IN JPEG (WhatsApp): la carta veniva scambiata per carta rosa sotto luce fredda («Carta millimetrata non riconosciuta»); ora il colore si distingue dai pixel rossastri delle linee (0% negli screenshot, 15% nelle foto rosa sotto luce fredda) e il passo della griglia degli screenshot si misura con il periodogramma della luminanza, uguale nei due assi (prima il passo verticale del caso 22 era letto 10,7 invece di 8,5 px/mm: impulso «7,5 mm» e ampiezze/ST ridotti del 20%). (A) SMITH-MODIFIED SGARBOSSA AUTOMATICO con BBS o ritmo stimolato: punto J globale con QRS largo, tabella per derivazione (ST, R/S, rapporto ST/S, esito) nel referto e nei pannelli «Derivazioni», S «≥» dalla foto: rapporto massimo < 0,25 → negativo certo, altrimenti S ricostruita dalle branche e «OMI non escludibile – misura ST e S» (mai STEMI-equivalente da una stima); spike di stimolazione riconosciuti (≥ 3 derivazioni) → «possibile ritmo stimolato», spike esclusi dalle misure; dati PERFECT (Dodd 2021) e validazione esterna (Lindow 2024). (B) CABRERA E CHAPMAN AUTOMATICI: incisura sulla risalita della S in V3–V5 / sulla salita della R in I, aVL, V6 (sotto il 60% della R: il notch medio-QRS del BBS non è un Chapman), ≥ 32 ms misurati ≈ 40 ms reali, in ≥ 2 battiti; solo con BBS o stimolazione VD e risoluzione ≥ 6 px/mm. (C) DIAGNOSI DIFFERENZIALE STEMI/OMI – RIPOLARIZZAZIONE PRECOCE – PERICARDITE: PR sottoslivellato e PR in aVR (solo con STE e P riconosciute), segno di Spodick, onda J, forma dello ST lette dal tracciato; reperto riassuntivo con tabella a tre ipotesi e calcolatore nella scheda Calcoli; regola di sicurezza: con segni specifici di occlusione l\'OMI PREVALE e la pericardite/RP non lo declassano mai. Pagina Criteri aggiornata (ESC 2025 pericardite, Witting 2020, Porela 2012, Ginzton 1982, Dodd 2021, Lindow 2024, Théraulaz 2007, Das 2008, V UDMI 2026). Test: criteria_test 77/77, foto e PDF sintetici 52/52, lvfunc 22/22. Screenshot digitali ingranditi (bordi morbidi ma isotropi) non più scartati come «foto mossa» (caso 22 ×2,7; miniatura del caso 8).</li><li><b>1.6.4 (07/12/2026)</b> – Richiesta di Cimox del 07/12: MODULO «BBS / RITMO STIMOLATO». Con blocco di branca sinistra o stimolazione dal ventricolo destro l\'ECG si legge su due binari separati. (1) OCCLUSIONE ACUTA (tratto ST): Sgarbossa / Smith-modified / Barcellona, come prima. (2) CICATRICE (QRS frammentato): nuove caselle nella scheda Pattern – segno di CABRERA (incisura ≥ 40 ms sulla risalita della S in V3–V5), segno di CHAPMAN (incisura sulla salita della R in I, aVL, V6), incisure NUOVE rispetto all\'ECG precedente. Cabrera → «cicatrice miocardica probabile» (BBS: sens. 27%, 47% anterosettale; stimolazione VD: spec. 97%, sens. 23,6%, OR 9,9, apicale = settale); Cabrera + Chapman → sens. 77,7%, spec. 82,2%; Chapman da solo solo informativo; frammentazione nuova → «possibile IM recente» (modifiche seriali: criterio più sensibile nel BBS, 67%), con nota sull\'IM correlato a procedura nel post-cardiochirurgia. Questi segni NON sono segni di occlusione: non entrano nella scheda «Infarto» e richiamano sempre l\'esito di Smith-Sgarbossa. Non applicati con QRS stretto né con stimolazione biventricolare (non validati). (3) Riepilogo «occlusione acuta / cicatrice» sempre presente con BBS o stimolazione VD. (4) Pagina Criteri: nuova sezione «BBS e ritmo stimolato» con tabelle; possibili cause e diagnosi alternative per i nuovi reperti. Test: criteria_test 45/45 (12 nuovi), lvfunc 22/22, foto sintetiche 15/15; interfaccia a 390 e 1000 px senza errori.</li><li><b>1.6.3 (07/12/2026)</b> – Richiesta di Cimox del 07/12 (Daily ECG: screenshot 3×4 di STEMI inferiore letto bene, ma «Onda P —» e «PR —»). (1) DERIVAZIONI CON LA LESIONE: nuova sezione nella schermata iniziale con le 12 derivazioni ricostruite in pannelli (2 colonne sul telefono, 3×4 su schermi larghi); intestazione colorata nelle derivazioni rilevanti (rosso = sopraslivellamento, blu = sottoslivellamento reciproco o ≥ 1 mm, arancio = ST non letto tra due derivazioni con STE), tratto ST di ogni battito (J → J+80 ms) evidenziato e valore in mm (il più deviato tra J e J+60, come nella localizzazione dell\'arteria); nel territorio dell\'arteria colpita anche lo STE ≥ 0,5 mm sotto la soglia STEMI; tocca un pannello per misurare lo ST. Presente anche senza infarto. (2) CORONARIA COLPITA: schema originale delle coronarie con il territorio a valle dell\'occlusione evidenziato e il punto di occlusione; barre IVA / Cx / CDx con la confidenza qualitativa dei criteri (alta / media / bassa, «alternativa» per la DD), motivazioni e azione; nessuna percentuale. (3) PR DALLA FOTO: con P coerenti e qualità 50–69 il PR si propone se 120–200 ms (prima solo con qualità ≥ 70: lo screenshot del caso aveva qualità 60–70 a seconda della risoluzione → «PR —»); PR corto/lungo solo con qualità ≥ 70. (4) DURATA DELLA P DALLA FOTO (prima mai proposta): < 120 ms proposta; ≥ 120 ms mostrata «≈» e non usata per i criteri (la foto la sovrastima: 126–138 ms letti, 119 ms nel visualizzatore). (5) Misure in griglia 3×3 (FC, asse, P, PR, QRS, QT, QTc, QTc Bazett, RR). Test: criteria_test 33/33, lvfunc 22/22, foto sintetiche 15/15; interfaccia a 390 e 1000 px senza errori.</li><li><b>1.6.2 (07/12/2026)</b> – Revisione settimanale sui casi 19–21 segnalati da Cimox. (1) RIGHE DEL TRACCIATO (caso 21, testo stampato sopra la griglia, foglio sovrapposto, impulsi di taratura riconosciuti solo in metà delle righe): se le righe scelte non sono equidistanti o non sono quante ne prevede il formato, si cerca la catena di N righe consecutive a passo costante (± 12%) con la traccia migliore; testata, piè di pagina e apici degli impulsi restano fuori. In Automatico vale anche per il 6×2 (prima: 12×1 o 2 righe), anche quando sono state scelte solo le righe alterne a passo doppio (falso 3×4 + ritmo in Chrome); se 3 o più derivazioni hanno battiti non riconosciuti la foto viene riletta a 2200/3000 px e si tiene la lettura migliore. (2) GRIGLIA SCURA (caso 19, luce fredda; anche caso 21): le linee verticali spesse della griglia entrate nella maschera della traccia sono riconosciute (densità periodica a passo 5 mm) e non vengono più scambiate per contatti con la riga vicina o per QRS; nelle colonne delle linee si usano solo i pixel più scuri della linea (la traccia) e le colonne vuote si ricostruiscono dalle vicine; consiglio «Griglia molto scura: rifai la foto con luce bianca» senza bloccare la lettura. (3) PROSPETTIVA RESIDUA: lo sfasamento orizzontale tra le righe (QRS di aVF fino a 6 mm a sinistra di quelli di I) è stimato per correlazione e corretto nei battiti di consenso (FC, P, battiti persi). (4) EXTRASISTOLI (caso 20): battito prematuro + pausa sui QRS sincroni = extrasistole (ventricolare se il QRS è diverso o la pausa è compensatoria), esclusa dalle misure di ogni derivazione e dalla ricerca delle P; conclusione «Ritmo sinusale con complessi prematuri ventricolari occasionali». (5) BBDx + EAS (caso 20): BBDx riconosciuto anche con R dominante in V1 (R′ non separabile dalla foto) e S larghe laterali; EAS con R dominante in aVL e rS in II, III, aVF (asse −45°…−90°) → «Blocco bifascicolare (BBDx + EAS)»; ST-T secondario del BBDx; STD < 1 mm con T negativa in V1 nel BBDx solo informativo; deviazione assiale spiegata dall\'EAS non ripetuta; IVS solo «possibile» con BBDx/EAS e criterio di Gertsch (SIII + R+S max precordiale ≥ 30 mm, ≥ 28 nelle donne). (6) REGOLE: QRS ≥ 120 ms dalla foto con morfologia non leggibile → «QRS largo: morfologia da definire (BBDx, BBS o aspecifico)» invece del ritardo aspecifico; QRS 111–119 ms dalla foto → nessun ritardo di conduzione (la foto sovrastima di 5–10 ms); QRS largo regolare a FC normale senza P lette → «più probabile ritmo sinusale con disturbo di conduzione» con DD; funzione VS: «Ritmo a QRS largo» non è più «aritmia ventricolare»; QT corto letto dalla foto → solo invito a misurarlo; niente flutter proposto con foto di qualità < 60; QT modificato di Bogossian (QT − 0,485 × QRS) e QTc relativo nella schermata iniziale; P accettate solo se riconosciute in ≥ 3 battiti (caso 19: falso BAV I da 2 battiti). (7) SICUREZZA: con R/S variabili lo ST è accettato se coerente in ≥ 4 battiti, ma non se «scende» da J a J+60 di oltre 0,6 mm (punto J sulla fine della R: falso STEMI laterale del caso 19 a 2200 px); «Pattern di pericardite» e «STE diffuso – favorire OMI» solo con STE ≥ 1 mm (≥ 2 mm in V2–V3) in ≥ 4 derivazioni o PR sottoslivellato; Smith-Sgarbossa/Barcellona non calcolati con S lette dalla foto come valori minimi (caso 14: falso STEMI-equivalente); formula IVA positiva con R/S di V2–V4 incerte → «OMI IVA non escludibile» (caso 13); STD isolato in una sola derivazione di V1–V4 dalla foto → «OMI posteriore non escludibile» (caso 9b, caso 4); ST con R/S variabili non recuperato con QRS ≥ 120 ms; extrasistoli dichiarate solo con P riconosciute e QRS chiaramente diverso o pausa compensatoria (niente false extrasistoli nel caso 14 né nel flutter del caso 10); RR con extrasistoli calcolati su tutti i battiti; nessuna catena di righe su un\'immagine capovolta (caso 15); ST che scende da J a J+60 di > 0,6 mm non applicato anche con R/S «≥» (caso 19 in Chrome: falso STEMI V4–V5); asse destro o estremo non proposto se le periferiche sono incerte (caso 21: falso asse −121°). (8) TEST: tests/criteria_test.js (22 casi sintetici) e tests/synth_photo_test.js (foto sintetiche: griglia rosa, grigio-scura, testo sopra la griglia, voltaggi alti, STEMI inferiore; 15/15; con la 1.6.1 12/15).</li><li><b>1.6.1 (30/11/2026)</b> – Richieste di Cimox del 30/11 (ECG normale ELI 280 6×2 letto «non conclusivo»). (1) SCHEDA INFARTO: senza infarto «Nessun segno di STEMI · STEMI-equivalente · OMI · NSTEMI»; con infarto il tipo (STEMI / STEMI-equivalente / OMI / NSTEMI), l\'AREA dell\'infarto e la CORONARIA colpita probabile con la confidenza, poi i criteri soddisfatti. (2) «NON CONCLUSIVO» spiegato: quali derivazioni non sono state lette e che cosa si può dire su quelle lette, con il pulsante «📏 Misura lo ST in …» che apre lo strumento ST nella pagina Modifica. «Basso» solo se nessuna coppia di derivazioni contigue (es. V2–V3) è del tutto non letta. (3) CAUSA del caso segnalato (riprodotta con ECG sintetici a voltaggi precordiali alti): quando le R/S di V2–V4 toccano la riga vicina in tutti i battiti, lo ST di quelle derivazioni veniva scartato in blocco. Ora lo ST si misura sui battiti in cui le tracce si toccano solo nel corpo del QRS, se punto J, tratto ST (J → J+100 ms) e linea di base PR sono liberi e lo ST è coerente (≥ 2 battiti, J e J+60 entro 0,5 mm): ECG sintetico da 3/12 a 1/12 derivazioni non lette. (4) SICUREZZA – falso NEGATIVO trovato durante le prove: STE 2,5 mm in V2 e V4 con V3 non letta dava «nessun criterio». Nuovi reperti «STEMI probabile» (derivazione intermedia non letta tra due contigue con STE sopra soglia) e «STEMI non escludibile» (una sola contigua sopra soglia). (5) La FUNZIONE VENTRICOLARE è passata dalla schermata iniziale alla pagina Referto (con la FEVS da eco); il «ritardo di conduzione aspecifico» (QRS 111–119 ms) non conta più come blocco di branca. (6) Corretto «Anteriorelaterale» → «Anterolaterale». Test: ECG sintetici normali, STEMI anteriore/inferiore e a voltaggi alti (8 e 5 px/mm), funzione ventricolare 19/19, interfaccia a 390 px senza errori.</li><li><b>1.6.0 (30/11/2026)</b> – NUOVA INTERFACCIA in stile PMcardio (richiesta di Cimox del 30/11). (1) SCHERMATA INIZIALE: tracciato con le schede «Visualizzazione» (le 12 derivazioni lette dalla foto o dal PDF ridisegnate su griglia pulita, stessa disposizione del foglio, impulso di taratura, 25 mm/s · 10 mm/mV; tocca ⛶ per vederlo a tutto schermo, in orizzontale) e «Originale» (la foto); subito sotto l\'interpretazione automatica, senza diciture «da verificare / da confermare»: «Infarto · STEMI / OMI» con barra Basso / Non conclusivo / Alto (nessuna percentuale inventata), reperti determinanti e arteria colpita probabile; «Funzione ventricolare sinistra»; «Valutazione complessiva» (conclusione, ritmo, conduzione, ipertrofia, ripolarizzazione e QT, asse); misure (FC, PR, QRS, QT, QTc di Fridericia, asse); pulsanti «Modifica manualmente» e «Referto completo e PDF». Dopo la foto si apre subito questa schermata. (2) FUNZIONE VENTRICOLARE (nuovo lvfunc.js): l\'ECG a regole NON stima la frazione di eiezione (LVsense di PMcardio è un modello di intelligenza artificiale addestrato su coppie ECG–eco); l\'app dice se l\'ECG ha i segni associati a disfunzione sistolica (FA/flutter, onde Q, IVS, blocco di branca o QRS ≥ 120 ms, deviazione assiale sinistra/EAS: Davie BMJ 1996; inoltre IMA in atto, bassi voltaggi, scarsa progressione della R) → «possibile: ecocardiogramma», oppure se è normale → «poco probabile» (valore predittivo negativo ~91% per FE ≤ 40%, ~80% per FE < 50%: Heart 2004); con la FEVS dell\'eco inserita la classifica secondo ESC 2026 (ridotta < 50%, conservata ≥ 50%; abolita la fascia 41–49%). (3) PAGINA «MODIFICA MANUALE» separata (barra in basso: ECG · Modifica · Ritmo · Derivazioni · Pattern · Referto; Calcoli nel menu ☰): tolta la finestra nera fissa, il tracciato occupa tutta la larghezza con le sue proporzioni; nuovo pulsante ⛶ per la modifica a schermo intero (orizzontale); tutti gli strumenti, i calibri, i marcatori, la lettura automatica e le misure stampate restano come prima; «✔ Ho controllato le misure» facoltativo. (4) Referto e PDF: tolti il riquadro «REFERTO PROVVISORIO» e le diciture «da verificare»; il chip in alto mostra «STEMI: basso / non concl. / alto». I criteri e la lettura delle foto non cambiano. Test: interfaccia a 390 px su ECG sintetici (normale e STEMI anterolaterale), nessun errore JavaScript, nessuno scorrimento orizzontale; funzione ventricolare 18/18 (tests/lvfunc_test.js).</li><li><b>1.5.8 (30/11/2026)</b> – Aggiornamento grande richiesto da Cimox il 29/11 (screenshot 3×4 di STEMI anterolaterale alto letto come «lettura non affidabile»). (1) PROFILO SBAGLIATO: se il profilo impostato (es. ELI 280 6×2) non corrisponde al tracciato (righe mancanti, derivazioni non assegnabili) l\'app prova da sola il riconoscimento automatico del formato, tiene la lettura migliore e avvisa «Formato riconosciuto automaticamente: 3×4 … (profilo impostato: ELI 280)». (2) SCREENSHOT A BASSA RISOLUZIONE (3–4 px/mm): battiti riconosciuti sulle onde T (QRS piccoli) riallineati ai QRS sincroni delle altre derivazioni; punto J non più sulla branca ascendente della T quando dopo un QRS piccolo lo ST sale a rampa (distorsione terminale); battiti tagliati dal bordo della colonna o da artefatti esclusi (QRS > 1,5× la durata globale); ST accettato con 2 battiti concordi nel 3×4 e misurato sul BATTITO MEDIANO (battiti allineati sul QRS, come gli elettrocardiografi) quando i singoli battiti sono incoerenti; caso 18: QRS 148 → 82 ms (stampato 86), ST letto in 10/12 derivazioni invece di 2/12, OMI della IVA riconosciuto. (3) ARTERIA COLPITA PROBABILE (nuovo modulo culprit.js): per ogni STEMI/OMI territorio, arteria, confidenza (alta/media/bassa) con motivazione e diagnosi differenziale, senza percentuali inventate: IVA prossimale (STE aVR, V1 > 2,5 mm, BBDx, STD inferiore, STE I/aVL), IVA media, IVA «wrap-around», 1ª diagonale («South African flag»), coronaria destra vs circonflessa nell\'inferiore (STE III > II, STD I/aVL, punteggio di Almansori 2010; V1/V4R = CDx prossimale con VD), posteriore, tronco comune/multivasale (STE aVR con STD diffuso); inserita nella conclusione. (4) DISTORSIONE TERMINALE DEL QRS proposta automaticamente (S assente con ST sopraslivellato in V2/V3, QRS < 120 ms; Lee, Walsh, Smith 2016). (5) RITMO SEMPRE CON UNA DIAGNOSI: senza P riconoscibili la conclusione indica la diagnosi più probabile e la DD (es. «più probabile FA o flutter/tachicardia atriale a conduzione variabile»); con FA/flutter «OMI non escludibile» (onde F/f che alterano lo ST); in FA la FC è la media degli RR. (6) Sicurezza: recupero dello ST non applicato con QRS largo (falso Sgarbossa nel BBS, caso 14) né ai sottoslivellamenti di V1–V4 (falso OMI posteriore nel BBDx, caso 4); FA non proposta con lettura caotica (R/S variabili in ≥ 10/12 derivazioni); controllo di Einthoven con l\'onda Q. Test: arteria colpita 12/12, foto sintetiche 3×4 a 3,7/5/8 px/mm 26/26.</li><li><b>1.5.7 (28/11/2026)</b> – Correzioni dopo la segnalazione di Cimox (ECG 5 del 28/11: FIBRILLAZIONE ATRIALE a risposta ventricolare rapida, FC 101, bassi voltaggi periferici, asse indeterminato, letta come «ritmo non classificato»). (1) FA RICONOSCIUTA AUTOMATICAMENTE DAGLI RR: senza onde P coerenti, ≥ 7 RR irregolarmente irregolari (RMSSD normalizzato ≥ 0,08, ≥ 50% delle differenze successive > 50 ms, < 70% degli RR entro ± 12% della mediana) e irregolarità NON spiegata da un QRS perso/in più, da extrasistoli con pausa compensatoria o da bigeminismo → «Fibrillazione atriale (a risposta rapida se FC > 100)» con i valori usati e la DD (flutter a conduzione variabile, tachicardia atriale multifocale, extrasistolia, aritmia sinusale con P non viste). Prova su RR simulati: FA 94% riconosciuta, 0% di falsi positivi su ritmo sinusale con battiti persi/in più, extrasistoli e bigeminismo; non proposta con QRS largo o derivazioni non assegnabili. (2) Foto: righe spurie a metà strada tra due righe (copertura 0,78–0,82) eliminate (il caso 5 perdeva le righe I e III → «lettura non affidabile», qualità 55 → 90); riduzione dell\'immagine con interpolazione di alta qualità e nuovo tentativo ad altre risoluzioni se la lettura fallisce o è scadente (a 3200 px «griglia non visibile» → letta); con pochi QRS nella riga del ritmo (bassi voltaggi) gli RR vengono dai QRS sincroni di tutte le derivazioni. (3) Asse: con QRS periferici tutti < 3 mm l\'asse dalla foto non viene proposto (instabile: −179°/90° a risoluzioni diverse; stampato «asse indeterminato»). (4) Basta «ritmo non classificato»: se il ritmo non si può classificare il referto dice cosa è stato letto e cosa manca, es. «Ritmo regolare a QRS stretto, FC 62/min – onde P non riconosciute dalla foto: verifica». Limiti: FC in FA dalla foto 103–114 (stampata 101); bassi voltaggi periferici non sempre segnalati (QRS periferici troppo piccoli per essere misurati).</li><li><b>1.5.6 (27/11/2026)</b> – Correzioni dopo la segnalazione di Cimox (ECG 4 sul telefono con la 1.5.5: onde Q e asse corretti, ma «ritmo non classificato», P, PP e PR non misurati; RR letti 588–1088 ms con ritmo sinusale regolare). Causa: nella riga del ritmo (II, bassi voltaggi) un QRS perso o un\'onda T contata come QRS rendevano l\'RR «irregolare» e le P incoerenti. (1) La riga del ritmo viene rianalizzata anche con i QRS SINCRONI delle altre derivazioni della stessa colonna e si tiene la lettura con P più coerenti; una lettura «di ripiego» viene accettata solo con PR 100–200 ms (non può creare da sola un BAV I: casi 10 e 11 controllati). (2) Se la riga del ritmo è irregolare ma i QRS sincroni delle altre derivazioni sono regolari, la regolarità si valuta su questi ultimi. (3) Con P coerenti, 1–2 RR anomali su un ritmo per il resto regolare (≥ 70% degli RR entro ± 12% della mediana) non rendono più il ritmo «non classificato»: «ritmo regolare con N RR anomali: QRS perso/in più o extrasistole? verifica col calibro in marcia» (mai in assenza di P: FA esclusa, 0/200 false P). (4) Se le P non si trovano in II si cercano nella seconda derivazione della riga del ritmo (V2), solo con PR 100–200 ms e molto coerenti. Risultati: caso 16 sinusale con PR 109–116 ms a ogni risoluzione 1800–4500 px; caso 9b invariato; nessun peggioramento sugli altri casi reali e sintetici.</li><li><b>1.5.5 (27/11/2026)</b> – Correzioni dopo la segnalazione di Cimox (ECG 4 del 27/11, «errore grave»: stampato «ritmo sinusale con PR corto (104 ms), infarto anteriore (Q in V3/V4) e inferiore (Q in II/aVF), epoca non determinabile»; l\'app diceva «ritmo non classificato», asse −46°, nessuna Q). (1) FOTO alla risoluzione del telefono: «righe» spurie a metà strada tra le righe del tracciato (bordo superiore degli impulsi di taratura, linee di griglia spesse) dimezzavano il passo → foglio letto come 12×1, battiti e derivazioni sbagliati. Ora il passo vero si ricava dalle righe continue e le righe fuori passo vengono scartate: stessa foto da 2300 a 4000 px → sinusale, FC 89 (stampato 88), PR 110–115 (104), QRS 86–88 (90), asse −10° (−12°). (2) ONDE Q PATOLOGICHE AUTOMATICHE secondo la IV Definizione Universale di IMA: Q > 20 ms o QS in V2–V3; Q ≥ 30 ms e ≥ 1 mm (o QS) in ≥ 2 derivazioni contigue (I–aVL, V1–V6, II–III–aVF); durata della Q misurata per derivazione (nuova colonna Q in ms dalla lettura); dalla foto specificità aggiuntiva (Q ≥ 1/3 della R o ≥ 40 ms); QS isolato in V1–V2 e Q isolata in III non bastano; non valutate con BBS, pre-eccitazione o stimolazione. Referto: «Onde Q patologiche – inferiore (II, III, aVF); anteriore (V3, V4): necrosi, IM pregresso a epoca non determinabile – da verificare» con misure, DD dei pseudo-infarti e note per il post-cardiochirurgia. Casi reali: 16 (inferiore + anteriore), 13 (inferiore), 12 (inferiore) riconosciuti; nessuna Q falsa sugli altri (caso 6: q strette davanti a R alte scartate); caso 11 non ancora (aVF con QS di 0,9 mm). (3) PR CORTO nella conclusione («PR corto senza onda delta (PR 110 ms)»); PR dalla foto ≤ 200 ms accettato con dispersione fino a 70 ms. Nessuna differenza sulle foto e sugli screenshot sintetici.</li><li><b>1.5.4 (27/11/2026)</b> – Correzioni dopo la segnalazione di Cimox (ECG 3 del 27/11: BBS evidente con deviazione assiale sinistra, stampato «BBS, QRS 154 ms, PR 192 ms», letto ancora come «QRS largo / ritardo di conduzione aspecifico»; IVS non segnalata). (1) BBS riconosciuto anche quando V1–V2 non sono leggibili (S profondissime sovrapposte alla riga sottostante): bastano R larghe a picco tardivo (≥ 55 ms) senza q né S in ≥ 3 tra I, aVL, V5, V6, QRS ≥ 130 ms e nessun segno di BBDx; la conclusione riporta le prove usate. (2) CONCLUSIONE con le misure, come il referto dell\'elettrocardiografo: «Blocco di branca sinistra completo (QRS 152 ms, …)», «Blocco AV di I grado (PR … ms)». (3) NUOVO PANNELLO «Ipertrofia ventricolare: criteri valutati» in tabella, sempre presente: per ogni criterio misura, soglia, esito (positivo / negativo / non misurabile, «≥» = valore minimo per tracce sovrapposte) e fonte. IVS: Sokolow-Lyon, Cornell (voltaggio e prodotto), R in aVL, Peguero-Lo Presti, strain; con BBS i criteri specifici (SV2 + RV6 > 45 mm, Sokolow ≥ 30 mm, RaVL ≥ 11 mm, AAS ± QRS > 155 ms). IVD: R in V1, R/S in V1, S in V5/V6, RV1 + SV5/V6, asse ≥ +110°; con BBDx R′ in V1 > 15 mm; con BBS non applicabili. (4) Nuovo reperto «IVS possibile con BBS – S profonde da misurare» quando le S di V1–V3 toccano o attraversano la riga sottostante (voltaggi alti che la foto non può misurare). (5) BAV I dalla foto con PR 201–225 ms: «possibile, PR al limite: verifica» (errore di lettura ~± 20 ms; nel caso segnalato 206 ms letto, 192 stampato). Limiti: asse −27° (stampato −40°): deviazione assiale sinistra non ancora riconosciuta; S di V1–V3 sovrapposte non misurabili in automatico; la stessa foto inviata in chat ridotta a 2200 px è letta con le derivazioni scambiate (alla risoluzione del telefono è corretta) → revisione del 30/11.</li><li><b>1.5.3 (27/11/2026)</b> – Correzioni dopo la segnalazione di Cimox (ECG 2 del 27/11: blocco di branca sinistra evidente, stampato «BBS, deviazione assiale sinistra», letto come «ritardo di conduzione aspecifico» con BAV I inesistente): (1) RICONOSCIMENTO AUTOMATICO DEI BLOCCHI DI BRANCA dalla foto/PDF: per ogni derivazione si misurano tempo al picco R, durata della R e della S, R′; BBS = QRS ≥ 120 ms + QS/rS in V1–V2 + R larghe senza q in ≥ 3 tra I, aVL, V5, V6; BBDx = QRS ≥ 120 ms + rsR′ in V1–V2 + S larga in I/V6 (AHA/ACCF/HRS 2009); le caselle di morfologia vengono spuntate ed evidenziate «da verificare». (2) NUOVA CONCLUSIONE immediata in testa al referto (e nel PDF), come la lettura stampata dell\'elettrocardiografo: es. «Ritmo sinusale · Blocco di branca sinistra completo · Alterazioni secondarie della ripolarizzazione (da BBS)»; si conferma o si corregge, e si ricalcola subito. (3) Nuovo reperto «Alterazioni secondarie della ripolarizzazione (da BBS)» con i segni che invece fanno sospettare ischemia (ST concordante, STE/S ≥ 25%: Sgarbossa/Smith/Barcellona). (4) IPERTROFIA con BBS: non più «criteri non applicabili» ma criteri specifici (SV2 + RV6 > 45 mm; Sokolow ≥ 30 mm; RaVL ≥ 11 mm; anomalia atriale sinistra ± QRS > 155 ms) con la precisazione che criteri negativi NON escludono l\'IVS (presente all\'eco in ~2/3 dei BBS) → eco. (5) SICUREZZA PR: dalla foto il PR viene proposto solo se coerente tra i battiti (dispersione ≤ 45 ms): nel caso segnalato PR 244 ms (stampato 184) con dispersione 60 ms → non più proposto, niente falso BAV I. Limiti ancora aperti su questa foto (revisione del 30/11): scala orizzontale della griglia sottostimata nelle foto molto oblique (FC 65 vs 72), II/V1 non lette, S profonde di III e V2–V3 sottostimate → asse −6° invece di −32° e voltaggi per l\'IVS non affidabili: misura S in V1–V3 e R in V5–V6/aVL con «Onda R/S».</li><li><b>1.5.2 (27/11/2026)</b> – Correzioni dopo la segnalazione di Cimox (foto nitida di un ECG con ritmo sinusale e PR corto giudicata «qualità insufficiente 40/100», nessuna lettura): (1) l\'indice di nitidezza penalizzava le foto ad alta risoluzione dei telefoni moderni (ridotte a 2600 px ≈ 9 px/mm) e le classificava come «mosse»: ora sopra 7 px/mm non c\'è più penalità (le foto mosse e sfocate di prova restano riconosciute); stessa foto: qualità 80–88/100 a ogni risoluzione. (2) Onde P con PR CORTO (~100 ms): il picco della P cadeva fuori dalla finestra di ricerca → finestra estesa fino a 30 ms prima del QRS; P riconosciute anche se mancano in 1–2 battiti su 6, solo con posizione molto costante (± 15 ms) e ampiezza ≥ 0,5 mm (nessuna falsa P su 200 FA simulate). Risultato sui tracciati reali: ritmo sinusale riconosciuto anche nei casi 11 e 13 (prima «non classificato»), FC, PR e asse vicini ai valori stampati, nessun nuovo falso OMI. Ancora da fare (revisione del 30/11): flutter, onde Q patologiche, P nel caso 9b.</li><li><b>1.5.1 (23/11/2026)</b> – SICUREZZA, falso NEGATIVO (segnalazione di Cimox: STEMI inferiore evidente, stampato «infarto acuto inferiore», non riconosciuto; l\'app segnalava solo l\'OMI posteriore): dalla foto lo ST di II e aVF veniva scartato perché le R/S erano variabili tra i battiti, e con la sola III il criterio STEMI (2 derivazioni contigue) non scattava. Ora con R/S variabili lo ST viene comunque proposto se è un sopraslivellamento ≥ 1,5 mm coerente tra i battiti (evidenziato «da verificare»); i sottoslivellamenti in quelle derivazioni restano esclusi per non ricreare falsi OMI posteriori (foto 4 e 6). Verificato sui tracciati reali: STEMI inferiore ora riconosciuto («STEMI – sospetto da verificare»), nessun nuovo falso positivo sugli altri.</li><li><b>1.5.0 (23/11/2026)</b> – FLUSSO TUTTO AUTOMATICO (richiesta di Cimox del 18/11): al caricamento di foto, screenshot o PDF la lettura viene APPLICATA subito e il referto generato senza «Applica»; banner «🤖 Referto automatico – da verificare» con affidabilità della lettura, del ritmo, dell\'asse e del modulo OMI (alta/media/bassa/insufficiente); i valori a bassa affidabilità sono evidenziati in giallo; tutto resta modificabile (Derivazioni, Ritmo, strumenti, calibro) e il referto si ricalcola al volo; registro delle correzioni manuali; «↩️ Annulla lettura automatica». MODULO OMI: eliminato «Inserisci il tratto ST di almeno 10 derivazioni»; ora «Nessun criterio OMI nelle N/12 derivazioni lette (non lette: …) – verifica», «OMI sospetto – verifica» oppure «Lettura non affidabile: verifica manuale necessaria»; «Nessun segno di OMI» solo con 12/12 derivazioni verificate. Con lettura insufficiente nessuna diagnosi automatica; con affidabilità del ritmo bassa «Ritmo non classificato – verifica» invece di un falso «irregolarmente irregolare». SICUREZZA: dalla foto R/S molto variabili tra i battiti non vengono più proposte (falsa IVS) e la T segue le stesse regole dello ST. FOTO/SCREENSHOT: foglio intero con testata stampata (caso 9): righe di testo e righe spurie (R/T alte tra due righe) escluse scegliendo il passo che allinea le righe continue; impulso di taratura cercato solo dove non c\'è traccia prima; dominante fredda della foto non più scambiata per griglia blu; QRS cercati alle ascisse dei battiti di consenso delle derivazioni simultanee; soglia dei QRS robusta agli artefatti; screenshot a griglia grigia 3×4 senza striscia del ritmo riconosciuti (righe piatte della griglia escluse). Risultati: caso 9a asse 57° (stampato 55°, prima 121°), FC 64, PR 176, QRS 104, QT 373, nessuno STD, nessuna IVS; caso 9b da «12×1 capovolto, FC 155» a 6×2, FC 62, asse 60°; screenshot 8 da 6×2/asse 175° a 3×4/asse 24°, FC 102 (qualità ancora insufficiente: lettura dichiarata non affidabile). NUOVO calcolatore «Onda T – iperacuta, ischemica o altra eziologia» (scheda Calcoli) con passi, tabella a favore/contro, cause non ischemiche, azioni e fonti; regola automatica prudente «Possibili T iperacute – OMI da escludere» (soglia operativa dichiarata non validata); sezione «Onda T» nella pagina Criteri. NUOVO blocco «Possibili cause e diagnosi alternative» per ogni reperto anomalo (cause, contesto cardiochirurgico, mimics, elementi distintivi, verifiche, fonte; forma breve nel PDF). Limiti residui: precordiali con T alte o R molto ampie spesso non misurabili dalla foto (ST letto in 2–10/12 derivazioni); QRS sottostimato con BBDx; screenshot piccoli e sfocati non affidabili.</li><li><b>1.4.1 (17/11/2026)</b> – Sicurezza (segnalazione di Cimox: screenshot di ECG con griglia grigia, senza impulso di taratura, letto con falsa IVS, asse e derivazioni sbagliati, OMI infero-posteriore non riconosciuto): un falso «impulso di taratura» di 4,6 mm portava il guadagno a 5 mm/mV e raddoppiava tutte le ampiezze. Ora il guadagno viene cambiato rispetto a quello impostato (10 mm/mV) solo se l\'impulso è riconosciuto in almeno 2 righe con altezza entro ±10% di 5 o 20 mm; altrimenti compare l\'avviso «Possibile impulso non confermato» e si mantiene il guadagno impostato. Limite noto: gli screenshot con griglia grigia scura e risoluzione bassa (linee della griglia scambiate per tracce) non sono ancora letti in modo affidabile → usa il profilo del formato corretto, le «Misure stampate» e gli strumenti di misura; correzione in programma.</li><li><b>1.4.0 (16/11/2026)</b> – AFFIDABILITÀ della lettura delle FOTO (priorità dopo la segnalazione di Cimox dell\'11/11). (1) Foglio incurvato/inclinato in modo non uniforme (tracciati 5 e 7): la linea di base di ogni riga è inseguita in bande verticali di 25 mm, collegata banda per banda e lisciata (parabola robusta) e l\'immagine viene raddrizzata riga per riga; inoltre la scala dei tempi è resa uniforme misurando il passo della griglia in strisce di 40 mm (prospettiva/curvatura: fino al 17% di differenza tra sinistra e destra, RR 735 vs 660 ms nello stesso tracciato). Risultato: 6/6 righe e nessuna derivazione slittata sulle 7 foto reali, asse entro ±4° dallo stampato. (2) Traccia sottile/chiara (tracciato 3): i tratti ripidi del QRS sono recuperati nel canale rosso (la griglia rossa vi è quasi invisibile) e i tratti spezzati sono ricuciti → 12/12 derivazioni lette. (3) FC: battiti di consenso tra le derivazioni registrate in contemporanea (un QRS vero compare alla stessa ascissa in più derivazioni) → FC entro ±1/min dallo stampato sulle 7 foto, anche ridimensionate (tracciato 7: 58 vs 57/min, prima 38 sul telefono). (4) ST dalla foto proposto solo se coerente tra i battiti (≥ 3 battiti, dispersione J ≤ 0,5 mm); i criteri OMI/STEMI soddisfatti da valori letti dalla foto e non ancora verificati diventano «OMI SOSPETTO – DA VERIFICARE» (prima «OMI positivo»: 3 falsi OMI su 7 foto). (5) STDmax V1–V4 con BBDx o QRS ≥ 120 ms: «da confermare» (ST secondario), non più STEMI-equivalente. (6) Controllo di Einthoven: le derivazioni con ampiezze già segnalate come incerte non fanno scartare tutte le derivazioni. NUOVE FUNZIONI: modulo «Misure stampate» (FC, PR, QRS, QT, QTc, assi P-R-T e criteri di voltaggio IVS segnalati dall\'apparecchio: compilazione in ~10 s, prevalgono sulla foto, confronto foto/stampato evidenziato); CALIBRO MOBILE con due linee trascinabili singolarmente o come coppia rigida (maniglie da 44 px), linee orizzontali per le ampiezze, lettura immediata di ms, mm, /min e mV, MARCIA (march-out) per regolarità RR/PP, P nascoste, P bloccate, Wenckebach e dissociazione AV, pulsanti «Usa come RR/PP/PR/QRS/QT» e serie di battiti con media, min, max e variabilità. Limiti noti: durata del QRS sottostimata con BBDx (101 vs 134 ms) e QRS stretti (−12/−27 ms); ST dalla foto con possibile sovrastima di 0,5–1 mm nelle derivazioni con R alta; R/S delle precordiali con voltaggi molto alti restano valori minimi (IVS riconosciuta solo con le misure stampate o con il calibro). Rinviati alle prossime revisioni: calcolatore Onda T, DD dello STE, disturbi di conduzione intraventricolare, suggerimenti eziologici.</li><li><b>1.3.7 (11/11/2026)</b> – SICUREZZA della lettura delle foto dopo le segnalazioni di Cimox (tracciati 5 e 7: foglio incurvato/sollevato da un foglio sovrapposto → riga I non trovata o righe slittate di una derivazione → asse, ampiezze, ST e diagnosi sbagliati). Nuovo controllo di coerenza: se mancano righe o se le derivazioni periferiche violano le identità di Einthoven/Goldberger (II = I + III, aVR + aVL + aVF = 0…) compare «DERIVAZIONI NON AFFIDABILI» e dalla foto vengono proposti solo FC, RR e QT, mai ampiezze, ST, asse, PR o morfologia delle P. Pausa/arresto proposto solo con RR ≥ 2 s e ≥ 1,5 volte l\'RR mediano (una bradicardia sinusale non è una pausa). Limite noto: la lettura delle righe sui fogli incurvati sarà corretta nella 1.4.0.</li><li><b>1.3.6 (11/11/2026)</b> – [Aggiornato con il 6° tracciato: falso «STEMI-equivalente posteriore» e falso «STE diffuso: favorire OMI» su un ECG con IVS e tachicardia sinusale → dalla foto lo ST non viene più applicato nelle derivazioni con QRS molto diversi da battito a battito; il pattern di pericardite (e «favorire OMI») richiede uno STE diffuso in ≥ 4 derivazioni di ≥ 2 territori, il solo PR alterato è informativo; T negative in III + aVF riconosciute (III conta solo insieme ad aVF/II); con P prima di ogni QRS PP e frequenza atriale proposti uguali a RR e FC.] Correzioni dopo la segnalazione di Cimox (4° tracciato: BBDx + EAS con BAV I, QRS 134 ms, letto come «OMI positivo»). (1) Falso OMI: «OMI inferiore con reciprocità in aVL» ora richiede STE ≥ 0,5 mm in almeno 2 derivazioni inferiori (prima bastava III a 0,5 mm) ed è declassato a «da confermare» con QRS ≥ 120 ms; «STE diffuso: favorire OMI» richiede un vero STE (≥ 2 derivazioni), altrimenti il solo PR alterato è segnalato come informativo. (2) PR dalla foto applicato quando le P sono riconosciute in modo coerente e la qualità è ≥ 70/100 (referto provvisorio): BAV di I grado riconosciuto (PR 268 ms letto, 260 ms misurato a mano). Limite noto: con blocchi di branca il QRS letto dalla foto è sottostimato (102 vs 134 ms) → inserisci QRS e morfologia nella scheda Ritmo.</li><li><b>1.3.5 (10/11/2026)</b> – Correzioni dopo la segnalazione di Cimox (3° tracciato): PP 87 ms / FC atriale 687/min accettati senza controllo → ora un PP < 170 ms (FC atriale > 350/min) viene scartato con l\'avviso «Intervallo PP non plausibile» e «Marca P» avvisa se si marcano inizio e fine della stessa P; RR medio dalla foto ora calcolato sulla riga del ritmo (prima 965 ms con min 934 – max 944, FC sottostimata di ~2/min); con ampiezze lette dalla foto e non ancora verificate l\'ipertrofia ventricolare sinistra da criteri di voltaggio (Sokolow, Cornell, Peguero) è segnalata come «da verificare» con l\'invito a misurare S in V1/V3 e R in V5/V6/aVL (segnalazione: falsa IVS su un tracciato a bassi voltaggi).</li><li><b>1.3.4 (10/11/2026)</b> – Correzioni dopo la segnalazione di Cimox (foto ELI 280 6×2 con referto vuoto: «Ritmo non classificato», misure «—»). (1) Onde P: un solo battito con picco anomalo (coda della T o rumore) annullava il riconoscimento delle P di tutta la riga; ora si tengono le P in posizione coerente (± 40 ms) → ritmo sinusale, PR ~160 ms sulla foto segnalata. (2) Referto: se la lettura automatica è pronta ma non applicata compare l\'avviso «Lettura automatica pronta, ma non ancora applicata» con il pulsante «Applica» direttamente nella scheda Referto (prima il referto restava vuoto senza spiegazione). (3) Criteri: bassi voltaggi nel post-cardiochirurgia con confronto con l\'ECG preoperatorio e DD versamento pericardico/pleurico, pneumotorace, edema.</li><li><b>1.3.3 (10/11/2026)</b> – Correzioni dopo la segnalazione di Cimox (foto ELI 280 6×2 con il foglio parzialmente coperto in alto): le righe venivano assegnate alle derivazioni sbagliate (riga I persa, riga di testo a piè di pagina presa per aVF) → ritmo «irregolarmente irregolare» con P regolari, falsa IVD, falso sottoslivellamento reciproco in II/aVF e falso OMI. Ora vale la disposizione dell\'impulso della maggioranza delle righe e il passo tra le righe è stimato in modo robusto. Derivazioni con pochi battiti riconosciuti rispetto alla FC (tracce precordiali alte e intrecciate) non propongono più ampiezze né ST; R/S molto diverse da battito a battito segnalate come incerte. Nuovo: misura automatica del sottoslivellamento del PR rispetto al tratto TP (proposto nella scheda Pattern se ≥ 0,4 mm in ≥ 3 derivazioni, con PR sopraslivellato in aVR) e ST anche rispetto al TP, per la diagnosi differenziale pericardite/OMI. Criteri 2026.11.5: lo STD in aVL conta contro la pericardite solo se ≥ 0,5 mm (valori minori sono nel rumore di misura e vengono solo segnalati).</li><li><b>1.3.2 (10/11/2026)</b> – Correzioni dopo la segnalazione di Cimox (screenshot PMcardio letto CAPOVOLTO: derivazioni scambiate, onde invertite, asse −105° invece di +47°, ritmo non riconosciuto, falso OMI posteriore). (1) Orientamento: uno screenshot ruotato di 180° o 270° con la taratura a fine riga non veniva riconosciuto (mancava il controllo dell\'impulso rovesciato a sinistra); ora l\'impulso deve collegarsi con i lati alla propria linea di base e il capovolgimento rilegge l\'intera immagine ruotata: lo stesso screenshot dà lo stesso risultato in tutte e 4 le orientazioni (asse +47°). Nuovo pulsante «🔃 Tracciato capovolto? Rileggi ruotato di 180°» nella scheda della lettura automatica; il pulsante ⟳ ruota solo la visualizzazione (ora è indicato). (2) Ritmo: onde P piccole degli screenshot riconosciute (linea di base presa anche dal tratto TP, PR stimato dal picco della P se l\'inizio non è definibile) → ritmo sinusale, PR 133 ms. (3) Punto J: non più posto sul nadir della S (falso sottoslivellamento di −1,9 mm in V4 che attivava lo «STDmax V1–V4»). (4) Criteri 2026.11.4: per lo STDmax V1–V4 e lo STD diffuso conta solo il sottoslivellamento orizzontale/discendente (UDMI): se a J+60 ms il tratto ST è risalito sopra −0,5 mm (STD ascendente del punto J) non viene più considerato ischemico (nuovo reperto informativo; de Winter resta a parte). Test: screenshot reale nelle 4 orientazioni, 16 screenshot sintetici + 32 ruotati (90/180/270°) entro gli obiettivi, foto ELI 280 e PDF invariati o migliorati.</li><li><b>1.3.1 (10/11/2026)</b> – Lettura degli SCREENSHOT e delle immagini digitali di ECG (visualizzatori come PMcardio, cartelle cliniche, PDF esportati come immagine): griglia blu, grigia o verde oltre a quella rosa (colore riconosciuto automaticamente), traccia sottile antialiasata, immagini piccole (3–4 px/mm) ingrandite prima della lettura, impulso di taratura alla FINE della riga (prima veniva scambiato per una foto capovolta di 180°), righe senza impulso riconosciuto e bordi del foglio non più confusi con una derivazione, passo della griglia affinato su tutti i multipli di 1 mm (JPEG compressi). Indice di qualità: risoluzione originale dello screenshot. Test: 16 screenshot sintetici (4 colori di griglia, 3×4+1 e 6×2, 3,4–4,5 px/mm, PNG e JPEG, taratura a destra o a sinistra) tutti entro gli obiettivi (FC ±1/min, ST 0,07–0,14 mm, R ≤ 0,56 mm, QT −8/−16 ms); 1 screenshot reale PMcardio letto (12/12 derivazioni, qualità 80/100); foto ELI 280 invariate.</li><li><b>1.3.0 (09/11/2026)</b> – NUOVE FUNZIONI: (1) strumenti di misura guidata nella barra della scheda ECG (PR, QRS, Onda R/S/Q/P/T con ampiezza in mm e mV e durata, ST con linea di base → punto J → J+60 e soglia STEMI della derivazione mostrata subito, QT con QTc, PP, RR, RP con orientamento TRNAV/TRAV), con istruzioni dei tocchi, risultato immediato e «Applica»; la barra scorre orizzontalmente al suo interno; (2) tabella Derivazioni con P, Q, R, S, J, J+60 e T in mm, mV o mm sulla carta (conversione per guadagno 5/10/20 mm/mV) e durate in ms, validazione immediata (range plausibili, Q patologiche, legge di Einthoven); i valori corretti a mano (✎) prevalgono sulla lettura automatica e sono registrati nel registro di precisione (con l\'errore sistematico letto − corretto); (3) nuova scheda «Calcoli»: asse (minimi quadrati con guadagno √3/2 delle aumentate, metodo I/aVF, derivazione isodifasica, sistema esassiale disegnato, QRS netti e asse sovrascrivibili; il motore usa ora l\'asse ai minimi quadrati), ST a 12 derivazioni (J e J+60, soglie per sesso/età, contiguità, reciprocità, STE/S di Armstrong, ST/T, STDmax V1–V4, V4R e V7–V9), QTc (Bazett, Fridericia, Framingham, Hodges, QT modificato di Bogossian, soglie per sesso, ≥ 500 ms, QT corto, Δ ≥ 60 ms, media su più battiti in FA); (4) pagina «Criteri» testuale e offline con tabelle sinottiche e fonti. FOTO: corretta la sovrastima delle R (la traccia di una riga veniva "dirottata" sulla R alta o sulla S profonda della riga vicina nel formato 6×2, es. R di V3 8 mm letta 15–23 mm); le R alte non sono più tagliate a metà distanza tra le righe (R 24 mm letta 14 mm); dove le tracce si toccano il valore è un minimo («≥») e lo ST «n.m.» invece di un valore falso (evitato uno STE fittizio di 4–9 mm in V4); punti base/apice R e S mostrati e trascinabili; QRS/punto J robusti con T precoce e FC alte (QRS letto 160–240 ms → errore ≤ 6 ms) e con linee spesse a 8 px/mm; foto mosse riconosciute e rifiutate. CRITERI: ESC 2026 scompenso (HFrEF < 50%, HFpEF ≥ 50%, HFmrEF abolito); consenso APHRS/JHRS 2026 sulle sindromi dell\'onda J (Shanghai score modificato per Brugada e ripolarizzazione precoce); ST60 di V3 dalla tabella usato dalla formula a 4 variabili. Test: 53 casi del motore + 25 dei calcolatori, 33 foto sintetiche, PDF sintetici, interfaccia a 390 px.</li><li><b>1.2.3 (02/11/2026)</b> – Lettura FOTO: corretto il troncamento dell\'apice delle onde R/S alte (un residuo della griglia vicino alla linea di base "rubava" la traccia sui tratti ripidi: es. R di V6 13 mm letta 9,8 mm; errore medio R da 0,46 a 0,10 mm sulle foto di prova); durata del QRS non più sovrastimata dalla media mobile (+8–10 ms: QRS 90 ms letto 108–114 ms, ora 100–106 ms come nei PDF; evita falsi "ritardi di conduzione aspecifici"); righe del tracciato riconosciute anche a bassa risoluzione (~6 px/mm) con il bordo del foglio su fondo scuro e righe piatte senza impulso scartate nel profilo Automatico; con righe mancanti la qualità non può risultare "buona"; QT: la tangente della T si ferma alla fine della branca discendente e, con FC > 120/min, avviso di possibile sovrapposizione P/T (QT sovrastimato fino a ~30 ms). PDF senza etichette delle derivazioni: con il profilo ELI 280/6×2 ogni riga continua viene divisa in periferica + precordiale (prima veniva interpretata come 3×4). Criteri: recepita la V Definizione Universale di IMA (ESC/ACC/AHA/WHF, Eur Heart J 28/08/2026: IM primario/secondario/correlato a procedura) nei riferimenti e nelle note STEMI/post-cardiochirurgia, soglie ECG di STE invariate in attesa della verifica del capitolo ECG sul testo integrale; iperkaliemia/FV con riferimento ERC 2025. Test: 47 casi del motore dei criteri, 19 foto sintetiche ELI 280/3×4 (18/19 entro gli obiettivi; 1.2.2: 9/19), PDF sintetici.</li><li><b>1.2.2 (01/11/2026)</b> – Sicurezza: i valori letti automaticamente da una FOTO rendono il referto «PROVVISORIO» (scheda Referto, indicatore OMI e PDF) finché l\'operatore non conferma di averli verificati e corretti. Motivo: su 2 foto reali segnalate la lettura ha sbagliato onde P, durata del QRS, asse e ampiezze delle precordiali (voltaggi alti, foto non frontali).</li><li><b>1.2.1 (01/11/2026)</b> – Correzioni dopo segnalazione (ECG con IVS): riconoscimento automatico dello "strain" (ST discendente + T negativa asimmetrica in I, aVL, V4–V6 a R dominante); con IVS lo STE in V1–V3 è valutato con il rapporto STE/S (≥ 25%, Armstrong 2012) e lo STD in V3–V4 a R dominante in continuità con lo strain non attiva più lo STDmax V1–V4 (Meyers 2021: solo STD non spiegato da cause secondarie), con confronto relativo al QRS a parità di STD; QT corto valutato con Bazett e non con il QT modificato per QRS largo; avviso se la frequenza atriale (PP) è incoerente con la FC in conduzione 1:1; avviso per durata P > 160 ms; il caricamento di un nuovo tracciato azzera le misure del precedente (guadagno riportato a 10 mm/mV); dalla foto PR e durata P non vengono più applicati automaticamente.</li><li><b>1.2.0 (01/11/2026)</b> – Lettura automatica delle FOTO: riconoscimento del foglio, orientamento (0/90/180/270°) e raddrizzamento, calibrazione da griglia e impulso di 10 mm, separazione traccia/griglia, inseguimento della traccia, profili apparecchio (ELI 280 6×2, 6×2, 3×4+1, 3×4+3, 3×4, 12×1), indice di qualità con rifiuto delle foto mosse, misure R/S/ST/ST60/T, FC, QRS, QT, asse ai minimi quadrati. Registro di precisione (valori letti vs confermati), segnalazione delle letture errate, revisioni settimanali. Con QRS ≥ 120 ms senza morfologia indicata: avviso che lo ST può essere secondario; "Ritmo a QRS largo" con P non definite declassato ad alto con richiesta di definire le P. Validazione: 4 foto reali ELI 280 (FC ±3/min, QT ±30 ms) e foto simulate (ST errore medio 0,12–0,23 mm).</li><li><b>1.1.0 (31/10/2026)</b> – Lettura automatica degli ECG in PDF (pdf.js integrato, offline): calibrazione da griglia o impulso di taratura, riconoscimento delle derivazioni, R/S/ST/ST60/T per derivazione, ritmo, PR/QRS/QT, lettura delle misure stampate dall\'elettrocardiografo; nuovo reperto "ritmo irregolare senza P definite".</li><li><b>1.0.0 (31/10/2026)</b> – Prima versione: calibro digitale su foto/PDF, motore a regole (ritmo, OMI/STEMI-equivalenti, conduzione SA/AV/IV, asse, camere, pericardite ESC 2025, ripolarizzazione precoce, QT, canalopatie, elettroliti), referto PDF, archivio, revisione programmata.</li></ul></div>';
    h += '<div class="card"><h3>Tema</h3><div class="actions"><button class="btn sm" data-theme-set="">Automatico</button><button class="btn sm" data-theme-set="light">Chiaro</button><button class="btn sm" data-theme-set="dark">Scuro</button></div></div>';
    $('#infoView').innerHTML = h;
    $('#precExport').onclick = exportPrecision;
    renderPrecision();
    $('#notifBtn').onclick = async () => {
      if (!('Notification' in window)) return toast('Notifiche non supportate');
      const p = await Notification.requestPermission(); toast('Notifiche: ' + p); renderInfo(); checkReview(true);
    };
    $('#updCheck').onclick = () => checkUpdate();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-theme-set]'); if (!b) return;
    const t = b.dataset.themeSet;
    if (t) document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
    try { localStorage.setItem('ecgcheck.theme', t); } catch (er) { }
  });

  /* ---------------- revisione programmata e notifiche ---------------- */
  function checkReview(force) {
    const M = C.META; const due = today() >= M.nextReview;
    const b = $('#reviewBanner');
    if (due) {
      b.innerHTML = '⚠️ <b>Revisione dei criteri scaduta</b> (prevista il ' + itDate(M.nextReview) + '). Verifica la presenza di una nuova versione dell\'app.<br><button class="btn sm" id="bannerUpd">Verifica aggiornamenti</button>';
      b.classList.remove('hidden');
      $('#bannerUpd').onclick = () => checkUpdate();
      let last = null; try { last = localStorage.getItem(LS_NOTIF); } catch (e) { }
      if (('Notification' in window) && Notification.permission === 'granted' && (force || last !== today()) && navigator.serviceWorker) {
        navigator.serviceWorker.ready.then(r => r.showNotification('ECGcheck – revisione criteri', { body: 'La revisione programmata dei criteri ECG è scaduta: verifica gli aggiornamenti.', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'ecgcheck-review' })).catch(() => { });
        try { localStorage.setItem(LS_NOTIF, today()); } catch (e) { }
      }
    } else b.classList.add('hidden');
  }

  /* ---------------- service worker ---------------- */
  /* 1.8.1 – «Verifica aggiornamenti» (Info e avviso di revisione scaduta): prima controllava soltanto; ora, se sul server c'è una
     versione nuova, la scarica, la attiva e ricarica l'app (la nuova versione restava in attesa finché non si chiudevano tutte
     le finestre dell'app) */
  let updReq = false;
  async function checkUpdate() {
    if (!('serviceWorker' in navigator)) return toast('Aggiornamento automatico non disponibile in questo browser: ricarica la pagina.');
    const r = await navigator.serviceWorker.getRegistration();
    if (!r) { location.reload(); return; }
    toast('Controllo degli aggiornamenti…');
    try { await r.update(); } catch (e) { toast('Server non raggiungibile: controlla la connessione e riprova.', 4000); return; }
    const w = r.waiting || r.installing;
    if (!w) { toast('Hai già l\'ultima versione (v' + C.META.version + ').', 3500); return; }
    toast('Nuova versione trovata: installazione in corso…', 6000);
    const act = () => { if (r.waiting) { updReq = true; r.waiting.postMessage('skipWaiting'); } };
    if (r.waiting) act(); else w.addEventListener('statechange', () => { if (w.state === 'installed') act(); else if (w.state === 'redundant') toast('Aggiornamento non riuscito: riprova.'); });
  }
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js').then(reg => {
      const showUpd = () => { $('#updateToast').classList.remove('hidden'); };
      if (reg.waiting) showUpd();
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpd(); });
      });
      $('#updateBtn').onclick = () => { if (reg.waiting) { updReq = true; reg.waiting.postMessage('skipWaiting'); } };
      setInterval(() => reg.update().catch(() => { }), 6 * 3600 * 1000);
      // 1.8.1: controllo anche quando l'app torna in primo piano (sul telefono l'app installata resta aperta in memoria per giorni)
      let lastChk = Date.now();
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastChk > 15 * 60 * 1000) { lastChk = Date.now(); reg.update().catch(() => { }); } });
    }).catch(() => { });
    let reloaded = false;
    const hadController = !!navigator.serviceWorker.controller; // al primo avvio non ricaricare
    navigator.serviceWorker.addEventListener('controllerchange', () => { if ((hadController || updReq) && !reloaded) { reloaded = true; location.reload(); } });
  }

  /* =====================================================================
     AVVIO
     ===================================================================== */
  async function init() {
    try { const t = localStorage.getItem('ecgcheck.theme'); if (t) document.documentElement.setAttribute('data-theme', t); } catch (e) { }
    $('#verLbl').textContent = 'v' + C.META.version + ' · criteri ' + C.META.criteriaVersion;
    try {
      const saved = JSON.parse(localStorage.getItem(LS_CASE) || 'null');
      if (saved && saved.data) { state.data = Object.assign(blank(), saved.data); state.rMarks = saved.rMarks || []; state.pMarks = saved.pMarks || []; state.enh = !!saved.enh; state.overlay = saved.overlay || []; state.auto = saved.auto || null; }
    } catch (e) { }
    $('#enhBtn').classList.toggle('active', state.enh);
    renderAllForms(); renderCatalog(); renderInfo(); updateCalStatus(); renderAuto(); renderStamp();
    await DB.open();
    try { const url = await DB.get('kv', 'currentImage'); if (url) { state.img = await imgFromUrl(url); state.imgUrl = url; } } catch (e) { }
    needsFit = true; resize(); renderPanel(); analyze(); checkReview(false); registerSW();
  }
  init();
})();
