/* =====================================================================
   ECGcheck 1.5.0 — APPLICAZIONE AUTOMATICA della lettura (foto / PDF)
   Funzioni pure (testabili in Node), usate dall'interfaccia:
   - confidence(A): affidabilità complessiva, del ritmo e dell'asse
   - apply(A, data, set, opts): scrive i valori letti nel caso (rispettando le
     correzioni manuali) e restituisce i valori a bassa affidabilità da evidenziare
   Principio di sicurezza: meglio NON proporre un valore che proporne uno sbagliato;
   con lettura insufficiente non si produce alcuna diagnosi automatica.
   ===================================================================== */
(function (root) {
  'use strict';
  const LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
  const r1 = x => x == null || !isFinite(x) ? null : Math.round(x * 10) / 10;
  // 1.5.6: 1–2 RR anomali su un ritmo per il resto regolare (≥ 70% degli RR entro ± 12% della mediana) = più probabile
  // un QRS perso/in più nella lettura (o un'extrasistole) che un ritmo irregolare: non rende il ritmo «non classificato»
  function rrOutliers(R) { if (!R || !R.rr || R.rr.length < 5) return null; const v = R.rr.slice().sort((a, b) => a - b), md = v[v.length >> 1]; const inl = R.rr.filter(x => Math.abs(x - md) <= md * 0.12).length; return inl / R.rr.length >= 0.7 ? R.rr.filter(x => Math.abs(x - md) > md * 0.12) : null; }
  /* 1.5.7 – FIBRILLAZIONE ATRIALE DAGLI RR (segnalazione di Cimox 28/11: FA a risposta rapida evidente letta come
     «ritmo non classificato»). Senza P coerenti, RR «irregolarmente irregolari»: ≥ 7 RR, nRMSSD (RMSSD / RR medio)
     ≥ 0,08, ≥ 50% delle differenze successive > 50 ms (pNN50), meno del 70% degli RR entro ± 12% della mediana e
     irregolarità NON spiegata da un battito perso (RR ≈ 2×) o in più (coppia di RR corti che sommati danno ≈ 1×).
     Riferimenti per gli indici di irregolarità RR nella rilevazione automatica della FA: Dash S et al. Ann Biomed
     Eng 2009 (RMSSD normalizzato, turning point ratio, entropia); ESC 2024 FA (diagnosi su ECG a 12 derivazioni:
     RR irregolarmente irregolari e assenza di onde P distinte). */
  function afLike(R) {
    if (!R || !R.rr || R.rr.length < 7 || R.pPresenti) return null;
    const rr = R.rr, n = rr.length, mean = rr.reduce((a, b) => a + b, 0) / n;
    const v = rr.slice().sort((a, b) => a - b), md = v[n >> 1];
    const d = []; for (let i = 1; i < n; i++) d.push(rr[i] - rr[i - 1]);
    const rmssd = Math.sqrt(d.reduce((a, x) => a + x * x, 0) / d.length), nrmssd = rmssd / mean;
    const pnn50 = d.filter(x => Math.abs(x) > 50).length / d.length;
    const inl = rr.filter(x => Math.abs(x - md) <= md * 0.12).length / n;
    // battito perso (≈ 2× mediana) o QRS in più (due RR corti consecutivi che sommati ≈ mediana)
    let spieg = 0; for (let i = 0; i < n; i++) { const x = rr[i]; if (Math.abs(x - md) <= md * 0.12 || Math.abs(x - 2 * md) <= md * 0.15) spieg++; else if (i + 1 < n && (Math.abs(x + rr[i + 1] - md) <= md * 0.15 || (x < md && Math.abs(x + rr[i + 1] - 2 * md) <= md * 0.12))) { spieg += 2; i++; } } // + extrasistole con pausa compensatoria (corto + lungo ≈ 2×)
    const spiegati = spieg / n >= 0.85;
    // bigeminismo (corto-lungo alternati regolari) = extrasistoli, non FA
    let alt = 0; for (let i = 1; i < d.length; i++) if (d[i] * d[i - 1] < 0 && Math.abs(Math.abs(d[i]) - Math.abs(d[i - 1])) < 0.3 * Math.max(Math.abs(d[i]), Math.abs(d[i - 1]))) alt++;
    const bigem = d.length >= 4 && alt / (d.length - 1) >= 0.8;
    // 1.8.0 (caso 17: FA con 14 RR letti, 11 entro ± 12% della mediana ma 3 cicli lunghi 1,2–1,5 × non spiegabili con battiti persi o
    // pause compensatorie): con ≥ 10 RR bastano ≥ 3 cicli «inspiegati» e variabilità alta
    let insp = 0; for (let i = 0; i < n; i++) { const x = rr[i], nx = i + 1 < n ? rr[i + 1] : null, pv = i ? rr[i - 1] : null; if (Math.abs(x - md) > md * 0.18 && Math.abs(x - 2 * md) > md * 0.15 && !(nx !== null && Math.abs(x + nx - 2 * md) <= md * 0.12) && !(pv !== null && Math.abs(x + pv - 2 * md) <= md * 0.12) && !(nx !== null && Math.abs(x + nx - md) <= md * 0.15) && !(pv !== null && Math.abs(x + pv - md) <= md * 0.15)) insp++; }
    const ok = nrmssd >= 0.08 && pnn50 >= 0.5 && (inl < 0.7 || (n >= 10 && insp >= 3 && nrmssd >= 0.15)) && !spiegati && !bigem;
    return ok ? { nrmssd: Math.round(nrmssd * 100) / 100, pnn50: Math.round(pnn50 * 100), min: v[0], max: v[n - 1], n } : null;
  }
  function isIrregular(R) {
    if (!(R && R.rr && R.rr.length >= 3 && R.rrVar > Math.max(120, 0.15 * R.rrMean))) return false;
    const o = R.pPresenti ? rrOutliers(R) : null; if (o && o.length <= 2) return false; // solo con P coerenti (mai in FA: nessuna P)
    // 1.6.2 (caso 19 alla risoluzione originale: 1 RR anomalo su 4 senza P lette → «FA o flutter» su un ECG normale): senza
    // P, UN solo RR anomalo con tutti gli altri entro ± 12% della mediana = battito perso/in più nella lettura, non FA
    // (scarto del ciclo isolato ≤ 35%: tipico di un QRS perso/in più nella lettura della foto, casi 19 e 21; scarti maggiori,
    // es. passaggio 2:1 → 4:1 nel flutter, restano irregolari. Limite noto: nel caso 10 – flutter/TA a conduzione variabile – un
    // solo ciclo diverso letto dalla foto viene considerato regolare)
    if (!R.pPresenti && R.rr.length >= 4) { const v = R.rr.slice().sort((a, b) => a - b), md = v[v.length >> 1]; const out = R.rr.filter(x => Math.abs(x - md) > md * 0.12); if (out.length === 1 && (out[0] < md || Math.abs(out[0] - md) <= md * 0.35)) return false; } // un ciclo CORTO isolato = QRS in più o prematuro (caso 21 a 1800 px)
    return true;
  }

  // affidabilità: 'alta' | 'media' | 'bassa' | 'insufficiente'
  function confidence(A) {
    if (!A || !A.ok) return { livello: 'insufficiente', motivo: 'lettura automatica non riuscita', ritmo: 'insufficiente', asse: 'insufficiente' };
    const photo = A.source === 'foto';
    const q = A.quality ? A.quality.score : (photo ? 0 : 100);
    const L = A.leads || {}; const nL = Object.keys(L).length;
    const motivi = [];
    let liv = photo ? 'media' : 'alta';
    if (A.leadsUnreliable) { liv = 'insufficiente'; motivi.push('derivazioni non assegnabili con sicurezza (' + A.leadsUnreliable + ')'); }
    if (photo && q < 50) { liv = 'insufficiente'; motivi.push('qualità della foto ' + q + '/100'); }
    if (nL < 6) { liv = 'insufficiente'; motivi.push('solo ' + nL + '/12 derivazioni lette'); }
    const incerte = LEADS.filter(k => L[k] && (L[k].rVar || L[k].sVar || L[k].stLim || L[k].rLim || L[k].sLim));
    const vuote = LEADS.filter(k => !L[k] || (L[k].R == null && L[k].S == null));
    if (liv !== 'insufficiente') {
      if (photo && q < 70) { liv = 'bassa'; motivi.push('qualità della foto ' + q + '/100'); }
      const nInc = new Set(incerte.concat(vuote)).size;
      if (nInc >= 4) { liv = 'bassa'; motivi.push(nInc + '/12 derivazioni incerte o non misurate'); }
    }
    const R = A.rhythm;
    const nVarC = LEADS.filter(k => L[k] && (L[k].rVar || L[k].sVar)).length; // 1.5.8: lettura caotica → ritmo a bassa affidabilità
    let ritmo = !R ? 'insufficiente' : (R.pPresenti && !isIrregular(R) ? (liv === 'alta' ? 'alta' : 'media') : afLike(R) && nVarC < 10 ? 'media' : 'bassa');
    if (liv === 'insufficiente' && ritmo !== 'insufficiente') ritmo = 'bassa';
    const limb = ['I', 'II', 'III', 'aVF', 'aVL'];
    const limbOk = limb.filter(k => L[k] && L[k].R != null && !L[k].rVar && !L[k].sVar && !L[k].rLim && !L[k].sLim).length;
    let asse = liv === 'insufficiente' ? 'insufficiente' : limbOk >= 3 ? (liv === 'alta' ? 'alta' : 'media') : 'bassa';
    if (A.machine && A.machine.assi && A.machine.assi.qrs != null) asse = 'alta';
    return { livello: liv, motivo: motivi.join('; '), ritmo, asse, incerte, vuote };
  }

  /* 1.5.3 – MORFOLOGIA DEL QRS dalla lettura automatica (richiesta di Cimox 27/11: «BBS evidente, l'app deve
     confermarlo subito»). Criteri AHA/ACCF/HRS 2009 tradotti in misure: BBS = QRS ≥ 120 ms + QS/rS in V1 (o V2)
     + R larga/a lento picco senza q in ≥ 3 tra I, aVL, V5, V6; BBDx = QRS ≥ 120 ms + R′ in V1/V2 + S larga
     (≥ 40 ms) in I o V6. Prudenza: proposto solo se la morfologia è coerente in più derivazioni; mai con lettura
     insufficiente; sempre evidenziato «da verificare». Ritorna null se nessuna morfologia è riconosciuta. */
  function morphology(A, qrs) {
    if (!A || !A.ok || A.leadsUnreliable || qrs == null || qrs < 110) return null;
    const L = A.leads || {};
    const ok = k => L[k] && !L[k].unrel;
    const neg = k => ok(k) && L[k].S != null && L[k].S >= 3 && (L[k].R == null || L[k].R <= Math.max(2, 0.25 * L[k].S)) && !(L[k].Rp >= 1);
    // 1.8.0: con onda J (notch terminale) in ≥ 2 derivazioni inferolaterali il QRS sembra largo per la J: la R «da BBS» deve
    // avere il picco tardivo (≥ 50 ms), non solo la base larga (ripolarizzazione precoce sintetica letta come BBS)
    const erJ = ['I', 'II', 'III', 'aVF', 'aVL', 'V4', 'V5', 'V6'].filter(k => ok(k) && L[k].jw >= 1).length >= 2;
    const latR = k => ok(k) && L[k].R != null && L[k].R >= 3 && (L[k].S == null || L[k].S <= 0.3 * L[k].R) && !(L[k].Q >= 0.5) &&
      ((L[k].rpt != null && L[k].rpt >= 50) || (!erJ && L[k].rW != null && L[k].rW >= 40));
    const rsr = k => ok(k) && L[k].Rp != null && L[k].Rp >= 1 && L[k].S != null && L[k].S >= 0.5;
    const sWide = k => ok(k) && L[k].sW != null && L[k].sW >= 40 && L[k].S >= 1;
    const lat = ['I', 'aVL', 'V5', 'V6'].filter(latR);
    const v1neg = ['V1', 'V2'].filter(neg);
    const out = { prove: [] };
    // 1.5.4 (caso 15: V1–V2 illeggibili per le S profonde sovrapposte alla riga sottostante): con R laterali larghe,
    // a picco tardivo (≥ 55 ms) e senza S in ≥ 3 tra I, aVL, V5, V6, QRS ≥ 130 ms e nessun segno di BBDx
    // (R′ o R larga in V1–V2, S larga in I/V6) il quadro è comunque quello del BBS
    const v1rLarga = ['V1', 'V2'].some(k => ok(k) && L[k].R != null && L[k].R >= 3 && L[k].rW != null && L[k].rW >= 40 && (L[k].S == null || L[k].R >= L[k].S));
    const latForte = lat.filter(k => L[k].rpt != null && L[k].rpt >= 55 && (L[k].S == null || L[k].S <= 0.15 * L[k].R));
    const noBBD = !['V1', 'V2'].some(rsr) && !['I', 'V6'].some(sWide) && !v1rLarga;
    /* 1.7.2 – CRITERI AHA/ACCF/HRS 2009 (Surawicz, Circulation 2009;119:e235) – segnalazione di Cimox sul caso 24
       (QRS 136, QS/rS V1–V3, nessuna q laterale, letto «ritardo aspecifico» come dall'elettrocardiografo): BBS COMPLETO
       con QRS ≥ 120 ms (non 140: la soglia di 140 ms uomo / 130 donna è dei criteri «stretti» di Strauss, valutati a
       parte in criteria.js), BBS INCOMPLETO con QRS 110–119 ms. Dettagli:
       • R laterale «da BBS» (latAHA): monofasica (S ≤ 30% della R), senza q, picco della R ≥ 55 ms (> 60 ms AHA, con
         il margine di misura della foto); nelle periferiche I e aVL basta R ≥ 2 mm (basso voltaggio periferico: caso 24,
         R di I 2,5 mm);
       • assenza di q in I, V5, V6: esclude il BBS una q ≥ 1 mm o una q ≥ 0,5 mm in ≥ 2 di queste derivazioni (una q
         isolata < 1 mm dalla foto non è affidabile: caso 23, q di 0,7 mm in V6 non confermata);
       • RS in V5–V6 senza q: ammesso dall'AHA come transizione spostata a sinistra (caso 24: R/S < 1 in V5, picco della R
         31–41 ms in V5–V6, mentre I e aVL hanno R monofasiche a picco tardivo 59–72 ms) → segnalato a parte. */
    const limb = k => k === 'I' || k === 'aVL';
    const tR = A.source === 'foto' && A.pxOrig && A.pxOrig < 7 ? 50 : 55; // 1.8.0: sotto 7 px/mm un pixel vale ≥ 6 ms: tolleranza di un pixel sul picco della R (caso 24 a 1800 px)
    const latAHA = k => ok(k) && L[k].R != null && L[k].R >= (limb(k) ? 2 : 3) && (L[k].S == null || L[k].S <= 0.3 * L[k].R) && !(L[k].Q >= 0.5) && L[k].rpt != null && L[k].rpt >= tR;
    const qLat = ['I', 'V5', 'V6'].filter(k => ok(k) && L[k].Q != null && L[k].Q >= 0.5);
    const qOk = !qLat.some(k => L[k].Q >= 1) && qLat.length < 2;
    const rsLat = ['V5', 'V6'].filter(k => ok(k) && L[k].R != null && L[k].R >= 1 && L[k].S != null && L[k].S >= 1 && L[k].S > 0.3 * L[k].R && !(L[k].Q >= 0.5));
    if (qrs < 120) {
      // BBS INCOMPLETO (AHA 2009): QRS 110–119 ms, picco della R > 60 ms in V4, V5, V6, nessuna q in I, V5, V6
      // (qui: in ≥ 2 tra V4–V6, R ≥ 3 mm prevalente) con QS/rS in V1–V2 e nessun segno di BBDx. Dalla foto il QRS tende
      // a superare di 5–10 ms quello stampato: criteria.js lo propone solo con il QRS stampato/manuale o da PDF.
      const v46 = ['V4', 'V5', 'V6'].filter(k => ok(k) && L[k].R != null && L[k].R >= 3 && !(L[k].Q >= 0.5) && L[k].rpt != null && L[k].rpt >= 60 && (L[k].S == null || L[k].S <= 0.5 * L[k].R));
      if (v1neg.length && noBBD && !qLat.length && v46.length >= 2)
        return { ilbbb: true, prove: ['QS/rS in ' + v1neg.join(', '), 'picco della R ≥ 60 ms senza q in ' + v46.join(', '), 'QRS 110–119 ms'] };
      return null;
    }
    if (v1neg.length && lat.length >= 3) {
      out.lbbb = true; out.lat = lat; out.prove.push('QS/rS in ' + v1neg.join(', '), 'R larghe senza q in ' + lat.join(', '));
    } else if (!v1neg.length && latForte.length >= 3 && qrs >= 130 && noBBD) {
      out.lbbb = true; out.lat = latForte; out.prove.push('R larghe a picco tardivo senza q né S in ' + latForte.join(', '), 'V1–V2 non leggibili: verifica QS/rS');
    } else if (v1neg.length && qOk && !['V1', 'V2'].some(rsr) && !sWide('I') && !v1rLarga) { // 1.8.0: con QS/rS in V1 una S larga nella sola V6 è la transizione spostata, non un BBDx (caso 24 a 1800 px)
      // 1.7.2: BBS completo secondo AHA 2009 con R laterali «da BBS» in ≥ 2 tra I, aVL, V5, V6 (sostituisce la regola
      // della 1.7.1 con QRS ≥ 140 ms, caso 23: ora basta QRS ≥ 120 ms)
      const latA = ['I', 'aVL', 'V5', 'V6'].filter(latAHA);
      if (latA.length >= 2) { out.lbbb = true; out.lat = latA; out.prove.push('QS/rS in ' + v1neg.join(', '), 'R larghe a picco tardivo (≥ 55 ms) senza q in ' + latA.join(', ')); }
    }
    if (out.lbbb && rsLat.length) { out.transizione = rsLat; out.prove.push('RS senza q in ' + rsLat.join(', ') + ' (transizione spostata a sinistra, ammessa dai criteri AHA)'); }
    const v1r = ['V1', 'V2'].filter(rsr), sw = ['I', 'V6'].filter(sWide);
    if (!out.lbbb && v1r.length && sw.length) { out.rbbb = true; out.prove.push('rsR′ in ' + v1r.join(', '), 'S larga in ' + sw.join(', ')); }
    // 1.6.2 (caso 20: BBDx + EAS con voltaggi alti, R′ di V1 non separabile dalla foto): con QRS ≥ 120 ms, V1 a R
    // DOMINANTE (R ≥ 3 mm e ≥ S: qR, R larga o rsR′ fusa – mai nel BBS, che ha QS/rS in V1) e S larga (≥ 40 ms) in ≥ 2
    // tra I, aVL, V5, V6 il quadro è quello del BBDx (AHA/ACCF/HRS 2009: rsR′/qR/R larga in V1 + S larga in I e V6)
    if (!out.lbbb && !out.rbbb) {
      const v1dom = ['V1'].filter(k => ok(k) && L[k].R != null && L[k].R >= 3 && L[k].R >= (L[k].S || 0) && !(L[k].rVar && L[k].sVar));
      const swL = ['I', 'aVL', 'V5', 'V6'].filter(sWide);
      if (v1dom.length && swL.length >= 2 && !v1neg.length) { out.rbbb = true; out.prove.push('R dominante in V1 (qR / R larga / rsR′ fusa)', 'S larga in ' + swL.join(', ')); }
    }
    return out.lbbb || out.rbbb ? out : null;
  }
  /* 1.6.2 – EMIBLOCCO ANTERIORE SINISTRO dalla lettura automatica (caso 20): AHA/ACCF/HRS 2009 – asse tra −45° e −90°,
     qR in aVL (la piccola q spesso non è misurabile dalla foto: basta la R dominante in aVL), rS in II, III, aVF.
     Ritorna true/false; l'asse viene valutato in criteria.js (−45°…−90°). */
  function lafbMorph(A) {
    if (!A || !A.ok || A.leadsUnreliable) return false;
    const L = A.leads || {};
    const ok = k => L[k] && !L[k].unrel && L[k].R != null;
    const aVL = ok('aVL') && L.aVL.R >= 2 && L.aVL.R > (L.aVL.S || 0);
    const rS = ['II', 'III', 'aVF'].filter(k => ok(k) && (L[k].S || 0) > L[k].R && (L[k].S || 0) >= 2);
    return aVL && rS.length >= 2;
  }

  /* apply: A = lettura (summarizeAuto), data = caso, set(path, value) = scrittura (rispetta i valori manuali)
     ritorna { lowConf: {path: motivo}, stEsclusi: [], conf } */
  function apply(A, data, set, opts) {
    opts = opts || {};
    const conf = confidence(A);
    const lowConf = {}; const stEsclusi = [];
    delete data.asseNonProposto; delete data.autoAF;
    data.autoConf = { livello: conf.livello, motivo: conf.motivo, ritmo: conf.ritmo, asse: conf.asse, q: A && A.quality ? A.quality.score : null, unrel: !!(A && A.leadsUnreliable), foto: !!(A && A.source === 'foto') };
    if (!A || !A.ok) return { lowConf, stEsclusi, conf };
    const photo = A.source === 'foto';
    const unrel = conf.livello === 'insufficiente';
    // con lettura insufficiente NESSUN valore di derivazione (niente diagnosi da valori probabilmente sbagliati)
    if (!unrel) LEADS.forEach(k => {
      const l = A.leads[k]; if (!l) return;
      const P = 'leads.' + k + '.';
      // 1.5.0 (sicurezza): dalla FOTO R/S molto variabili tra i battiti NON vengono proposte (falsa IVS, falso
      // asse); restano da misurare con il calibro. R/S «≥» (tracce sovrapposte) sono minimi: proposti ed evidenziati
      if (l.R != null && !(photo && l.rVar)) { set(P + 'r', String(r1(Math.abs(l.R)))); if (l.rLim) lowConf[P + 'r'] = 'traccia sovrapposta: valore minimo'; }
      if (l.S != null && !(photo && l.sVar)) { set(P + 's', String(r1(Math.abs(l.S)))); if (l.sLim) lowConf[P + 's'] = 'traccia sovrapposta: valore minimo'; }
      if (photo && (l.rVar || l.sVar)) lowConf[P + 'r'] = lowConf[P + 'r'] || 'R/S variabili tra i battiti: non proposte, misurale';
      // 1.7.0 (richiesta A): R/S che toccano la riga vicina → ampiezza STIMATA prolungando le due branche (solo per il
      // rapporto ST/S di Smith-Sgarbossa, dichiarata come stima)
      if (photo && l.sLim && l.sEst != null && !l.sVar) { set(P + 'sEst', String(r1(l.sEst))); lowConf[P + 'sEst'] = 'S ricostruita prolungando le branche (traccia fusa con la riga vicina): stima, usata solo per il rapporto ST/S'; }
      if (photo && l.rLim && l.rEst != null && !l.rVar) { set(P + 'rEst', String(r1(l.rEst))); lowConf[P + 'rEst'] = 'R ricostruita prolungando le branche (traccia fusa con la riga vicina): stima'; }
      if (l.Q != null && l.Q >= 0.5 && !(photo && l.rVar && l.Q < 1)) { set(P + 'q', String(r1(Math.abs(l.Q)))); if (l.qW != null) set(P + 'qd', String(Math.round(l.qW))); if (photo) lowConf[P + 'q'] = 'Q letta dalla foto: verifica profondità e durata'; }
      // 1.5.4: complesso QS (nessuna R) proposto con la sua durata, per i criteri UDMI delle onde Q
      if (l.R === 0 && l.S != null && l.S >= 1 && l.qW != null && !(photo && l.sVar && l.S < 2)) { set(P + 'qd', String(Math.round(l.qW))); if (photo) lowConf[P + 'r'] = lowConf[P + 'r'] || 'complesso QS letto dalla foto (nessuna R): verifica'; }
      // dalla FOTO lo ST non viene applicato nelle derivazioni con QRS molto diversi da battito a battito
      // 1.5.1 (sicurezza, falso NEGATIVO): lo ST è escluso solo se incoerente tra i battiti (stLim, controllo di
      // dispersione J/J+60 ≤ 0,5 mm in ecgphoto); R/S variabili da sole NON bastano più a escluderlo: in uno STEMI
      // inferiore evidente II e aVF venivano scartate e restava solo III → STEMI non riconosciuto (segnalazione 23/11)
      // compromesso: con R/S variabili si accetta lo ST solo se è un SOPRASLIVELLAMENTO ≥ 1,5 mm coerente tra i battiti
      // (segnale da STEMI che non deve andare perso); i sottoslivellamenti restano esclusi (falsi OMI posteriori
      // da BBDx/IVS sulle foto 4 e 6)
      // 1.5.8: ST «robusto» (battiti anomali esclusi o battito mediano coerente, l.stRobust) accettato anche con R/S
      // variabili (caso 18: V2 con 1 battito tagliato dal bordo della colonna e 1 con artefatto)
      // 1.6.2 (caso 19 a 2200 px: falso STEMI laterale da J 1,3–1,5 mm con J+60 0,3–0,7 mm in V5–V6 a R variabili): con
      // R/S variabili uno ST che «scende» da J a J+60 di oltre 0,6 mm indica un punto J sulla fine della R (traccia sottile
      // persa) → non applicato (lo STE dell'infarto è orizzontale, convesso o ascendente)
      const disc = (l.rVar || l.sVar || l.rLim || l.sLim) && l.st != null && l.st60 != null && l.st - l.st60 > 0.6 && l.st > 0; // anche con R/S «≥» (tracce che si toccano: caso 19 in Chrome, V5 J 1,7 → J+60 0,8)
      const stOk = !(photo && (l.stLim || disc || ((l.rVar || l.sVar) && !((l.stRobust && l.st != null && l.st > -0.5) || (l.st != null && l.st >= 1.5)))));
      if (stOk && photo && (l.rVar || l.sVar) && l.st != null) lowConf[P + 'st'] = 'R/S variabili tra i battiti, sopraslivellamento coerente: verifica';
      if (!stOk) stEsclusi.push(k);
      if (l.st != null && stOk) { set(P + 'st', String(r1(l.st))); if (photo && conf.livello === 'bassa') lowConf[P + 'st'] = 'ST dalla foto con qualità bassa'; }
      if (l.st60 != null && stOk) set(P + 'st60', String(r1(l.st60)));
      if (l.T != null && stOk) set(P + 't', String(r1(l.T)));
    });
    if (!unrel && A.leads.V3 && A.leads.V3.st60 != null && stEsclusi.indexOf('V3') < 0) set('extra.ste60V3', String(r1(A.leads.V3.st60)));
    /* 1.5.8 – DISTORSIONE TERMINALE DEL QRS proposta automaticamente (caso 18, richiesta di Cimox 29/11): in V2 o V3
       sopraslivellamento ST (J o J+60 ≥ 1 mm) con onda R presente (≥ 1 mm) e onda S ASSENTE (< 0,3 mm), QRS < 120 ms.
       Definizione: assenza sia dell'onda S sia dell'onda J in V2 o V3 (Lee DH, Walsh B, Smith SW. Am J Emerg Med
       2016;34:2182-2185: 0/171 ripolarizzazioni precoci benigne; grado 3 di ischemia di Birnbaum-Sclarovsky). Dalla foto
       l'onda J (notch) non è riconoscibile: proposta come «da verificare». */
    delete data.autoTQD; delete data.autoTQDsub;
    if (!unrel && opts.all !== false) {
      const qG = (A.glob || {}).qrs;
      const steOf = l => Math.max(l.st != null ? l.st : -9, l.st60 != null ? l.st60 : -9);
      const tqd = ['V2', 'V3'].filter(k => { const l = A.leads[k]; if (!l || l.unrel || l.sLim || l.rVar || stEsclusi.indexOf(k) >= 0) return false; return l.R != null && l.R >= 1 && l.S != null && l.S < 0.3 && steOf(l) >= 1; });
      /* 1.9.3 (Daily ECG 34, ELI 280 «ritmo sinusale con frequenti extrasistoli ventricolari, ECG anormale»): in V3 R alta
         (~16 mm) con transizione precoce, S assente e ST di ~1 mm con un'INCISURA terminale (onda J) che dalla foto non si
         vede → «distorsione terminale» proposta in automatico → STEMI «alto», IVA prossimale, rete STEMI: FALSO POSITIVO.
         La distorsione terminale (Lee, Walsh, Smith. Am J Emerg Med 2016;34:2182) è l'assenza di S E di onda J in V2 o V3
         in un paziente con STE anteriore: lo ST è così alto da «sollevare» la S. Una S assente con STE ≤ 1–1,5 mm e R alta
         è anatomia (transizione precoce), non distorsione. Dalla foto la proposta automatica richiede ora STE ≥ 1,5 mm o
         ≥ 25% della R nella derivazione senza S E STE pari alla soglia di STEMI (IV/V UDMI, per sesso ed età) in almeno una tra V2–V4;
         altrimenti resta una nota informativa («S assente con STE sotto la soglia») che invita a verificare l'onda J. */
      if (tqd.length && (qG == null || qG < 120)) {
        const pz = data.paziente || {}, sx = pz.sesso, et = pz.eta !== undefined && pz.eta !== null && pz.eta !== '' && isFinite(+pz.eta) ? +pz.eta : null;
        const soglia = k => (k === 'V2' || k === 'V3') ? (sx === 'F' ? 1.5 : (et !== null && et < 40 ? 2.5 : 2.0)) : 1.0;
        const anteriore = ['V2', 'V3', 'V4'].some(k => { const l = A.leads[k]; return l && !l.unrel && stEsclusi.indexOf(k) < 0 && steOf(l) >= soglia(k); });
        // ST «forte» rispetto al QRS: ≥ 1,5 mm oppure ≥ 25% della R (caso 18, OMI della IVA vero: V3 R 1,9 mm, ST60 1,3 mm)
        const forte = tqd.filter(k => { const l = A.leads[k], e = steOf(l); return e >= 1.5 || (l.R > 0 && e / l.R >= 0.25); });
        if (anteriore && forte.length) { set('pattern.distorsioneTerminale', true); lowConf['pattern.distorsioneTerminale'] = 'proposta dalla lettura automatica: S assente con ST sopraslivellato in ' + forte.join(', ') + ' – verifica che non ci sia un\'onda J (notch)'; data.autoTQD = forte; }
        else data.autoTQDsub = tqd.map(k => ({ l: k, ste: r1(steOf(A.leads[k])), r: r1(A.leads[k].R) }));
      }
    }
    // 1.7.0 (richiesta C, sicurezza): PR sottoslivellato rispetto al TP solo con onde P riconosciute, PR ≤ 220 ms (con
    // PR lungo il «TP» cade sulla P), valori plausibili (−0,5…−2,5 mm) in ≥ 3 derivazioni di cui ≥ 1 periferica e ≥ 1
    // precordiale (il rumore o una linea di base inclinata danno valori isolati); PR in aVR ≥ 0,5 mm
    const prd = unrel ? {} : (A.prDep || {});
    const Rp = A.rhythm, prOkDep = Rp && Rp.pPresenti && (Rp.pr == null || Rp.pr <= 220) && !A.leadsUnreliable;
    const dep = ['I', 'II', 'aVF', 'V2', 'V3', 'V4', 'V5', 'V6'].filter(k => prd[k] != null && prd[k] <= -0.5 && prd[k] >= -2.5 && !(A.leads[k] && A.leads[k].unrel));
    delete data.autoPRDep;
    // proposto solo come elemento della diagnosi differenziale di uno STE (≥ 1 mm in ≥ 2 derivazioni): senza STE il PR
    // sottoslivellato letto dalla foto (−0,5…−0,7 mm) non è distinguibile dal rumore di misura (caso 5: IVS senza STE)
    const steN = LEADS.filter(k => k !== 'aVR' && A.leads[k] && !A.leads[k].unrel && stEsclusi.indexOf(k) < 0 && A.leads[k].st != null && A.leads[k].st >= 1).length;
    // 1.8.0 (caso 1 a 2324 px: PR −0,4…−0,6 mm in 6 derivazioni e +0,44 in aVR, escluso perché II e aVF erano a −0,42 e −0,48): il
    // PR sottoslivellato vero è un VETTORE coerente → bastano −0,4 mm in ≥ 5 derivazioni (≥ 1 periferica, ≥ 3 precordiali) se
    // aVR è specularmente ≥ +0,4 mm
    const dep4 = ['I', 'II', 'aVF', 'V2', 'V3', 'V4', 'V5', 'V6'].filter(k => prd[k] != null && prd[k] <= -0.4 && prd[k] >= -2.5 && !(A.leads[k] && A.leads[k].unrel));
    if (dep4.length >= 5 && dep4.some(k => /^(I|II|aVF)$/.test(k)) && dep4.filter(k => /^V/.test(k)).length >= 3 && prd.aVR != null && prd.aVR >= 0.4) dep4.forEach(k => { if (dep.indexOf(k) < 0) dep.push(k); });
    if (prOkDep && steN >= 2 && dep.length >= 3 && dep.some(k => /^(I|II|aVF)$/.test(k)) && dep.some(k => /^V/.test(k))) {
      set('pattern.prDep', true); data.autoPRDep = dep; lowConf['pattern.prDep'] = 'proposto dalla lettura automatica: PR sottoslivellato rispetto al TP in ' + dep.map(k => k + ' ' + r1(prd[k])).join(', ') + ' mm – verifica';
      if (prd.aVR != null && prd.aVR >= 0.5 && prd.aVR <= 2.5) { set('pattern.prAVR', true); lowConf['pattern.prAVR'] = 'proposto dalla lettura automatica: PR sopraslivellato in aVR +' + r1(prd.aVR) + ' mm – verifica'; }
    }
    if (opts.all !== false) {
      const M = A.machine || {}, G = A.glob || {}, R0 = A.rhythm;
      // 1.5.8 (caso 17 a 1800 px: FA letta come «ritmo sinusale + BAV I, PR 330»): «P» con PR > 300 ms su RR
      // irregolarmente irregolari = onde f/artefatti scambiati per P → si valuta come ritmo senza P
      // 1.8.0 (caso 17: con la traccia fedele le onde f prima del QRS danno «P» in 6 battiti su 8 ma a distanza variabile, 44 ms):
      // con RR da FA, «P» con PR o picco che oscillano di ≥ 35 ms non sono P sinusali
      // 1.9.1 (caso 18, screenshot 3×4 SENZA striscia del ritmo: RR 596–1134 ms da battiti tagliati ai bordi delle colonne di 2,5 s,
      // P lette in II con PR 126 ms ma dispersione 40 ms → «P spurie» e falsa «fibrillazione atriale» su un ritmo sinusale a 77/min):
      // senza 5 s continui per derivazione gli RR non bastano per dichiarare spurie le P riconosciute
      const no5s = A.source === 'foto' && /3×4 senza striscia/.test(A.profile || '');
      const pSpur = !no5s && R0 && R0.pPresenti && (R0.pr > 300 || Math.max(R0.prSpread || 0, R0.pkSpread || 0) >= 35) && afLike(Object.assign({}, R0, { pPresenti: false }));
      const R = pSpur ? Object.assign({}, R0, { pPresenti: false, pr: null }) : R0;
      if (pSpur) data.pSpurie = Math.round(R0.pr); else delete data.pSpurie;
      const pick = (m, g) => m != null ? m : (g != null ? Math.round(g) : null);
      // 1.5.3 (caso 14: PR 244 letto vs 184 stampato → falso BAV I): PR dalla foto solo se coerente tra i battiti
      // (dispersione ≤ 45 ms; sui casi reali con PR corretto 6–36 ms, nel caso 14 60 ms)
      // 1.5.4: per PR ≤ 200 ms (nessun BAV I in gioco) dispersione fino a 70 ms (caso 16: PR corto 110 letto, 104 stampato)
      const prCoerente = !R || R.prSpread == null || R.prSpread <= 45 || (G.pr != null && G.pr <= 200 && R.prSpread <= 70) ||
        (G.pr != null && G.pr > 200 && R.prSpread <= 0.22 * G.pr && R.rrVar != null && R.rrVar <= 40); // 1.8.0 (caso 4, PR 260 stampato e letto, dispersione 52 ms): tolleranza proporzionale al PR se gli RR sono regolari
      // 1.6.3 (Daily ECG del 07/12, screenshot 3×4 a 3,7 px/mm: P riconosciute, PR 168–175 ms a ogni risoluzione, ma
      // qualità 60–69 → PR «—»): con qualità 50–69 il PR si propone se è nel range normale (120–200 ms, nessuna
      // diagnosi in gioco) e coerente tra i battiti (dispersione ≤ 45 ms); PR corto o lungo solo con qualità ≥ 70
      const qF = A.quality ? A.quality.score : 0;
      const prOkQ = qF >= 70 || (qF >= 50 && G.pr >= 120 && G.pr <= 200 && R && R.prSpread != null && R.prSpread <= 45);
      const prFoto = photo && R && R.pPresenti && !unrel && G.pr && prCoerente && prOkQ ? G.pr : null;
      delete data.autoMisFoto;
      if (photo && R && R.pPresenti && G.pr && !prCoerente) lowConf['intervalli.pr'] = 'PR dalla foto incoerente tra i battiti (' + Math.round(G.pr) + ' ms, dispersione ' + Math.round(R.prSpread) + ' ms): non proposto, misuralo con lo strumento «PR»';
      else if (photo && R && R.pPresenti && G.pr && !unrel && !prOkQ) {
        data.autoMisFoto = Object.assign(data.autoMisFoto || {}, { pr: Math.round(G.pr) });
        lowConf['intervalli.pr'] = 'PR dalla foto ≈ ' + Math.round(G.pr) + ' ms con qualità ' + qF + '/100: non usato per la diagnosi (PR fuori 120–200 ms proposto solo con qualità ≥ 70) – misuralo con lo strumento «PR»';
      }
      // 1.6.3: DURATA DELL'ONDA P dalla foto (prima mai proposta): P riconosciute in ≥ 3 battiti, qualità ≥ 50.
      // < 120 ms → proposta (nessuna diagnosi in gioco); ≥ 120 ms → solo mostrata «≈», NON usata per i criteri: la
      // foto può sovrastimarla (traccia spessa e lisciata: 126–138 ms letti vs 119 ms del visualizzatore nel caso
      // del 07/12) e ≥ 120 ms darebbe anomalia atriale sinistra / blocco interatriale
      const pDurF = photo && R && R.pPresenti && !unrel && R.pDur && (R.nP == null || R.nP >= 3) && qF >= 50 ? Math.round(R.pDur) : null;
      if (pDurF != null && pDurF >= 120) {
        data.autoMisFoto = Object.assign(data.autoMisFoto || {}, { p: pDurF });
        lowConf['intervalli.p'] = 'Durata P dalla foto ≈ ' + pDurF + ' ms: non usata per i criteri (la foto tende a sovrastimarla; ≥ 120 ms indicherebbe anomalia atriale sinistra o blocco interatriale) – misurala con lo strumento «Durata P»';
      }
      const iv = {
        'intervalli.pr': photo ? prFoto : pick(M.pr, G.pr),
        'intervalli.qrs': unrel ? null : pick(M.qrs, G.qrs),
        'intervalli.qt': unrel ? null : pick(M.qt, G.qt),
        'intervalli.p': photo ? (pDurF != null && pDurF < 120 ? pDurF : null) : pick(M.p, G.p)
      };
      Object.keys(iv).forEach(p => { if (iv[p] != null) set(p, String(iv[p])); });
      if (photo) {
        if (iv['intervalli.pr'] != null) lowConf['intervalli.pr'] = 'PR dalla foto: verificare';
        if (iv['intervalli.p'] != null) lowConf['intervalli.p'] = 'Durata P dalla foto: verificare (inizio e fine della P sono i punti meno precisi della lettura)';
        if (iv['intervalli.qrs'] != null) lowConf['intervalli.qrs'] = 'QRS dalla foto (tende a sottostimare con QRS larghi e sovrastimare con voltaggi alti)';
        if (iv['intervalli.qt'] != null) lowConf['intervalli.qt'] = 'QT dalla foto (fine della T difficile da riconoscere)';
      }
      if (R) {
        data.ritmo = data.ritmo || {};
        if (!unrel) data.ritmo.rrList = (R.rr || []).map(Math.round);
        set('ritmo.rr', String(Math.round(R.rrMean)));
        set('ritmo.fc', String(M.fc != null ? M.fc : Math.round(R.hr)));
        if (!unrel) {
          set('ritmo.regolarita', isIrregular(R) ? 'irregolare' : 'regolare');
          if (isIrregular(R)) lowConf['ritmo.regolarita'] = 'irregolarità letta dalla foto: possibile battito mancato o in più';
          else { const o = R.pPresenti ? rrOutliers(R) : null; if (o && o.length) lowConf['ritmo.regolarita'] = 'ritmo regolare con ' + o.length + ' RR anomali (' + o.map(Math.round).join(', ') + ' ms): QRS perso/in più nella lettura o extrasistole? verifica col calibro in marcia'; }
          if (R.pPresenti && /^II/.test(R.lead || '')) {
            set('ritmo.ondeP', 'sinusali'); set('ritmo.rapportoPQRS', '1:1');
            if (R.rrMean) { set('ritmo.pp', String(Math.round(R.rrMean))); set('ritmo.fcAtriale', String(Math.round(60000 / R.rrMean))); }
            if (photo) lowConf['ritmo.ondeP'] = 'P riconosciute automaticamente' + (R.pSrc && R.pSrc !== 'II' ? ' in ' + R.pSrc + ' (non in II): verifica che siano positive in II' : '');
          }
        }
        // 1.5.7: FA proposta dagli RR irregolarmente irregolari senza P, anche se le ampiezze delle derivazioni non
        // sono affidabili (gli RR vengono dai QRS, non dalle ampiezze; caso 17: bassi voltaggi, qualità 55)
        { const af = afLike(R);
          // prudenza: non con derivazioni non assegnabili o QRS largo dalla foto (caso 15 a bassa risoluzione: righe
          // scambiate, RR spuri, QRS 188 → falsa FA)
          const qrsW = (A.glob || {}).qrs;
          // 1.5.8: non se R/S variano da battito a battito in ≥ 10/12 derivazioni (lettura caotica: caso 15 alla risoluzione
          // della chat, righe scambiate → falsa FA)
          const nVar = LEADS.filter(k => A.leads[k] && (A.leads[k].rVar || A.leads[k].sVar)).length;
          if (af && !(photo && (A.leadsUnreliable || nVar >= 10 || (A.quality && A.quality.score < 50) || (qrsW != null && qrsW >= 120)))) {
            set('ritmo.ondeP', 'fibrillazione'); set('ritmo.regolarita', 'irregolare');
            lowConf['ritmo.ondeP'] = 'FA proposta dalla lettura automatica: RR irregolarmente irregolari (' + Math.round(af.min) + '–' + Math.round(af.max) + ' ms, ' + af.n + ' RR) senza onde P organizzate: verifica';
            data.autoAF = af;
            // 1.5.8: in FA la FC è la media (non la mediana) degli RR (come «RR medio» degli elettrocardiografi; caso 17)
            if (M.fc == null && R.rr.length >= 5) { const mRR = R.rr.reduce((a, b) => a + b, 0) / R.rr.length; set('ritmo.rr', String(Math.round(mRR))); set('ritmo.fc', String(Math.round(60000 / mRR))); }
          } }
        if (R.rr && R.rr.length >= 3) { const mx = Math.max.apply(null, R.rr), md = R.rr.slice().sort((a, b) => a - b)[R.rr.length >> 1]; if (mx >= 2000 && mx >= 1.5 * md) set('ritmo.pausaMax', String(Math.round(mx))); }
      } else if (M.fc != null) set('ritmo.fc', String(M.fc));
      // 1.5.3: blocco di branca riconosciuto automaticamente (morfologia + QRS ≥ 120 ms)
      const qrsUse = iv['intervalli.qrs'];
      const mo = unrel ? null : morphology(A, qrsUse);
      if (mo) {
        const why = 'morfologia riconosciuta dalla lettura automatica (' + mo.prove.join('; ') + '): verifica';
        if (mo.lbbb || mo.ilbbb) { set('morfologia.qsV1', true); set('morfologia.rLargaLat', true); lowConf['morfologia.qsV1'] = why; lowConf['morfologia.rLargaLat'] = why; }
        if (mo.rbbb) { set('morfologia.rsrV1', true); set('morfologia.sLarga', true); lowConf['morfologia.rsrV1'] = why; lowConf['morfologia.sLarga'] = why; }
        data.autoMorph = mo;
      } else delete data.autoMorph;
      // 1.9.1 (Daily ECG 30: rSr′/qR in V1 con QRS 104 ms, stampato «possibile disturbo di conduzione destro»): rSr′ in V1 (R′ ≥ 1 mm dopo
      // una S ≥ 0,5 mm, r iniziale presente) con QRS < 110 ms → nota «ritardo di conduzione destro minore / variante», mai BBDx
      // incompleto (AHA/ACCF/HRS 2009: richiede QRS 110–119 ms)
      delete data.autoRsrV1;
      { const LV = (A.leads || {}).V1; if (!unrel && LV && !LV.unrel && qrsUse != null && qrsUse < 110 && LV.Rp != null && LV.Rp >= 1 && LV.S != null && LV.S >= 0.5 && LV.R != null && LV.R >= 0.3) data.autoRsrV1 = { rp: Math.round(LV.Rp * 10) / 10, r: Math.round(LV.R * 10) / 10, s: Math.round(LV.S * 10) / 10, qrs: Math.round(qrsUse) }; }
      // 1.7.0 – RITMO STIMOLATO dal ventricolo (richiesta A): spike visibili prima del QRS largo in ≥ 2 derivazioni
      delete data.autoPaced;
      if (!unrel && R0 && R0.paced && R0.paced.length >= 3 && (qrsUse == null || qrsUse >= 120) && !(data.ritmo || {}).pacing) {
        set('ritmo.pacing', 'ventricolare'); data.autoPaced = R0.paced.slice();
        lowConf['ritmo.pacing'] = 'possibile ritmo stimolato dal ventricolo, proposto dalla lettura automatica: spike prima del QRS largo in ' + R0.paced.join(', ') + ' (spike esclusi dalle misure) – verifica tipo e sede della stimolazione';
      }
      /* 1.7.0 – SEGNI DI CABRERA E CHAPMAN dalla forma d'onda (richiesta B): solo con BBS o stimolazione dal VD (mai con
         QRS stretto, BBDx o stimolazione biventricolare), con risoluzione sufficiente a misurare 40 ms (foto/screenshot
         ≥ 6 px/mm sull'originale; PDF sempre) e incisura riprodotta in ≥ 2 battiti e ≥ 60% dei battiti della derivazione.
         Durata misurata ≥ 32 ms ≈ 40 ms reali (calibrazione su incisure sintetiche: −2…−8 ms a 6–8 px/mm).
         Cabrera: incisura sulla RISALITA della S in V3–V5. Chapman: incisura sulla SALITA della R in I, aVL, V6 sotto il
         60% dell'ampiezza della R: l'incisura medio-QRS del BBS (criterio di Strauss, vicino al picco) NON è un Chapman. */
      delete data.autoCabrera; delete data.autoChapman; delete data.autoNotchNV;
      { const pac = (data.ritmo || {}).pacing;
        const bbOk = !unrel && qrsUse != null && qrsUse >= 120 && !(mo && mo.rbbb) && pac !== 'biventricolare' && ((mo && mo.lbbb) || data.autoPaced || pac === 'ventricolare' || pac === 'bicamerale');
        if (bbOk) {
          const pxO = A.pxOrig;
          if (photo && !(pxO >= 5.9)) data.autoNotchNV = 'risoluzione ' + (pxO != null ? pxO.toFixed(1).replace('.', ',') : '?') + ' px/mm (servono ≥ 6 px/mm per misurare un\'incisura di 40 ms)';
          else {
            const rep = (nt) => nt && nt.n >= 2 && nt.n >= 0.6 * nt.of && nt.dur != null && nt.dur >= 32;
            const cab = ['V3', 'V4', 'V5'].filter(k => { const l = A.leads[k]; return l && !l.unrel && !l.sLim && !l.sVar && l.notch && rep(l.notch.s); });
            const chap = ['I', 'aVL', 'V6'].filter(k => { const l = A.leads[k]; return l && !l.unrel && !l.rLim && !l.rVar && l.notch && rep(l.notch.r) && l.notch.r.lvl != null && l.notch.r.lvl < 0.6; });
            const det = (ks, w) => ks.map(k => k + ' ' + Math.round(A.leads[k].notch[w].dur) + ' ms (' + A.leads[k].notch[w].n + '/' + A.leads[k].notch[w].of + ' battiti)').join(', ');
            if (cab.length) { set('pattern.cabrera', true); data.autoCabrera = cab; lowConf['pattern.cabrera'] = 'proposto dalla lettura automatica: incisura sulla risalita della S in ' + det(cab, 's') + ' – verifica sul tracciato (filtro diagnostico 150 Hz)'; }
            if (chap.length) { set('pattern.chapman', true); data.autoChapman = chap; lowConf['pattern.chapman'] = 'proposto dalla lettura automatica: incisura sulla salita della R in ' + det(chap, 'r') + ' (sotto il 60% della R: non è il notch medio-QRS del BBS) – verifica'; }
          }
        } }
      /* 1.7.0 – DIAGNOSI DIFFERENZIALE STE (richiesta C): proposte automatiche prudenti
         • onda J (ripolarizzazione precoce, Macfarlane 2015): incisura terminale con Jp ≥ 1 mm in ≥ 2 derivazioni
           contigue inferiori o laterali (I, aVL, V4–V6, II, III, aVF; esclude V1–V3), QRS < 120 ms;
         • ST concavo / convesso: forma prevalente nelle derivazioni con ST ≥ 0,8 mm (≥ 2 derivazioni concordi);
         • segno di Spodick: TP discendente ≥ 0,8 mm (≤ 3 mm) in ≥ 3 derivazioni tra I, II, aVF, V2–V6 */
      delete data.autoJW; delete data.autoER; delete data.autoSTShape; delete data.autoSpodick; delete data.autoT; delete data.autoQRS;
      if (!unrel) {
        const LL = A.leads || {};
        // 1.8.3 – modulo «Onda T»: morfologia della T per derivazione (simmetria, area, base, bifasicità, ampiezza del QRS)
        const aT = {};
        LEADS.forEach(k => { const l = LL[k]; if (!l || l.unrel || l.tSym == null) return; aT[k] = { sym: l.tSym, area: l.tArea, w50: l.tW50, up: l.tUp, down: l.tDown, qpp: l.qPP, bif: l.tBif || null }; });
        if (Object.keys(aT).length) data.autoT = aT;
        // 1.9.0 – modulo «Aritmie»: criteri della tachicardia a QRS largo per derivazione (intervallo RS, primo picco, vi/vt,
        // deflessione iniziale, incisura discendente, picco della R) → criteria.js tclAuto()
        const aQ = {};
        LEADS.forEach(k => { const l = LL[k]; if (!l || l.unrel) return; aQ[k] = { rs: l.rsI != null ? l.rsI : null, ttfp: l.ttfp != null ? l.ttfp : null, vi: l.vi != null ? l.vi : null, vt: l.vt != null ? l.vt : null, iPol: l.iPol || 0, iDur: l.iDur != null ? l.iDur : null, iAmp: l.iAmp != null ? l.iAmp : null, nDesc: !!l.nDesc, rpt: l.rpt != null ? l.rpt : null }; });
        if (Object.keys(aQ).length) data.autoQRS = aQ;
        const qG = (A.glob || {}).qrs;
        const jw = k => LL[k] && !LL[k].unrel && LL[k].jw >= 1 && stEsclusi.indexOf(k) < 0;
        const CTG = [['I', 'aVL'], ['II', 'III'], ['II', 'aVF'], ['III', 'aVF'], ['V4', 'V5'], ['V5', 'V6'], ['I', 'V6'], ['V6', 'II']];
        data.autoJW = ['I', 'II', 'aVL', 'III', 'aVF', 'V4', 'V5', 'V6'].filter(jw); // 1.8.0: derivazioni con notch terminale (anche non contigue)
        const erPairs = CTG.filter(c => jw(c[0]) && jw(c[1]));
        const qNoJ = (() => { const v = LEADS.map(k => LL[k]).filter(l => l && !l.unrel && !(l.jw > 0) && l.qrs).map(l => l.qrs).sort((a, b) => a - b); return v.length >= 4 ? v[v.length >> 1] : null; })();
        if (erPairs.length && (qG == null || qG < 120 || (qNoJ != null && qNoJ < 120))) {
          const ls = Array.from(new Set([].concat.apply([], erPairs)));
          set('pattern.ripolPrecoce', true); data.autoER = ls; lowConf['pattern.ripolPrecoce'] = 'proposta dalla lettura automatica: onda J (incisura terminale, Jp ' + ls.map(k => k + ' ' + r1(LL[k].jw)).join(', ') + ' mm) in derivazioni contigue – verifica';
        }
        const sh = {}; LEADS.forEach(k => { const l = LL[k]; if (l && !l.unrel && l.stShape && stEsclusi.indexOf(k) < 0 && l.st != null && l.st >= 0.8) (sh[l.stShape] = sh[l.stShape] || []).push(k); });
        if ((sh.convesso || []).length >= 2) { set('pattern.stConvesso', true); lowConf['pattern.stConvesso'] = 'proposto dalla lettura automatica: ST a convessità superiore in ' + sh.convesso.join(', ') + ' – verifica'; }
        data.autoSTShape = sh;
        const tpL = ['I', 'II', 'aVF', 'V2', 'V3', 'V4', 'V5', 'V6'].filter(k => LL[k] && !LL[k].unrel && LL[k].tpDrop != null && LL[k].tpDrop >= 0.8 && LL[k].tpDrop <= 3);
        if (tpL.length >= 3 && !(A.rhythm && !A.rhythm.pPresenti)) { set('pattern.spodick', true); data.autoSpodick = tpL; lowConf['pattern.spodick'] = 'proposto dalla lettura automatica: tratto TP discendente in ' + tpL.map(k => k + ' ' + r1(LL[k].tpDrop)).join(', ') + ' mm – verifica (linea di base inclinata e onde T lunghe possono imitarlo)'; }
      }
      // 1.6.2: qR in aVL + rS in II/III/aVF (emiblocco anteriore sinistro, con l'asse ≤ −45° valutato dai criteri)
      if (!unrel && lafbMorph(A)) { set('morfologia.qrAVL', true); lowConf['morfologia.qrAVL'] = 'R dominante in aVL e rS in II, III, aVF dalla lettura automatica: verifica (la q iniziale di aVL non è misurabile dalla foto)'; data.autoLAFB = true; } else delete data.autoLAFB;
      // 1.6.2: morfologia del QRS valutabile dalla foto (V1 e almeno 2 tra I, aVL, V5, V6 lette): se il QRS è largo e non
      // tipico di BBDx/BBS → ritardo aspecifico; se NON valutabile → «QRS largo: morfologia da definire»
      { const L = A.leads || {}; const okL = k => L[k] && !L[k].unrel && L[k].R != null && !(L[k].rVar && L[k].sVar);
        data.autoMorphLetta = !unrel && okL('V1') && ['I', 'aVL', 'V5', 'V6'].filter(okL).length >= 2; }
      // 1.6.2: extrasistoli riconosciute (battito prematuro + pausa sui QRS sincroni; ventricolari se il QRS è diverso)
      if (R0 && !unrel && (R0.pvc || R0.esv)) {
        if (R0.pvc) { set('ritmo.ev', true); lowConf['ritmo.ev'] = R0.pvc + ' extrasistol' + (R0.pvc > 1 ? 'i' : 'e') + ' ventricolar' + (R0.pvc > 1 ? 'i' : 'e') + ' riconosciut' + (R0.pvc > 1 ? 'e' : 'a') + ' dalla lettura automatica (battito prematuro con QRS diverso e pausa): verifica'; }
        if (R0.esv) { set('ritmo.esv', true); lowConf['ritmo.esv'] = R0.esv + ' battit' + (R0.esv > 1 ? 'i prematuri' : 'o prematuro') + ' con QRS simile (sopraventricolare?) dalla lettura automatica: verifica'; }
        // 1.9.3 (Daily ECG 34): bigeminismo ventricolare riconosciuto (EV alternate ai battiti sinusali)
        if (R0.pvc && R0.bigem) { set('ritmo.bigeminismo', true); lowConf['ritmo.bigeminismo'] = 'bigeminismo ventricolare dalla lettura automatica (extrasistoli alternate ai battiti sinusali): verifica'; }
        // 1.9.5 (Daily ECG 35): extrasistole ventricolare INTERPOLATA (senza pausa compensatoria)
        if (R0.pvc && R0.interp) lowConf['ritmo.ev'] = (lowConf['ritmo.ev'] || '') + ' – ' + (R0.interp > 1 ? R0.interp + ' interpolate' : 'interpolata') + ' (nessuna pausa compensatoria: battito sinusale successivo in orario, con PR allungato)';
        data.autoEct = { pvc: R0.pvc || 0, esv: R0.esv || 0, bigem: !!R0.bigem, interp: R0.interp || 0 };
      } else delete data.autoEct;
      // 1.5.4: S di V1–V3 che toccano/attraversano la riga sottostante (valore minimo o derivazione illeggibile):
      // segnale di voltaggi alti da misurare (IVS con BBS, caso 15)
      if (photo && !unrel) {
        const sov = ['V1', 'V2', 'V3'].filter(k => A.leads[k] && A.leads[k].sLim && !A.leads[k].unrel);
        data.extra = data.extra || {};
        if (sov.length) data.extra.sSovrapposte = sov; else delete data.extra.sSovrapposte;
      }
      if (M.assi && M.assi.qrs != null) set('asse.gradi', String(M.assi.qrs));
      if (M.assi && M.assi.t != null) set('asse.t', String(M.assi.t)); // 1.7.6: asse della T dal PDF
      // 1.5.0: asse calcolato dalla foto sull'intero tracciato (6 periferiche, battito mediano): sulle 9 foto reali
      // scarto ≤ 4° dall'asse stampato; proposto solo con affidabilità almeno media
      else if (photo && G.asse != null && isFinite(G.asse) && !A.leadsUnreliable && conf.asse !== 'insufficiente') {
        // 1.5.7: con QRS periferici molto piccoli (tutti < 3,2 mm picco-picco) l'asse dalla foto è instabile (caso 17:
        // −179° / 90° a risoluzioni diverse; stampato «asse indeterminato» 95°) → non proposto
        const amp = ['I', 'II', 'III', 'aVL', 'aVF'].map(k => A.leads[k] && A.leads[k].R != null ? (A.leads[k].R || 0) + Math.abs(A.leads[k].S || 0) : null).filter(v => v != null);
        // 1.6.2 (caso 21 in Chrome: asse −121° «nord-ovest» su un ECG normale con le periferiche intrecciate): con affidabilità
        // dell'asse BASSA (< 3 periferiche lette senza incertezze) un asse destro (> +90°) o estremo non viene proposto
        data.asseNonProposto = (amp.length >= 3 && Math.max.apply(null, amp) < 3.2) || (conf.asse === 'bassa' && (G.asse > 90 || G.asse < -90));
        if (data.asseNonProposto) lowConf['asse.gradi'] = 'asse non proposto: QRS periferici molto piccoli o letti in modo incerto (calcolo instabile) – misuralo nella scheda Calcoli';
        else { set('asse.gradi', String(Math.round(G.asse))); lowConf['asse.gradi'] = 'asse calcolato dalla foto'; }
      }
    }
    return { lowConf, stEsclusi, conf };
  }

  const API = { confidence, apply, isIrregular, morphology, lafbMorph, afLike, LEADS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.ECGAuto = API;
})(typeof window !== 'undefined' ? window : this);
