/* =====================================================================
   ECGcheck 1.5.8 — ARTERIA COLPITA PROBABILE (localizzazione ECG dell'occlusione)
   Richiesta di Cimox 29/11: per ogni STEMI/OMI indicare l'arteria colpita probabile (come Queen of Hearts),
   con livello di confidenza (alta / media / bassa) e motivazione, SENZA percentuali inventate.
   Regole a punteggio tratte da studi angiografici; la coronarografia resta il riferimento: l'anatomia
   (dominanza, wrap-around della IVA, circoli collaterali, malattia multivasale) limita ogni regola ECG.
   Fonti:
   - Zimetbaum PJ, Josephson ME. Use of the ECG in acute myocardial infarction. N Engl J Med 2003;348:933-940
   - Fiol M et al. ECG algorithm based on ups and downs of ST in inferior AMI (CDx vs Cx). Am J Cardiol 2004;94:709-714
   - Almansori M et al. ECG identification of the culprit artery in inferior STEMI (ASSENT-4 PCI, n = 710;
     STE III > II: Se 86%, Sp 52%; STD in I: Se 84%, Sp 60%; punteggio CDx). Can J Cardiol 2010;26:293-296
   - Nair R, Glancy DL. CDx vs Cx nell'IMA inferiore, valore dei vecchi criteri e di aVR. Chest 2002;122:134-139
   - Engelen DJ et al. Value of the ECG in localizing the occlusion site in the LAD. JACC 1999;34:389-395
   - Birnbaum Y, Sclarovsky S et al. (gradi di ischemia; STE inferiore nell'IMA anteriore = IVA «wrap-around»)
   - Durant E, Singh A. ST elevation in I, aVL, V2 («South African flag»): occlusione della 1ª diagonale.
     Am J Emerg Med 2015;33:1546.e1–e3
   - Yamaji H et al. STE in aVR e occlusione del tronco comune. JACC 2001;38:1348-1354; ESC 2023 SCA
     (STE aVR con STD in ≥ 8 derivazioni: tronco comune/multivasale, «NSTE-ACS ad altissimo rischio»)
   - Kontos MC et al. 2022 ACC ECDP dolore toracico; Byrne RA et al. 2023 ESC SCA (STEMI-equivalenti)
   ===================================================================== */
