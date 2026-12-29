# ECGcheck 1.9.2 — Analisi ECG assistita (PWA)

Applicazione web installabile (Android/iOS/desktop) per l'analisi **assistita a regole** dell'ECG a 12 derivazioni:
**fotografa** o carica il **PDF** del tracciato → l'app raddrizza la foto, trova griglia e impulso di taratura,
separa le 12 derivazioni, misura R/S/ST/T, FC, PR, QRS, QT, asse → applica i criteri validati
(OMI/STEMI-equivalenti, aritmie, conduzione, ipertrofie, pericardite…) e genera un referto PDF da stampare o inviare.

> ⚠️ Strumento **didattico e di supporto**, NON dispositivo medico (MDR 2017/745). Non riproduce l'algoritmo
> proprietario Queen of Hearts™ di PMcardio. I valori letti dalla foto vanno **sempre controllati** sul tracciato
> (punti colorati) e confrontati con quelli stampati dall'elettrocardiografo. La diagnosi resta medica.

## File del repository

| File | Contenuto |
|---|---|
| `index.html` | Struttura dell'app (schermata iniziale tipo PMcardio, Modifica manuale, Ritmo, Derivazioni, Calcoli, Pattern, Referto, Criteri, Archivio, Catalogo, Info) |
| `ecgview.js` | **Visualizzazione** del tracciato digitalizzato su griglia pulita (schermata iniziale, tutto schermo) |
| `lvfunc.js` | **Funzione ventricolare sinistra**: segni ECG associati a disfunzione sistolica (stima indiretta a regole) e classificazione ESC 2026 della FEVS da eco |
| `style.css` | Grafica (tema chiaro/scuro, stampa) |
| `culprit.js` | **Arteria colpita probabile** negli STEMI/OMI (IVA prossimale/media, diagonale, CDx vs Cx, posteriore, tronco comune) con confidenza e motivazione |
| `criteria.js` | **Motore dei criteri** con fonti, versione e date di revisione (`META`) |
| `tools.js` | **Calcolatori** (asse esassiale, tabella ST a 12 derivazioni, QTc) e validazione/conversione mm–mV delle onde |
| `criteri.js` | **Pagina «Criteri»**: testo con tabelle sinottiche e fonti (consultabile offline) |
| `app.js` | Interfaccia, visualizzatore con calibro, lettura automatica, archivio, PDF, notifiche, registro di precisione |
| `ecgtrace.js` | **Ricostruzione della traccia** nelle foto 6×2: griglia sottratta, righe e impulsi, QRS sovrapposti risolti insieme (1.8.0) |
| `ecgphoto.js` | **Lettore automatico di FOTO ECG** (visione artificiale in JavaScript, offline) |
| `autoread.js` | **Applicazione automatica** della lettura (affidabilità, valori a bassa affidabilità, nessuna diagnosi con lettura insufficiente) |
| `twave.js` | **Calcolatore «Onda T»** (iperacuta, ischemica o altra eziologia) |
| `ddx.js` | **Possibili cause e diagnosi alternative** per ogni reperto anomalo |
| `ecgpdf.js` | **Lettore automatico di ECG in PDF** + motore di misura del segnale (battiti, R/S/ST/T, intervalli) |
| `minipdf.js` | Generatore PDF del referto (offline, nessuna libreria esterna) |
| `lib/pdf.min.mjs`, `lib/pdf.worker.min.mjs` | pdf.js 6.2 di Mozilla (licenza Apache-2.0, `lib/pdfjs-LICENSE.txt`) |
| `sw.js` | Service worker: funzionamento offline e aggiornamenti |
| `manifest.json` | Installazione come app |
| `icons/` | `icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` |

## Novità 1.9.5 (29/12/2026)

Daily ECG 35 di Cimox (ELI 280 6×2, cardiochirurgia; stampato «ritmo sinusale con occasionali extrasistoli ventricolari, sopraslivellamento marcato di ST, considerare lesione anteriore»: FC 70, PR 144, QRS 98, QT/QTc 422/442).

- **Extrasistole ventricolare interpolata**: nessuna pausa compensatoria (il battito sinusale successivo arriva in orario con PR allungato per conduzione retrograda occulta nel nodo AV, poi il ciclo seguente è più breve) → non riconosciuta dalla regola «prematuro + pausa». Ora: accoppiamento < 75% e ciclo successivo < 85% dell'RR, somma 0,9–1,45 × RR, somma + ciclo seguente ≈ 2 RR (± 15%), accoppiamento ≥ 400 ms e ≥ 90% del QT di base, sincrona in ≥ 3 derivazioni; dichiarata solo con QRS ventricolare. Nel consenso della colonna basta anche una derivazione forte con ≥ 3 battiti deboli simultanei. La FC indicata resta quella sinusale (62–63/min): l'elettrocardiografo conta anche i QRS interpolati nella FC media dei 10 s (70/min, QTcB 456).
- **Falso STEMI anterolaterale**: con QRS piccolo in V2–V3 il rapporto T/QRS di V2 oscillava intorno alla soglia 1,0 con la risoluzione (1700 px: «T iperacute anteriori» → «STEMI anterolaterale, IVA prossimale»; 2000–2600 px: «STE senza segni di occlusione, non conclusivo»). La regola di ampiezza non conta più le T **asimmetriche** (picco > 72% di J–fine T dalla foto, > 67% dal PDF), come la definizione oggettiva di T iperacuta (Meyers, Smith et al. JACC Adv 2025: voluminosa **e** simmetrica); nuovo reperto informativo «T ampie rispetto al QRS ma asimmetriche». Con i valori inseriti a mano la regola è invariata.
- Regressione su 30 letture reali (casi 1–35): cambiano solo le due letture del caso 35. Test: criteria 155/155, onda T 43/43, foto sintetiche 69/69 (extrasistole interpolata sintetica).

## Novità 1.9.4 (28/12/2026)

Correzione dei limiti rimasti aperti dopo i Daily ECG 32–34 (richiesta di Cimox: «senza procrastinare»).

- **QT dalla foto**: fine della T solo dalle derivazioni con T ampia (|T| ≥ 1,5 mm e ≥ 30% della T più ampia della colonna) e +25 ms (la tangente anticipa la fine della T rispetto al ritorno alla linea di base degli elettrocardiografi; Postema & Wilde 2014). Scarto medio dal QT stampato sui casi reali 21–34: da 17,6 a 5,5 ms (caso 32: 414 → 431 vs 437; caso 33: 348 → 371 vs 371; caso 28: 454 → 465 vs 463). Con T piccole in tutte le derivazioni resta la regola precedente (caso 27); in FA/flutter (P non riconosciute) nessuna correzione. Formula IVA con QT dalla foto: margine ± 10 ms invece di + 30 ms; positiva solo entro questo margine con Aslanger negativa → «al limite» (caso 28: niente falso «OMI della IVA non escludibile»).
- **Extrasistoli ventricolari larghe nelle periferiche** (caso 34: forti solo in III e aVL, «deboli» in I, II, aVR, aVF): il rilevatore conserva i battiti con energia 12–30% fuori dalla zona della T come conferma; un QRS forte in ≥ 2 derivazioni simultanee e debole nelle altre entra nel consenso della colonna e viene cercato in tutte le derivazioni → extrasistole riconosciuta e classificata (caso 34: 3 BEV invece di 2).
- **PR**: se l'inizio della P è misurato in ≥ 3 battiti il PR si calcola solo su quelli (caso 33 a 2600 px: 132 → 176 ms, come alla risoluzione originale; stampato 166).
- Test: criteria 155/155, foto sintetiche 66/66 (extrasistole larga «debole»).

## Novità 1.9.3 (28/12/2026)

Daily ECG 34 di Cimox (ELI 280 6×2, cardiochirurgia; stampato «ritmo sinusale con frequenti extrasistoli ventricolari, ECG anormale»: FC 74, PR 127, QRS 95, QT/QTc 418/445, assi P-R-T 48/63/75) letto dall'app 1.9.2 come **«Distorsione terminale del QRS in V2–V3 – STEMI anterolaterale, IVA prossimale – attivare la rete STEMI»** (falso positivo grave) senza riconoscere le extrasistoli.

- **Bigeminismo ventricolare**: con più di 1/3 di battiti prematuri la colonna veniva scartata («bigeminismo/FA: non si escludono battiti») → extrasistoli non dichiarate e QRS/ST delle extrasistoli mescolati alle misure di V1–V6. Ora i battiti prematuri ALTERNATI ai sinusali (accoppiamenti e pause coerenti, accoppiamento < 80% della pausa) con QRS VENTRICOLARE in tutti sono riconosciuti come bigeminismo, esclusi dalle misure e dichiarati («Ritmo sinusale con complessi prematuri ventricolari frequenti (bigeminismo ventricolare)»); FA e TA a conduzione variabile non soddisfano questi criteri. FC dagli intervalli N–N (non più dalla mediana con le pause post-extrasistoliche: 60 → 75/min).
- **Distorsione terminale** (Lee/Walsh/Smith 2016: assenza di S E di onda J in V2 o V3 con STE anteriore): proposta automatica solo con ST ≥ 1,5 mm (o ≥ 25% della R) nella derivazione senza S e ST alla soglia di STEMI (per sesso ed età) in almeno una tra V2–V4. Una S assente in V3 con R alta e ST ~1 mm (transizione precoce, spesso con incisura J non visibile dalla foto) diventa una nota informativa.
- **Daily ECG 33**: STE sotto soglia solo in V2–V3 → DD dello STE solo informativa (la scheda Funzione VS non dice più «ECG non normale» su un ECG normale); durata della P dalla foto ≥ 150 ms non mostrata (implausibile); asse proposto dalla lettura automatica non più etichettato «inserito».
- Test: criteria 152/152, foto sintetiche 64/64 (bigeminismo sintetico).

## Novità 1.9.2 (28/12/2026)

