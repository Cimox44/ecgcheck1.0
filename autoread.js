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
    const ok = nrmssd >= 0.08 && pnn50 >= 0.5 && inl < 0.7 && !spiegati && !bigem;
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
    if (!A || !A.ok || A.leadsUnreliable || qrs == null || qrs < 120) return null;
    const L = A.leads || {};
    const ok = k => L[k] && !L[k].unrel;
    const neg = k => ok(k) && L[k].S != null && L[k].S >= 3 && (L[k].R == null || L[k].R <= Math.max(2, 0.25 * L[k].S)) && !(L[k].Rp >= 1);
    const latR = k => ok(k) && L[k].R != null && L[k].R >= 3 && (L[k].S == null || L[k].S <= 0.3 * L[k].R) && !(L[k].Q >= 0.5) &&
      ((L[k].rpt != null && L[k].rpt >= 50) || (L[k].rW != null && L[k].rW >= 40));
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
    if (v1neg.length && lat.length >= 3) {
      out.lbbb = true; out.prove.push('QS/rS in ' + v1neg.join(', '), 'R larghe senza q in ' + lat.join(', '));
    } else if (!v1neg.length && latForte.length >= 3 && qrs >= 130 && noBBD) {
      out.lbbb = true; out.prove.push('R larghe a picco tardivo senza q né S in ' + latForte.join(', '), 'V1–V2 non leggibili: verifica QS/rS');
    }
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
    delete data.autoTQD;
    if (!unrel && opts.all !== false) {
      const qG = (A.glob || {}).qrs;
      const tqd = ['V2', 'V3'].filter(k => { const l = A.leads[k]; if (!l || l.unrel || l.sLim || l.rVar || stEsclusi.indexOf(k) >= 0) return false; const ste = Math.max(l.st != null ? l.st : -9, l.st60 != null ? l.st60 : -9); return l.R != null && l.R >= 1 && l.S != null && l.S < 0.3 && ste >= 1; });
      if (tqd.length && (qG == null || qG < 120)) { set('pattern.distorsioneTerminale', true); lowConf['pattern.distorsioneTerminale'] = 'proposta dalla lettura automatica: S assente con ST sopraslivellato in ' + tqd.join(', ') + ' – verifica che non ci sia un\'onda J (notch)'; data.autoTQD = tqd; }
    }
    const prd = unrel ? {} : (A.prDep || {});
    const dep = ['I', 'II', 'aVF', 'V2', 'V3', 'V4', 'V5', 'V6'].filter(k => prd[k] != null && prd[k] <= -0.4);
    if (dep.length >= 3) { set('pattern.prDep', true); lowConf['pattern.prDep'] = 'proposto dalla lettura automatica'; }
    if (prd.aVR != null && prd.aVR >= 0.3 && dep.length >= 2) set('pattern.prAVR', true);
    if (opts.all !== false) {
      const M = A.machine || {}, G = A.glob || {}, R0 = A.rhythm;
      // 1.5.8 (caso 17 a 1800 px: FA letta come «ritmo sinusale + BAV I, PR 330»): «P» con PR > 300 ms su RR
      // irregolarmente irregolari = onde f/artefatti scambiati per P → si valuta come ritmo senza P
      const pSpur = R0 && R0.pPresenti && R0.pr > 300 && afLike(Object.assign({}, R0, { pPresenti: false }));
      const R = pSpur ? Object.assign({}, R0, { pPresenti: false, pr: null }) : R0;
      if (pSpur) data.pSpurie = Math.round(R0.pr); else delete data.pSpurie;
      const pick = (m, g) => m != null ? m : (g != null ? Math.round(g) : null);
      // 1.5.3 (caso 14: PR 244 letto vs 184 stampato → falso BAV I): PR dalla foto solo se coerente tra i battiti
      // (dispersione ≤ 45 ms; sui casi reali con PR corretto 6–36 ms, nel caso 14 60 ms)
      // 1.5.4: per PR ≤ 200 ms (nessun BAV I in gioco) dispersione fino a 70 ms (caso 16: PR corto 110 letto, 104 stampato)
      const prCoerente = !R || R.prSpread == null || R.prSpread <= 45 || (G.pr != null && G.pr <= 200 && R.prSpread <= 70);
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
        if (mo.lbbb) { set('morfologia.qsV1', true); set('morfologia.rLargaLat', true); lowConf['morfologia.qsV1'] = why; lowConf['morfologia.rLargaLat'] = why; }
        if (mo.rbbb) { set('morfologia.rsrV1', true); set('morfologia.sLarga', true); lowConf['morfologia.rsrV1'] = why; lowConf['morfologia.sLarga'] = why; }
        data.autoMorph = mo;
      } else delete data.autoMorph;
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
        data.autoEct = { pvc: R0.pvc || 0, esv: R0.esv || 0 };
      } else delete data.autoEct;
      // 1.5.4: S di V1–V3 che toccano/attraversano la riga sottostante (valore minimo o derivazione illeggibile):
      // segnale di voltaggi alti da misurare (IVS con BBS, caso 15)
      if (photo && !unrel) {
        const sov = ['V1', 'V2', 'V3'].filter(k => A.leads[k] && A.leads[k].sLim && !A.leads[k].unrel);
        data.extra = data.extra || {};
        if (sov.length) data.extra.sSovrapposte = sov; else delete data.extra.sSovrapposte;
      }
      if (M.assi && M.assi.qrs != null) set('asse.gradi', String(M.assi.qrs));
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
