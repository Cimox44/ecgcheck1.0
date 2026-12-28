/* =====================================================================
   ECGcheck 1.6.0 — FUNZIONE VENTRICOLARE SINISTRA: stima INDIRETTA dall'ECG (a regole)
   ---------------------------------------------------------------------
   Richiesta di Cimox (30/11/2026): «inserire la funzione ventricolare come fa PMcardio».
   PMcardio LVsense è un modello di intelligenza artificiale addestrato su decine di migliaia di
   coppie ECG–ecocardiogramma (FE ≤ 40%: sensibilità ~92%, specificità ~89% dichiarate dal produttore):
   NON è riproducibile con regole e qui NON viene stimata la frazione di eiezione.
   Quello che l'ECG a regole può dire, con evidenza pubblicata:
   • un ECG NORMALE rende improbabile una disfunzione sistolica (Davie AP et al. BMJ 1996;312:222:
     0/96 pazienti con disfunzione sistolica avevano un ECG normale; Heart 2004;90:755
     doi:10.1136/hrt.2002.006460: valore predittivo negativo dell'ECG normale 91,5% per FE ≤ 40%,
     80,5% per FE < 50%; Nielsen OW et al. BMJ 2000;320:220: 1/60 ECG normali con disfunzione);
   • le anomalie MAGGIORI (FA, IM pregresso, IVS, blocco di branca, deviazione assiale sinistra:
     Davie 1996) aumentano la probabilità ma hanno bassa specificità (169/438 con funzione normale
     le avevano) → ecocardiogramma.
   Classificazione della FE (solo da ecocardiogramma inserito): ESC 2026 scompenso – due fenotipi con
   un solo cut-off al 50% (HFrEF < 50%, HFpEF ≥ 50%; abolita la categoria 41–49%).
   ===================================================================== */