Daily ECG 32 di Cimox (ELI 280 6×2, cardiochirurgia; stampato «ritmo sinusale, moderata anomalia dell'onda T, considerare ischemia inferiore [T −0,1+ mV in DII/aVF]»: FC 81, PR 141, QRS 102, QT/QTc 437/475, assi P-R-T 49/−4/−67, QTcB 510, QTcF 484).

| Area | Prima (1.9.1) | Ora |
|---|---|---|
| T negative inferiori | T II −1,3, III −2,1, aVF −1,9 mm lette bene ma «T normale»: III e aVF (QRS rS) considerate a T variabile; la UDMI «con R prominente» scattava solo in II | Nuovo reperto «T negative inferiori (II, III, aVF), asse della T −64°: ischemia inferiore da considerare» (MOD), con criterio UDMI, DD e azioni; Onda T «T patologiche» |
| Inversione della T | titolo generico | titolo con le derivazioni |
| Test | Onda T 35/35 | Onda T 40/40; casi reali 1, 8, 10, 12, 13, 16–31 invariati |

Limite: QT letto 412–416 ms contro 437 stampato (QTc 452–456 contro 475): l'app segnala «QTc ai limiti superiori, verifica il QT stampato».

## Novità 1.9.1 (28/12/2026)

Revisione settimanale: 33 foto reali (casi 1–29 e 31; «ECG 30» su Drive è un file vuoto) lette in Chromium come sul telefono (decodifica, profilo colore e ridimensionamento del canvas dell'app) a 4 risoluzioni (originale, 2600, 2200, 1800 px), confronto con la 1.9.0.

| Area | Prima (1.9.0) | Ora (1.9.1) |
|---|---|---|
| «STE III > II» dalla foto | Bastava III > II di 0,1 mm al punto J (caso 1 a 2200 px: III 1,0 mm ma 0,4 mm a J+60) → «STE diffuso: elementi contro la pericardite – favorire OMI», STEMI «alto», IVA prossimale | III ≥ II + 0,2 mm e ST di III ≥ 0,5 mm anche a J+60 (con ST inseriti a mano: regola semplice); STD in aVL con STE inferiore resta un segno forte (Bischof 2016). Caso 1: «STE senza segni di occlusione – non conclusivo» a tutte le risoluzioni |
| Smith-Sgarbossa | Caso 14 a 1800 px: la S di V3 (25,7 mm) scende alla linea di base di V4, R di V4 letta 21,5 mm → «STE concordante» e STEMI-equivalente falso | Con S della derivazione precedente ≥ 15 mm la R letta dalla foto non decide la concordanza (stessa regola della transizione RS): BBS con Smith-Sgarbossa negativo; STE concordante vero in V5–V6 sempre positivo (test) |
| Classificazione | Bradicardia sinusale esclusa da «normale / ai limiti» (caso 29) | Bradicardia sinusale ≥ 40/min senza altri reperti → «ECG ai limiti della norma» (come l'ELI 280 nei casi 25 e 29) |
| Emiblocco anteriore sinistro | Diagnosticato anche con onde Q inferiori | Con Q patologiche inferiori: EAS non diagnosticabile (AHA/ACCF/HRS 2009), nota nella deviazione assiale e nella scheda Funzione VS (Daily ECG 30; caso 12) |
| rSr′ in V1 | Nessuna nota con QRS < 110 ms | «rSr′ in V1 con QRS stretto: ritardo di conduzione destro minore / variante normale» (INFO, mai BBDx incompleto, che richiede 110–119 ms) |
| Valori «gialli» | 7–16 valori evidenziati su ogni foto (PR, P, QRS, QT, asse, P sempre gialli) | Con foto di buona qualità (≥ 80/100) evidenziate solo le incertezze vere (tracce sovrapposte, R/S variabili, PR/P incoerenti, asse non proposto, Q ≥ 1 mm, pattern proposti): caso 29 da 14 a 3, caso 26 da 9 a 3 |
| Screenshot 3×4 senza striscia | P riconosciute dichiarate «spurie» per gli RR irregolari dei battiti tagliati ai bordi delle colonne → «fibrillazione atriale» falsa (caso 18) | Senza 5 s continui per derivazione le P riconosciute restano valide: caso 18 «ritmo sinusale» con STEMI/OMI anterolaterale «alto» e T iperacute; FA vera del caso 17 invariata |
| Criteri | — | Onda T: definizione HATW pubblicata (Meyers 2025, eleggibilità per derivazione, media ≥ 0,7 in 2 contigue; coefficienti solo nella figura 2); anteprima dei criteri internazionali 2026 dell'ECG dell'atleta (ACC 29/10/2026) |

Test: `tests/criteria_test.js` 141/141 (13 nuovi), altre suite invariate. Limiti: la ricostruzione del 6×2 resta instabile ad alcune risoluzioni (casi 4, 10, 14, 21, 28), il PR differisce di ~30 ms dallo stampato nei casi 11 e 31 (sulla foto il PR di II misura ≈ 145–150 ms nel caso 31: differenza di definizione dell'inizio della P), il QT del caso 29 di ~30 ms; dettagli nella pull request.

## Novità 1.9.0 (27/12/2026)

Richiesta di Cimox: **modulo «Aritmie»** con diagnosi automatica, albero decisionale e criteri validati, e **diagnosi differenziale automatica della tachicardia a QRS largo**.

| Area | Contenuto |
|---|---|
| Albero decisionale | Frequenza (ERC 2025) → QRS → regolarità RR → attività atriale → relazione P–QRS, con la fonte di ogni valore (automatico / manuale) |
| Catalogo (29 voci) | Stato presente / probabile / possibile / esclusa / non valutabile con motivo, criteri e fonti: ritmi sinusali, extrasistoli atriali/giunzionali/ventricolari, BSA, flutter, FA, TPSV/TRAV/TRNAV, giunzionali e JET, BAV I–III, TV, torsione di punta, FV, flutter ventricolare, TV fascicolari/idiopatiche, Brugada, blocchi di branca, emiblocchi, varianti, pacemaker, WPW e pre-eccitazioni, parasistolia, altro |
| TV vs TSV | Criteri misurati dalla lettura (`ecgpdf.js` measureBeat: intervallo RS, primo picco, vi/vt, r/q iniziale e ampiezza, incisura della S) → Brugada 1991, Vereckei aVR 2008, Pava 2010, Basilea 2022, VT score 2016, Wellens; manuale > automatico; morfologie di TV fascicolare e del tratto di efflusso |
| Sicurezza | Durante la TV ST, onde Q, blocchi di branca, ipertrofia e QT non vengono riportati; tachicardia a QRS largo con P lette dalla foto → avviso «verifica che siano P vere» con la DD TV/TSV |
| Nuove regole | Flutter ventricolare, tachicardia giunzionale (JET), TRNAV/TRAV (RP, pseudo-r′), aritmia ventricolofasica, extrasistoli giunzionali, trigeminismo, parasistolia |
| Interfaccia | Sezione «Ritmo e aritmie» nella schermata iniziale e nel referto, pagina «Aritmie» (menu ☰), sezione dei Criteri, nuovi campi nella scheda Ritmo |
| Test | `tests/aritmie_test.js` 32/32 (nuovo), foto sintetiche 61/61 (TV sintetica a 150 e 185/min, tachicardia sinusale con BBDx), suite esistenti invariate; casi reali 1, 8, 10, 12, 13, 16–31: stessi reperti della 1.8.5 |

Limiti: dalla foto non vengono riconosciute le onde P non condotte, dissociate o retrograde né le onde F/f (BAV II/III, dissociazione AV, flutter): queste voci risultano «non valutabili» finché non vengono indicate nella scheda Ritmo. Gli algoritmi della tachicardia a QRS largo sono verificati su tracciati sintetici, non ancora su foto reali di TV.

## Novità 1.8.5 (27/12/2026)

Daily ECG 31 di Cimox (ELI 280 6×2, cardiochirurgia; stampato «ritmo sinusale con occasionali extrasistoli ventricolari, sopraslivellamento di ST compatibile con lesione, pericardite o ripolarizzazione precoce [STE con anomalie dell'onda T]»: FC 73, PR 123, QRS 88, QT/QTc 424/450, assi P-R-T 38/22/−27, QTcB 470). L'app 1.8.4 diceva «STEMI anterolaterale (esteso) – IVA prossimale – alto» e non vedeva l'extrasistole.

| Area | Prima | Ora |
|---|---|---|
| STE diffuso | Formula IVA positiva = segno di occlusione anche con STE in I, II, aVF e V2–V6 e STD solo in aVR → STEMI «alto», IVA prossimale | STE diffuso diretto verso l'apice (ST ≥ 0,5 mm in I, II e V5–V6, 3 territori, STD solo in aVR, nessuna reciprocità, II ≥ III, concavo, < 5 mm) → «Formula IVA positiva ma non applicabile» (Driver/Smith 2017: solo occlusione subdola IVA vs variante con STE V2–V4) e scheda Infarto «non conclusivo»: pericardite o RP più probabile, OMI NON escluso |
| Extrasistoli | Riconosciute solo con un battito successivo nella stessa colonna | Anche come ultimo battito della colonna: prematura (< 75% RR), QRS diverso in ≥ 75% dei confronti, ≥ 200 ms dalla fine, pausa nel primo battito della colonna successiva |
| Test | criteria 121/121, foto sintetiche 52/52 | criteria 128/128 (STE diffuso con e senza reciprocità/STE III > II/convessità), foto sintetiche 56/56 (extrasistole a fine colonna, battito prematuro con QRS uguale, controllo); casi reali 1, 8, 10, 12, 13, 16–30 invariati |

## Novità 1.8.4 (27/12/2026)

Daily ECG 30 di Cimox (ELI 280 6×2; stampato «bradicardia sinusale, possibile disturbo di conduzione destro, infarto inferiore [Q ≥ 40 ms e/o ST-T in DII/aVF], estensione posteriore [R prominente in V1/V2], epoca non determinabile»: FC 56, PR 128, QRS 104, QT/QTc 461/453, assi P-R-T 5/−32/−29). L'app 1.8.3 riconosceva le Q inferiori ma aggiungeva un falso «Pattern ECG di pericardite acuta» e classificava l'onda T come «normale».

| Area | Prima | Ora |
|---|---|---|
| Pericardite | Il segno di Spodick proposto dalla foto bastava, con STE lieve diffuso, per «Pattern ECG di pericardite acuta» (alto) | Spodick proposto dalla foto (non confermato) + STE < 1 mm (< 2 mm in V2–V3) → solo «STE lieve e diffuso» informativo; pattern di pericardite con STE marcato o PR sottoslivellato (ESC 2025) o Spodick confermato a mano |
| Onda T | T negative in III/aVF «ammesse» (T variabile) anche con Q/QS inferiori → «T normale» | T negative nel territorio delle onde Q patologiche → «T patologiche – T negative nel territorio delle onde Q» con DD (IM pregresso/recente) |
| IM posteriore | Non valutato | Con Q inferiori/laterali, R/S ≥ 1 in V1 o V2 con T positiva, QRS < 120 ms, senza BBDx/WPW → «possibile estensione posteriore» (IV UDMI 2018) |
| Test | ondat 30/30 | ondat 35/35; criteria 121/121; casi 1, 8, 10, 12, 13, 16–22, 25–29 invariati (stessi reperti) |

## Novità 1.8.3 (22/12/2026)

Richiesta di Cimox (Daily ECG 29: ELI 280 «bradicardia sinusale, anomalie dell'onda T aspecifiche, ECG ai limiti della norma», T alte in V2–V3): **modulo «Onda T» con classificazione automatica e spiegazione** nella schermata iniziale e nel referto.

| Classe | Criteri principali | Fonti |
|---|---|---|
| T iperacute | T voluminose (area della T / ampiezza del QRS) e simmetriche (picco ≤ 67% di J–fine T) in ≥ 2 derivazioni contigue, QRS ≤ 110 ms; de Winter; T iperacute indicate | IV UDMI 2018; Meyers/Smith JACC Adv 2025; Koechlin Ann Emerg Med 2023 |
| T patologiche | T negative ≥ 1 mm in ≥ 2 contigue con R prominente; T negative anteriori V2–V4 con QRS stretto; Wellens; T negative profonde/giganti; iperkaliemia; onde U; digitale; sovraccarico destro; Brugada | IV UDMI 2018; AHA 2009; criteri dell'atleta 2017/IC25; Task Force ARVC 2010 / Padova 2020 |
| Alterazioni secondarie | QRS ≥ 120 ms, blocchi di branca, stimolazione, WPW, strain da IVS | AHA 2009 parte IV |
| Alterazioni aspecifiche | T piatte o basse in ≥ 2 tra I, II, V4–V6 senza causa specifica | AHA 2009; Minnesota Code |
| Variante normale | T ampie ma asimmetriche e proporzionate al QRS; ripolarizzazione precoce; pattern giovanile | AHA 2009; Macfarlane 2015 |
| T normale | polarità, ampiezza (V2 ≤ 1,4 mV uomo / 1,0 mV donna), T ≥ 10% della R, forma asimmetrica | AHA 2009 |

- Nuove misure della lettura automatica: simmetria (posizione del picco), area, base e bifasicità della T, ampiezza totale del QRS (`ecgpdf.js` → `autoread.js` → `d.autoT`).
- Nuovi reperti: `tiper-morf` (possibili T iperacute dalla morfologia, soglie operative non validate) e `t-neg-ant` (T negative anteriori); reperto informativo `onda-t`.
- Segni da confrontare: TV1 > TV6, limite femminile con sesso non indicato, T positiva in aVR, asse della T, QT, post-cardiochirurgia.
- Test: `tests/ondat_test.js` 30/30; suite esistenti invariate.

## Novità 1.8.2 (22/12/2026)

Daily ECG 28 di Cimox (ELI 280 6×2; stampato «ritmo sinusale, intervallo QT allungato, ECG anormale»: FC 60, PR 158, QRS 97, QT/QTc 463/465, assi P-R-T 54/5/41). L'app 1.8.1 diceva «alterazioni aspecifiche della ripolarizzazione (T piatte in aVL, V6)» e «ECG ai limiti della norma», con il QTc ai limiti solo tra i reperti.

| Area | Prima | Ora |
|---|---|---|
| T piatta dalla foto | Soglia 0,75 mm (T lette 0,6 in aVL e 0,7 in V6; reali ≈ 0,5 e 1,0 mm) | Dalla foto «piatta» solo se \|T\| < 0,5 mm (errore di lettura ± 0,5 mm); T bassa dalla foto solo se T + 0,5 mm < 10% della R |
| aVL | Contata con R > 3,5 mm | Derivazione a T variabile (AHA 2009): valutata solo con R ≥ 5 mm (Minnesota 5-3; 5,5 mm dalla foto) e solo a supporto – non conta tra le 2 derivazioni richieste |
| QTc ai limiti dalla foto | Solo nota nei reperti | Nella conclusione: «QTc ai limiti superiori (… ms, QT letto dalla foto): possibile QT lungo, verifica il QT stampato»; classe «ai limiti della norma»; con il QT stampato inserito «QTc prolungato» |
| Caso 28 | Alterazioni aspecifiche (aVL, V6) | «Ritmo sinusale · QTc ai limiti superiori (455–461 ms) · ECG ai limiti della norma» a 1800–4000 px |
| Test | — | criteria_test 121/121 (+5); regressione: casi 1, 8, 10, 12, 16–26 invariati; 13 e 27 aggiungono la riga del QTc ai limiti; 27 mantiene le T piatte in I |

## Novità 1.8.1 (21/12/2026)

Aggiornamento dell'app installata sul telefono (dopo l'unione della 1.8.0 il telefono restava alla 1.7.7).

| Area | Prima | Ora |
|---|---|---|
| «Verifica aggiornamenti» | Controllava soltanto: la versione nuova restava in attesa | Scarica, attiva e ricarica subito la nuova versione |
| Controllo automatico | All'avvio e ogni 6 ore | Anche quando l'app torna in primo piano (al massimo ogni 15 minuti) |
| File dell'app | La cache del browser (GitHub Pages, 10 minuti) poteva restituire i file vecchi | Sempre riconvalidati con il server; senza rete resta la copia offline |

Criteri invariati (2026.12.21a).

## Novità 1.8.0 (21/12/2026)

Revisione settimanale: ricostruzione fedele del tracciato nelle foto 6×2 ad alto voltaggio e/o con griglia scura (casi 23–27).

| Area | Prima (1.7.7) | Ora |
|---|---|---|
| Traccia (nuovo `ecgtrace.js`) | S profonde e R alte tagliate al contatto con la riga vicina; linee della griglia agganciate | Griglia raddrizzata e sottratta; percorso di ogni riga sull'inchiostro (programmazione dinamica); QRS simultanei risolti insieme, con un modello del battito medio e un secondo risolutore scelto per ripetibilità; battiti anomali, fuori passo o mancanti riletti sul battito tipico (solo se c'è l'inchiostro); fine comune delle righe. La lettura della 1.7.x resta come riserva e si usa se è più coerente |
| Pannelli | Altezza fissa: S > 9 mm e R > 15 mm tagliate nel disegno | Altezza e linea di base adattate all'escursione |
| Scala dei tempi | Passo medio della griglia (fino al 12% di differenza tra i due lati del foglio) | Passo locale della griglia: RR uguali a sinistra e a destra, colonne di 5 s al punto giusto |
| Intervalli | QRS e QT dalla singola derivazione | Globali tra derivazioni simultanee; PR fino all'inizio globale del QRS se il QRS è largo; derivazioni con onda J escluse dalla durata del QRS |
| Punto J | Sull'incisura dell'onda J: falso STE | Dopo l'onda J (Jt, Macfarlane 2015); periferiche controllate con la legge di Einthoven |
| Variante normale | «Alto» con formula IVA o STE da onda J | «Non conclusivo» (regola 1.7.3); con onde J in ≥ 2 inferolaterali basta una derivazione a ST concavo se STE < 3 mm |
| FA/flutter | STE < 2 mm sulle onde atriali → «alto» | «STEMI non escludibile» con l'indicazione di ripetere l'ECG |
| BBS | Bloccato da una S larga in V6; falso Sgarbossa/Barcellona alla transizione RS | RS in V5–V6 ammesso (AHA 2009); elementi singoli al limite dell'errore solo informativi |
| QT | Tangente sul segmento PR | Tangente sulla linea TP se il PR è sottoslivellato ≥ 0,4 mm; QTc 480–499 ms da una sola foto = «prolungato» (ESC 2022: ≥ 480 ms su ECG ripetuti) |
| «ECG normale» | Anche con derivazioni non lette | Mai se mancano due derivazioni contigue o più di 2 derivazioni |
| V UDMI 2026 | «da verificare» | Soglie di STE invariate (tabella 5), Q ≥ 40 ms o ≥ 25% della R, IM correlato a procedura (> 35 × URL a 24 h dopo chirurgia) |
| Test | 5 file | `tests/trace_test.js` (nuovo, 14/14): ampiezze lette contro ampiezze disegnate su foto sintetiche; criteria 116/116, lvfunc 22/22, onset 19/19, asse 18/18, synth_photo 52/52 |

Limiti dichiarati: foto con lato lungo ≤ 1800 px (≈ 6 px/mm) → STE e rapporti ST/S meno affidabili; QRS largo sovrastimato di ≈ 5–15 ms; ampiezze ± 1 mm.

## Novità 1.7.7 (15/12/2026)

Richiesta di Cimox: pagina a parte per il calcolo MANUALE dell'asse, in aggiunta a quello automatico, con le regole e le modalità di inserimento dei dati.

| Area | Ora |
|---|---|
| Pagina «Asse elettrico: calcolo manuale» (nuovo asse.js) | Menu ☰ → «🧭 Asse elettrico», oppure «Calcolo manuale dell'asse» nella riga «Asse» della schermata iniziale, «🧭 Asse manuale» nella tabella delle derivazioni, link dal calcolatore della pagina Calcoli |
| Onde | Asse QRS (R, Q, S separate oppure QRS netto ±), asse T e asse P (ampiezze con il segno) nelle 6 periferiche |
| Metodi | Quadranti (I, aVF e II per il limite di −30°), I/aVF, derivazione isodifasica, minimi quadrati (come il referto); avviso se i metodi differiscono di > 30° |
| Controlli | Einthoven (II = I + III) e Goldberger (aVR + aVL + aVF = 0) con tolleranza max(1 mm; 25%); I negativa con aVR positiva → asse estremo o inversione dei cavi; netti tutti < 1 mm → asse indeterminato |
| Classi | QRS AHA/ACCF/HRS 2009 (normale −30°/+90°, deviazione sinistra moderata/marcata, destra moderata/marcata, estremo); T Kors 1998; P 0°/+75°; angolo QRS-T |
| Referto | Il calcolo manuale resta separato: «Usa nel referto» scrive l'asse QRS o T come valore manuale ✎; «Torna al calcolo automatico» lo rimuove; confronto con il valore del referto; «Valori dalla lettura / dal referto» precompila le caselle |
| Regole | 9 sezioni: battito e derivazioni, misura di R/Q/S (QS, rSR′, S′), T e P (bifasiche, piatte), guadagno, metodi, controlli, classificazione, quando non è affidabile, esempio guidato |
| Test | tests/asse_test.js 18/18 (nuovo) |

## Novità 1.7.6 (15/12/2026)

Richiesta di Cimox: calcolo automatico dell'asse dell'onda T.

| Area | Ora |
|---|---|
| Asse della T | Calcolato come l'asse del QRS: vettore ai minimi quadrati sulle ampiezze della T nelle 6 periferiche; «indeterminato» se le T sono < 0,8 mm in tutte; oppure valore stampato «Assi P-R-T» (Modifica → Intervalli e asse, riquadro «Misure stampate», PDF) |
| Angolo QRS-T frontale | \|asse QRS − asse T\| (360° − valore se > 180°) |
| Classi | Asse T: normale +15°/+75°, ai limiti −15°/+15° e +75°/+105°, anormale oltre (Kors, Lancet 1998). Angolo QRS-T: ≤ 45° normale, 45–90° ai limiti, > 90° ampio (Chua 2016) |
| Referto | Reperto «Asse della T e angolo QRS-T»: normale; «ai limiti» (informativo); «anormale» moderato solo con valori inseriti o da PDF (dalla foto «da verificare», informativo); con QRS largo, blocchi di branca, stimolazione, WPW o strain «atteso (secondario)» |
| Schermata | Misure: «Asse T» e «Angolo QRS-T»; riga «Asse» con asse T e angolo QRS-T classificati; pagina Criteri con le tabelle |
| Test | criteria_test 115/115 (+8) |

## Novità 1.7.5 (15/12/2026)

Daily ECG 27 di Cimox (ELI 280 6×2; stampato: ritmo sinusale 95/min, «anomalie di ST e dell'onda T aspecifiche, ECG ai limiti della norma», PR 189, QRS 104, QT/QTc 386/439, assi P-R-T 76/53/91). L'app 1.7.4 sul telefono diceva «OMI posteriore non escludibile: sottoslivellamento ST isolato in V4 (−0,5 mm)» e «bassi voltaggi periferici».

| Area | Prima | Ora |
|---|---|---|
| OMI posteriore | STD di −0,5 mm letto dalla foto solo in V4 → «OMI posteriore non escludibile» (scheda Infarto «non conclusivo») | La parete posteriore si vede in V1–V3: STD solo in V4 → mai OMI posteriore; STD < 1 mm in una sola derivazione dalla foto → nota informativa; dalla foto lo STD in V1–V3 conta se presente anche a J+60. OMI posteriori veri (casi 8, 12) invariati |
| Alterazioni aspecifiche di ST-T (NUOVO) | Non riconosciute | Calcolo automatico per derivazione: T piatta (−1/+1 mm in I, II, aVL con R > 3 mm, V4–V6), T bassa (< 10% della R), T negativa isolata (Minnesota 5-2), ST sottoslivellato minore (Minnesota 4-2/4-3/4-4); dichiarate con ≥ 2 derivazioni e solo senza cause specifiche o secondarie; asse della T stimato e angolo QRS-T; significato e cause nel referto; tabella nella pagina Criteri |
| Classificazione | — | Ultima riga della conclusione «ECG normale» o «ECG ai limiti della norma» (solo con ritmo sinusale e al più reperti minori) |
| Bassi voltaggi dalla foto | Dichiarati con QRS massimo 4,6–4,9 mm | Con valori letti dalla foto: periferici < 4,5 mm, precordiali < 9 mm; tra la soglia e il margine solo la nota «ai limiti inferiori» |
| Caso 27 | OMI posteriore, bassi voltaggi | «Ritmo sinusale · Alterazioni aspecifiche della ripolarizzazione (T piatte) · ECG ai limiti della norma» a 1800–4000 px, ELI 280 e Automatico |
| Test | — | criteria_test 107/107 (+12); regressione su casi 1, 8, 10, 12, 13, 16–26: invariati, salvo 19 (3000 px) e 26 (Drive) che ora dicono «ECG normale» come lo stampato |

## Novità 1.7.4 (15/12/2026)

Daily ECG 26 di Cimox (ELI 280 6×2, luce rossa, traccia chiara e sottile; stampato: ritmo sinusale 78/min, PR 172, QRS 89, QT/QTc 389/422, assi 80/46/54, «ECG normale»; QRS precordiali molto ampi che invadono le righe vicine).

| Area | Prima | Ora |
|---|---|---|
| Foto capovolta per errore | A 2600 px (la risoluzione usata sul telefono) D1, quasi piatta (basso voltaggio), veniva scartata come «linea della griglia» (regola 1.7.1) → 5 righe, impulsi di taratura non trovati, foto ruotata di 180° → FC, PR, QT, asse e diagnosi inventati (asse 146°, QT 249 ms, PR 100 ms, «bassi voltaggi», «inversione T») | Una riga «piatta» che sta sulla catena di righe a passo costante, o che la prolunga di un passo quando manca una riga rispetto al formato atteso, è una derivazione vera e resta. Caso 26 da 1800 a 4000 px: FC 76–79 (78), PR 163–184 (172), QRS 88–104 (89), QT 357–388 (389), asse 38–57° (46), «Ritmo sinusale» |
| Falsi «bassi voltaggi» | QRS dei tratti persi letto come piccolo (V5 «1 mm» con T di 4 mm) | Se dalla foto la T è più ampia del QRS in ≥ 2 derivazioni del gruppo, i bassi voltaggi di quel gruppo non vengono dichiarati; nota «ampiezza del QRS probabilmente sottostimata» e pannello «QRS?» |
| Limite noto | — | I QRS precordiali che invadono le righe vicine (caso 26: 25–35 mm; casi 23–25) non sono ancora ricostruiti per intero nella Visualizzazione: serve il nuovo tracciatore 6×2 (revisione settimanale). Un tentativo di non scambiare i tratti lunghi del QRS per linee della griglia è stato scartato perché peggiorava il caso 1 |
| Test | — | criteria_test 95/95 (+3), onset 19/19, lvfunc 22/22, synth_photo 52/52; casi reali 1, 8, 10, 12, 13, 16, 17, 18, 19–25 invariati (profilo ELI 280 e Automatico), salvo il caso 18 (screenshot 3×4: niente più «bassi voltaggi precordiali» con T iperacute più ampie del QRS) |

## Novità 1.7.3 (15/12/2026)

Daily ECG 25 di Cimox (donna di 70 anni; ELI 280: «bradicardia sinusale, ripolarizzazione precoce, ECG ai limiti della norma»): l'app diceva «STEMI – anterolaterale esteso – IVA prossimale – attivare la rete STEMI». Regola nuova approvata da Cimox il 15/12.

| Area | Prima | Ora |
|---|---|---|
| STE sopra la soglia di STEMI senza segni di occlusione | Scheda Infarto sempre «alto» (regola di sicurezza 1.7.0), arteria colpita e «rete STEMI» | Con i SOLI criteri di voltaggio, nessun segno di occlusione (nessuno STD fuori da aVR/V1, STD in aVL con STE inferiore, STE III > II, convessità, onde Q, T iperacute, distorsione terminale, formula IVA positiva o positiva con ampiezze incerte), STE < 5 mm, ST concavo, e almeno uno tra onde J, formula IVA negativa, PR alterato/Spodick con STE diffuso, STE sia in I sia in II con ≥ 3 territori → **«STE senza segni di occlusione – non conclusivo»**: ripolarizzazione precoce / variante (o pericardite) più probabile, OMI non escluso; nessuna arteria né rete STEMI; azioni: ECG precedenti, troponina hs seriata, ECG seriati, ecocardiogramma |
| Formula IVA (Driver 2017, Aslanger 2018) con QT dalla foto | Calcolata con il QT letto (spesso sottostimato → formula spostata verso il negativo) | «Negativa» solo se resta negativa con QT + 30 ms; altrimenti «al limite» (inserire il QT stampato) |
| Caso 25 | STEMI «alto», IVA prossimale | «STE senza segni di occlusione – non conclusivo», nessuna arteria |
| Caso 1 (IVS, STE V2–V3, PR sottoslivellato) | STEMI «alto» | «Non conclusivo»: pericardite o ripolarizzazione precoce più probabile |
| STEMI veri (casi 8, 12, 18, 22) | «alto» | invariati («alto»: reciprocità, STE III > II, distorsione terminale, STD massimo V1–V4) |
| Limite noto | — | Onde J non ancora riconosciute sul caso 25: le R alte di V3–V6 (15–19 mm) sono ricostruite troncate (4–9 mm); serve il nuovo tracciatore 6×2 (revisione settimanale) |
| Test | — | criteria_test 92/92 (+10), onset 19/19, lvfunc 22/22, synth_photo 52/52; casi reali 8, 10, 12, 13, 16, 18–24 invariati |

## Novità 1.7.2 (15/12/2026)

Osservazione di Cimox sul caso 24 (ELI 280 6×2; stampato: QRS 136, PR 181, assi 61/−10/80, «blocco intraventricolare aspecifico»; QS/rS in V1–V3 con S profonde, nessuna q in I, aVL, V5, V6): secondo i criteri AHA/ACCF/HRS 2009 il blocco di branca sinistra completo richiede QRS ≥ 120 ms (incompleto 110–119 ms); la soglia di 140 ms usata nella 1.7.1 è dei criteri «stretti» di Strauss.

| Area | Prima | Ora |
|---|---|---|
| BBS completo dalla lettura automatica | QS/rS in V1–V2 + R larghe in ≥ 3 laterali, oppure QRS ≥ 140 ms (Strauss) con 2 laterali | **AHA 2009**: QRS ≥ 120 ms, QS/rS in V1–V2, nessun segno di BBDx, nessuna q in I, V5, V6 (esclude q ≥ 1 mm o q ≥ 0,5 mm in ≥ 2 derivazioni) e R monofasiche a picco tardivo (≥ 55 ms) senza q in ≥ 2 tra I, aVL, V5, V6; in I e aVL basta R ≥ 2 mm (basso voltaggio periferico) |
| RS in V5–V6 | Escludeva la derivazione | Ammesso dall'AHA come **transizione spostata a sinistra**: segnalato nel referto con l'indicazione di registrare V7–V8 e valutare la dilatazione del VS |
| BBS incompleto | Solo con morfologia indicata a mano | Proposto anche dalla lettura automatica (QRS 110–119 ms, QS/rS in V1–V2, picco della R ≥ 60 ms senza q in ≥ 2 tra V4–V6, nessuna q in I, V5, V6); con il QRS letto dalla foto (tende a superare di 5–10 ms lo stampato) solo una nota: «con QRS stampato 110–119 ms = BBS incompleto» |
| Criteri di Strauss | «Strauss non soddisfatti» anche quando mancava solo il sesso o il notch | Testo preciso: soglia 140 ms uomo / 130 ms donna, «soddisfatti solo in una donna» se il sesso non è indicato, «verifica il notch medio-QRS» se il QRS è sufficiente; rilevanti soprattutto per la CRT |
| Risultato caso 24 | «Ritardo di conduzione intraventricolare aspecifico» | **BBS completo** (QS/rS V1–V2, R a picco tardivo senza q in I e aVL, RS senza q in V5–V6: transizione spostata) → valutazione dello ST con Sgarbossa/Smith/Barcellona |
| Test | — | onset_test 19/19 (+10: caso 24, esclusioni per q laterali, una sola laterale, rsR′ in V1, BBS incompleto), criteria_test 82/82 (+5), lvfunc 22/22, synth_photo_test 52/52; casi reali 19–23 invariati (23 resta BBS) |

## Novità 1.7.1 (15/12/2026)

Caso 23 di Cimox (ELI 280 6×2, griglia rossa marcata, foglio un po' curvo; stampato: ritmo sinusale 87/min, PR 148, QRS 154, QT/QTc 407/451, assi 68/−47/110, **blocco di branca sinistra** con deviazione assiale sinistra). Sul telefono l'app 1.7.0 dava ricostruzione sbagliata, «PR corto 84 ms», asse non letto, «Ritardo di conduzione intraventricolare aspecifico», STEMI «non conclusivo».

| Area | Causa | Correzione |
|---|---|---|
| Righe del tracciato / foto capovolta | Le linee spesse ORIZZONTALI della griglia (ogni 5 mm) entravano nella maschera e diventavano «righe» a metà strada tra le righe vere (copertura 0,6–0,97) → passo dimezzato, 6 righe sbagliate, impulsi di taratura «rovesciati» → foto ruotata di 180° per errore (a 2600 px, la risoluzione usata dal telefono) | Nuovo indice di «piattezza» della riga (punti entro ± 0,3 mm dalla mediana locale): righe vere 0,28–0,50, linee della griglia 0,67–0,97. Le righe piatte (≥ 0,62) si scartano se cadono fuori dal passo delle righe non piatte o fuori dal loro intervallo senza impulso; una derivazione piatta vera (elettrodo staccato) resta |
| PR sovrastimato (falso BAV I) | Nei complessi rS (II nel BBS con asse sinistro, emiblocco anteriore sinistro) l'apice arrotondato della piccola r iniziale veniva preso per il segmento PR → inizio del QRS ~50 ms in ritardo (PR 202 vs 148) | Riferimento al livello isoelettrico del ciclo; l'apice di una piccola onda iniziale (≤ 30% del QRS, entro 80 ms dal picco) si salta fino al segmento PR (entro 60 ms); onda iniziale lenta sotto la soglia di pendenza riconosciuta se preceduta da un segmento PR fermo. Le finestre della linea di base (ST, R/S, TP) restano quelle della regola precedente: misure di ST invariate |
| BBS letto come «ritardo aspecifico» | V5 a basso voltaggio e una q di 0,7 mm in V6 dalla foto lasciavano 2 derivazioni laterali tipiche invece di 3 | Criteri di Strauss: QS/rS in V1–V2, QRS ≥ 140 ms e R larghe a picco tardivo (≥ 60 ms) senza q in ≥ 2 tra I, aVL, V5, V6, nessun segno di BBDx → BBS |
| Risultato caso 23 | — | Foto di Drive: ritmo sinusale, PR 152, QRS 146, asse −40°, **BBS completo** + deviazione assiale sinistra; copia della chat: PR 146, BBS. Nessuna rotazione a 2200/2600/2954 px |
| Test | — | Nuovo tests/onset_test.js 9/9 (inizio del QRS con r/q iniziale, P vicina o attaccata, BBS con 2 laterali); criteria_test 77/77, lvfunc 22/22, synth_photo_test 52/52; casi reali 19–23: nessun peggioramento rispetto alla 1.7.0 |

## Novità 1.7.0 (14/12/2026)

Richieste di Cimox del 07/12 (A, B, C) e Daily ECG del 07/12 (caso 22).

| Area | Modifica |
|---|---|
| Screenshot in JPEG (caso 22) | Gli screenshot a griglia azzurra salvati in JPEG o inoltrati con WhatsApp (senza profilo colore Display P3) erano scambiati per carta rosa sotto luce fredda → «Carta millimetrata non riconosciuta». Ora il colore della griglia si distingue dalla quota di pixel rossastri (0% negli screenshot azzurri, ~15% nelle foto rosa sotto luce fredda) e, per gli screenshot a griglia azzurra/verde, il passo di 1 mm si misura con il periodogramma della luminanza, uguale nei due assi (pixel quadrati). Prima il passo verticale del caso 22 era letto 10,7 invece di 8,5 px/mm: impulso di taratura «7,5 mm» e ampiezze/ST ridotti del 20% anche nel PNG |
| A – Smith-modified Sgarbossa automatico | Con BBS o ritmo stimolato: punto J globale (fine del QRS nelle derivazioni simultanee) per lo ST delle derivazioni a basso voltaggio; tabella per derivazione (ST, R/S, rapporto ST/S, esito) nel referto e nei pannelli «Derivazioni»; S letta come valore minimo («≥»): rapporto massimo < 0,25 → negativo certo, altrimenti S ricostruita prolungando le branche → «OMI non escludibile – misura ST e S» (omiSosp), mai STEMI-equivalente da una stima |
| A – ritmo stimolato | Spike di stimolazione (salita e ritorno ≤ 6 ms, subito prima del QRS largo, in ≥ 60% dei battiti e ≥ 3 derivazioni) → «possibile ritmo stimolato dal ventricolo» proposto; spike cancellati prima delle misure. Senza spike visibili nessuna proposta |
| B – Cabrera / Chapman automatici | Incisura (plateau o inversione) sulla risalita della S in V3–V5 (Cabrera) e sulla salita della R in I, aVL, V6 sotto il 60% della R (Chapman; il notch medio-QRS del BBS vicino al picco non è un Chapman); durata misurata ≥ 32 ms ≈ 40 ms reali; ≥ 2 battiti e ≥ 60% dei battiti; solo con BBS o stimolazione VD, mai con QRS stretto, BBDx, CRT o tracce sovrapposte; foto/screenshot ≥ 6 px/mm (altrimenti nota). Proposta evidenziata e modificabile |
| C – DD STEMI/OMI vs ripolarizzazione precoce vs pericardite | Lettura automatica di PR sottoslivellato / PR in aVR (solo con STE e P riconosciute), segno di Spodick, onda J, ST concavo/convesso; reperto «Diagnosi differenziale del sopraslivellamento ST» con tabella a tre ipotesi (a favore, contro, valutazione) e conclusione; calcolatore nella scheda Calcoli. Sicurezza: con segni specifici di occlusione l'OMI prevale; con i soli criteri di voltaggio di STEMI e pattern di pericardite/RP la DD lo dice ma la scheda Infarto resta «alto» |
| Criteri e DD | Pagina Criteri: nuova sezione «DD del sopraslivellamento ST», sezione BBS/stimolato e pericardite aggiornate (ESC 2025: PCR e RM tra i criteri; Witting 2020; Porela 2012; Ginzton 1982; Dodd 2021 PERFECT; Lindow 2024; Théraulaz 2007; Das 2008) |
| Test | tests/criteria_test.js 77/77 (32 nuovi), tests/synth_photo_test.js 52/52 (37 nuovi, tra cui 5 PDF vettoriali sintetici; generatore tests/synth_lib.js), tests/lvfunc_test.js 22/22 |

## Novità 1.6.4 (07/12/2026)

Richiesta di Cimox del 07/12: modulo **«BBS / ritmo stimolato»**. Con blocco di branca sinistra o stimolazione dal ventricolo destro l'ECG si legge su due binari separati.

| Binario | Domanda | Strumento | Esito nel referto |
|---|---|---|---|
| Tratto ST | C'è un'occlusione in atto? | Sgarbossa / Smith-modified / Barcellona (invariati) | STEMI-equivalente → scheda «Infarto» |
| QRS | C'è una cicatrice? | **Segno di Cabrera** (incisura ≥ 40 ms sulla risalita della S in V3–V5), **segno di Chapman** (incisura sulla salita della R in I, aVL, V6), incisure **nuove** rispetto all'ECG precedente | «Cicatrice miocardica probabile» / «possibile IM recente»: **mai** nella scheda «Infarto» |

| Area | Modifica |
|---|---|
| Scheda Pattern | Nuova scheda «BBS / ritmo stimolato dal VD: cicatrice (QRS frammentato)» con 3 caselle |
| Regole | Cabrera → cicatrice probabile (BBS: sens. 27%, 47% anterosettale; stimolazione VD: spec. 97%, sens. 23,6%, OR 9,9, apicale = settale – Tzeis 2014). Cabrera + Chapman → sens. 77,7%, spec. 82,2% (PACE 2002). Chapman da solo → solo informativo. Incisure nuove → «possibile IM recente» (livello alto; modifiche seriali sens. 67% nel BBS), nota sull'IM correlato a procedura nel post-cardiochirurgia. Ogni reperto riporta l'esito di Smith-Sgarbossa |
| Sicurezza | Non applicati con QRS stretto (→ onde Q della UDMI) né con stimolazione biventricolare (non validati). Nota sul filtro: il filtro «monitor» a 40 Hz può cancellare le incisure |
| Riepilogo | Con BBS o stimolazione VD il referto mostra sempre «occlusione acuta / cicatrice valutate separatamente» (informativo) |
| Criteri e DD | Pagina Criteri: sezione «BBS e ritmo stimolato» con tabelle e fonti; «Possibili cause e diagnosi alternative» per i nuovi reperti |
| Test | tests/criteria_test.js 45/45 (12 nuovi), tests/lvfunc_test.js 22/22, tests/synth_photo_test.js 15/15; interfaccia a 390 e 1000 px senza errori |

Fonti: Cabrera E, Friedland C. Arch Inst Cardiol Mex 1953;23:441; Cardiol Clin 1987;5:393; Pacing Clin Electrophysiol 2002;25:1061; Tzeis S et al. Int J Cardiol 2014;177:977; Herweg B, Marcus MB, Barold SS. Herzschrittmacherther Elektrophysiol 2016;27:307; Smith SW et al. Ann Emerg Med 2012;60:766.

## Novità 1.6.3 (07/12/2026)

Richiesta di Cimox del 07/12 (Daily ECG: screenshot 3×4 di STEMI inferiore letto correttamente, ma «Onda P —» e «PR —»).

| Area | Modifica |
|---|---|
| Derivazioni con la lesione | Nuova sezione nella schermata iniziale: le 12 derivazioni ricostruite in pannelli (2 colonne sul telefono, 3×4 su schermi larghi). Nelle derivazioni con la lesione l'intestazione è colorata (rosso = sopraslivellamento, blu = sottoslivellamento reciproco, arancio = ST non letto tra due derivazioni con STE) e il tratto ST di ogni battito (J → J+80 ms) è evidenziato, con il valore in mm. Tocca un pannello per misurare lo ST in quella derivazione. Sempre presente, anche senza infarto (valori di ST e derivazioni non lette). |
| Coronaria colpita | Schema originale delle coronarie (TC, IVA con diagonali, Cx con marginali, CDx con ramo del VD e IVP) con il territorio a valle della lesione evidenziato e il punto di occlusione; barre IVA / Cx / CDx con la confidenza QUALITATIVA dei criteri ECG (alta / media / bassa; «alternativa» per la diagnosi differenziale), motivazioni e azione. Nessuna percentuale. |
| PR dalla foto | Con P riconosciute e coerenti, qualità 50–69/100 e PR 120–200 ms il PR viene proposto (prima solo con qualità ≥ 70: causa del «PR —» sul telefono). PR corto o lungo solo con qualità ≥ 70 (nessun falso BAV I). |
| Durata della P dalla foto | Prima mai proposta. Ora: < 120 ms proposta; ≥ 120 ms mostrata «≈» ma NON usata per i criteri (la foto tende a sovrastimarla di 10–20 ms: 126–138 ms letti vs 119 ms del visualizzatore; ≥ 120 ms darebbe anomalia atriale sinistra / blocco interatriale). |
| Misure | Griglia 3×3 nella schermata iniziale: FC, asse, onda P, PR, QRS, QT, QTc, QTc di Bazett, RR. |
| Test | tests/criteria_test.js 33/33 (8 nuovi), tests/lvfunc_test.js 22/22, tests/synth_photo_test.js 15/15. |

## Novità 1.6.2 (07/12/2026)

| Area | Modifica |
|---|---|
| Righe del tracciato (caso 21) | Con testo stampato sopra la griglia, foglio sovrapposto o impulsi non riconosciuti: scelta della **catena di righe equidistanti** (± 12%) con la traccia migliore; testata, piè di pagina e apici degli impulsi esclusi; in Automatico il 6×2 è riconosciuto (prima 12×1, 3×4 o 2 righe); con ≥ 3 derivazioni a battiti non riconosciuti la foto viene riletta a 2200/3000 px |
| Griglia scura (caso 19) | Linee verticali spesse entrate nella maschera riconosciute (picchi periodici a 5 mm) e separate dalla traccia (pixel più scuri della linea, colonne ricostruite); non più scambiate per contatti con la riga vicina; consiglio «Griglia molto scura: rifai la foto con luce bianca» senza bloccare la lettura |
| Prospettiva residua | Sfasamento orizzontale tra le righe stimato per correlazione e corretto nei battiti di consenso (FC, P) |
| Extrasistoli (caso 20) | Battito prematuro + pausa = extrasistole (ventricolare se QRS diverso o pausa compensatoria), esclusa dalle misure e dalla ricerca delle P; conclusione «Ritmo sinusale con complessi prematuri ventricolari occasionali» |
| BBDx + EAS (caso 20) | BBDx anche con R dominante in V1 e S larghe laterali; EAS con R dominante in aVL e rS in II/III/aVF → **Blocco bifascicolare (BBDx + EAS)**; ST-T secondario del BBDx; IVS solo «possibile» con BBDx/EAS (criterio di Gertsch) |
| Regole | QRS largo dalla foto senza morfologia leggibile → «QRS largo: morfologia da definire»; QRS 111–119 dalla foto → nessun ritardo aspecifico; QRS largo regolare senza P lette → «più probabile ritmo sinusale con disturbo di conduzione»; QT corto dalla foto → solo invito a misurarlo; niente flutter con foto di qualità < 60; QT modificato di Bogossian (QT − 0,485 × QRS); P solo se riconosciute in ≥ 3 battiti |
| Sicurezza | ST con R/S variabili accettato se coerente in ≥ 4 battiti (QRS < 120 ms) ma non se scende da J a J+60 di > 0,6 mm (falso STEMI); pericardite / «favorire OMI» solo con STE ≥ 1 mm (≥ 2 mm V2–V3) in ≥ 4 derivazioni o PR sottoslivellato; Smith-Sgarbossa/Barcellona non calcolati con S «≥» (minime) dalla foto; formula IVA con R/S di V2–V4 incerte e STD isolato in V1–V4 → «non escludibile» invece di OMI |
| Funzione VS | «Ritmo a QRS largo — onde P da definire» non è più etichettato «aritmia ventricolare» |
| Test | `node tests/criteria_test.js` (22/22), `node tests/synth_photo_test.js` (foto sintetiche, 15/15; 1.6.1: 12/15), `node tests/lvfunc_test.js` (22/22) |

## Novità 1.6.1 (30/11/2026)

| Area | Modifica |
|---|---|
| Scheda Infarto | Senza infarto: «Nessun segno di STEMI · STEMI-equivalente · OMI · NSTEMI». Con infarto: tipo (STEMI / STEMI-equivalente / OMI / NSTEMI), **area** e **coronaria colpita** con confidenza, criteri soddisfatti |
| Non conclusivo | Spiega quali derivazioni non sono state lette; pulsante «Misura lo ST in …»; «Basso» solo se nessuna coppia contigua è del tutto non letta |
| Lettura foto | ST misurato anche quando le R/S toccano la riga vicina (voltaggi precordiali alti), se J, ST e linea di base PR sono liberi e coerenti |
| Sicurezza | «STEMI probabile» con derivazione intermedia non letta (es. STE in V2 e V4, V3 non letta) e «STEMI non escludibile» |
| Funzione ventricolare | Spostata nella pagina Referto |

## Novità 1.6.0 (30/11/2026) — interfaccia in stile PMcardio

| Schermata | Cosa contiene |
|---|---|
| **ECG** (iniziale) | Tracciato con schede **Visualizzazione** (ricostruzione delle 12 derivazioni lette, ⛶ tutto schermo in orizzontale) e **Originale** (la foto); subito l'interpretazione automatica: **Infarto · STEMI/OMI** (barra Basso / Non conclusivo / Alto, reperti, arteria colpita probabile), **Funzione ventricolare sinistra**, **Valutazione complessiva** (conclusione, ritmo, conduzione, ipertrofia, ripolarizzazione e QT, asse), **Misure**; pulsanti «Modifica manualmente» e «Referto completo e PDF» |
| **Modifica** | Tracciato a tutta larghezza senza la finestra nera (⛶ tutto schermo), tutti gli strumenti di prima: Sposta, Calibra, Calibro, Calibro mobile, Marca R/P, misure guidate PR/QRS/R/ST/QT/PP/RR/RP, lettura automatica, misure stampate |

- **Funzione ventricolare** (`lvfunc.js`): **non** è una stima della frazione di eiezione (LVsense di PMcardio è un modello di intelligenza artificiale); l'app indica se l'ECG ha i segni associati a disfunzione sistolica (FA, onde Q, IVS, blocco di branca/QRS ≥ 120 ms, deviazione assiale sinistra: Davie, BMJ 1996) → «possibile, ecocardiogramma», o se è normale → «poco probabile» (VPN ~91% per FE ≤ 40%, ~80% per FE < 50%: Heart 2004). Con la **FEVS da eco** inserita: classificazione **ESC 2026** (ridotta < 50%, conservata ≥ 50%).
- Niente più diciture «da verificare / da confermare» né «REFERTO PROVVISORIO»; resta l'avvertenza «l'ECG non è un test per escludere l'infarto».
- Criteri e lettura delle foto invariati. Test: `node tests/lvfunc_test.js` (18/18).

## Novità 1.5.8 (30/11/2026)

- **Formato riconosciuto anche con il profilo sbagliato**: se il profilo impostato non corrisponde al tracciato, l'app prova il riconoscimento automatico e lo segnala.
- **Screenshot a bassa risoluzione (3–4 px/mm)**: battiti riallineati ai QRS sincroni, punto J corretto dopo QRS piccoli, battiti tagliati esclusi, ST sul **battito mediano**.
- **Arteria colpita probabile** (nuovo `culprit.js`) nella conclusione di ogni STEMI/OMI, con confidenza alta/media/bassa e motivazione.
- **Distorsione terminale del QRS** proposta automaticamente; **ritmo sempre con diagnosi più probabile e DD**; «OMI non escludibile» con FA/flutter.
- Test sintetici in `tests/` (nessun dato di paziente, nessuna dipendenza): `node tests/criteria_test.js`, `node tests/synth_photo_test.js`, `node tests/lvfunc_test.js`.

## Pubblicazione su GitHub Pages

1. Repository `ecgcheck1.0` nell'account `Cimox44` (o nuovo repository).
2. **Add file → Upload files**: carica tutti i file e trascina le cartelle intere `icons/` e `lib/`
   (la struttura delle cartelle deve restare identica). Per aggiornare: carica i file nuovi sopra i vecchi.
3. **Settings → Pages → Branch: main / root → Save**.
4. Apri `https://cimox44.github.io/ecgcheck1.0/` in Chrome Android → ⋮ → **Installa app**.
   Alla pubblicazione di una revisione l'app mostra "Nuova versione disponibile → Aggiorna".
5. **Non caricare nel repository foto o PDF di pazienti** (il repository è pubblico).

## Lettura automatica della foto (v1.2)

| Fase | Cosa fa |
|---|---|
| Carta | individua il foglio rosa/bianco e lo separa dallo sfondo |
| Orientamento | riconosce foto ruotate di 90°/180°/270° e inclinate (fino a ~10°) |
| Prospettiva | corregge inclinazione e taglio (shear) misurando l'angolo delle righe della griglia |
| Griglia | misura il passo dei quadretti da 1 e 5 mm (px/mm) |
| Taratura | cerca l'impulso rettangolare da 10 mm (= 1 mV) all'inizio di ogni riga |
| Traccia | separa la traccia dalla griglia e dalle scritte, segue la linea colonna per colonna |
| Derivazioni | assegna le derivazioni secondo il **profilo dell'apparecchio** |
| Misure | battiti, mediana, R, S, Q, ST (J e J+60), T, QRS, QT, PR, FC, asse (esagonale) |
| Qualità | punteggio 0–100 (nitidezza, risoluzione, continuità, righe, taratura, prospettiva) |

**Profili apparecchio** (scheda ECG → Tecnica → *Profilo*): Automatico · Welch Allyn/Hillrom **ELI 280**
6×2 · Standard 6×2 · 3×4 + 1 ritmo · 3×4 + 3 ritmi · 3×4 · 12×1. Se un domani cambiate elettrocardiografo,
scegliete il profilo con la stessa disposizione (o "Automatico") e segnalate le letture errate:
il profilo verrà aggiunto nella revisione successiva.

### Come fotografare

| ✅ Fare | ❌ Evitare |
|---|---|
| Foglio piatto, intero nell'inquadratura, telefono parallelo al foglio | Foglio piegato, angoli tagliati |
| Buona luce uniforme, senza flash diretto | Riflessi, ombre del telefono |
| Messa a fuoco sul tracciato (tocca lo schermo), mano ferma | Foto mossa/sfocata (viene rifiutata) |
| Risoluzione piena della fotocamera | Screenshot di chat compresse |
| Coprire o ritagliare i dati del paziente | Nome/cognome visibili |

Il **PDF esportato dall'elettrocardiografo** resta la fonte più precisa (traccia vettoriale).

## Flusso d'uso

1. **ECG** → 📷 foto o 📂 PDF → l'app legge il tracciato, **applica automaticamente** i valori e genera il referto
   (banner «Referto automatico – da verificare», valori incerti in giallo) → controlla; «Annulla lettura automatica» se serve.
2. Se la lettura non riesce o un valore è sbagliato: **Calibra** → strumenti guidati **PR, QRS, Onda, ST, QT, PP, RR, RP**
   (tocchi indicati passo per passo, poi *Applica*); **Marca R / Marca P** per FC, RR, regolarità; trascina i rombi
   di apice R/S letti dalla foto.
3. **Ritmo**, **Derivazioni**, **Pattern**: completa la morfologia (onde P, BBDx/BBSx, ecc.). Con QRS ≥ 120 ms
   indica sempre la morfologia: l'app avvisa che lo ST può essere secondario.
4. **Referto**: esito OMI, ritmo, misure, reperti con fonti → 📄 PDF, 📤 Invia, 🖨 Stampa, 💾 Archivio.
5. Se una lettura è sbagliata: **📨 Segnala una lettura errata** (file JSON anonimo) e
   **Info → Precisione della lettura automatica → Esporta** (registro delle correzioni manuali).
   Questi file servono a correggere l'app nelle revisioni.

## Revisioni a breve termine

- Revisione **settimanale** programmata (lunedì): criteri, linee guida nuove, test automatici
  (53 casi del motore dei criteri + 25 dei calcolatori, PDF sintetici, 33 foto sintetiche ELI 280 6×2 e 3×4+1
  ruotate/prospettiche/sfocate/mosse/JPEG a 5–8 px/mm, FC 50–130/min, R fino a 25 mm con righe vicine), correzioni.
- `criteria.js → META.version / criteriaVersion / lastReview / nextReview`: alla scadenza l'app mostra un
  avviso e, se autorizzata, una notifica.
- Ogni revisione: aggiorna i file, incrementa `VERSION` in `sw.js`, nota nel registro modifiche (Info).

## Aggiornamento 1.5.7 (28/11/2026) — fibrillazione atriale automatica

| Area | 1.5.6 | 1.5.7 |
|---|---|---|
| FA (RR irregolarmente irregolari senza P) | «ritmo non classificato» | «Fibrillazione atriale (a risposta rapida)» proposta automaticamente con indici RR (RMSSD normalizzato, pNN50) e DD; esclusi battiti persi/in più, extrasistoli, bigeminismo |
| Righe spurie a metà tra le righe | tolte solo con copertura < 0,75 | tolte anche con copertura < 0,9 se a metà strada |
| Foto 3000–4000 px | a volte «griglia non visibile» | riduzione di alta qualità + nuovo tentativo ad altre risoluzioni |
| Asse con QRS periferici < 3 mm | proposto (instabile) | non proposto («non determinabile dalla foto») |
| Ritmo non classificabile | «Ritmo non classificato» | descrizione: regolare/irregolare, QRS, FC, cosa manca |

Fonti: Hindricks/Van Gelder et al., ESC 2024 Guidelines for AF (diagnosi ECG: RR irregolarmente irregolari, assenza di onde P distinte); Dash S et al., Ann Biomed Eng 2009 (indici di irregolarità RR per la rilevazione automatica della FA).

## Aggiornamento 1.5.6 (27/11/2026) — ritmo e onde P più robusti

| Problema (caso 16 sul telefono) | Correzione |
|---|---|
| QRS perso o T contata come QRS nella riga del ritmo → RR «irregolare» | regolarità valutata sui QRS sincroni delle altre derivazioni; 1–2 RR anomali con P coerenti non bloccano più il ritmo |
| P non riconosciute in II | rianalisi con i QRS sincroni; seconda derivazione della riga del ritmo; mai un BAV I da letture di ripiego (PR 100–200 ms) |

## Aggiornamento 1.5.5 (27/11/2026) — onde Q patologiche automatiche e foto ad alta risoluzione

| Area | 1.5.4 | 1.5.5 |
|---|---|---|
| Foto del telefono (alta risoluzione) | righe spurie a metà tra le righe → 12×1, «ritmo non classificato», asse sbagliato | righe fuori passo scartate: caso 16 sinusale, FC 89, PR 110, asse −10° a ogni risoluzione |
| Onde Q / QS | solo casella manuale | automatiche (IV UDMI): Q > 20 ms o QS in V2–V3; Q ≥ 30 ms e ≥ 1 mm o QS in ≥ 2 derivazioni contigue; durata della Q misurata |
| PR corto | non in conclusione, spesso non proposto | in conclusione con la misura |

Fonte: Thygesen K et al., Fourth Universal Definition of Myocardial Infarction (2018), Eur Heart J 2019;40:237–269.

## Aggiornamento 1.5.4 (27/11/2026) — conclusione con misure e pannello ipertrofia

| Area | 1.5.3 | 1.5.4 |
|---|---|---|
| BBS con V1–V2 illeggibili (S sovrapposte) | non riconosciuto → «ritardo di conduzione aspecifico» | riconosciuto da R laterali larghe a picco tardivo senza q né S (≥ 3 derivazioni), QRS ≥ 130 ms, nessun segno di BBDx |
| Conclusione | solo titoli | titoli con misure (QRS, PR, prove della morfologia) |
| Ipertrofia | solo se positiva | pannello in tabella con TUTTI i criteri IVS e IVD: misura, soglia, esito, fonte |
| IVS con BBS e S sovrapposte | «non esclusa» | «IVS possibile – S profonde da misurare» |
| BAV I dalla foto con PR 201–225 ms | BAV I | «possibile, PR al limite: verifica» |

Fonti: Hancock EW et al., AHA/ACCF/HRS 2009 parte V; Peguero JG et al., JACC 2017;69:1694; Casale PN et al., 1985 (Cornell); Molloy TJ et al., 1992 (prodotto di Cornell); Klein RC et al., Am Heart J 1984; Mehta A et al., Am J Cardiol 2000; Burgos PFM et al., Arq Bras Cardiol 2017.

## Aggiornamento 1.5.3 (27/11/2026) — blocchi di branca automatici e conclusione immediata

| Area | Prima (1.5.2) | Ora (1.5.3) |
|---|---|---|
| Blocco di branca dalla foto/PDF | mai riconosciuto (morfologia da spuntare a mano) → «ritardo di conduzione aspecifico» | BBS/BBDx riconosciuti in automatico (AHA/ACCF/HRS 2009), caselle evidenziate «da verificare» |
| Referto | lista di reperti | **Conclusione** in testa (e nel PDF): diagnosi principali in ordine di gravità |
| Ripolarizzazione nel BBS | solo Sgarbossa | reperto «Alterazioni secondarie della ripolarizzazione (da BBS)» + segni di ischemia |
| IVS con BBS | «criteri non applicabili» | criteri specifici (SV2+RV6 > 45 mm, Sokolow ≥ 30, RaVL ≥ 11, AAS ± QRS > 155 ms); negativi = non esclusa → eco |
| PR dalla foto | proposto anche se incoerente tra i battiti (falso BAV I) | proposto solo con dispersione ≤ 45 ms |

Fonti: Hancock EW et al., AHA/ACCF/HRS 2009 parte V; Surawicz B et al., AHA/ACCF/HRS 2009 parte III; Klein RC et al., Am Heart J 1984; Mehta A et al., Am J Cardiol 2000;85:354; Burgos PFM et al., Arq Bras Cardiol 2017;108:47; Sgarbossa NEJM 1996; Smith Ann Emerg Med 2012.

## Aggiornamento 1.5.2 (27/11/2026) — foto ad alta risoluzione e PR corto

- Nitidezza: nessuna penalità sopra 7 px/mm (le foto nitide dei telefoni moderni non sono più «mosse»).
- Onde P con PR corto (~100 ms) riconosciute; P accettate anche se mancano in 1–2 battiti, solo con posizione costante (±15 ms) e ampiezza ≥ 0,5 mm.

## Aggiornamento 1.5.1 (23/11/2026) — STEMI non perso

- Dalla foto, nelle derivazioni con R/S variabili tra i battiti, lo ST viene proposto se è un sopraslivellamento ≥ 1,5 mm coerente (prima veniva scartato: STEMI inferiore non riconosciuto). I sottoslivellamenti in quelle derivazioni restano esclusi.

## Aggiornamento 1.5.0 (23/11/2026) — referto tutto automatico

| Novità | Dettaglio |
|---|---|
| Flusso automatico | Foto/screenshot/PDF → lettura **applicata subito** → referto con banner «Referto automatico – da verificare»; «Annulla lettura automatica» |
| Affidabilità | Lettura, ritmo, asse e OMI con livello alta/media/bassa/insufficiente; valori incerti evidenziati in giallo; registro delle correzioni |
| Modulo OMI | «Nessun criterio OMI nelle N/12 derivazioni lette (non lette: …)», «OMI sospetto – verifica», «Lettura non affidabile»; negativo pieno solo con 12/12 verificate |
| Foto | Foglio intero con testata stampata, righe spurie, dominante fredda, battiti di consenso per la misura, screenshot grigi 3×4 |
| Onda T | Nuovo calcolatore (scheda Calcoli) + regola automatica prudente + sezione nella pagina Criteri |
| Diagnosi alternative | Blocco «Possibili cause e diagnosi alternative» per ogni reperto anomalo (anche nel PDF, forma breve) |

**Come si usa**: 1) 📷/📂 carica l'ECG → 2) leggi il banner (affidabilità) e i valori in giallo → 3) correggi nelle schede o con calibro/strumenti (il referto si aggiorna) → 4) «Ho verificato» → 5) 📄 PDF.

## Aggiornamento 1.4.1 (17/11/2026) — guadagno sicuro

- Il guadagno cambia rispetto ai 10 mm/mV impostati solo con impulso di taratura riconosciuto in ≥ 2 righe (±10% di 5/20 mm); altrimenti avviso e guadagno invariato (evita ampiezze raddoppiate e false IVS sugli screenshot senza taratura).
- Limite noto: screenshot con griglia grigia scura a bassa risoluzione non ancora affidabili.

## Aggiornamento 1.4.0 (16/11/2026) — affidabilità delle foto, misure stampate, calibro mobile

- **Foglio incurvato**: linea di base di ogni riga inseguita in bande verticali di 25 mm e raddrizzata riga per
  riga (parabola robusta); scala dei tempi resa uniforme dal passo locale della griglia (strisce di 40 mm).
- **Traccia sottile**: tratti ripidi del QRS recuperati nel canale rosso e ricuciti.
- **FC**: battiti di consenso tra derivazioni simultanee (FC ±1/min sulle 7 foto reali di prova).
- **Sicurezza**: ST dalla foto solo se coerente tra i battiti; criteri OMI da valori non verificati della foto →
  «OMI sospetto – da verificare»; STDmax V1–V4 con BBDx/QRS ≥ 120 ms → «da confermare».
- **Misure stampate** (scheda ECG): FC, PR, QRS, QT, QTc, assi P-R-T, criteri di voltaggio IVS; prevalgono sulla foto.
- **Calibro mobile** (barra strumenti «⇹»): due linee trascinabili singolarmente o come coppia, linee orizzontali
  per le ampiezze, marcia (march-out), «Usa come RR/PP/PR/QRS/QT», serie di battiti con media/min/max/variabilità.
- Limiti noti: QRS sottostimato con BBDx; ST dalla foto con possibile sovrastima nelle derivazioni con R alta;
  voltaggi precordiali molto alti = valori minimi.

## Aggiornamento 1.3.7 (11/11/2026) — sicurezza delle derivazioni

- Controllo di coerenza (righe mancanti, identità di Einthoven/Goldberger): se fallisce, «DERIVAZIONI NON AFFIDABILI» e dalla foto solo FC, RR e QT.
- Pausa/arresto proposto solo con RR ≥ 2 s e ≥ 1,5 × RR mediano.

## Aggiornamento 1.3.6 (11/11/2026) — falso OMI e BAV I

- OMI inferiore «sotto soglia» con reciprocità in aVL: STE ≥ 0,5 mm in ≥ 2 derivazioni inferiori; con QRS ≥ 120 ms declassato a «da confermare».
- «STE diffuso: favorire OMI» solo con STE reale in ≥ 2 derivazioni; PR alterato isolato → reperto informativo.
- PR dalla foto applicato se le P sono coerenti e la qualità ≥ 70/100 (BAV I riconosciuto).
- Dalla foto lo ST non viene applicato nelle derivazioni con QRS molto variabili da battito a battito.
- Pattern di pericardite e «favorire OMI» solo con STE diffuso (≥ 4 derivazioni, ≥ 2 territori); PR alterato isolato → informativo.
- T negative in III + aVF riconosciute; PP e frequenza atriale proposti con P prima di ogni QRS.
- Limite noto: QRS dalla foto sottostimato nei blocchi di branca; righe slittate con foglio incurvato (in correzione nella 1.4.0).

## Aggiornamento 1.3.5 (10/11/2026) — PP e RR

- PP < 170 ms (FC atriale > 350/min) scartato e segnalato; «Marca P» avvisa se si marcano inizio e fine della stessa P.
- Foto: RR medio dalla riga del ritmo (coerente con min–max).
- IVS da criteri di voltaggio con ampiezze lette dalla foto non verificate: reperto «da verificare» (informativo) finché l'operatore non conferma le misure.

## Aggiornamento 1.3.4 (10/11/2026) — onde P e referto

- Onde P riconosciute anche se un singolo battito ha un picco anomalo (tolleranza ± 40 ms dalla mediana): ritmo sinusale e PR proposti sulle foto ELI 280 6×2.
- Scheda Referto: avviso e pulsante «Applica» quando la lettura automatica è pronta ma non applicata.
- Criteri: bassi voltaggi nel post-cardiochirurgia con confronto con l'ECG preoperatorio e diagnosi differenziale.

## Aggiornamento 1.3.3 (10/11/2026) — righe e derivazioni

| Problema segnalato | Correzione |
|---|---|
| Foto ELI 280 con foglio coperto in alto: derivazioni sulle righe sbagliate (falsa FA, falsa IVD, falso STD reciproco, falso OMI) | Righe scelte con la disposizione dell'impulso della maggioranza e passo robusto; riga di testo a piè di pagina scartata |
| Precordiali alte e intrecciate: ST/R fittizi | Derivazioni con pochi battiti riconosciuti → valori non proposti; R/S variabili segnalate |
| DD pericardite / OMI poco chiara | PR sottoslivellato misurato rispetto al TP e proposto nei Pattern; ST anche rispetto al TP; STD in aVL «contro» la pericardite solo se ≥ 0,5 mm (criteri 2026.11.5) |

## Aggiornamento 1.3.2 (10/11/2026) — orientamento, ritmo, punto J

| Problema segnalato | Correzione |
|---|---|
| Screenshot letto capovolto (derivazioni scambiate, onde invertite, asse errato) | Riconosciuti screenshot ruotati di 180°/270° con taratura a fine riga; pulsante «🔃 Rileggi ruotato di 180°» |
| Ritmo non riconosciuto | Onde P piccole riconosciute (base TP, PR dal picco) |
| Falso OMI posteriore | Punto J non più sul nadir della S; STD ascendente del punto J (J+60 > −0,5 mm) non considerato ischemico (criteri 2026.11.4) |

## Aggiornamento 1.3.1 (10/11/2026) — screenshot

| Area | Modifica |
|---|---|
| Screenshot / immagini digitali | Griglia blu, grigia, verde o rosa riconosciuta automaticamente; traccia sottile; immagini piccole ingrandite (×2–3); impulso di taratura a fine riga (non più scambiato per foto capovolta); bordi e righe senza impulso gestiti |
| Test | 16 screenshot sintetici entro gli obiettivi; screenshot reale PMcardio 3×4+1 letto 12/12; foto ELI 280 invariate |

**Consiglio:** per lo screenshot ingrandisci il tracciato a tutto schermo prima di catturarlo (almeno ~3 px per mm). Il PDF originale resta più preciso.

## Revisione 1.3.0 (09/11/2026)

| Area | Modifica |
|---|---|
| Strumenti guidati | Barra ECG: PR, QRS, Onda (R/S/Q/P/T: ampiezza mm/mV + durata), ST (base → J → J+60 con soglia STEMI della derivazione), QT/QTc, PP, RR, RP; ogni strumento con istruzioni dei tocchi, risultato immediato e «Applica» |
| Onde manuali | Tabella Derivazioni con P, Q, R, S, J, J+60, T in mm, mV o mm sulla carta (guadagno 5/10/20) e durate in ms; validazione immediata; i valori corretti a mano (✎) prevalgono sulla lettura automatica e vanno nel registro di precisione |
| Foto – onda R | Corretta la sovrastima: con tracce di righe vicine fuse (R alte/S profonde nel 6×2) la traccia non viene più "dirottata" sulla riga vicina; le R alte non sono più tagliate a ~16 mm; valore minimo «≥» e ST «n.m.» dove le tracce si toccano; punti base/apice trascinabili sul tracciato |
| Foto – misure | QRS e punto J più robusti (FC alte, T precoci, linee spesse a 8 px/mm); foto mosse riconosciute (nitidezza direzionale) |
| Calcolatori | Asse (minimi quadrati, I/aVF, isodifasica, sistema esassiale disegnato, sovrascrivibile); ST a 12 derivazioni (soglie per sesso/età, contiguità, reciprocità, Armstrong, ST/T, Meyers); QTc (Bazett, Fridericia, Framingham, Hodges, Bogossian, media su più battiti) |
| Criteri (testo) | Nuova pagina con IVS/IVD, OMI/STEMI-equivalenti, pericardite, ripolarizzazione precoce e Shanghai score 2026, BAV, blocchi di branca, TRNAV/TRAV, FA/flutter, pacemaker, QT |
| Linee guida | ESC 2026 scompenso (HFmrEF abolito: HFrEF < 50%, HFpEF ≥ 50%); consenso APHRS/JHRS 2026 sulle sindromi dell'onda J (Shanghai score modificato) |

## Privacy

Tutti i dati restano sul dispositivo (localStorage / IndexedDB); la lettura della foto avviene sul telefono,
nessun invio a server. Non inserire nome e cognome. I file di segnalazione non contengono l'immagine.
