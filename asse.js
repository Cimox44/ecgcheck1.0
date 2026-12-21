/* =====================================================================
   ECGcheck — Pagina «Asse elettrico: calcolo manuale» (1.7.7, richiesta di Cimox)
   Calcolatore manuale dell'asse del QRS (e, con lo stesso metodo, dell'onda T e dell'onda P) dalle ampiezze
   misurate nelle 6 derivazioni periferiche, separato dal calcolo automatico del referto, con le regole e le
   modalità di inserimento dei dati.
   Metodi: quadranti (I, aVF, II), I/aVF, derivazione isodifasica, minimi quadrati sulle 6 periferiche
   (lo stesso del referto). Controlli di coerenza: Einthoven (II = I + III) e Goldberger (aVR + aVL + aVF = 0).
   Classi: QRS – Surawicz B et al. AHA/ACCF/HRS 2009 parte III; T – Kors JA et al. Lancet 1998 (Rotterdam);
   P – 0°/+75°; angolo QRS-T – ≤ 45° normale, 45–90° ai limiti, > 90° ampio (Chua KC et al. 2016).
   Funzioni pure testabili in Node (tests/asse_test.js) + rendering della pagina.
   ===================================================================== */
(function (root) {
  'use strict';
  const TL = (typeof module !== 'undefined' && module.exports) ? require('./tools.js') : root.ECGTools;
  const LIMB = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF'];
  const ANG = { I: 0, II: 60, III: 120, aVR: -150, aVL: -30, aVF: 90 };
  const ONDE = { qrs: 'QRS', t: 'onda T', p: 'onda P' };

  function n(v) { if (v === '' || v === null || v === undefined || v === true || v === false) return null; const x = Number(String(v).replace(',', '.')); return Number.isFinite(x) ? x : null; }
  function f(x, d) { if (x == null || !Number.isFinite(x)) return '—'; const k = Math.pow(10, d || 0); return (Math.round(x * k) / k).toString().replace('.', ','); }
  function sg(x) { return x == null ? '—' : (x > 0 ? '+' : '') + f(x) + '°'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function norm180(a) { let x = a; while (x > 180) x -= 360; while (x <= -180) x += 360; return x; }

  /* ---------- valore netto di una derivazione ----------
     QRS: modo «rqs» → R − |Q| − |S| (Q e S inserite senza segno; QS = R 0 e S = profondità; con rSR′ si somma R + R′
     nel campo R, con S′ si somma a S); modo «netto» → valore con il segno. T e P: ampiezza del picco con il segno
     (bifasica = somma algebrica delle due fasi). */
  function netto(onda, modo, v) {
    v = v || {};
    if (onda === 'qrs' && modo !== 'netto') {
      const r = n(v.r), q = n(v.q), s = n(v.s);
      if (r === null && q === null && s === null) return null;
      return (r || 0) - Math.abs(q || 0) - Math.abs(s || 0);
    }
    return n(onda === 'qrs' ? v.net : v.a);
  }

  /* ---------- metodo dei quadranti (I e aVF, poi II per il limite di −30°) ---------- */
  function quadranti(nets) {
    const sI = n(nets.I), sF = n(nets.aVF), sII = n(nets.II);
    if (sI === null || sF === null) return null;
    const pos = x => x > 0.25, neg = x => x < -0.25;
    if (!pos(sI) && !neg(sI) && !pos(sF) && !neg(sF)) return { txt: 'I e aVF entrambe isodifasiche: asse indeterminato', range: null };
    if (pos(sI) && pos(sF)) return { txt: 'I + e aVF + → tra 0° e +90° (normale)', range: [0, 90] };
    if (pos(sI) && neg(sF)) {
      if (sII === null) return { txt: 'I + e aVF − → tra 0° e −90°: serve II per distinguere normale (fino a −30°) e deviazione sinistra', range: [-90, 0] };
      return pos(sII) ? { txt: 'I +, aVF − e II + → tra 0° e −30° (normale)', range: [-30, 0] } : neg(sII) ? { txt: 'I +, aVF − e II − → tra −30° e −90° (deviazione assiale sinistra)', range: [-90, -30] } : { txt: 'I +, aVF − e II isodifasica → circa −30° (limite della norma)', range: [-35, -25] };
    }
    if (neg(sI) && pos(sF)) return { txt: 'I − e aVF + → tra +90° e +180° (deviazione assiale destra)', range: [90, 180] };
    if (neg(sI) && neg(sF)) return { txt: 'I − e aVF − → tra −90° e ±180° (asse estremo «nord-ovest»)', range: [-180, -90] };
    if (!pos(sI) && !neg(sI)) return { txt: 'I isodifasica → asse circa ' + (pos(sF) ? '+90°' : '−90°'), range: pos(sF) ? [80, 100] : [-100, -80] };
    return { txt: 'aVF isodifasica → asse circa ' + (pos(sI) ? '0°' : '±180°'), range: pos(sI) ? [-10, 10] : [170, 190] };
  }

  /* ---------- coerenza delle periferiche ---------- */
  function coerenza(nets) {
    const out = [], mx = Math.max.apply(null, LIMB.map(l => Math.abs(n(nets[l]) || 0)).concat([0]));
    const tol = Math.max(1, 0.25 * mx);
    const I = n(nets.I), II = n(nets.II), III = n(nets.III), R = n(nets.aVR), L = n(nets.aVL), F = n(nets.aVF);
    if (I !== null && II !== null && III !== null) {
      const e = II - (I + III);
      out.push({ ok: Math.abs(e) <= tol, txt: 'Einthoven: II = I + III → ' + f(II, 1) + ' vs ' + f(I + III, 1) + ' (differenza ' + f(e, 1) + ' mm)' });
    }
    if (R !== null && L !== null && F !== null) {
      const g = R + L + F;
      out.push({ ok: Math.abs(g) <= tol, txt: 'Goldberger: aVR + aVL + aVF = 0 → ' + f(g, 1) + ' mm' });
    }
    // inversione dei cavi delle braccia: I negativa con aVR positiva (per il QRS: da confermare con P e T)
    const ok = out.every(c => c.ok);
    if (I !== null && R !== null && I < -1 && R > 1) out.push({ ok: false, avviso: true, txt: 'I negativa con aVR positiva: asse estremo oppure inversione dei cavi delle braccia (P, QRS e T tutte negative in I) o destrocardia (R decrescente da V1 a V6)' });
    return { tol, checks: out, ok };
  }

  /* ---------- classificazione ---------- */
  function classifica(onda, a) {
    if (a == null || !Number.isFinite(a)) return null;
    a = norm180(a);
    if (onda === 'qrs') return TL.classifyAxis(a);
    if (onda === 't') {
      if (a >= 15 && a <= 75) return { nome: 'Asse della T normale (+15° / +75°)', lv: 'normale' };
      if ((a >= -15 && a < 15) || (a > 75 && a <= 105)) return { nome: 'Asse della T ai limiti (−15°/+15° o +75°/+105°)', lv: 'moderato' };
      return { nome: 'Asse della T anormale (oltre −15° o +105°): ripolarizzazione alterata (ischemia, IVS, cardiomiopatia, farmaci, elettroliti) o secondaria a QRS largo', lv: 'alto' };
    }
    if (a >= 0 && a <= 75) return { nome: 'Asse della P normale (0° / +75°)', lv: 'normale' };
    return { nome: 'Asse della P fuori dal range normale (0° / +75°): P negativa in II/aVF = ritmo atriale basso o giunzionale; verifica anche l\'inversione degli elettrodi', lv: 'alto' };
  }
  function angoloQRST(aq, at) { if (aq == null || at == null) return null; let x = Math.abs(aq - at) % 360; if (x > 180) x = 360 - x; return Math.round(x); }
  function classeAngolo(x) { return x == null ? '' : x <= 45 ? 'normale (≤ 45°)' : x <= 90 ? 'ai limiti (45–90°)' : 'ampio (> 90°)'; }

  /* ---------- calcolo completo ---------- */
  function calcola(onda, modo, valori) {
    const nets = {}; LIMB.forEach(l => { nets[l] = netto(onda, modo, (valori || {})[l]); });
    const r = TL.axis(nets);
    const best = r.ls != null ? r.ls : r.iavf != null ? r.iavf : r.iso ? r.iso.axis : null;
    const nOk = LIMB.filter(l => nets[l] !== null).length;
    const piccoli = nOk >= 3 && LIMB.every(l => nets[l] === null || Math.abs(nets[l]) < (onda === 'qrs' ? 1 : 0.5));
    return { nets, ls: r.ls, iavf: r.iavf, iso: r.iso, n: nOk, resid: r.resid, asse: piccoli ? null : best, indeterminato: piccoli, quad: quadranti(nets), coer: coerenza(nets), classe: piccoli ? null : classifica(onda, best) };
  }

  /* =====================================================================
     RENDERING
     ===================================================================== */
  function state(d) {
    d.asseMan = d.asseMan || {};
    const A = d.asseMan; A.onda = A.onda || 'qrs'; A.modo = A.modo || 'rqs';
    ['qrs', 't', 'p'].forEach(k => { A[k] = A[k] || {}; LIMB.forEach(l => { A[k][l] = A[k][l] || {}; }); });
    A.ris = A.ris || {};
    return A;
  }

  function render(el, d, H) {
    const A = state(d);
    let misure = (H.misure && H.misure()) || {};
    const o = A.onda, qrsRQS = o === 'qrs' && A.modo !== 'netto';
    const cell = (l, k, ph) => '<input inputmode="decimal" data-ax="' + o + '.' + l + '.' + k + '" value="' + esc(A[o][l][k] == null ? '' : A[o][l][k]) + '" placeholder="' + esc(ph || '') + '" aria-label="' + l + ' ' + k + '">';
    let h = '<div class="card" id="axManCard"><h3>🧭 Asse elettrico – calcolo manuale</h3>' +
      '<p class="hint">Inserisci le ampiezze misurate nelle <b>6 derivazioni periferiche</b> (in mm, 1 quadratino = 1 mm). Il risultato si aggiorna mentre scrivi ed è separato dal calcolo automatico: entra nel referto solo con «Usa nel referto». Le regole sono più sotto.</p>' +
      '<div class="seg" id="axOnda">' + Object.keys(ONDE).map(k => '<button data-onda="' + k + '"' + (k === o ? ' class="active"' : '') + '>' + (k === 'qrs' ? 'Asse QRS' : k === 't' ? 'Asse T' : 'Asse P') + '</button>').join('') + '</div>';
    if (o === 'qrs') h += '<div class="seg" id="axModo"><button data-modo="rqs"' + (A.modo !== 'netto' ? ' class="active"' : '') + '>R, Q, S separate</button><button data-modo="netto"' + (A.modo === 'netto' ? ' class="active"' : '') + '>QRS netto (±)</button></div>';
    h += '<div class="lead-table-wrap"><table class="lead-table ax-table"><thead><tr><th></th>' +
      (qrsRQS ? '<th>R</th><th>Q</th><th>S</th><th>Netto</th>' : '<th>' + (o === 'qrs' ? 'QRS netto (±)' : 'Ampiezza ' + (o === 't' ? 'T' : 'P') + ' (±)') + '</th><th></th>') + '</tr></thead><tbody>';
    LIMB.forEach(l => {
      h += '<tr><td class="ln">' + l + '</td>' + (qrsRQS ? '<td>' + cell(l, 'r', 'mm') + '</td><td>' + cell(l, 'q', '0') + '</td><td>' + cell(l, 's', '0') + '</td><td class="ax-net" data-net="' + l + '">—</td>'
        : '<td>' + cell(l, o === 'qrs' ? 'net' : 'a', '±mm') + '</td><td class="ax-net" data-net="' + l + '"></td>') + '</tr>';
    });
    h += '</tbody></table></div>';
    h += '<div class="actions"><button class="btn sm" id="axFill">⬇ Valori dalla lettura / dal referto</button><button class="btn sm" id="axSign">± cambia segno</button><button class="btn sm" id="axClear">Azzera</button></div>';
    h += '<div id="axOut"></div></div>';
    h += regoleHTML();
    el.innerHTML = h;
    const $q = s => el.querySelector(s);
    let last = null;

    const upd = () => {
      misure = (H.misure && H.misure()) || {}; // 1.8.0: riletto a ogni aggiornamento (dopo «Torna al calcolo automatico» restava il valore inserito)
      const R = calcola(o, A.modo, A[o]);
      A.ris[o] = R.asse;
      LIMB.forEach(l => { const c = $q('[data-net="' + l + '"]'); if (c) c.textContent = qrsRQS ? (R.nets[l] == null ? '—' : (R.nets[l] > 0 ? '+' : '') + f(R.nets[l], 1)) : (R.iso && R.iso.lead === l ? 'isodifasica' : ''); });
      const auto = o === 'qrs' ? misure.asse : o === 't' ? misure.asseT : null;
      let x = '<div class="axis-flex"><div>' + TL.hexSVG(R.asse, null, R.iso && R.iso.lead) + '</div><div class="axis-res">';
      x += '<div class="big">' + (R.asse != null ? sg(R.asse) : R.indeterminato ? 'indeterminato' : '—') + '</div>';
      if (R.classe) x += '<div class="fnd"><i class="dot ' + R.classe.lv + '"></i><div>' + esc(R.classe.nome) + '</div></div>';
      else if (R.indeterminato) x += '<div class="fnd"><i class="dot moderato"></i><div>Valori netti tutti vicini a 0: asse indeterminato (complessi isodifasici o molto piccoli).</div></div>';
      else if (R.n < 2) x += '<p class="hint">Inserisci almeno I e aVF (meglio tutte e 6 le periferiche).</p>';
      x += '<table class="meas"><tr><td>Minimi quadrati (' + R.n + ' deriv.)</td><td>' + sg(R.ls) + '</td></tr>' +
        '<tr><td>Metodo I / aVF</td><td>' + sg(R.iavf) + '</td></tr>' +
        '<tr><td>Isodifasica' + (R.iso ? ' (' + R.iso.lead + ')' : '') + '</td><td>' + (R.iso ? sg(R.iso.axis) : '—') + '</td></tr>' +
        '<tr><td>Quadranti</td><td>' + (R.quad ? esc(R.quad.txt) : '—') + '</td></tr></table>';
      if (R.ls != null && R.iavf != null && Math.abs(norm180(R.ls - R.iavf)) > 30) x += '<p class="hint warn">I metodi differiscono di oltre 30°: ricontrolla le misure.</p>';
      R.coer.checks.forEach(c => { x += '<div class="fnd"><i class="dot ' + (c.ok ? 'normale' : 'alto') + '"></i><div>' + esc(c.txt) + (c.ok ? ' ✓' : (c.avviso ? '' : ' – oltre la tolleranza (' + f(R.coer.tol, 1) + ' mm): misura da ricontrollare')) + '</div></div>'; });
      x += '<p class="hint">Nel referto: ' + (o === 'p' ? 'l\'asse della P non è usato dall\'interpretazione.' : (auto != null ? esc(ONDE[o]) + ' ' + sg(auto) + ((o === 'qrs' ? misure.asseFonte : misure.asseTFonte) === 'inserito' ? ' (inserito)' : ' (calcolato automaticamente)') : 'asse ' + esc(ONDE[o]) + ' non disponibile')) + '</p>';
      const aq = o === 'qrs' ? R.asse : (A.ris.qrs != null ? A.ris.qrs : misure.asse), at = o === 't' ? R.asse : (A.ris.t != null ? A.ris.t : misure.asseT);
      const ang = o === 'p' ? null : angoloQRST(aq, at);
      if (ang != null) x += '<p class="hint">Angolo QRS-T frontale: <b>' + ang + '°</b> – ' + classeAngolo(ang) + ' (QRS ' + sg(aq) + ', T ' + sg(at) + ').</p>';
      if (o !== 'p') x += '<div class="actions"><button class="btn sm primary" id="axUse"' + (R.asse == null ? ' disabled' : '') + '>✔ Usa nel referto (asse ' + (o === 'qrs' ? 'QRS' : 'T') + ' ' + sg(R.asse) + ')</button><button class="btn sm" id="axAuto">↺ Torna al calcolo automatico</button></div>';
      x += '</div></div>';
      $q('#axOut').innerHTML = x;
      const use = $q('#axUse'); if (use) use.onclick = () => {
        if (R.asse == null) return; H.setField(o === 'qrs' ? 'asse.gradi' : 'asse.t', String(R.asse)); H.toast('Asse ' + (o === 'qrs' ? 'QRS' : 'T') + ' ' + sg(R.asse) + ' applicato al referto (valore manuale ✎)'); setTimeout(upd, 400);
      };
      const back = $q('#axAuto'); if (back) back.onclick = () => { H.setField(o === 'qrs' ? 'asse.gradi' : 'asse.t', ''); H.toast('Il referto usa di nuovo l\'asse calcolato automaticamente'); setTimeout(upd, 400); };
    };
    el.addEventListener('input', e => {
      const t = e.target; if (!t.dataset || !t.dataset.ax) return;
      const [k, l, w] = t.dataset.ax.split('.'); A[k][l][w] = t.value; upd(); if (H.save) H.save();
    });
    el.addEventListener('focusin', e => { if (e.target.dataset && e.target.dataset.ax) last = e.target; });
    $q('#axOnda').onclick = e => { const b = e.target.closest('[data-onda]'); if (!b) return; A.onda = b.dataset.onda; render(el, d, H); if (H.save) H.save(); };
    const mb = $q('#axModo'); if (mb) mb.onclick = e => { const b = e.target.closest('[data-modo]'); if (!b) return; A.modo = b.dataset.modo; render(el, d, H); if (H.save) H.save(); };
    $q('#axSign').onclick = () => { if (!last || !el.contains(last)) return H.toast('Tocca prima una casella'); const v = n(last.value); if (v === null || v === 0) return; last.value = String(-v).replace('.', ','); last.dispatchEvent(new Event('input', { bubbles: true })); last.focus(); };
    $q('#axClear').onclick = () => { LIMB.forEach(l => { A[o][l] = {}; }); A.ris[o] = null; render(el, d, H); if (H.save) H.save(); };
    $q('#axFill').onclick = () => {
      let c = 0;
      LIMB.forEach(l => {
        const L = (d.leads && d.leads[l]) || {};
        if (o === 'qrs') {
          if (n(L.r) === null && n(L.s) === null) return;
          A.qrs[l] = { r: L.r != null ? String(L.r) : '', q: L.q != null ? String(Math.abs(n(L.q) || 0) || '') : '', s: L.s != null ? String(Math.abs(n(L.s) || 0)) : '', net: String(TL.netQRS(d, l)) }; c++;
        } else { const v = n(L[o]); if (v === null) return; A[o][l] = { a: String(v) }; c++; }
      });
      render(el, d, H); if (H.save) H.save();
      H.toast(c ? c + ' derivazioni copiate dalla lettura/referto: controllale sul tracciato' : 'Nessun valore disponibile: inseriscili a mano');
    };
    upd();
  }

  function regoleHTML() {
    const T = (head, rows) => '<div class="lead-table-wrap"><table class="crit-t"><thead><tr>' + head.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
    const sec = (t, html, open) => '<details class="card crit-sec"' + (open ? ' open' : '') + '><summary><b>' + t + '</b></summary><div class="crit-body">' + html + '</div></details>';
    let h = '<h3 class="ax-h">📘 Regole e modalità di inserimento</h3>';
    h += sec('1. Quale battito e quali derivazioni', '<ul class="refs">' +
      '<li>Le <b>6 periferiche</b>: I, II, III, aVR, aVL, aVF (piano frontale). Le precordiali non servono per l\'asse frontale.</li>' +
      '<li>Un battito <b>tipico</b> del ritmo di base: escludi extrasistoli, battiti aberranti, battiti con artefatti. Nel formato 6×2 le periferiche sono registrate in contemporanea: usa lo stesso battito (la stessa colonna) in tutte.</li>' +
      '<li>In <b>fibrillazione atriale</b> o con ampiezze variabili (respiro): media di 3–5 battiti.</li>' +
      '<li>Bastano I e aVF per il metodo rapido; con tutte e 6 il calcolo è più preciso e si possono fare i controlli di coerenza.</li></ul>', true);
    h += sec('2. Come misurare il QRS (R, Q, S)', '<ul class="refs">' +
      '<li><b>Linea di base</b>: il segmento PR (o il TP) dello stesso battito.</li>' +
      '<li><b>R</b> = altezza della prima deflessione positiva sopra la base; <b>Q</b> = profondità della deflessione negativa che precede la R; <b>S</b> = profondità della deflessione negativa che segue la R.</li>' +
      '<li>Valori in <b>mm</b> (1 quadratino = 1 mm = 0,1 mV a 10 mm/mV). Q e S si inseriscono <b>senza segno</b>: l\'app le sottrae. <b>Netto = R − Q − S</b>.</li>' +
      '<li><b>QS</b> (complesso tutto negativo): R = 0 e S = profondità. <b>rSR′</b>: somma R + R′ nel campo R. <b>S′</b>: sommala a S. Complesso <b>isodifasico</b> (R ≈ Q + S): netto ≈ 0.</li>' +
      '<li>In alternativa scegli «QRS netto (±)» e inserisci direttamente la somma algebrica con il segno.</li></ul>');
    h += sec('3. Come misurare l\'onda T e l\'onda P', '<ul class="refs">' +
      '<li>Ampiezza del <b>picco</b> rispetto alla linea di base, <b>con il segno</b>: positiva +, negativa − (usa «± cambia segno»).</li>' +
      '<li><b>Bifasica</b>: somma algebrica delle due fasi (es. +1 e −0,5 → +0,5). <b>Piatta</b>: 0.</li>' +
      '<li>L\'asse della T serve per l\'angolo QRS-T; l\'asse della P per l\'origine del ritmo (sinusale 0°/+75°).</li></ul>');
    h += sec('4. Guadagno e unità', '<ul class="refs">' +
      '<li>L\'asse dipende dai <b>rapporti</b> tra le derivazioni: se tutte le periferiche sono registrate allo stesso guadagno (10 o 5 mm/mV) non serve convertire.</li>' +
      '<li>Non mescolare guadagni diversi tra le periferiche. Un guadagno diverso solo sulle precordiali non conta.</li></ul>');
    h += sec('5. I metodi di calcolo', T(['Metodo', 'Come funziona', 'Quando usarlo'], [
      ['Quadranti', 'Polarità del QRS in I e aVF; II distingue tra normale (fino a −30°) e deviazione sinistra', 'Stima rapida al letto'],
      ['I / aVF', 'asse = arctan(2·aVF / (√3·I)) con i valori netti', 'Due derivazioni perpendicolari'],
      ['Isodifasica', 'Derivazione con netto più vicino a 0: l\'asse è perpendicolare a essa, verso la derivazione più positiva', 'Verifica mentale, controllo del risultato'],
      ['Minimi quadrati', 'Vettore che meglio spiega i netti di tutte e 6 le periferiche (guadagno √3/2 delle aumentate)', 'Il più preciso: è quello usato anche dal referto automatico']
    ]));
    h += sec('6. Controlli di coerenza', '<ul class="refs">' +
      '<li><b>Einthoven</b>: II = I + III. <b>Goldberger</b>: aVR + aVL + aVF = 0. Se non tornano (tolleranza ≈ 1 mm o 25% del valore massimo): misura sbagliata o battiti diversi.</li>' +
      '<li>I con <b>P, QRS e T negative</b> e aVR positiva: inversione dei cavi delle braccia (oppure destrocardia: R che diminuisce da V1 a V6).</li>' +
      '<li>Metodi che differiscono di oltre 30°: ricontrolla le misure.</li></ul>');
    h += sec('7. Classificazione', T(['Asse QRS (adulto, AHA/ACCF/HRS 2009)', 'Interpretazione'], [
      ['−30° / +90°', 'normale'], ['−30° / −45°', 'deviazione assiale sinistra moderata'], ['−45° / −90°', 'deviazione assiale sinistra marcata (EAS se QRS < 120 ms con qR in aVL)'],
      ['+90° / +120°', 'deviazione assiale destra moderata'], ['+120° / +180°', 'deviazione assiale destra marcata'], ['−90° / ±180°', 'asse estremo «nord-ovest»: TV, inversione degli elettrodi, iperkaliemia, cardiopatie congenite']
    ]) + T(['Asse T (Kors 1998)', 'Asse P', 'Angolo QRS-T frontale'], [
      ['+15° / +75° normale', '0° / +75° normale', '≤ 45° normale'], ['−15°/+15° e +75°/+105° ai limiti', 'fuori range: ritmo atriale ectopico o giunzionale, inversione degli elettrodi', '45–90° ai limiti'], ['oltre: anormale', '', '> 90° ampio (atteso con QRS largo, BBS, BBDx, stimolazione, WPW)']
    ]));
    h += sec('8. Quando l\'asse non è affidabile', '<ul class="refs">' +
      '<li>Tutti i complessi isodifasici o molto piccoli (QRS netto < 1 mm ovunque): asse <b>indeterminato</b>.</li>' +
      '<li>Battiti ectopici o aberranti, ampiezze molto variabili, artefatti.</li>' +
      '<li>QRS largo: l\'asse resta calcolabile ma va letto con il disturbo di conduzione (BBS, BBDx, emiblocchi).</li></ul>');
    h += sec('9. Esempio guidato', '<p>Netti: I +4,2 · II +5,5 · III +2,5 · aVR −4,7 · aVL −0,3 · aVF +3,5 mm.</p><ul class="refs">' +
      '<li>Quadranti: I + e aVF + → tra 0° e +90°.</li><li>Isodifasica: aVL (−0,3) → asse perpendicolare a −30°, cioè +60° (verso II, positiva).</li>' +
      '<li>Coerenza: I + III = 6,7 vs II 5,5 (differenza −1,2, entro la tolleranza di 1,4 mm); aVR + aVL + aVF = −1,5 mm, appena oltre: ricontrollare aVR.</li>' +
      '<li>Minimi quadrati: +53° → asse normale (come la lettura stampata del caso 27: 53°).</li></ul>');
    h += '<p class="ref">Fonti: Surawicz B et al. AHA/ACCF/HRS 2009 parte III (classi dell\'asse); Kligfield P et al. AHA/ACCF/HRS 2007 parte I (standardizzazione); Kors JA et al. Lancet 1998 (asse T); Chua KC et al. J Cardiovasc Electrophysiol 2016 (angolo QRS-T).</p>';
    return h;
  }

  const API = { LIMB, netto, quadranti, coerenza, classifica, angoloQRST, calcola, render };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.ECGAxis = API;
})(typeof window !== 'undefined' ? window : this);