(function (root) {
  'use strict';
  const LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
  const num = v => { if (v === '' || v == null) return null; const x = Number(String(v).replace(',', '.')); return Number.isFinite(x) ? x : null; };
  const f1 = x => x == null ? '—' : (Math.round(x * 10) / 10).toString().replace('.', ',');

  /* d = caso (d.leads[l].st/st60 in mm, d.extra.v4r, d.morfologia), opts.trigger = elenco degli id dei reperti OMI/STEMI.
     Ritorna null se non c'è un sopraslivellamento/OMI da localizzare. */
  function localizza(d, opts) {
    opts = opts || {};
    const L = (d && d.leads) || {};
    // ST per la localizzazione: il valore più deviato tra J e J+60 (stesso segno), in mm
    const st = {};
    LEADS.forEach(l => { const a = num((L[l] || {}).st), b = num((L[l] || {}).st60); st[l] = a == null ? b : b == null ? a : (Math.abs(b) > Math.abs(a) && Math.sign(a) === Math.sign(b) ? b : a); });
    const has = l => st[l] != null;
    const up = (l, t) => has(l) && st[l] >= t;
    const dn = (l, t) => has(l) && st[l] <= -t;
    const v4r = num((d.extra || {}).v4r);
    const rbbb = !!((d.morfologia || {}).rsrV1 && (d.morfologia || {}).sLarga);
    const lette = LEADS.filter(has);
    if (lette.length < 6) return null;
    const trig = opts.trigger || [];
    const motivi = [], dd = [];
    const ant = ['V1', 'V2', 'V3', 'V4'].filter(l => up(l, 1));
    const inf = ['II', 'III', 'aVF'].filter(l => up(l, 1));
    const lat = ['I', 'aVL'].filter(l => up(l, 0.5));
    const latV = ['V5', 'V6'].filter(l => up(l, 1));
    const stdAll = LEADS.filter(l => l !== 'aVR' && dn(l, 1));
    const postSTD = ['V1', 'V2', 'V3', 'V4'].filter(l => dn(l, 1));
    let res = null;
    const conf = (pt, a, m) => pt >= a ? 'alta' : pt >= m ? 'media' : 'bassa';

    // 1) TRONCO COMUNE / MULTIVASALE: STE aVR ≥ 1 mm con STD diffuso (≥ 6 derivazioni)
    if (up('aVR', 1) && stdAll.length >= 6 && ant.length < 2 && inf.length < 2) {
      motivi.push('STE in aVR ' + f1(st.aVR) + ' mm con sottoslivellamento ST in ' + stdAll.length + ' derivazioni (' + stdAll.join(', ') + ')');
      if (has('V1')) motivi.push(st.aVR > (st.V1 || 0) ? 'STE aVR > V1: depone per tronco comune più che per IVA prossimale' : 'STE V1 ≥ aVR: considerare IVA prossimale');
      return out('Tronco comune / malattia multivasale (ischemia subendocardica diffusa)', 'Tronco comune o IVA prossimale + altri vasi', up('aVR', 1) && stdAll.length >= 8 ? 'media' : 'bassa', motivi,
        ['Ischemia subendocardica diffusa da causa non coronarica (tachiaritmia, anemia, shock, ipossia)', 'Ripolarizzazione secondaria a IVS / BBS'],
        'Yamaji H et al. JACC 2001; ESC 2023 SCA', 'Non è uno STEMI classico: occlusione acuta del tronco non esclusa → coronarografia urgente se instabile (ESC 2023).');
    }

    // 2) ANTERIORE (IVA) e LATERALE ALTA
    const saf = up('I', 0.5) && (up('aVL', 0.5) || !has('aVL')) && up('V2', 1) && (dn('III', 0.5) || dn('aVF', 0.5)) && ['V3', 'V4', 'V5'].filter(l => up(l, 2)).length <= 1;
    if (ant.length >= 2 || (ant.length >= 1 && (lat.length >= 1 || trig.indexOf('distorsione') >= 0 || trig.indexOf('formula-iva') >= 0 || trig.indexOf('dewinter') >= 0))) {
      let prox = 0; const pm = [];
      if (up('aVR', 0.5)) { prox++; pm.push('STE in aVR ' + f1(st.aVR) + ' mm'); }
      if (up('V1', 2.5)) { prox++; pm.push('STE in V1 ' + f1(st.V1) + ' mm (> 2,5)'); }
      if (rbbb) { prox++; pm.push('BBDx (se nuovo: occlusione prossimale alla 1ª settale)'); }
      if (dn('V5', 1)) { prox++; pm.push('STD in V5'); }
      const infDn = ['II', 'III', 'aVF'].filter(l => dn(l, 1));
      if (infDn.length >= 2) { prox++; pm.push('STD inferiore reciproco (' + infDn.join(', ') + ')'); }
      if (lat.length) { prox++; pm.push('STE in ' + lat.map(l => l + ' ' + f1(st[l]) + ' mm').join(', ') + ' (territorio della 1ª diagonale: occlusione prossimale alla D1)'); }
      const infUp = ['II', 'III', 'aVF'].filter(l => up(l, 0.5));
      motivi.push('STE anteriore in ' + (ant.length ? ant.map(l => l + ' ' + f1(st[l]) + ' mm').join(', ') : 'V2–V3 (criteri OMI IVA)'));
      if (saf) {
        motivi.push('pattern «South African flag»: STE in I' + (has('aVL') ? ', aVL' : ' (aVL non letta)') + ', V2 con STD reciproco in III/aVF e STE scarso in V3–V5');
        return out('Anterolaterale alto', 'IVA prossimale alla 1ª diagonale oppure 1ª diagonale', has('aVL') ? 'media' : 'bassa', motivi.concat(pm.filter(x => !/diagonale/.test(x))),
          ['Ramo intermedio o marginale ottuso della circonflessa (STE I/aVL senza V2)', 'Aneurisma VS / pregresso IMA, pericardite (STE diffuso senza reciprocità)'],
          'Durant & Singh, Am J Emerg Med 2015; Engelen DJ et al. JACC 1999', 'Attivare la rete STEMI: coronarografia urgente.');
      }
      if (prox >= 1) {
        motivi.push.apply(motivi, pm);
        return out((lat.length ? 'Anterolaterale' : 'Anteriore') + ' (esteso)', 'IVA prossimale', conf(prox, 3, 1), motivi,
          ['IVA media (STE V2–V4 senza criteri prossimali)', 'Tronco comune (STE aVR > V1, STD diffuso)', 'Takotsubo (STE senza reciprocità, aVR con STD, V1 risparmiata)'],
          'Engelen DJ et al. JACC 1999; Zimetbaum & Josephson NEJM 2003; ESC 2023 SCA', 'Attivare la rete STEMI: coronarografia urgente.');
      }
      if (infUp.length >= 2) {
        motivi.push('STE anche inferiore (' + infUp.join(', ') + ') senza STD reciproco: IVA lunga che avvolge l\'apice («wrap-around»), occlusione dopo la 1ª diagonale');
        return out('Anteriore + inferiore (apicale)', 'IVA media/distale (IVA «wrap-around»)', 'media', motivi,
          ['Occlusione multivasale', 'Takotsubo (STE anteriore + inferiore, senza reciprocità)', 'Pericardite'], 'Birnbaum Y, Sclarovsky S et al.; Zimetbaum & Josephson NEJM 2003', 'Attivare la rete STEMI.');
      }
      motivi.push('nessun criterio di occlusione prossimale (aVR, V1 > 2,5 mm, BBDx, STD inferiore, STE I/aVL)');
      return out('Anteriore', 'IVA media (dopo la 1ª settale e la 1ª diagonale)', 'media', motivi,
        ['IVA prossimale con criteri non leggibili dalla foto', 'Takotsubo'], 'Engelen DJ et al. JACC 1999; Zimetbaum & Josephson NEJM 2003', 'Attivare la rete STEMI.');
    }

    // 3) INFERIORE: coronaria destra vs circonflessa
    if (inf.length >= 2 || (inf.length >= 1 && (trig.indexOf('aslanger') >= 0 || trig.indexOf('inf-avl') >= 0))) {
      motivi.push('STE inferiore in ' + inf.map(l => l + ' ' + f1(st[l]) + ' mm').join(', '));
      // punteggio CDx (Almansori 2010) + criteri classici (STE III > II, STD in I: Fiol 2004; Zimetbaum 2003)
      let sc = 0; const rc = [], cx = [];
      if (up('aVF', 1)) { sc += 1; }
      if (dn('aVL', 1)) { sc += 1; rc.push('STD in aVL ' + f1(st.aVL) + ' mm'); }
      if (dn('I', 0.5)) { sc += 2; rc.push('STD in I ' + f1(st.I) + ' mm'); }
      if (dn('V6', 0.5)) { sc += 1; rc.push('STD in V6'); }
      if (dn('V1', 0.5)) { sc -= 1; cx.push('STD in V1'); }
      if (dn('V3', 0.5)) { sc -= 1; cx.push('STD in V3'); }
      if (has('II') && has('III')) { if (st.III > st.II + 0.2) { sc += 1; rc.push('STE III (' + f1(st.III) + ') > II (' + f1(st.II) + ')'); } else if (st.II >= st.III) { sc -= 1; cx.push('STE II (' + f1(st.II) + ') ≥ III (' + f1(st.III) + ')'); } }
      if (up('I', 0.5) || up('aVL', 0.5)) { sc -= 1; cx.push('STE/isoelettrico in I/aVL'); }
      if (latV.length) { sc -= 1; cx.push('STE in ' + latV.join(', ')); }
      const rv = (v4r != null && v4r >= 1) || (up('V1', 0.5) && !dn('V2', 0.5));
      const post = postSTD.length >= 1 && ['V1', 'V2', 'V3'].some(l => dn(l, 1));
      if (post) motivi.push('estensione POSTERIORE: STD in ' + postSTD.join(', ') + ' (immagine speculare dello STE posteriore; V7–V9 consigliate)');
      if (sc >= 1) {
        motivi.push.apply(motivi, rc);
        if (cx.length) motivi.push('contro: ' + cx.join(', '));
        if (rv) motivi.push(v4r != null && v4r >= 1 ? 'STE in V4R ' + f1(v4r) + ' mm: infarto del VENTRICOLO DESTRO → CDx prossimale' : 'STE in V1 con V2 non sottoslivellata: possibile coinvolgimento del VD → registra V4R');
        return out('Inferiore' + (post ? '-posteriore' : '') + (rv ? ' + ventricolo destro' : ''), rv ? 'Coronaria destra PROSSIMALE (prima dei rami del VD)' : 'Coronaria destra (CDx)', conf(sc, 3, 1), motivi,
          ['Circonflessa in circolo dominante sinistro', post ? 'CDx dominante con ramo posterolaterale vs Cx' : 'Cx'],
          'Zimetbaum & Josephson NEJM 2003; Fiol M et al. Am J Cardiol 2004; Almansori M et al. Can J Cardiol 2010', rv ? 'Rete STEMI; con IMA del VD evitare nitrati/diuretici, carico di liquidi se ipoteso (ESC 2023).' : 'Attivare la rete STEMI.');
      }
      motivi.push.apply(motivi, cx);
      if (rc.length) motivi.push('a favore della CDx: ' + rc.join(', '));
      return out('Inferiore' + (post ? '-posteriore' : '') + (latV.length || up('I', 0.5) ? '-laterale' : ''), 'Arteria circonflessa (Cx)', conf(-sc, 3, 1), motivi,
        ['Coronaria destra (STE III > II, STD in I/aVL)', 'CDx dominante'], 'Zimetbaum & Josephson NEJM 2003; Fiol M et al. Am J Cardiol 2004; Almansori M et al. Can J Cardiol 2010', 'Attivare la rete STEMI.');
    }

    // 4) POSTERIORE ISOLATO (STD massimo in V1–V4 senza STE inferiore)
    if (postSTD.length >= 2 && (trig.indexOf('stdmax-v14') >= 0 || trig.indexOf('stemi-post') >= 0 || trig.length)) {
      motivi.push('STD massimo in V1–V4 (' + postSTD.map(l => l + ' ' + f1(st[l]) + ' mm').join(', ') + ') senza STE inferiore: OMI posteriore');
      return out('Posteriore (infero-basale)', 'Arteria circonflessa (o CDx dominante, ramo posterolaterale)', 'bassa', motivi,
        ['Ischemia subendocardica anteriore (NSTEMI)', 'IVD / BBDx (STD secondario)'], 'Meyers HP et al. JAHA 2021; Zimetbaum & Josephson NEJM 2003', 'Registra V7–V9; trattare come OMI (ACC 2022 ECDP).');
    }

    // 5) LATERALE (I, aVL, V5–V6) senza anteriore
    if (lat.length + latV.length >= 2) {
      motivi.push('STE laterale in ' + lat.concat(latV).map(l => l + ' ' + f1(st[l]) + ' mm').join(', '));
      return out(lat.length && !latV.length ? 'Laterale alto' : 'Laterale', lat.length && !latV.length ? '1ª diagonale, ramo intermedio o marginale ottuso (Cx)' : 'Circonflessa (marginale ottuso) o diagonale', 'bassa', motivi,
        ['Pericardite (STE diffuso, PR sottoslivellato)'], 'Zimetbaum & Josephson NEJM 2003; Durant & Singh 2015', 'Attivare la rete STEMI se criteri soddisfatti.');
    }
    return null;

    function out(territorio, arteria, confidenza, mot, ddx, fonti, azione) {
      return { territorio, arteria, confidenza, motivi: mot, dd: ddx, fonti, azione, breve: territorio + ' – arteria probabile: ' + arteria + ' – confidenza ' + confidenza };
    }
  }

  const API = { localizza };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.ECGCulprit = API;
})(typeof window !== 'undefined' ? window : this);