(function (root) {
  'use strict';
  const num = v => { if (v === '' || v == null || v === true || v === false) return null; const x = Number(String(v).replace(',', '.')); return Number.isFinite(x) ? x : null; };

  // segni MAGGIORI (Davie 1996) e altri segni associati a disfunzione ventricolare sinistra
  const GRUPPI = [
    { k: 'fa', nome: 'Fibrillazione/flutter atriale', magg: true, ids: ['fa', 'fa-rvr', 'fa-slow', 'fa-bav', 'fa-150', 'fa-wpw', 'flutter', 'flutter-rvr', 'flutter-slow', 'irr-nop', 'mat'] },
    { k: 'q', nome: 'Onde Q patologiche (IM pregresso)', magg: true, ids: ['q-pat', 'q-pat-auto', 'aneurisma'] },
    { k: 'ivs', nome: 'Ipertrofia ventricolare sinistra', magg: true, ids: ['ivs', 'ivs-bbs', 'ivs-bbs-poss', 'strain-novolt'] },
    { k: 'bb', nome: 'Blocco di branca / disturbo di conduzione intraventricolare', magg: true, ids: ['bbsx', 'bbdx', 'bifasc', 'bifasc-bav1', 'bb-alternante', 'qrs-largo-morf'] }, // 1.6.1: «ritardo aspecifico» (QRS 111–119) non è un blocco di branca (Davie 1996): conta solo con QRS ≥ 120 ms
    { k: 'asse', nome: 'Deviazione assiale sinistra / emiblocco anteriore sinistro', magg: true, ids: ['asse-sx', 'eas'] },
    { k: 'omi', nome: 'IMA/OMI in atto (alterazioni della cinetica regionale attese)', magg: false, tag: 'omi' },
    { k: 'bv', nome: 'Bassi voltaggi', magg: false, ids: ['bassi-volt'] },
    { k: 'r', nome: 'Scarsa progressione della R nelle precordiali', magg: false, ids: ['scarsa-r'] },
    // 1.6.2 (caso 20): «Ritmo a QRS largo — onde P da definire» (qrs-largo) NON è un'aritmia ventricolare: con un ritmo
    // sopraventricolare e un blocco di branca il segno è il QRS ≥ 120 ms (sotto), non «aritmia ventricolare»
    { k: 'tv', nome: 'Aritmia ventricolare (TV, ritmo idioventricolare)', magg: false, ids: ['tv', 'tcl', 'idiov', 'riva', 'tvns'] }
  ];
  const LIV_ANOM = ['critico', 'alto', 'moderato'];
  const CAT_ESCL = ['Qualità dei dati', 'Contesto clinico', 'Funzione ventricolare sinistra'];

  function stima(res, d) {
    d = d || {};
    const out = { eco: null, ecg: null, fonti: 'Davie AP et al. BMJ 1996;312:222 · Heart 2004;90:755 (doi:10.1136/hrt.2002.006460) · Nielsen OW et al. BMJ 2000;320:220 · ESC 2026 scompenso (Eur Heart J)' };
    const fe = num(d.fevs);
    if (fe !== null && fe > 0 && fe <= 90) {
      out.eco = { fe, cat: fe < 50 ? 'ridotta' : 'conservata', titolo: fe < 50 ? 'FEVS ridotta (' + fe + '%) – HFrEF se scompenso' : 'FEVS conservata (' + fe + '%)', nota: 'Dato da ecocardiogramma inserito dall\'operatore. ESC 2026: HFrEF < 50%, HFpEF ≥ 50% (abolita la categoria 41–49%).' + (fe <= 35 ? ' FEVS ≤ 35%: valutare le indicazioni a ICD/CRT (soprattutto con BBS e QRS ≥ 150 ms).' : '') };
    }
    if (!res || !res.reperti) { out.ecg = { cat: 'nv', titolo: 'Non valutabile', testo: 'Nessun tracciato analizzato.', segni: [] }; return out; }
    const R = res.reperti, m = res.misure || {}, s = res.sintesi || {};
    // anche i reperti «informativi» (es. IVS dalla foto con valori minimi): meglio un'eco in più che una falsa rassicurazione
    const has = id => R.some(f => f.id === id && f.livello !== 'normale');
    const segni = [];
    GRUPPI.forEach(g => {
      const hit = g.tag ? R.some(f => f.tag === g.tag) : g.ids.some(has);
      if (!hit) return;
      // 1.9.1 (Daily ECG 30): con onde Q inferiori la deviazione assiale sinistra è spiegata dalla necrosi e l'EAS non è diagnosticabile
      if (g.k === 'asse' && !has('eas') && R.some(f => (f.id === 'q-pat-auto' || f.id === 'q-pat') && /inferiore/.test(f.titolo))) { segni.push({ k: g.k, nome: 'Deviazione assiale sinistra (con onde Q inferiori: emiblocco anteriore sinistro non diagnosticabile, AHA 2009)', magg: g.magg }); return; }
      segni.push({ k: g.k, nome: g.nome, magg: g.magg });
    });
    const qrs = num(m.qrs);
    if (qrs !== null && qrs >= 120 && !segni.some(x => x.k === 'bb' || x.k === 'tv')) segni.push({ k: 'qrs', nome: 'QRS ' + Math.round(qrs) + ' ms', magg: true });
    const paced = R.some(f => f.id === 'paced');
    const ritmoNoto = R.some(f => f.cat === 'Ritmo' && f.id !== 'ritmo-nc' && f.id !== 'extrasistoli');
    const nLette = s.nLette != null ? s.nLette : 0;
    const altre = R.filter(f => LIV_ANOM.indexOf(f.livello) >= 0 && CAT_ESCL.indexOf(f.cat) < 0 && !GRUPPI.some(g => g.tag ? f.tag === g.tag : g.ids.indexOf(f.id) >= 0));

    if (paced) {
      out.ecg = { cat: 'nv', titolo: 'Non valutabile dall\'ECG (ritmo stimolato)', testo: 'La stimolazione ventricolare altera QRS e ripolarizzazione: la funzione ventricolare va valutata con l\'ecocardiogramma.', segni };
    } else if (segni.length) {
      const nm = segni.filter(x => x.magg).length;
      out.ecg = {
        cat: 'possibile', titolo: 'Segni ECG associati a disfunzione ventricolare sinistra',
        testo: 'Disfunzione sistolica possibile: ecocardiogramma consigliato. ' + (nm ? 'Le anomalie maggiori dell\'ECG sono presenti in quasi tutti i pazienti con disfunzione sistolica, ma anche in circa 4 pazienti su 10 con funzione normale (Davie 1996): da sole non indicano la FE.' : 'Segni non specifici: la FE va misurata.'),
        segni
      };
    } else if (ritmoNoto && qrs !== null && nLette >= 10 && !altre.length) {
      out.ecg = {
        cat: 'improbabile', titolo: 'ECG senza segni di disfunzione ventricolare sinistra',
        testo: 'Disfunzione sistolica severa poco probabile: un ECG normale ha un valore predittivo negativo di circa il 91% per FE ≤ 40% e dell\'80% per FE < 50% (Heart 2004). Non esclude una FE 41–49% (già «ridotta» secondo ESC 2026) né lo scompenso a FE conservata.',
        segni
      };
    } else if (ritmoNoto && qrs !== null && nLette >= 10) {
      out.ecg = {
        cat: 'indeterminata', titolo: 'ECG non normale, senza i segni maggiori di disfunzione VS',
        testo: 'Alterazioni presenti (' + altre.slice(0, 3).map(f => f.titolo.replace(/^SOSPETTO da verificare – /, '').split(' (')[0].split(':')[0]).join('; ') + ') non tipicamente associate alla disfunzione sistolica: la FE non è stimabile dall\'ECG.',
        segni
      };
    } else {
      const manca = [!ritmoNoto ? 'ritmo' : null, qrs === null ? 'durata del QRS' : null, nLette < 10 ? 'derivazioni (' + nLette + '/12 lette)' : null].filter(Boolean);
      out.ecg = { cat: 'nv', titolo: 'Non valutabile dall\'ECG', testo: 'Dati insufficienti per escludere i segni associati a disfunzione VS (manca: ' + manca.join(', ') + ').', segni };
    }
    return out;
  }

  const api = { stima, GRUPPI };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ECGLV = api;
})(typeof window !== 'undefined' ? window : this);
