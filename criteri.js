/* =====================================================================
   ECGcheck — Pagina «Criteri»: testo di consultazione (offline)
   Tabelle sinottiche con fonte e data di ogni sezione.
   Revisione: 22/12/2026 (criteri 2026.12.22b; 1.8.3: modulo «Onda T» con classificazione automatica)
   ===================================================================== */
(function (root) {
  'use strict';
  const T = (head, rows) => '<div class="lead-table-wrap"><table class="crit-t"><thead><tr>' + head.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';

  const SEZIONI = [
    {
      id: 'ivs', titolo: 'Ipertrofia ventricolare sinistra e destra', data: '11/2026',
      fonte: 'Hancock EW et al. AHA/ACCF/HRS 2009 Part V (Circulation 2009;119:e251); Peguero JG et al. JACC 2017;69:1694; Armstrong EJ et al. Am J Cardiol 2012;110:977',
      html: '<p>I criteri di voltaggio hanno <b>bassa sensibilità</b> (20–60%) e buona specificità (85–95%); l\'ecocardiogramma resta il riferimento. Valori in mm a 10 mm/mV.</p>' +
        T(['Criterio IVS', 'Definizione', 'Soglia'], [
          ['Sokolow-Lyon', 'S V1 + R V5 o V6 (la maggiore)', '≥ 35 mm'],
          ['Sokolow (aVL)', 'R aVL', '≥ 11 mm'],
          ['Cornell (voltaggio)', 'R aVL + S V3', '> 28 mm uomo; > 20 mm donna'],
          ['Prodotto di Cornell', '(R aVL + S V3 [+ 6 mm nella donna]) × durata QRS', '> 2440 mm·ms'],
          ['Peguero-Lo Presti', 'S più profonda in qualunque derivazione + S V4', '≥ 28 mm uomo; ≥ 23 mm donna'],
          ['Romhilt-Estes (punteggio)', 'Voltaggio 3, strain 3 (1 se digitale), PTFV1 3, asse ≤ −30° 2, QRS ≥ 90 ms 1, intrinsecoide V5–V6 ≥ 50 ms 1', '5 = IVS; 4 = probabile'],
          ['Strain', 'ST sottoslivellato discendente e T asimmetrica negativa in V5–V6, I, aVL, discordante al QRS', 'aumenta la specificità']
        ]) +
        '<p><b>IVS e ischemia</b>: in V1–V3 lo STE discordante alla S profonda è atteso; è sproporzionato (sospetto OMI) se STE/S ≥ 25% (Armstrong 2012). Lo STD con R dominante in V5–V6 è secondario (strain).</p>' +
        T(['Criterio IVD (adulto)', 'Soglia'], [
          ['R V1', '≥ 7 mm'], ['R/S in V1', '> 1 (R ≥ S)'], ['R V1 + S V5/V6', '> 10,5 mm'], ['qR in V1', 'presente'], ['R/S in V5–V6', '< 1'], ['Asse', '≥ +90° (+110° più specifico)'], ['Strain destro', 'STD/T negative V1–V3'], ['P polmonare', 'P in II ≥ 2,5 mm']
        ]) + '<p class="hint">DD della R alta in V1: IMA posteriore, BBDx, WPW, cardiomiopatia ipertrofica, distrofia muscolare, destrocardia, posizionamento errato.</p>'
    },
    {
      id: 'omi', titolo: 'STEMI, OMI e STEMI-equivalenti', data: '11/2026',
      fonte: 'IV UDMI (Thygesen 2018, Eur Heart J 2019;40:237) – soglie di STE invariate nella V UDMI (Mills et al., Eur Heart J 2026;47:5911, capitolo 13 e tabella 5); ESC 2023 SCA; ACC 2022 ECDP (Kontos); ACC/AHA 2025 SCA; Meyers JAHA 2021; Smith Ann Emerg Med 2012; Di Marco JAHA 2020; Driver J Electrocardiol 2017',
      html: '<p>Il paradigma <b>OMI/NOMI</b> (occlusione coronarica acuta vs non occlusione) supera la dicotomia STEMI/NSTEMI: circa il 25–30% delle occlusioni non soddisfa i criteri di STE. In presenza di sintomi i pattern seguenti vanno trattati come STEMI.</p>' +
        T(['Derivazioni', 'Soglia STE al punto J (2 contigue)'], [
          ['V2–V3 uomo ≥ 40 anni', '≥ 2 mm'], ['V2–V3 uomo < 40 anni', '≥ 2,5 mm'], ['V2–V3 donna (ogni età)', '≥ 1,5 mm'], ['Altre derivazioni', '≥ 1 mm'],
          ['V7–V9 (posteriori)', '≥ 0,5 mm (≥ 1 mm uomo < 40 a)'], ['V3R–V4R (VD)', '≥ 0,5 mm (≥ 1 mm uomo < 30 a)'], ['STD (nuovo)', '≥ 0,5 mm orizzontale/discendente in 2 contigue'], ['T negativa (nuova)', '≥ 1 mm in 2 contigue con R prominente o R/S > 1']
        ]) +
        T(['STEMI-equivalente / OMI', 'Criteri ECG', 'Significato'], [
          ['STDmax V1–V4 (Meyers 2021)', 'STD massimo in V1–V4 (non in V5–V6), spesso R alte e T positive in V2–V3', 'OMI posteriore (spec. ~97%): registrare V7–V9'],
          ['Posteriore', 'STE V7–V9 ≥ 0,5 mm', 'circonflessa / CDx postero-laterale'],
          ['VD', 'STE V4R ≥ 0,5–1 mm; STE V1 con STE inferiore', 'evitare nitrati e diuretici'],
          ['de Winter', 'STD ascendente 1–3 mm al J in V1–V6 che prosegue in T alte e simmetriche; ± STE aVR', 'IVA prossimale (~2%)'],
          ['T iperacute', 'T larghe alla base, simmetriche, voluminose rispetto al QRS', 'fase precoce di occlusione'],
          ['Wellens A / B', 'T bifasiche (+/−) / negative profonde simmetriche in V2–V3, senza Q, R conservate, paziente spesso asintomatico', 'IVA critica riperfusa: coronarografia, NO test da sforzo'],
          ['Aslanger', 'STE isolato in III, STD V4–V6 con T positiva, V1 > V2, nessun STD V2', 'IMA inferiore + malattia multivasale'],
          ['South African flag', 'STE I, aVL, V2 con STD in III (± aVF)', 'D1 / marginale'],
          ['Inferiore + aVL', 'STE inferiore anche < 1 mm con STD reciproco in aVL', 'raro in pericardite / ripolarizzazione precoce'],
          ['aVR + STD diffuso', 'STE aVR ≥ 1 mm con STD ≥ 1 mm in ≥ 6–8 derivazioni', 'ischemia subendocardica diffusa (TC/3 vasi): NSTEMI alto rischio, non occlusione'],
          ['Distorsione terminale QRS', 'assenza di S e di onda J in V2 o V3 con STE anteriore (Lee/Smith 2016); dalla foto proposta solo con ST ≥ 1,5 mm o ≥ 25% della R nella derivazione senza S e ST alla soglia di STEMI in V2–V4 (l\'onda J non è visibile): S assente con R alta e ST ~1 mm = transizione precoce, solo nota (1.9.3)', 'IVA (esclude variante normale)'],
          ['Formula a 4 variabili', '0,052·QTcB − 0,151·QRSV2 − 0,268·RV4 + 1,062·STE60V3', '≥ 18,2 → occlusione IVA (sens. 83%, spec. 88%)'],
          ['Formula semplificata di Aslanger', '(RV4 + QRSV2) − (QT in mm + STE60V3)', '< 12 → occlusione IVA']
        ]) +
        T(['BBSx / ritmo stimolato', 'Criterio', 'Note'], [
          ['Sgarbossa originale', 'STE concordante ≥ 1 mm (5 p); STD concordante ≥ 1 mm V1–V3 (3 p); STE discordante ≥ 5 mm (2 p)', '≥ 3 punti: specifico, poco sensibile'],
          ['Smith-modified Sgarbossa', 'sostituisce il 3° criterio con STE discordante / S ≥ 0,25', 'sens. 80–91%, spec. 90–99%; validato anche nel ritmo da PM (VD)'],
          ['Barcellona (2020)', 'deviazione ST concordante ≥ 1 mm in qualunque derivazione, oppure discordante ≥ 1 mm con max(R|S) ≤ 6 mm', 'solo BBSx; validazione esterna limitata']
        ])
    },
    {
      id: 'arteria', titolo: 'Arteria colpita probabile (localizzazione ECG dell\'occlusione)', data: '11/2026',
      fonte: 'Zimetbaum PJ, Josephson ME. N Engl J Med 2003;348:933-940; Engelen DJ et al. JACC 1999;34:389-395; Fiol M et al. Am J Cardiol 2004;94:709-714; Almansori M et al. Can J Cardiol 2010;26:293-296; Nair R, Glancy DL. Chest 2002;122:134-139; Durant E, Singh A. Am J Emerg Med 2015; Yamaji H et al. JACC 2001;38:1348; ESC 2023 SCA',
      html: '<p>Modulo <b>culprit.js</b> (1.5.8): per ogni STEMI/OMI l\'app propone territorio, arteria probabile e una <b>confidenza alta/media/bassa</b> (numero di criteri concordi), con motivazione e diagnosi differenziale. Nessuna percentuale inventata: dominanza coronarica, IVA «wrap-around», collaterali e malattia multivasale modificano la localizzazione; il riferimento resta la coronarografia.</p>' +
        T(['Territorio', 'Criteri ECG', 'Arteria probabile'], [
          ['Anteriore + aVR/V1 > 2,5 mm/BBDx/STD inferiore/STE aVL', 'occlusione prima della 1ª settale/diagonale (Engelen 1999)', 'IVA prossimale'],
          ['Anteriore V2–V4 senza criteri prossimali', '—', 'IVA media'],
          ['Anteriore + inferiore senza STD reciproco', 'IVA lunga che avvolge l\'apice', 'IVA media/distale («wrap-around»)'],
          ['STE I, aVL, V2 con STD III («South African flag»)', 'STE scarso in V3–V5', '1ª diagonale o IVA prossimale alla D1'],
          ['Inferiore con STE III > II, STD I e aVL', 'STD in I: Se 84%, Sp 60%; STE III > II: Se 86%, Sp 52% (Almansori 2010, n = 710)', 'Coronaria destra'],
          ['Inferiore + STE V1 o V4R ≥ 1 mm', 'infarto del ventricolo destro', 'CDx prossimale'],
          ['Inferiore con STE II ≥ III, STE I/aVL/V5–V6, STD V1–V3', '—', 'Circonflessa'],
          ['STD massimo in V1–V4 senza STE inferiore', 'OMI posteriore (V7–V9)', 'Circonflessa o CDx dominante'],
          ['STE aVR ≥ 1 mm con STD in ≥ 6–8 derivazioni', 'aVR > V1 depone per tronco comune', 'Tronco comune / multivasale (ischemia subendocardica)']
        ]) + '<p class="hint">Punteggio CDx di Almansori (2010): STE aVF > 1 mm +1; STD aVL > 1 mm +1; STD in I +2; STD in V6 +1; STD in V1 −1; STD in V3 −1 (alto > 2, medio 1–2, basso ≤ 0). L\'app aggiunge +1 per STE III > II e −1 per STE II ≥ III, STE I/aVL o V5–V6.</p>'
    },
    {
      id: 'ondat', titolo: 'Onda T: classificazione automatica (normale, variante, aspecifiche, patologiche, iperacute, secondarie) e calcolatore «Onda T»', data: '12/2026',
      fonte: 'Rautaharju PM et al. AHA/ACCF/HRS 2009 Part IV (Circulation 2009;119:e241); Thygesen K et al. IV UDMI 2018 (Eur Heart J 2019;40:237); Meyers HP, Smith SW et al. JACC Adv 2025;4:102120 (doi:10.1016/j.jacadv.2025.102120) e JACC 2025 (ACC.25, doi:10.1016/S0735-1097(25)02430-1); Koechlin L et al. Ann Emerg Med 2023;82:194-202; Kontos MC et al. ACC 2022 ECDP; de Winter NEJM 2008; de Zwaan Am Heart J 1982; Sharma S, Drezner JA et al. criteri internazionali dell\'ECG dell\'atleta (Eur Heart J 2018; Br J Sports Med 2017) e IC25 (2025 International Summit, analisi ACC 10/2026); Mansouri MH et al. ARYA Atheroscler 2021 (TV1 > TV6); Kosuge JACC 2010; Marcus Circulation 2010; Corrado Int J Cardiol 2020; Montague CJASN 2008; Macfarlane JACC 2015; Ommen Circulation 2024 (CMI); ESC 2023 ACS; ESC 2025 Pericarditi',
      html: '<p><b>MODULO «ONDA T» (1.8.3)</b>: nella schermata iniziale e nel referto l\'onda T viene classificata automaticamente con la spiegazione, una tabella per derivazione (ampiezza, rapporto T/QRS, forma, posizione del picco, giudizio), i segni da confrontare, la diagnosi differenziale e le azioni. Le classi sono valutate in quest\'ordine di priorità:</p>' +
        T(['Classe', 'Criteri (ECGcheck)', 'Significato'], [
          ['T iperacute', 'T voluminose e simmetriche in ≥ 2 derivazioni contigue (regola morfologica o di ampiezza, sotto), pattern de Winter o T iperacute indicate', 'OMI-equivalente: ECG seriati, troponina, valutazione immediata'],
          ['T patologiche', 'T negative ≥ 1 mm in ≥ 2 contigue con R prominente (IV UDMI); T negative INFERIORI (II ≤ −1 mm con III o aVF ≤ −1 mm, anche con QRS inferiori rS: con II negativa III e aVF non sono più «variabili»; 1.9.2); T negative anteriori V2–V4 con QRS stretto; Wellens A/B; T negative profonde (≥ 5 mm) o giganti (≥ 10 mm); iperkaliemia; onde U; digitale; sovraccarico destro; Brugada', 'ischemia/riperfusione o altra causa specifica (vedi tabella delle T negative)'],
          ['Alterazioni secondarie', 'QRS ≥ 120 ms, BBS, BBDx, stimolazione, WPW, strain da IVS', 'T discordanti al QRS attese; con BBS/stimolazione una T concordante può essere primaria (Smith-Sgarbossa)'],
          ['Alterazioni aspecifiche', 'T piatte (±1 mm; ±0,5 mm dalla foto) o basse (< 10% della R) in ≥ 2 tra I, II, V4–V6 (aVL solo a supporto), T negative minori isolate, ST minore, senza causa specifica', 'reperto aspecifico (sezione ST-T)'],
          ['Variante normale', 'T ampie in V2–V4 (≥ 70% del limite superiore) ma asimmetriche e proporzionate al QRS (T/QRS < 0,75); ripolarizzazione precoce senza rischio; T negative V1–V3 sotto i 16 anni', 'vagotonia, giovani, atleti'],
          ['T normale', 'positiva in I, II, V3–V6; negativa in aVR; variabile in aVL, III, V1; ampiezza nei limiti; T ≥ 10% della R; asimmetrica', '—'],
          ['Non valutabile', 'T lette in < 8 derivazioni o lettura insufficiente', 'completa le T nella scheda Derivazioni']
        ]) +
        T(['Valori normali dell\'onda T (adulto)', 'Valore', 'Fonte'], [
          ['Polarità', 'positiva in I, II, V3–V6; negativa in aVR; variabile in aVL, III, V1 (e aVF con QRS negativo; V2 negativa isolata ammessa)', 'AHA/ACCF/HRS 2009 parte IV'],
          ['Ampiezza massima in V2', 'uomo 1,0–1,4 mV (fino a 1,6 mV tra 18 e 29 anni); donna 0,7–1,0 mV; ≈ 25% più bassa nella donna, diminuisce con l\'età', 'AHA 2009; Gambill J Electrocardiol 1995'],
          ['T piatta / bassa', 'tra −1 e +1 mm (I, II, aVL con R > 3 mm, V4–V6) / < 10% della R', 'AHA 2009; Minnesota Code 4-x, 5-x'],
          ['Forma', 'asimmetrica: salita lenta, discesa rapida (picco ≈ 70–80% dell\'intervallo J–fine T); simmetrica ≤ 67%', 'Meyers/Smith 2025'],
          ['Asse della T / angolo QRS-T', '+15°/+75°; angolo ≤ 45° (vedi sezione ST-T)', 'Kors 1998; Chua 2016'],
          ['T negative normali (criteri dell\'atleta)', 'limitate a V1–V2; V1–V3 sotto i 16 anni (pattern giovanile); V1–V4 precedute da sopraslivellamento del punto J/ST (ripolarizzazione precoce anteriore); anormali se ≥ 1 mm in ≥ 2 contigue escluse aVR, III e V1. Criteri internazionali 2026 (IC25, testo definitivo atteso; anteprima ACC 29/10/2026): T negative V1–V3 nella donna ≥ 16 anni «possono richiedere valutazione», «ripolarizzazione precoce anteriore dell\'atleta» (AERP) al posto del pattern «dell\'atleta di origine africana», qualunque T negativa laterale da valutare (I, aVL + V5/V6 = approfondimento)', 'Sharma/Drezner 2017; IC25 2025; Vardar U, Chung EH, ACC Expert Analysis 29/10/2026'],
          ['T in V1 > T in V6', '«perdita del bilanciamento precordiale» (Marriott): Sp 84–96%, Se 16–73% per coronaropatia; significativa se NUOVA; anche IVS, BBS, elettrodi mal posizionati', 'Mansouri 2021; Barthwal 1993; Nalbantgil'],
          ['Sola ampiezza', 'T oltre il 95° percentile NON è utile per la diagnosi di IMA', 'Koechlin, Ann Emerg Med 2023']
        ]) +
        T(['Regola morfologica delle T iperacute (1.8.3, OPERATIVA, non validata)', 'Valore'], [['Misure (dal battito letto)', 'area della T dal punto J alla fine / ampiezza totale del QRS (ms); posizione del picco nell\'intervallo J–fine T'], ['Per derivazione', 'T ≥ 2 mm (periferiche) / ≥ 3 mm (precordiali); T/QRS ≥ 0,75; area/QRS ≥ 80 ms; picco ≤ 67% (≤ 72% dalla foto: la tangente anticipa la fine della T); non bifasica; non aVR né V1'], ['Per ECG', '≥ 2 derivazioni contigue; QRS ≤ 110 ms; niente BBS/stimolazione/WPW/IVS'], ['Taratura', 'OMI anteriore (caso 18) riconosciuto; nessun falso positivo sulle T alte da variante (casi 1, 19, 25, 28, 29) a 1800–3200 px'], ['Esito', '«Possibili onde T iperacute – OMI da escludere» (sospetto, mai «OMI positivo»)'], ['Regola di ampiezza (1.9.5)', 'T/QRS ≥ 1,0 nelle precordiali (T ≥ 6 mm) o ≥ 0,75 nelle periferiche (T ≥ 2,5 mm) in 2 contigue; con la morfologia letta (foto/PDF) una T ASIMMETRICA (picco > 72% di J–fine T dalla foto, > 67% dal PDF) non conta → reperto informativo «T ampie rispetto al QRS ma asimmetriche» (Daily ECG 35: QRS piccolo in V2–V3 con STE diffuso, falso STEMI anterolaterale a 1700 px)']]) +
        '<p>Le <b>T iperacute</b> sono un OMI-equivalente (ACC 2022 ECDP): T <b>voluminose rispetto al QRS</b> (area/ampiezza), <b>larghe alla base</b> e <b>simmetriche</b>, in ≥ 2 derivazioni contigue, spesso con reciprocità e ST «dritto». Esiste una definizione oggettiva pubblicata (Meyers HP, Simančík F, … Smith SW. JACC Adv 2025;4(10):102120): punteggio HATW 0–1 da regressione logistica a due componenti (area della T / ampiezza del QRS e simmetria della T), positivo con <b>media ≥ 0,7 in 2 derivazioni contigue</b> (validazione senza criteri di STEMI: specificità 98,4%, sensibilità 20,7%, LR+ 12,5). Derivazioni eleggibili: non aVR né V1, QRS ≤ 110 ms, QRS totale ≥ 1 mm, T positiva ≥ 1 mm, salita e discesa della T ≥ 40 ms ciascuna. I <b>coefficienti per derivazione compaiono solo nell\'equazione grafica della figura 2</b> (verifica del 28/12/2026): ECGcheck applica gli stessi criteri di eleggibilità con soglie OPERATIVE dichiarate come non validate e propone solo «sospetto – verifica».</p>' +
        T(['Studio', 'Definizione', 'Accuratezza', 'Limiti'], [
          ['Meyers, Smith et al. JACC Adv 2025', 'area della T / ampiezza del QRS + simmetria (picco→fine vs inizio→picco), ≥ 2 contigue, punteggio medio ≥ 0,7; QRS < 110 ms', 'senza STEMI (n = 1300): Sp 98,4%, Se 20,7%, VPP 47,4%, LR+ 12,5', 'retrospettivo, 5 centri; soglie per derivazione non pubblicate; esclusi QRS ≥ 110 ms'],
          ['Meyers et al. JACC 2025 (abstract ACC.25)', 'area T/QRS con soglie per derivazione + simmetria (picco ≤ 67% di J–T)', 'Se 37%, Sp 98% (tutti); Se 23%, Sp 98% senza STEMI', 'abstract; validazione prospettica necessaria'],
          ['Ann Emerg Med 2023;82:194', 'sola AMPIEZZA della T > 95° percentile per derivazione', 'NON utile (LR+ significativi solo in III, aVR, V1)', 'la sola ampiezza non basta']
        ]) +
        T(['Regola di ampiezza ECGcheck (1.5.0, NON validata)', 'Valore'], [['Periferiche (escl. aVR)', 'T ≥ 2,5 mm e T/(R+|S|) ≥ 0,75'], ['Precordiali', 'T ≥ 6 mm e T/(R+|S|) ≥ 1,0'], ['Condizioni', '≥ 2 contigue; QRS < 110 ms; niente BBS/pacing/WPW/IVS'], ['Esito', '«Possibili T iperacute – OMI da escludere» (mai «OMI positivo»)']]) +
        T(['T alte: diagnosi differenziale', 'Elementi distintivi'], [
          ['T iperacute (OMI)', 'larghe alla base, simmetriche, sproporzionate al QRS, reciprocità (aVL nelle inferiori), evoluzione dinamica'],
          ['Iperkaliemia', 'strette, appuntite «a tenda», base stretta; P piatte, QRS largo; l\'ECG può essere normale con K alto'],
          ['Ripolarizzazione precoce', 'notch/slur del J, ST concavo, R alte, T proporzionate, stabile nel tempo'],
          ['IVS', 'T proporzionate a QRS ampi; strain laterale'],
          ['BBS / pacing', 'T discordanti al QRS (secondarie): usare Sgarbossa-Smith/Barcellona'],
          ['Vagotonia / giovani', 'bradicardia, T alte in V2–V4 con QRS ampi, nessun sintomo'],
          ['de Winter', 'STD ascendente 1–3 mm al J in V1–V6 con T alte simmetriche (± STE aVR): occlusione IVA prossimale']
        ]) +
        T(['T negative/bifasiche', 'Ischemiche', 'Non ischemiche'], [
          ['Morfologia', 'simmetriche, profonde, in un territorio coronarico; Wellens A (bifasiche +/− V2–V3) e B (negative profonde V2–V3) dopo dolore risolto, R conservate, senza Q', 'asimmetriche (strain), giganti ≥ 10 mm V4–V6 (CMI apicale), diffuse con T+ in aVR e senza T− in V1 (Takotsubo)'],
          ['Pseudonormalizzazione', 'T prima negative che diventano positive durante il dolore = riocclusione', '—'],
          ['Altre cause', 'riperfusione (anche dopo PCI/trombolisi)', 'miocardite/pericardite (3° stadio), EP (V1–V4 + III, tachicardia), memoria cardiaca (pacing, BBS intermittente, WPW), eventi cerebrali (giganti e larghe, QT lungo), ARVC (V1–V3 > 14 anni senza BBDx), pattern giovanile (< 16 anni), ipoK (U), farmaci, secondarie (BB, IVS, pacing)'],
          ['Normali', '—', 'T negative isolate in aVR, V1 e III'],
          ['Post-cardiochirurgia', 'T iperacute/STE in un territorio di bypass = occlusione del graft', 'T negative diffuse frequenti nei primi giorni (pericardite, edema, ipotermia): confronto con ECG pre/post-operatori']
        ]) + '<p class="hint">Il calcolatore (scheda Calcoli → Onda T) usa i valori della scheda Derivazioni, chiede simmetria/base larga e il contesto, mostra i passi, gli elementi a favore e contro e una conclusione prudente; «Riporta nel referto» imposta i pattern T iperacute/Wellens.</p>'
    },
    {
      id: 'peric', titolo: 'Pericardite acuta e pericardite vs OMI', data: '11/2026',
      fonte: 'Schulz-Menger J, Collini V et al. 2025 ESC Guidelines myocarditis and pericarditis (Eur Heart J 2025;46:3952-4041); Imazio M, Collini V et al. Trends Cardiovasc Med 2026;36:317; Bischof JE, Smith SW et al. Am J Emerg Med 2016; Witting MD et al. J Emerg Med 2020; Porela P et al. Ann Noninvasive Electrocardiol 2012;17:141; Ginzton LE, Laks MM. Circulation 1982;65:1004',
      html: '<p>Diagnosi ESC 2025: ≥ 2 tra dolore pericarditico, sfregamento, <b>STE diffuso di nuova insorgenza o sottoslivellamento del PR</b>, versamento pericardico (nuovo o in aumento); supportivi: PCR/VES, imaging (RM). Stadi ECG di Spodick: I STE diffuso concavo + PR sottoslivellato; II normalizzazione; III T negative; IV normalizzazione.</p>' +
        T(['Elemento', 'Pericardite', 'OMI'], [
          ['Distribuzione STE', 'diffusa, non territoriale (anche I, II, aVL, aVF, V2–V6)', 'territoriale'],
          ['Reciprocità', 'solo aVR (± V1)', 'STD reciproco (aVL nell\'inferiore, III nel laterale)'],
          ['STD in aVL', 'raro', 'molto frequente nell\'IMA inferiore (sensibile)'],
          ['STE III > II', 'raro', 'tipico dell\'occlusione CDx'],
          ['PR', 'sottoslivellato (II, aVF, V4–V6), sopraslivellato in aVR', 'di solito normale (l\'infarto atriale è raro)'],
          ['Morfologia ST', 'concava', 'convessa / rettilinea, T iperacute'],
          ['Onde Q, QT', 'assenti; QT normale', 'Q possibili; QT spesso più lungo'],
          ['Segno di Spodick', 'pendenza discendente del TP', '—'],
          ['ST/T in V6', '≥ 0,25 (vs ripolarizzazione precoce)', '—']
        ]) + '<p class="hint">Post-cardiochirurgia: lo STE diffuso è frequente (pericardite post-pericardiotomica); un STE regionale nuovo con reciprocità richiede sempre di escludere l\'IMA tipo 5/procedurale (V UDMI: "procedure-related MI").</p>' +
        '<p><b>ESC 2025 (aggiornamento):</b> pericardite definita = presentazione tipica (di solito dolore toracico pleuritico) + almeno 2 criteri di supporto tra sfregamento pericardico, alterazioni ECG, <b>PCR elevata</b>, versamento nuovo o in aumento, <b>infiammazione pericardica alla RM</b> (edema/LGE); «possibile» con un solo criterio. Nuovo termine ombrello: sindromi miopericardiche infiammatorie (IMPS).</p>' +
        T(['Segno ECG (lettura automatica 1.7.0)', 'Pericardite', 'STEMI', 'Fonte'], [
          ['Segno di Spodick (TP discendente)', '29% (IC 16–45)', '5% (IC 3–10)', 'Witting 2020 (42 pericarditi, 165 STEMI)'],
          ['PR sottoslivellato (≥ 0,5 mm) in qualunque derivazione', 'sens. 88%', 'spec. 78% per miopericardite vs STEMI', 'Porela 2012'],
          ['STD fuori da V1/aVR', 'raro', 'OR 31 per STEMI', 'Witting 2020'],
          ['STE III > II', 'raro', 'OR 21 per STEMI', 'Witting 2020'],
          ['PR non sottoslivellato', '—', 'OR 12 per STEMI', 'Witting 2020'],
          ['Qualunque STD in aVL (STE inferiore)', '0/49', '154/154', 'Bischof 2016'],
          ['ST/T in V6 ≥ 0,25 (ST all\'inizio / ampiezza della T)', 'pericardite', 'ripolarizzazione precoce < 0,25', 'Ginzton & Laks 1982 (19 vs 20 casi)']
        ])
    },
    {
      id: 'ddx-ste', titolo: 'Diagnosi differenziale automatica del sopraslivellamento ST: STEMI/OMI – ripolarizzazione precoce – pericardite', data: '12/2026',
      fonte: 'ESC 2025 miocarditi/pericarditi; Macfarlane PW et al. JACC 2015;66:470; Ginzton & Laks 1982; Witting 2020; Porela 2012; Bischof 2016; Lee DH, Walsh B, Smith SW. Am J Emerg Med 2016;34:2182; Driver BE et al. J Electrocardiol 2017;50:561; Aslanger E et al. Am J Cardiol 2018;122:1303; IV UDMI 2018; V UDMI 2026 (Eur Heart J 2026)',
      html: '<p>Con STE ≥ 1 mm in ≥ 2 derivazioni il referto mostra il reperto «Diagnosi differenziale del sopraslivellamento ST» con una <b>tabella a tre ipotesi</b> (elementi a favore, contro, valutazione) e la conclusione più probabile. I segni sono letti dalla foto/PDF (proposte automatiche modificabili nella scheda Pattern) o inseriti a mano.</p>' +
        T(['Segno', 'Lettura automatica (1.7.0)', 'Prudenza'], [
          ['PR sottoslivellato / PR in aVR', 'livello del PR (40–8 ms prima del QRS) rispetto al TP (270–230 ms prima): ≤ −0,5 mm in ≥ 3 derivazioni (≥ 1 periferica e ≥ 1 precordiale); aVR ≥ +0,5 mm', 'solo con P riconosciute, PR ≤ 220 ms, TP non sovrapposto alla T precedente e STE presente (senza STE il valore non si distingue dal rumore)'],
          ['Segno di Spodick', 'TP: livello 40–70 ms dopo la fine della T meno livello prima della P ≥ 0,8 mm in ≥ 3 derivazioni', 'linea di base inclinata e T lunghe possono imitarlo'],
          ['Onda J (RP)', 'interruzione della branca discendente della R (notch/«spalla») ≥ 1 mm sopra la linea di base, seguita da nuova discesa, in ≥ 2 contigue inferiori/laterali (V1–V3 escluse)', 'lo slurring puro non è riconosciuto; QRS globale misurato nelle derivazioni senza onda J'],
          ['Forma dello ST', 'scostamento medio del tratto J → picco della T dalla retta che li unisce: concavo / rettilineo / convesso', 'solo con ST ≥ 0,8 mm e T più alta del J'],
          ['Formule IVA', 'formula a 4 variabili (≥ 18,2: sens. 89%, spec. 95%) e semplificata di Aslanger (< 12: sens. 87%, spec. 92%)', 'con R/S di V2–V4 lette come valori minimi → «non escludibile»']
        ]) +
        T(['Regola di sicurezza', 'Conclusione'], [
          ['Qualunque segno specifico di occlusione: reciprocità (fuori da aVR/V1), STD in aVL con STE inferiore, STE III > II, ST convesso, onde Q, T iperacute, distorsione terminale, formula positiva, pattern OMI', '<b>STEMI/OMI prevale</b>: la pericardite o la RP non lo declassano'],
          ['1.7.3 – Solo criteri di voltaggio di STEMI, nessun segno di occlusione, STE < 5 mm, ST concavo + almeno uno tra onde J, formula IVA negativa, PR alterato/Spodick con STE diffuso, STE sia in I sia in II con ≥ 3 territori', 'scheda Infarto <b>«STE senza segni di occlusione – non conclusivo»</b>: ripolarizzazione precoce / variante (o pericardite) più probabile, OMI non escluso; nessuna arteria né rete STEMI; ECG precedenti, troponina hs seriata, ECG seriati, ecocardiogramma'],
          ['1.8.0 – Onde J in ≥ 2 derivazioni inferolaterali lette dalla foto, STE < 3 mm e R di V4 o V5 ≥ 15 mm', 'basta una derivazione a ST concavo per applicare la regola 1.7.3 (<b>«non conclusivo»</b>); reciprocità, Q nuove, ST convesso o T iperacute la escludono sempre'],
          ['1.8.0 – STE < 2 mm con FA, flutter o ritmo irregolare e nessun segno forte di occlusione', '<b>«STEMI non escludibile»</b>: le onde atriali sovrapposte simulano o nascondono uno STE; ripetere l\'ECG (anche a frequenza più bassa) e misurare J su più battiti'],
          ['Solo criteri di voltaggio senza alcuno degli elementi sopra', 'STEMI (scheda Infarto «alto»)'],
          ['OMI non escludibile (valori incerti dalla foto)', 'pericardite e RP non vanno ipotizzate prima di aver escluso l\'occlusione'],
          ['Post-cardiochirurgia', 'pericardite post-pericardiotomica frequente, ma STE localizzato con reciprocità o Q nuove → escludere l\'occlusione di un graft (IM correlato a procedura, V UDMI 2026)']
        ])
    },
    {
      id: 'rp', titolo: 'Ripolarizzazione precoce e sindromi dell\'onda J', data: '11/2026',
      fonte: 'Macfarlane PW et al. JACC 2015;66:470; Nademanee K, Wilde AAM et al. J Arrhythm 2026;42:e70284 (consenso APHRS/JHRS, Shanghai score modificato); ESC 2022 VA',
      html: '<p><b>Pattern</b>: elevazione del punto J (Jp) ≥ 1 mm (0,1 mV) con notch o slurring terminale del QRS sulla branca discendente di una R prominente, in ≥ 2 derivazioni inferiori e/o laterali contigue (V1–V3 escluse). <b>Sindrome</b>: pattern + FV/TV polimorfa o arresto inspiegato.</p>' +
        T(['Caratteristica ad alto rischio', 'Commento'], [
          ['Localizzazione inferiore o infero-laterale', 'associata a morte improvvisa'], ['Jp ≥ 2 mm (0,2 mV)', 'rischio maggiore'], ['ST orizzontale / discendente dopo J', 'HR ~11 nel consenso 2026 (vs ascendente benigno)'], ['Variazioni dinamiche del J', 'pause, bradicardia, febbre'], ['Anamnesi di sincope aritmica / familiarità', '']
        ]) +
        T(['Shanghai score ERS modificato (2026)', 'Punti'], [
          ['Arresto inspiegato, FV o TV polimorfa documentata', '3'], ['Sincope sospetta aritmica', '2'], ['Sincope di meccanismo incerto', '1'],
          ['ER ≥ 0,2 mV in > 2 derivazioni inferiori/laterali con ST orizzontale/discendente', '2'], ['Variazioni dinamiche del J (≥ 0,1 mV)', '1,5'], ['J ≥ 0,1 mV in ≥ 2 inferiori/laterali', '1'],
          ['Holter: BEV a breve accoppiamento (R su T)', '2'], ['Familiare con ERS definita / ≥ 2 di 1° grado con pattern II.A', '2'], ['Familiare di 1° grado con pattern II.A', '1'], ['Morte improvvisa < 45 a in familiare', '0,5'],
          ['<b>Totale</b>', '≥ 5 probabile/definita; 3–4,5 possibile; < 3 non diagnostica (richiede ≥ 1 criterio ECG)']
        ]) +
        T(['Shanghai score Brugada modificato (2026)', 'Punti'], [
          ['Tipo 1 spontaneo (derivazioni standard o alte)', '3,5'], ['Tipo 1 indotto dalla febbre', '3'], ['Tipo 1 indotto da bloccante dei canali Na⁺', '2'],
          ['Arresto / FV / TV polimorfa', '3'], ['Respiro agonico notturno; sincope aritmica', '2'], ['Sincope di causa incerta', '1'],
          ['Familiare con BrS definita', '2'], ['Morte improvvisa sospetta in familiare', '1'], ['Morte improvvisa < 45 a con autopsia negativa', '0,5'], ['Variante SCN5A patogena/probabilmente patogena', '0,5'],
          ['<b>Totale</b>', '> 3,5 probabile/definita; 2–3 possibile; < 2 non diagnostica (≥ 1 criterio ECG obbligatorio)']
        ]) + '<p class="hint">Il pattern di Brugada tipo 1 (coved ≥ 2 mm seguito da T negativa in V1–V2, anche nel II–III spazio intercostale) spontaneo è diagnostico; il tipo 2 (saddle-back) non lo è. Le fenocopie (febbre, iperkaliemia, farmaci) vanno escluse.</p>'
    },
    {
      id: 'aritmie', titolo: 'Aritmie: modulo di diagnosi automatica (albero decisionale, catalogo, criteri) e tachicardia a QRS largo (TV vs TSV)', data: '12/2026',
      fonte: 'Surawicz B et al. AHA/ACCF/HRS 2009 parti II–III; Brugada J et al. ESC 2019 SVT (Eur Heart J 2020;41:655); Van Gelder IC et al. ESC 2024 FA; Zeppenfeld K et al. ESC 2022 VA (Eur Heart J 2022;43:3997); Kusumoto FM et al. ACC/AHA/HRS 2018 bradicardia; Glikson M et al. ESC 2021 pacing; Soar J et al. ERC 2025 ALS; Brugada P et al. Circulation 1991;83:1649; Vereckei A et al. Heart Rhythm 2008;5:89; Pava LF et al. Heart Rhythm 2010;7:922; Jastrzębski M et al. Europace 2016;18:578; Moccetti F et al. JACC Clin Electrophysiol 2022;8:831; Antzelevitch C et al. Europace 2017;19:665 (Shanghai); Nademanee K et al. J Arrhythm 2026;42:e70284 (APHRS, sindromi dell\'onda J)',
      html: '<p><b>MODULO «ARITMIE» (1.9.0)</b>: nella schermata iniziale, nel referto e nella pagina dedicata (menu ☰ → «Aritmie») il ritmo è classificato con un albero decisionale e ogni aritmia del catalogo ha uno stato (presente / probabile / possibile / esclusa / non valutabile) con i criteri e le fonti. La lettura automatica misura frequenza, regolarità, QRS, onde P prima del QRS, PR, extrasistoli, spike di stimolazione e i criteri della tachicardia a QRS largo; le onde P non condotte, dissociate o retrograde e le onde F/f vanno confermate sul tracciato (scheda Ritmo).</p>' +
        T(['Passo', 'Domanda', 'Conseguenza'], [
          ['1. Frequenza', '< 60, 60–100, > 100/min (ERC 2025)', 'bradiaritmie vs tachiaritmie'],
          ['2. QRS', '< 120 ms stretto, ≥ 120 ms largo', 'QRS largo in tachicardia = TV fino a prova contraria'],
          ['3. Regolarità', 'RR regolari, irregolarmente irregolari, regolarmente irregolari', 'FA; extrasistoli/Wenckebach/conduzione variabile'],
          ['4. Attività atriale', 'P sinusali, ectopiche, multiformi, retrograde, assenti, F, f', 'sede del pacemaker atriale'],
          ['5. Relazione P–QRS', '1:1, P bloccate, dissociazione, RP vs PR', 'BAV, dissociazione, TRNAV/TRAV/RP lungo']
        ]) +
        T(['Extrasistoli dalla foto', 'Regola della lettura automatica', 'Prudenza'], [
          ['Con pausa compensatoria (1.6.2)', 'battito sincrono in ≥ 60% delle derivazioni della colonna, prematuro (< 85% dell\'RR) e seguito da pausa (> 108%)', 'ventricolare se il QRS è diverso dai battiti di base in ≥ 75% delle derivazioni (≥ 50% con pausa compensatoria completa)'],
          ['Bigeminismo (1.9.3)', 'battiti prematuri alternati ai sinusali, accoppiamenti e pause coerenti', 'solo se il QRS è ventricolare in tutti'],
          ['Interpolata (1.9.5)', 'nessuna pausa: accoppiamento < 75% e ciclo successivo < 85% dell\'RR, somma 0,9–1,45 × RR, somma + ciclo seguente ≈ 2 RR (P sinusali in orario, PR del battito successivo allungato per conduzione retrograda occulta e poi recuperato); accoppiamento ≥ 400 ms e ≥ 90% del QT di base', 'sincrona in ≥ 3 derivazioni (≥ 50%); dichiarata solo se il QRS è ventricolare (diverso in ≥ 75% dei confronti, o in ≥ 2/3 con QRS ampio in ≥ 2 derivazioni). La FC è quella sinusale: l\'elettrocardiografo conta anche i QRS interpolati nella FC media dei 10 s (FC e QTc più alti)']
        ]) +
        T(['Tachicardia a QRS stretto', 'Criteri chiave'], [
          ['Tachicardia sinusale', 'P sinusali 1:1, > 100/min, inizio/fine graduali'],
          ['TRNAV tipica', 'P nascoste o pseudo-r′ V1 / pseudo-S inferiori, RP < 70 ms'],
          ['TRAV ortodromica', 'P retrograda con RP ≥ 70 ms e RP < PR; alternanza del QRS'],
          ['Tachicardia atriale / TRNAV atipica / PJRT', 'RP > PR (RP lungo)'],
          ['Flutter atriale', 'onde F 240–340/min, 2:1 a ~150/min'],
          ['Fibrillazione atriale', 'RR irregolarmente irregolari, nessuna P'],
          ['TA multifocale', '≥ 3 morfologie di P, PR variabile, > 100/min'],
          ['Tachicardia giunzionale (JET)', 'QRS stretti > 100/min con dissociazione AV']
        ]) +
        T(['Algoritmo (TV vs TSV)', 'Criteri (il primo positivo = TV)', 'Accuratezza'], [
          ['Brugada 1991', '1 assenza di RS in V1–V6 · 2 inizio R → nadir S > 100 ms · 3 dissociazione AV · 4 criteri morfologici in V1–V2 E V6', 'sens 98,7%, spec 96,5% (originale); ~75–85% nelle validazioni'],
          ['Vereckei aVR 2008', '1 R iniziale in aVR · 2 r o q iniziale > 40 ms · 3 incisura sulla discesa di un QRS negativo · 4 vi/vt ≤ 1', 'accuratezza 91,5% (originale)'],
          ['Pava 2010', 'R-wave peak time (primo cambio di polarità) in II ≥ 50 ms', 'sens 93%, spec 99% (originale)'],
          ['Basilea 2022', '≥ 2 su 3: clinica ad alto rischio (IMA, scompenso, ICD/CRT), tempo al primo picco > 40 ms in II e in aVR', 'sens 93%, spec 90% (validazione)'],
          ['VT score 2016', 'R iniziale V1, r > 40 ms V1/V2, S incisa V1, R iniziale aVR, RWPT II ≥ 50 ms, assenza di RS V1–V6 (1 punto ciascuno), dissociazione AV (2 punti)', '≥ 3 spec 99,6%; ≥ 4 spec 100%'],
          ['Wellens / altri', 'QRS > 140 ms (tipo BBDx) o > 160 ms (tipo BBS), asse −90°/±180°, concordanza precordiale, battiti di cattura/fusione', 'specifici, poco sensibili']
        ]) +
        T(['Criteri morfologici di Brugada (passo 4)', 'V1–V2', 'V6'], [
          ['Tipo BBDx (V1 positivo)', 'R monofasica, qR, R > R′ (orecchio sinistro più alto)', 'R/S < 1, QS'],
          ['Tipo BBS (V1 negativo)', 'r > 30 ms, inizio QRS → nadir S > 60 ms, S incisa', 'qR o QS']
        ]) +
        '<p class="hint"><b>Misure automatiche</b> (dalla foto, errore ± 10–20 ms): intervallo RS, tempo al primo picco (II, aVR), vi/vt in aVR, durata della r/q iniziale, incisura discendente della S, polarità iniziale, concordanza, asse. Un criterio spuntato o tolto a mano nella scheda Ritmo prevale. <b>TV idiopatiche</b>: fascicolare (BBDx + deviazione assiale, QRS 120–145 ms, RS 60–80 ms) e del tratto di efflusso (BBS + asse inferiore) sono proposte come morfologia compatibile, da confermare con l\'esclusione di cardiopatia strutturale. In caso di dubbio trattare come TV (ESC 2022); mai verapamil in una tachicardia a QRS largo di origine non accertata.</p>'
    },
    {
      id: 'bav', titolo: 'Blocchi atrioventricolari', data: '11/2026',
      fonte: 'Kusumoto FM et al. 2018 ACC/AHA/HRS bradicardia (Circulation 2019;140:e382); Glikson M et al. 2021 ESC Pacing e CRT (Eur Heart J 2021;42:3427)',
      html: T(['Tipo', 'Criteri ECG', 'Sede / gestione'], [
        ['BAV I grado', 'PR > 200 ms, ogni P condotta', 'di solito nodale; PR > 300 ms sintomatico può richiedere PM'],
        ['BAV II Mobitz I (Wenckebach)', 'PR che si allunga progressivamente fino a una P bloccata; RR che si accorciano; pausa < 2 RR', 'nodale, spesso benigno (vagale, farmaci, IMA inferiore)'],
        ['BAV II Mobitz II', 'PR costante, P bloccata improvvisa', 'infranodale (spesso QRS largo): indicazione a PM'],
        ['BAV 2:1', 'una P condotta e una bloccata; non distinguibile tra I e II', 'QRS largo, PR condotto normale e assenza di risposta all\'atropina suggeriscono sede infranodale'],
        ['BAV avanzato / alto grado', '≥ 2 P consecutive bloccate con alcune condotte', 'indicazione a PM'],
        ['BAV III grado', 'P e QRS indipendenti (dissociazione AV completa), frequenza atriale > ventricolare; scappamento giunzionale (QRS stretto, 40–60/min) o ventricolare (largo, 20–40/min)', 'PM (temporaneo se instabile)'],
        ['Dissociazione AV isoritmica', 'frequenza ventricolare ≥ atriale', 'non è un blocco']
      ]) + '<p class="hint">Post-cardiochirurgia (valvole aortica/mitralica, tricuspide): BAV avanzato/completo che persiste 5–7 giorni (ESC 2021) → PM definitivo.</p>'
    },
    {
      id: 'bb', titolo: 'Blocchi di branca, emiblocchi e blocco bifascicolare', data: '11/2026',
      fonte: 'Surawicz B et al. AHA/ACCF/HRS 2009 Part III (JACC 2009;53:976); Strauss DG et al. Am J Cardiol 2011;107:927; ESC 2021 Pacing/CRT',
      html: T(['Disturbo', 'Criteri (adulto)'], [
        ['BBDx completo', 'QRS ≥ 120 ms; rsr′, rsR′ o rSR′ in V1–V2 (R′ > r); S larga (≥ 40 ms o > R) in I e V6; tempo al picco R in V1 > 50 ms con V5–V6 normale'],
        ['BBDx incompleto', 'stessa morfologia con QRS 110–119 ms'],
        ['BBSx completo (AHA 2009)', 'QRS ≥ 120 ms; R larga e intaccata/impastata in I, aVL, V5–V6; assenza di q in I, V5–V6; tempo al picco R > 60 ms in V5–V6; ST-T discordante'],
        ['BBSx "vero" (Strauss)', 'QRS ≥ 140 ms uomo / ≥ 130 ms donna, QS o rS in V1–V2, notch/slur medio-QRS in ≥ 2 tra V1, V2, V5, V6, I, aVL (rilevante per la CRT)'],
        ['BBSx incompleto', 'QRS 110–119 ms, morfologia sinistra, tempo al picco R > 60 ms in V4–V6, assenza di q in I, V5–V6'],
        ['Ritardo IV aspecifico', 'QRS > 110 ms senza criteri di BBDx/BBSx'],
        ['Emiblocco anteriore sinistro', 'asse −45° / −90°; qR in aVL (tempo al picco R ≥ 45 ms), rS in II, III, aVF; QRS < 120 ms'],
        ['Emiblocco posteriore sinistro', 'asse +90° / +180°; rS in I e aVL, qR in III e aVF; QRS < 120 ms; diagnosi di esclusione (IVD, cuore verticale, IMA laterale)'],
        ['Blocco bifascicolare', 'BBDx + EAS oppure BBDx + EPS; con BAV I spesso detto "trifascicolare" (definizione impropria)'],
        ['Blocco di branca alternante', 'BBDx e BBSx su tracciati successivi o sullo stesso ECG: indicazione a PM (classe I)']
      ])
    },
    {
      id: 'tsv', titolo: 'Tachicardie da rientro: TRNAV e TRAV (WPW)', data: '11/2026',
      fonte: 'Brugada J et al. 2019 ESC SVT (Eur Heart J 2020;41:655); Page RL et al. 2015 ACC/AHA/HRS SVT; Kalbfleisch 1997 (RP)',
      html: '<p>Nelle tachicardie regolari a QRS stretto l\'intervallo <b>RP</b> (dall\'inizio del QRS alla P retrograda) orienta la diagnosi: RP corto < 70 ms → TRNAV tipica; RP ≥ 70 ms ma < PR → TRAV ortodromica; RP lungo (RP > PR) → tachicardia atriale, TRNAV atipica, PJRT.</p>' +
        T(['Elemento', 'TRNAV tipica (slow-fast)', 'TRAV ortodromica (via accessoria)'], [
          ['P retrograda', 'nascosta nel QRS o subito dopo: pseudo-r′ in V1, pseudo-S in II, III, aVF', 'separata dal QRS, nel tratto ST'],
          ['RP', '< 70 ms', '≥ 70 ms (RP < PR)'],
          ['Alternanza elettrica del QRS', 'rara', 'più frequente'],
          ['STD durante la tachicardia', 'possibile', 'frequente (non indica ischemia)'],
          ['ECG di base', 'normale', 'pre-eccitazione (PR < 120 ms, onda delta, QRS largo) se via manifesta; normale se occulta'],
          ['Frequenza', '140–250/min', '150–250/min'],
          ['Terapia acuta', 'Valsalva modificata, adenosina; CVE se instabile', 'idem; se FA pre-eccitata: NO bloccanti nodali, CVE o procainamide/ibutilide']
        ]) + '<p class="hint">FA pre-eccitata: tachicardia irregolare a QRS largo e variabile, frequenza anche > 250/min: rischio di FV.</p>'
    },
    {
      id: 'fa', titolo: 'Fibrillazione e flutter atriale', data: '11/2026',
      fonte: 'Van Gelder IC et al. 2024 ESC AF (Eur Heart J 2024;45:3314); Brugada J et al. 2019 ESC SVT',
      html: T(['Aritmia', 'Criteri ECG', 'Note (ESC 2024)'], [
        ['Fibrillazione atriale', 'RR irregolarmente irregolari, assenza di P distinte (onde f 350–600/min); diagnosi con ECG a 12 derivazioni o striscia ≥ 30 s', 'AF-CARE; anticoagulazione secondo CHA₂DS₂-VA'],
        ['FA a risposta rapida', 'FC > 110/min a riposo', 'controllo della frequenza; CVE se instabile'],
        ['FA con FC < 50 o pause > 3 s', 'bradi-tachi', 'considerare malattia del nodo del seno'],
        ['Flutter tipico (antiorario)', 'onde F "a dente di sega" negative in II, III, aVF, positive in V1, 240–340/min; conduzione 2:1 (FC ~150), 3:1, 4:1', 'ablazione dell\'istmo cavo-tricuspidale'],
        ['Flutter con conduzione 1:1', 'FC = frequenza atriale (~250–300/min)', 'emergenza: CVE sincronizzata'],
        ['Tachicardia atriale multifocale', '≥ 3 morfologie di P, FC > 100/min, PR variabile', 'BPCO, ipossia, ipomagnesiemia']
      ]) + '<p class="hint">QT in FA: misurare QT e RR precedente su più battiti (≥ 5–10) e fare la media dei QTc (calcolatore QTc, sezione "più battiti"). POAF dopo cardiochirurgia: frequente nei giorni 2–4.</p>'
    },
    {
      id: 'pm', titolo: 'Pacemaker: modalità, cattura, sensing, ischemia', data: '11/2026',
      fonte: 'Glikson M et al. 2021 ESC Pacing e CRT; codice NBG (NASPE/BPEG); Smith 2012 e Dodd 2021 (Sgarbossa nel ritmo stimolato)',
      html: T(['Elemento', 'Descrizione'], [
        ['Codice NBG', '1ª lettera camera stimolata (A, V, D), 2ª camera sentita, 3ª risposta (I inibita, T triggerata, D duale), 4ª R = rate-response'],
        ['Modalità comuni', 'AAI, VVI(R), DDD(R); in cardiochirurgia: stimolazione epicardica temporanea (AAI/VVI/DDD, VOO/DOO asincrone in emergenza)'],
        ['Ritmo stimolato dal VD', 'spike seguito da QRS largo con morfologia tipo BBSx e asse superiore (apice) o inferiore (setto/RVOT)'],
        ['Stimolazione biventricolare / del sistema di conduzione', 'QRS più stretto; R in V1 nella BiV; Sgarbossa non validato'],
        ['Perdita di cattura', 'spike non seguito da depolarizzazione (P o QRS) – causa: soglia aumentata, dislocazione, output basso'],
        ['Undersensing', 'spike che cadono dopo P/QRS spontanei (rischio R su T)'],
        ['Oversensing', 'pause inappropriate (miopotenziali, interferenze, cross-talk)'],
        ['Ischemia nel ritmo stimolato', 'Smith-modified Sgarbossa: STE concordante ≥ 1 mm, STD concordante ≥ 1 mm V1–V3, STE discordante/S ≥ 0,25 (sens. ~80%, spec. ~99%)']
      ])
    },
    {
      id: 'bbpm', titolo: 'BBS e ritmo stimolato: occlusione acuta (Sgarbossa-Smith) e cicatrice (Cabrera, Chapman)', data: '12/2026',
      fonte: 'Smith SW et al. Ann Emerg Med 2012;60:766; Meyers HP et al. Am Heart J 2015;170:1255; Di Marco A et al. JAHA 2020; Cabrera E, Friedland C. Arch Inst Cardiol Mex 1953;23:441; Cardiol Clin 1987;5:393; Pacing Clin Electrophysiol 2002;25:1061; Tzeis S et al. Int J Cardiol 2014;177:977; Herweg B, Marcus MB, Barold SS. Herzschrittmacherther Elektrophysiol 2016;27:307',
      html: '<p>Con <b>blocco di branca sinistra</b> o <b>stimolazione dal ventricolo destro</b> le onde Q e lo ST «normale» non sono interpretabili. L\'ECG si legge su <b>due binari separati</b>: la <b>ripolarizzazione</b> (tratto ST) per l\'occlusione acuta, la <b>depolarizzazione</b> (QRS frammentato) per la cicatrice.</p>' +
        T(['Binario', 'Domanda', 'Strumento', 'Esito'], [
          ['Tratto ST', 'C\'è un\'occlusione in atto?', 'Smith-modified Sgarbossa; Barcellona (solo BBS)', 'positivo = STEMI-equivalente → rete STEMI'],
          ['QRS', 'C\'è miocardio infartuato (cicatrice)?', 'Segni di Cabrera e Chapman; confronto con ECG precedenti', 'IM pregresso o recente; NON indica occlusione in atto']
        ]) +
        T(['Segno', 'Dove', 'Definizione', 'Accuratezza'], [
          ['Cabrera', 'V3, V4, V5', 'incisura ≥ 40 ms sulla branca ascendente (risalita) della S; varianti: piccola r terminale, micro-incisure «a sega» (Smith usa > 50 ms)', 'BBS: sens. 27% (47% anterosettale). Stimolazione VD: spec. 97%, sens. 23,6%, OR 9,9, uguale con elettrocatetere apicale o settale (Tzeis 2014)'],
          ['Chapman', 'I, aVL, V6', 'incisura sulla branca ascendente della R (≥ 50 ms in alcune definizioni)', 'da solo poco specifico (42–69%); non predittivo nella stimolazione VD (Tzeis 2014)'],
          ['Cabrera + Chapman', '—', 'entrambi presenti', 'stimolazione apicale VD: sens. 77,7%, spec. 82,2% (PACE 2002, 45 IM vs 26 controlli)'],
          ['Modifiche seriali del QRS / ST', 'confronto con ECG precedente', 'incisure o frammentazione nuove', 'BBS: criterio più sensibile (67%) – Cardiol Clin 1987'],
          ['Q in V6 / R nuova in V1', 'precordiali', 'nel BBS', 'poco sensibili, molto specifici (necrosi settale)']
        ]) +
        T(['Attenzione', 'Perché'], [
          ['Non per il dolore toracico acuto', 'Cabrera/Chapman indicano una cicatrice, come un\'onda Q: per l\'occlusione decidono Smith-Sgarbossa, ECG seriati, troponina ed eco'],
          ['Filtro', 'le incisure si vedono con il filtro diagnostico (passa-basso 150 Hz); il filtro «monitor» a 40 Hz può cancellarle; ingrandire a 50 mm/s'],
          ['Frammentazione non ischemica', 'cardiomiopatia dilatativa, sarcoidosi, miocardite, BBS molto largo: confermare con eco (acinesia/assottigliamento) o RM (LGE)'],
          ['Stimolazione biventricolare / del sistema di conduzione', 'Cabrera/Chapman e Sgarbossa non validati'],
          ['Post-cardiochirurgia', 'confrontare con l\'ECG preoperatorio: un notch nuovo fa sospettare un IM correlato a procedura (V UDMI) → troponina, eco, graft; con stimolazione epicardica sono descritte incisure tardive analoghe']
        ]) +
        '<p><b>1.7.0 – lettura automatica (richieste A e B)</b></p>' +
        T(['Regola', 'Definizione', 'Accuratezza / fonte'], [
          ['Smith-modified Sgarbossa', '≥ 1 derivazione con STE concordante ≥ 1 mm, oppure STD concordante ≥ 1 mm in V1–V3, oppure STE discordante ≥ 1 mm con ST/S ≥ 0,25 (ST al punto J rispetto al PR)', 'derivazione: sens. 91%, spec. 90% (Smith 2012); BBS: sens. 80%, spec. 99% (Meyers 2015); ritmo stimolato VD: sens. 81%, spec. 96% vs controlli PS e 84% vs controlli angiografici (studio PERFECT, Dodd 2021)'],
          ['Barcellona (solo BBS)', 'deviazione ST concordante ≥ 1 mm in qualunque derivazione, o discordante ≥ 1 mm dove max(R|S) ≤ 6 mm', 'derivazione: sens. 95%, spec. 89%; validazione interna 93% / 94% (Di Marco 2020)'],
          ['Validazione esterna in PS', 'BBS o stimolazione, 15 OMI su 623 pazienti', 'Barcellona 53% / 82%, Smith-modified 60% / 86%, Sgarbossa 27% / 86% (Lindow T et al. Int J Cardiol 2024;395:131569): nessuna regola basta da sola']
        ]) +
        T(['Misura dalla foto / PDF', 'Come', 'Sicurezza'], [
          ['Punto J con QRS largo', 'punto J globale: fine del QRS nelle derivazioni simultanee (2ª fine più tardiva tra quelle con QRS ≥ 3 mm); lo ST delle derivazioni a basso voltaggio si rimisura lì', 'solo con QRS globale ≥ 120 ms'],
          ['S che tocca la riga sottostante', 'valore minimo («≥»): rapporto ST/S massimo = ST/S «≥»; se < 0,25 negativo certo; altrimenti S ricostruita prolungando le due branche (stima)', 'con la stima: ≥ 0,20 → «OMI non escludibile – misura ST e S» (mai STEMI-equivalente da una stima)'],
          ['Spike di stimolazione', 'deflessione ≥ 2,5 mm con salita ≥ 70% in ≤ 6 ms e ritorno alla linea di base in ≤ 6 ms, subito prima del QRS, in ≥ 60% dei battiti e in ≥ 3 derivazioni (≥ 1 periferica, ≥ 1 precordiale), QRS ≥ 120 ms → «possibile ritmo stimolato»; spike cancellati prima delle misure', 'gli spike reali durano < 0,5 ms (Kligfield 2007): con uscite bipolari o filtri possono essere invisibili → nessuna proposta senza evidenza'],
          ['Segno di Cabrera (automatico)', 'incisura (plateau o inversione) sulla risalita della S in V3–V5, durata misurata ≥ 32 ms ≈ 40 ms reali (calibrazione su incisure sintetiche: errore −2…−8 ms), in ≥ 2 battiti e ≥ 60% dei battiti', 'solo con BBS o stimolazione VD, risoluzione ≥ 6 px/mm (foto/screenshot), mai con QRS stretto, BBDx, CRT o tracce sovrapposte'],
          ['Segno di Chapman (automatico)', 'incisura sulla salita della R in I, aVL, V6 sotto il 60% dell\'ampiezza della R', 'l\'incisura medio-QRS vicino al picco (criterio di Strauss del BBS) NON è un Chapman; da solo poco specifico']
        ]) +
        T(['Altri dati verificati (dicembre 2026)', 'Valore'], [
          ['Théraulaz D et al. J Electrocardiol 2007;40:496 (stimolati)', 'Cabrera il segno singolo migliore (sens. 63,6%); 5 segni insieme sens. 86,4%, spec. 65,8%; inutili nella stimolazione biventricolare'],
          ['QRS frammentato largo (Das MK et al. Circ Arrhythm Electrophysiol 2008;1:258)', '> 2 incisure su R o S in ≥ 2 derivazioni contigue: cicatrice sens. 86,8%, spec. 92,5% (con blocco di branca 88,6% / 94,4%)'],
          ['PACE 2002;25:1061 (Cabrera + Chapman sens. 77,7%, spec. 82,2%)', 'dato riportato dalla letteratura secondaria; l\'abstract originale non è stato riverificabile in questa revisione']
        ]) + '<p class="hint">Nell\'app: scheda Pattern → «BBS / ritmo stimolato dal VD: cicatrice» (caselle proposte dalla lettura automatica ed evidenziate, sempre modificabili). Con BBS o stimolazione VD il referto mostra sempre il riepilogo dei due binari e, nei pannelli «Derivazioni», ST, R/S e rapporto ST/S di ogni derivazione.</p>'
    },
    {
      id: 'stt', titolo: 'Alterazioni aspecifiche della ripolarizzazione (ST-T), asse della T, angolo QRS-T e classificazione «normale / ai limiti della norma»', data: '12/2026',
      fonte: 'Rautaharju PM, Surawicz B, Gettes LS. AHA/ACCF/HRS 2009 Part IV (Circulation 2009;119:e241); Prineas RJ, Crow RS, Zhang ZM. The Minnesota Code Manual 2010 (codici 4, 5 e 9-1); Hanna EB, Glancy DL. Cleve Clin J Med 2011;78:404; Daviglus ML et al. JAMA 1999;281:530; Byrne RA et al. ESC 2023 SCA; Kors JA et al. Lancet 1998;352:601; Chua KC et al. J Cardiovasc Electrophysiol 2016;27:833; Walsh JA 3rd et al. Am J Cardiol 2013 (MESA)',
      html: '<p>Le alterazioni della ripolarizzazione sono <b>primarie</b> (ischemia, miocardite, farmaci, tossici, elettroliti) o <b>secondarie</b> a un\'alterata depolarizzazione (blocchi di branca, pre-eccitazione, battiti ectopici e stimolati, ipertrofia). Si chiamano <b>aspecifiche</b> quando sono lievi e non hanno le caratteristiche di un quadro preciso: vanno descritte (derivazioni e tipo) e interpretate con la clinica e il confronto con gli ECG precedenti (AHA 2009).</p>' +
        T(['Criterio (calcolato automaticamente)', 'Definizione', 'Derivazioni valutate'], [
          ['T piatta', 'picco della T tra −1 e +1 mm (−0,1/+0,1 mV) rispetto alla linea PR/TP (AHA 2009); dalla foto, per l\'errore di lettura (± 0,5 mm), solo |T| < 0,5 mm', 'I, II, V4–V6; aVL solo con R ≥ 5 mm (Minnesota 5-3) e solo a supporto'],
          ['T bassa', 'T positiva < 10% della R della stessa derivazione (AHA 2009); Minnesota 5-4: T/R < 1/20 con R ≥ 10 mm; dalla foto T + 0,5 mm < 10% della R', 'I, II, V4–V6 con R ≥ 10 mm (aVL solo a supporto)'],
          ['Derivazioni a T variabile', 'aVL, III e V1: T positiva, piatta o negativa anche nel normale (AHA 2009). III e V1 non sono valutate; aVL non conta tra le 2 derivazioni richieste', '—'],
          ['T negativa isolata', 'T tra −1 e −5 mm senza i criteri di «inversione dell\'onda T» (≥ 2 derivazioni contigue) (Minnesota 5-2)', 'I, II, V3–V6, aVL (R ≥ 5 mm), aVF (QRS prevalentemente positivo)'],
          ['ST sottoslivellato minore', 'J e J+60 ≤ −0,5 mm, orizzontale o discendente, senza i criteri di STD ischemico (Minnesota 4-2/4-3); oppure J ≤ −1 mm con ST ascendente (Minnesota 4-4)', 'I, II, aVL, aVF, V2–V6'],
          ['Quando si dichiarano', '≥ 2 derivazioni con T anomala, oppure ST minore + T anomala, oppure ST minore in ≥ 2 derivazioni', '—'],
          ['Quando NON si dichiarano', 'QRS ≥ 120 ms, BBS/BBDx, ritmo stimolato, WPW, IVS con strain, STEMI/OMI/NSTEMI, inversione T, pericardite, iper/ipokaliemia, digitale, de Winter, Wellens, Brugada, ipotermia, embolia polmonare, FA/flutter: le alterazioni sono spiegate da quel quadro', '—']
        ]) +
        T(['Normale (adulto, AHA 2009)', 'Onda T'], [
          ['Positiva', 'I, II, V3–V6'], ['Negativa', 'aVR'], ['Positiva o negativa', 'aVL, III, V1 (V2 variabile)']
        ]) +
        T(['Asse della T (piano frontale, adulto)', 'Interpretazione'], [
          ['+15° / +75°', 'normale'], ['−15° / +15° e +75° / +105°', 'ai limiti (frequente con età, ipertensione, sindrome metabolica)'], ['oltre −15° o oltre +105°', 'anormale: morte cardiaca HR 3,9 nel Rotterdam Study (Kors 1998)'],
          ['Calcolo nell\'app (1.7.6)', 'vettore ai minimi quadrati sulle ampiezze della T nelle 6 periferiche (come l\'asse del QRS); indeterminato se le T sono < 0,8 mm in tutte; oppure valore stampato «Assi P-R-T» inserito in Modifica o letto dal PDF']
        ]) +
        T(['Angolo QRS-T frontale = |asse QRS − asse T| (360° − valore se > 180°)', 'Interpretazione'], [
          ['≤ 45°', 'normale (regola pratica: T concordante con il QRS)'], ['45–90°', 'ai limiti'], ['> 90°', 'ampio: arresto cardiaco improvviso OR 2,2 indipendente dalla FE (Chua 2016)'],
          ['Con QRS ≥ 120 ms, BBS, BBDx, stimolazione, WPW, IVS con strain', 'angolo ampio atteso (ripolarizzazione secondaria): solo nota'],
          ['Nota', 'con l\'asse della T verso +90° il vettore è quasi perpendicolare a I e aVL: lì la T risulta piatta anche in un cuore normale; nei grandi studi (MESA, ARIC) i limiti sono per percentili, la soglia dei 45° è una regola pratica']
        ]) +
        T(['Cause delle alterazioni aspecifiche', 'Esempi'], [
          ['Fisiologiche/funzionali', 'frequenza elevata, iperventilazione, postura, pasto, ansia/catecolamine, acqua fredda'],
          ['Metaboliche', 'K+ (ipokaliemia: T piatte, STD, onde U), Mg2+, Ca2+, ipoglicemia'],
          ['Farmaci', 'digitale, antiaritmici, antipsicotici, antidepressivi triciclici'],
          ['Cardiache', 'ischemia cronica, cardiomiopatie, miocardite, pericardite, esiti post-cardiochirurgici'],
          ['Altre', 'patologia del SNC, ipotermia, embolia polmonare']
        ]) +
        T(['STD isolato in V1–V4 e OMI posteriore (1.7.5)', 'Regola'], [
          ['OMI posteriore', 'STD orizzontale in V1–V3 (massimo V2–V3) con R prominente e T positive in V2–V3; conferma con STE ≥ 0,5 mm in V7–V9 (ESC 2023)'],
          ['STD solo in V4', 'non è un criterio di OMI posteriore: reperto aspecifico'],
          ['STD < 1 mm in una sola derivazione letto dalla foto', 'reperto informativo (rumore di misura frequente)'],
          ['Dalla foto', 'lo STD in V1–V3 conta se presente anche a J+60 (orizzontale/discendente, IV UDMI)']
        ]) +
        T(['Classificazione nella conclusione', 'Quando'], [
          ['ECG normale', 'ritmo sinusale senza reperti'], ['ECG ai limiti della norma', 'ritmo sinusale con soli reperti minori (alterazioni aspecifiche di ST-T, QRS ai limiti inferiori)'], ['(nessuna dicitura)', 'altri reperti: la conclusione li elenca']
        ]) +
        '<p class="hint">Bassi voltaggi letti dalla foto: dichiarati con un margine per l\'errore di misura (QRS < 4,5 mm in tutte le periferiche, < 9 mm in tutte le precordiali); tra 4,5 e 5 mm (9 e 10 mm) solo la nota «ai limiti inferiori». Con valori inseriti a mano valgono le soglie piene (< 5 e < 10 mm; Minnesota 9-1 usa I, II, III). Nei grandi studi le alterazioni minori di ST-T isolate si associano a un rischio cardiovascolare a lungo termine lievemente aumentato (Daviglus 1999).</p>'
    },
    {
      id: 'qt', titolo: 'QT, QTc ed elettroliti', data: '11/2026',
      fonte: 'Rautaharju PM et al. AHA/ACCF/HRS 2009 Part IV; Zeppenfeld K et al. 2022 ESC VA; Sagie 1992; Bogossian 2014; ERC 2025',
      html: T(['Parametro', 'Valori'], [
        ['QTc prolungato', '≥ 450 ms uomo, ≥ 460 ms donna'], ['LQTS (ESC 2022)', 'QTc ≥ 480 ms su ECG ripetuti, o score di Schwartz > 3, o ≥ 460 ms con sincope inspiegata (1.8.0: 480–499 ms da una sola foto = «QTc prolungato» da confermare)'], ['Rischio di torsione', 'QTc ≥ 500 ms o aumento ≥ 60 ms'],
        ['QT corto', '≤ 360 ms con anamnesi/familiarità; ≤ 340 ms'], ['Formule', 'Framingham QT + 154·(1 − RR); Fridericia QT/∛RR; Bazett QT/√RR (inaffidabile fuori 60–90/min); Hodges QT + 1,75·(FC − 60)'],
        ['QRS largo', 'QT modificato (Bogossian): QT − 50% QRS; oppure JT'],
        ['QT dalla foto (1.9.4)', 'inizio QRS globale → fine della T con il metodo della tangente, solo dalle derivazioni con T ampia (|T| ≥ 1,5 mm e ≥ 30% della T più ampia), + 25 ms (la tangente anticipa la fine della T rispetto al ritorno alla linea di base usato dagli elettrocardiografi; Postema & Wilde 2014); scarto medio dal QT stampato 5,5 ms sui casi reali 21–34. Con T piccole in tutte le derivazioni il QT resta meno preciso: inserisci il QT stampato'],
        ['Iperkaliemia', 'T appuntite → P piatte/PR lungo → QRS largo → onda sinusoidale → FV/asistolia'], ['Ipokaliemia', 'onde U, STD, T piatte, QU lungo'], ['Ipercalcemia / ipocalcemia', 'QT corto / QT lungo (ST allungato)'], ['Ipotermia', 'onde J di Osborn, bradicardia, QT lungo']
      ])
    }
  ];

  function render(el) {
    let h = '<div class="card"><h3>📚 Criteri ECG</h3><p class="hint">Testo di consultazione con tabelle sinottiche, disponibile anche offline. Ogni sezione riporta fonte e data di aggiornamento. Strumento didattico, non sostituisce le linee guida originali.</p><input type="search" id="critSearch" class="search" placeholder="Cerca (es. Wellens, Mobitz, Cornell)…" aria-label="Cerca nei criteri"><div class="chips">' + SEZIONI.map(s => '<a href="#crit-' + s.id + '" class="chip-link">' + s.titolo.split(/[,:]/)[0] + '</a>').join('') + '</div></div>';
    h += SEZIONI.map(s => '<details class="card crit-sec" id="crit-' + s.id + '"><summary><b>' + s.titolo + '</b> <small class="hint">agg. ' + s.data + '</small></summary><div class="crit-body">' + s.html + '<p class="ref">Fonti: ' + s.fonte + '</p></div></details>').join('');
    el.innerHTML = h;
    const q = el.querySelector('#critSearch');
    q.oninput = () => {
      const t = q.value.trim().toLowerCase();
      el.querySelectorAll('.crit-sec').forEach(d => { const hit = !t || d.textContent.toLowerCase().includes(t); d.style.display = hit ? '' : 'none'; if (t && hit) d.open = true; });
    };
    el.querySelectorAll('.chip-link').forEach(a => a.onclick = e => { e.preventDefault(); const d = el.querySelector(a.getAttribute('href')); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
  }
  const API = { SEZIONI, render };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.ECGCriteri = API;
})(typeof window !== 'undefined' ? window : this);
