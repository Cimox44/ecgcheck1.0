/* =====================================================================
   ECGcheck — Lettore automatico di ECG in PDF
   Usa pdf.js (Mozilla, Apache-2.0, in lib/) per:
   1) leggere la traccia VETTORIALE (coordinate esatte del segnale),
   2) ricavare griglia/calibrazione, etichette delle derivazioni,
   3) misurare per ogni derivazione R, S, Q, ST(J), ST60, T, QRS, QT,
   4) analizzare la striscia del ritmo (R, P, RR, PR),
   5) leggere le misure stampate dall'elettrocardiografo.
   Tutto avviene sul dispositivo. I valori sono PROPOSTE da confermare.
   ===================================================================== */
(function (root) {
  'use strict';

  const PT_PER_MM = 72 / 25.4;
  const DT = 2; // ms per campione (500 Hz)
  const STD_3x4 = [['I', 'aVR', 'V1', 'V4'], ['II', 'aVL', 'V2', 'V5'], ['III', 'aVF', 'V3', 'V6']];
  const ORDER12 = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];

  let pdfjs = null;
  async function lib() {
    if (pdfjs) return pdfjs;
    const base = (typeof document !== 'undefined' && document.baseURI) || location.href;
    pdfjs = await import(new URL('lib/pdf.min.mjs', base).href);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.mjs', base).href;
    return pdfjs;
  }

  /* ---------------- utilità numeriche ---------------- */
  function median(a) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function pct(a, p) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))]; }
  function mean(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; }
  function mul(m, n) { // matrici PDF [a b c d e f], applica m poi n
    return [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
  }
  function tp(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  function normLabel(s) {
    const u = String(s).trim().replace(/\s+/g, '').replace(/[.:]$/, '').toUpperCase();
    const map = { I: 'I', II: 'II', III: 'III', DI: 'I', DII: 'II', DIII: 'III', D1: 'I', D2: 'II', D3: 'III', AVR: 'aVR', AVL: 'aVL', AVF: 'aVF' };
    if (map[u]) return map[u];
    const m = /^V([1-6])$/.exec(u);
    return m ? 'V' + m[1] : null;
  }
  function parseColor(c) {
    if (typeof c === 'string') {
      const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(c);
      if (m) return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
    }
    if (Array.isArray(c) || (c && c.length >= 3)) { const a = Array.from(c); return a.slice(0, 3).map(v => v <= 1 ? Math.round(v * 255) : v); }
    return [0, 0, 0];
  }
  function isDarkish(rgb) { const [r, g, b] = rgb; const lum = 0.299 * r + 0.587 * g + 0.114 * b; const sat = Math.max(r, g, b) - Math.min(r, g, b); return lum < 140 || (sat > 60 && b > r && lum < 180); }

  /* =====================================================================
     1. ESTRAZIONE GEOMETRICA DA pdf.js
     ===================================================================== */
  async function extractPage(page, OPS) {
    const vp = page.getViewport({ scale: 1 });
    const ol = await page.getOperatorList();
    const fn = ol.fnArray, args = ol.argsArray;
    let ctm = [1, 0, 0, 1, 0, 0], stroke = [0, 0, 0], fill = [0, 0, 0], lw = 1;
    const stack = [];
    const paths = [];
    let nImages = 0;
    const strokeOps = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].filter(x => x !== undefined));
    const fillOps = new Set([OPS.fill, OPS.eoFill].filter(x => x !== undefined));
    for (let i = 0; i < fn.length; i++) {
      const op = fn[i], a = args[i];
      if (op === OPS.save) stack.push({ ctm, stroke, fill, lw });
      else if (op === OPS.restore) { const s = stack.pop(); if (s) ({ ctm, stroke, fill, lw } = s); }
      else if (op === OPS.transform) ctm = mul(a, ctm);
      else if (op === OPS.paintFormXObjectBegin) { stack.push({ ctm, stroke, fill, lw }); if (a && a[0]) ctm = mul(a[0], ctm); }
      else if (op === OPS.paintFormXObjectEnd) { const s = stack.pop(); if (s) ({ ctm, stroke, fill, lw } = s); }
      else if (op === OPS.setLineWidth) lw = a[0];
      else if (op === OPS.setStrokeRGBColor || op === OPS.setStrokeColor || op === OPS.setStrokeGray || op === OPS.setStrokeColorN) stroke = parseColor(a[0] !== undefined && typeof a[0] !== 'number' ? a[0] : a);
      else if (op === OPS.setFillRGBColor || op === OPS.setFillColor || op === OPS.setFillGray || op === OPS.setFillColorN) fill = parseColor(a[0] !== undefined && typeof a[0] !== 'number' ? a[0] : a);
      else if (op === OPS.paintImageXObject || op === OPS.paintInlineImageXObject || op === OPS.paintImageMaskXObject) nImages++;
      else if (op === OPS.constructPath) {
        const paintOp = a[0]; const data = a[1] && a[1][0];
        if (!data || typeof data.length !== 'number') continue;
        const isStroke = strokeOps.has(paintOp), isFill = fillOps.has(paintOp);
        if (!isStroke && !isFill) continue;
        const M = mul(ctm, vp.transform);
        const scaleLW = Math.sqrt(Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2])) || 1;
        let cur = null;
        const flush = () => { if (cur && cur.length > 1) paths.push({ pts: cur, color: isStroke ? stroke : fill, lw: lw * scaleLW, fill: !isStroke }); cur = null; };
        for (let k = 0; k < data.length;) {
          const c = data[k++];
          if (c === 0) { flush(); cur = [tp(M, data[k++], data[k++])]; }
          else if (c === 1) { const p = tp(M, data[k++], data[k++]); (cur || (cur = [])).push(p); }
          else if (c === 2) { k += 4; const p = tp(M, data[k++], data[k++]); (cur || (cur = [])).push(p); }
          else if (c === 3) { k += 2; const p = tp(M, data[k++], data[k++]); (cur || (cur = [])).push(p); }
          else if (c === 4) { if (cur && cur.length) cur.push(cur[0].slice()); }
          else break;
        }
        flush();
      }
    }
    // testo
    const tc = await page.getTextContent();
    const texts = tc.items.filter(it => it.str && it.str.trim()).map(it => {
      const p = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
      return { str: it.str, x: p[0], y: p[1], h: Math.hypot(it.transform[2], it.transform[3]) };
    });
    return { vp, paths, texts, nImages, width: vp.width, height: vp.height };
  }

  /* =====================================================================
     2. CLASSIFICAZIONE: griglia, tracce, impulso di taratura
     ===================================================================== */
  function bbox(pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }

  function classify(ex) {
    const vLines = [], hLines = [], traces = [], small = [];
    for (const p of ex.paths) {
      const b = bbox(p.pts);
      if (p.pts.length <= 5) {
        if (b.w < 0.6 && b.h > 15) { vLines.push((b.x0 + b.x1) / 2); continue; }
        if (b.h < 0.6 && b.w > 15) { hLines.push((b.y0 + b.y1) / 2); continue; }
      }
      if (p.fill) continue;
      if (p.pts.length >= 12 && b.w > 15 && isDarkish(p.color)) {
        let back = 0; for (let i = 1; i < p.pts.length; i++) if (p.pts[i][0] < p.pts[i - 1][0] - 0.05) back++;
        if (back / p.pts.length < 0.05) { traces.push({ pts: p.pts, b, color: p.color }); continue; }
      }
      if (p.pts.length >= 3 && p.pts.length <= 12 && isDarkish(p.color)) small.push({ pts: p.pts, b });
    }
    // unisci tracce contigue
    traces.sort((a, b) => a.b.x0 - b.b.x0);
    const merged = [];
    for (const t of traces) {
      const s = t.pts[0];
      const tgt = merged.find(m => { const e = m.pts[m.pts.length - 1]; return Math.abs(e[0] - s[0]) < 1.2 && Math.abs(e[1] - s[1]) < 1.2; });
      if (tgt) { tgt.pts = tgt.pts.concat(t.pts.slice(1)); tgt.b = bbox(tgt.pts); }
      else merged.push({ pts: t.pts.slice(), b: t.b });
    }
    return { vLines, hLines, traces: merged.filter(t => t.b.w > 20), small };
  }

  function gridSpacing(lines) {
    if (lines.length < 12) return null;
    const u = Array.from(new Set(lines.map(v => Math.round(v * 20) / 20))).sort((a, b) => a - b);
    const d = []; for (let i = 1; i < u.length; i++) { const x = u[i] - u[i - 1]; if (x > 0.8) d.push(x); }
    if (d.length < 10) return null;
    const m = median(d);
    const near = d.filter(x => Math.abs(x - m) / m < 0.12);
    if (near.length < d.length * 0.5) return null;
    return mean(near);
  }

  function findCalPulses(cls) {
    // impulso rettangolare: tratto verticale su, piatto, verticale giù (da tracce o polilinee brevi)
    const out = [];
    const cand = cls.small.concat(cls.traces.map(t => ({ pts: t.pts.slice(0, 40), b: bbox(t.pts.slice(0, 40)) })));
    for (const c of cand) {
      const p = c.pts;
      for (let i = 1; i < p.length - 2; i++) {
        const up = p[i - 1][1] - p[i][1], top = p[i + 1][0] - p[i][0], down = p[i + 2][1] - p[i + 1][1];
        if (Math.abs(p[i][0] - p[i - 1][0]) < 0.3 && up > 8 && Math.abs(p[i + 1][1] - p[i][1]) < 0.3 && top > 4 && Math.abs(p[i + 2][0] - p[i + 1][0]) < 0.3 && Math.abs(down - up) < 0.5) {
          out.push({ h: up, w: top, x: p[i - 1][0], y: p[i - 1][1] });
          break;
        }
      }
    }
    return out;
  }

  /* =====================================================================
     3. TESTO: etichette e misure dell'elettrocardiografo
     ===================================================================== */
  function machineText(texts) {
    // ricompone le righe
    const rows = [];
    texts.slice().sort((a, b) => a.y - b.y || a.x - b.x).forEach(t => {
      const r = rows.find(r => Math.abs(r.y - t.y) < Math.max(2, t.h * 0.5));
      if (r) r.items.push(t); else rows.push({ y: t.y, items: [t] });
    });
    const lines = rows.map(r => r.items.sort((a, b) => a.x - b.x).map(t => t.str).join(' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const all = lines.join('\n');
    const g = (re) => { const m = re.exec(all); return m ? m : null; };
    const M = {};
    let m;
    if ((m = g(/(?:vent(?:ricular)?\.?\s*rate|freq(?:uenza)?\.?\s*(?:vent(?:ricolare)?\.?|cardiaca)?|\bHR\b|\bFC\b)\s*[:=]?\s*(\d{2,3})\s*(?:bpm|\/min|b\/min|bpm)?/i))) M.fc = +m[1];
    if ((m = g(/\bPR(?:\s*int(?:erval(?:lo)?)?)?\.?\s*[:=]?\s*(\d{2,3})\s*ms/i))) M.pr = +m[1];
    if ((m = g(/\bQRS(?:\s*dur(?:ation|ata)?)?\.?\s*[:=]?\s*(\d{2,3})\s*ms/i))) M.qrs = +m[1];
    if ((m = g(/\bQT\s*\/\s*QTc[^\d]{0,20}(\d{3})\s*\/\s*(\d{3})/i))) { M.qt = +m[1]; M.qtc = +m[2]; }
    else {
      if ((m = g(/\bQT(?!c)\s*[:=]?\s*(\d{3})\s*ms/i))) M.qt = +m[1];
      if ((m = g(/\bQTc[BFH]?\s*[:=]?\s*(\d{3})\s*ms/i))) M.qtc = +m[1];
    }
    if ((m = g(/P\s*-?\s*(?:QRS|R)\s*-?\s*T\s*(?:axes|assi)\s*[:=]?\s*(-?\d{1,3})\s+(-?\d{1,3})\s+(-?\d{1,3})/i))) M.assi = { p: +m[1], qrs: +m[2], t: +m[3] };
    else if ((m = g(/(?:asse|axis)\s*QRS\s*[:=]?\s*(-?\d{1,3})/i))) M.assi = { qrs: +m[1] };
    if ((m = g(/\bP\s*(?:dur(?:ation|ata)?)\.?\s*[:=]?\s*(\d{2,3})\s*ms/i))) M.p = +m[1];
    if ((m = g(/(\d{2}(?:[.,]\d)?)\s*mm\s*\/\s*s/i))) M.velocita = +m[1].replace(',', '.');
    if ((m = g(/(\d{1,2}(?:[.,]\d)?)\s*mm\s*\/\s*mV/i))) M.guadagno = +m[1].replace(',', '.');
    return { M, lines };
  }

  /* =====================================================================
     4. ELABORAZIONE DEL SEGNALE
     ===================================================================== */
  function resample(pts, x0, x1) {
    // pts in mm (x crescente), y in mm verso l'alto; restituisce array a passo dxmm
    return function (dxmm) {
      const out = []; let j = 0;
      for (let x = x0; x <= x1; x += dxmm) {
        while (j < pts.length - 2 && pts[j + 1][0] < x) j++;
        const a = pts[j], b = pts[j + 1] || a;
        const t = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]);
        out.push(a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, t)));
      }
      return out;
    };
  }
  function detectBeats(s, robust) {
    // energia della pendenza (quadrato della derivata su 20 ms): privilegia il QRS rispetto alla T
    const n = s.length, d2 = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) { const d = (s[i + 1] - s[i - 1]) / 2; d2[i] = d * d; }
    const e = new Array(n).fill(0); let acc = 0;
    for (let i = 0; i < n; i++) { acc += d2[i]; if (i >= 10) acc -= d2[i - 10]; e[i] = acc; }
    const ec = e.map((v, i) => e[Math.min(n - 1, i + 5)]);
    let mx = Math.max.apply(null, ec);
    if (!(mx > 0)) return [];
    // 1.5.0 (foto): un solo artefatto (separatore verticale tra le colonne, salto della traccia) con energia
    // molto superiore ai QRS alzava la soglia e faceva perdere quasi tutti i battiti (foto 9: 1 battito su 5).
    // Riferimento = 2° massimo locale (finestre di 250 ms) se il 1° lo supera di oltre 3 volte
    if (robust) {
      const loc = []; const W = 125;
      for (let k = 0; k < n; k++) { if (ec[k] <= 0) continue; let ok = true; for (let q = Math.max(0, k - W); q <= Math.min(n - 1, k + W); q++) if (ec[q] > ec[k] || (ec[q] === ec[k] && q < k)) { ok = false; break; } if (ok) loc.push(ec[k]); }
      loc.sort((a, b) => b - a);
      if (loc.length >= 3 && loc[0] > 3 * loc[1]) mx = loc[1];
    }
    const thr = 0.3 * mx;
    const cand = [];
    let i = 0;
    while (i < n) {
      if (ec[i] > thr) {
        let j = i, best = i;
        while (j < n && ec[j] > thr * 0.5) { if (ec[j] > ec[best]) best = j; j++; }
        cand.push({ i: best, e: ec[best] });
        i = j + 1;
      } else i++;
    }
    // regole di Pan-Tompkins: refrattario 200 ms; entro 360 ms un picco con energia < 50% del precedente è un'onda T
    const peaks = [];
    cand.forEach(c => {
      const last = peaks[peaks.length - 1];
      if (!last) { peaks.push(c); return; }
      const dt = (c.i - last.i) * DT;
      if (dt < 200) { if (c.e > last.e) peaks[peaks.length - 1] = c; return; }
      if (dt < 360 && c.e < 0.5 * last.e) return;
      peaks.push(c);
    });
    const refine = p => {
      const lo = Math.max(0, p - 30), hi = Math.min(n - 1, p + 30);
      const loc = median(s.slice(Math.max(0, p - 150), Math.min(n, p + 150)));
      let best = p, bv = -1;
      for (let k = lo; k <= hi; k++) { const v = Math.abs(s[k] - loc); if (v > bv) { bv = v; best = k; } }
      return best;
    };
    const out = peaks.map(pk => refine(pk.i));
    /* 1.9.4 (Daily ECG 34): battiti «DEBOLI» (energia della pendenza 12–30% del massimo: extrasistoli ventricolari larghe e
       lente in I, II, aVR, aVF, 13–30% contro ≤ 8% di T e rumore), lontani dai battiti accettati (≥ 200 ms prima, ≥ 360 ms
       dopo: fuori dalla zona della T). Non diventano battiti qui: servono solo come conferma nel consenso della colonna
       (ecgphoto: accettati se lo stesso QRS è forte in ≥ 2 derivazioni simultanee). */
    const weak = [];
    { let k = 1; while (k < n - 1) { if (ec[k] > 0.12 * mx && ec[k] <= thr) { let j = k, b = k; while (j < n && ec[j] > 0.06 * mx && ec[j] <= thr) { if (ec[j] > ec[b]) b = j; j++; } if (j >= n || ec[j] <= thr) { const okP = peaks.every(pk => { const dt = (b - pk.i) * DT; return dt <= -200 || dt >= 360; }); if (okP) weak.push(refine(b)); } k = j + 1; } else k++; } }
    out.weak = weak;
    return out;
  }
  function slope(s, i) { return (s[Math.min(s.length - 1, i + 1)] - s[Math.max(0, i - 1)]) / 2; }

  function measureBeat(s, c, prevC, nextC, raw, cut, mo) {
    cut = cut || 0; // campioni da togliere per lato alla durata del QRS (allargamento da media mobile, foto)
    const n = s.length;
    raw = raw || s;
    let maxSl = 0;
    for (let k = Math.max(1, c - 40); k < Math.min(n - 1, c + 40); k++) maxSl = Math.max(maxSl, Math.abs(slope(s, k)));
    // inizio/fine del QRS: prima/ultima deflessione significativa (> 7% della pendenza massima)
    // 1.8.0: con R e S lette per intero (branche molto ripide) la soglia proporzionale tagliava i tratti lenti iniziali e finali
    // del QRS (durate 15–25 ms più corte dello stampato, J sul nadir della S: caso 5, falso ST −2,5 mm in V4): soglia massima assoluta
    const thr = mo && mo.ink ? Math.min(maxSl * 0.07, 0.05) : maxSl * 0.07;
    let on = null, off = null;
    for (let k = Math.max(2, c - 60); k <= c; k++) if (Math.abs(slope(s, k)) > thr) { on = k - 3; break; }
    for (let k = Math.min(n - 2, c + 60); k >= c; k--) if (Math.abs(slope(s, k)) > thr) { off = k + 3; break; }
    if (on === null || off === null || on < 25) return null;
    // 1.3.0: fine del QRS cercata anche in avanti (primo tratto "fermo" ≥ 12 ms dopo il picco, senza
    // deflessioni maggiori nei 30 ms seguenti): con T precoce e ripida (FC alte, ST sottoslivellato)
    // la ricerca all'indietro dal limite di 120 ms finiva sulla branca ascendente della T (QRS > 200 ms)
    // simmetrico per l'inizio: primo tratto fermo prima del picco (segmento PR) – a FC elevate la T/P
    // precedente è a ridosso del QRS e la ricerca dal limite di −120 ms partiva dentro la P/T
    // il tratto fermo deve essere vicino alla linea di base (esclude i "plateau" da tracce tagliate nelle foto)
    let pMax = -Infinity, pMin = Infinity; for (let k = Math.max(0, c - 30); k <= Math.min(n - 1, c + 30); k++) { pMax = Math.max(pMax, raw[k]); pMin = Math.min(pMin, raw[k]); }
    const b0 = median(s.slice(Math.max(0, c - 75), Math.max(1, c - 45)));
    const nearB = k => Math.abs(s[k] - b0) <= Math.max(3, 0.4 * (pMax - pMin));
    // 1.7.1 (caso 23, BBS con deviazione assiale sinistra: rS in II → PR 202 ms letto vs 148 stampato): l'apice
    // arrotondato di una piccola r (o q) iniziale è «fermo» e vicino alla base e veniva preso per il segmento PR → inizio
    // del QRS ~50 ms in ritardo (PR sovrastimato: falso BAV I in tutti gli rS di II, es. emiblocco anteriore sinistro).
    // Riferimento = LIVELLO ISOELETTRICO del ciclo (livello più frequente, istogramma a 0,05 mm su ± 340 ms: TP e PR
    // dominano; la base media prima del QRS può cadere dentro la P). Un tratto fermo che si discosta dal livello
    // isoelettrico più del segnale dei 12–50 ms precedenti è l'apice di un'onda: si prosegue fino al segmento PR.
    const isoL = (() => { const h = new Map(); for (let q = Math.max(0, c - 170); q < Math.min(n, c + 170); q++) { const b = Math.round(s[q] / 0.05); h.set(b, (h.get(b) || 0) + 1); } let bb = 0, bv = -1; h.forEach((v, b) => { const w = v + 0.5 * ((h.get(b - 1) || 0) + (h.get(b + 1) || 0)); if (w > bv) { bv = w; bb = b; } }); return bb * 0.05; })();
    const dzI = Math.max(0.25, 0.05 * (pMax - pMin)), tolI = Math.max(0.1, dzI * 0.3), dI = k => Math.abs(s[k] - isoL);
    const hump = k => { let lo = Infinity; for (let q = k - 25; q <= k - 6; q++) if (q >= 0) lo = Math.min(lo, dI(q)); return dI(k) - lo >= dzI; };
    // limiti prudenziali: una sola onda iniziale, entro 80 ms dal picco, piccola (≤ 30% dell'escursione del QRS); il
    // tratto accettato dopo l'onda deve seguirla entro 60 ms ed essere più vicino al livello isoelettrico dell'apice;
    // altrimenti vale la regola precedente (inizio all'apice dell'onda)
    const tryAt = (k, cur) => { let big = 0; for (let q = k - 6; q > Math.max(1, k - 21); q--) big = Math.max(big, Math.abs(slope(s, q))); return big < maxSl * 0.35 ? k - 3 : cur; };
    const tryOn = k => { on = tryAt(k, on); };
    let humpK = null, onDone = false;
    const on0 = on;
    // onB = inizio del QRS secondo la regola precedente: resta il riferimento delle finestre di LINEA DI BASE (ST, R/S,
    // TP), così le misure di ST non cambiano (caso 22: base spostata dentro la P → STE inferiore sottostimato)
    let onB = null;
    for (let k = c - 4; k > (humpK !== null ? Math.max(2, Math.min(on0 + 6, humpK - 31)) : on0 + 6); k--) {
      let still = nearB(k); for (let q = k; q > k - 6; q--) if (Math.abs(slope(s, q)) > thr * 1.5) { still = false; break; }
      if (!still) continue;
      if (humpK === null && c - k <= 40 && dI(k) <= 0.3 * (pMax - pMin) && hump(k)) { humpK = k; continue; }
      if (humpK !== null && humpK - k <= 30 && hump(k)) continue; // ancora sull'apice arrotondato della stessa onda
      onB = tryAt(humpK !== null ? humpK : k, on0);
      tryOn(humpK !== null && (humpK - k > 30 || dI(k) >= dI(humpK)) ? humpK : k); onDone = true;
      break;
    }
    if (!onDone && humpK !== null) tryOn(humpK);
    if (onB === null) onB = on;
    // onda iniziale LENTA (r o q piccola con pendenza sotto la soglia del 7%: l'inizio trovato cade già sull'onda): si
    // risale all'ultimo punto del segmento PR – tratto fermo di ≥ 20 ms (± 0,1 mm, pendenza sotto soglia) al livello
    // isoelettrico – seguito da un'escursione MONOTONA di ≥ 0,8 × max(0,25 mm, 5% del QRS) fino all'inizio trovato,
    // che deve essere più lontano dal livello isoelettrico (una coda di P, con il picco prima, non sposta l'inizio)
    {
      const prSeg = k => { if (dI(k) > dzI * 0.8) return false; for (let q = k - 10; q < k; q++) if (q < 0 || Math.abs(s[q] - s[k]) > tolI || Math.abs(slope(s, q)) > thr) return false; return true; };
      for (let k = on - 3; k >= Math.max(12, on - 30); k--) {
        const ex = s[on] - s[k], sg = Math.sign(ex);
        if (Math.abs(ex) < dzI * 0.8) continue;
        if (!prSeg(k) || dI(k) >= dI(on)) continue;
        let mono = true, back = 0; for (let q = k; q < on; q++) { const d = sg * (s[q + 1] - s[q]); if (d < 0) { back -= d; if (back > tolI) { mono = false; break; } } }
        if (mono) on = k;
        break;
      }
    }
    // tratto davvero fermo: nei 20 ms successivi il segnale non varia più di ~0,4 mm (esclude il nadir della S)
    const flat = (k, dir) => { let mx = 0; for (let q = 1; q <= 10; q++) { const j = k + dir * q; if (j < 0 || j >= n) break; mx = Math.max(mx, Math.abs(s[j] - s[k])); } return mx <= Math.max(0.4, 0.05 * (pMax - pMin)); };
    for (let k = c + 4; k < off - 6; k++) {
      let still = nearB(k) && flat(k, 1); for (let q = k; q < k + 6; q++) if (Math.abs(slope(s, q)) > thr * 1.5) { still = false; break; }
      if (!still) continue;
      // 1.8.0 (caso 4, S larghe a fondo piatto in V5–V6): il nadir arrotondato di una S profonda è «fermo» ma non è il punto J:
      // se nei 60 ms seguenti il segnale torna verso la linea di base di ≥ 1 mm e ≥ 35% della sua distanza, si prosegue
      { const dv = s[k] - b0; if (dv < -1.2) { let back = 0; for (let q = k; q <= Math.min(n - 1, k + 30); q++) back = Math.max(back, s[q] - s[k]); if (back >= 1 && back >= 0.35 * -dv) continue; } }
      let big = 0; for (let q = k + 6; q < Math.min(n - 1, k + 21); q++) big = Math.max(big, Math.abs(slope(s, q)));
      if (big < maxSl * 0.35) { off = k + 3; }
      break;
    }
    // 1.3.1: il punto J non deve cadere sulla branca ripida della S/R (immagini a bassa risoluzione):
    // si avanza finché la pendenza scende sotto il 12% della massima (al massimo 40 ms)
    // 1.8.0: il limite non supera la pendenza propria dello ST (misurata 30–70 ms dopo)
    { const off0 = off; let lim = maxSl * 0.12;
      if (mo && mo.ink) { const v = []; for (let k = off0 + 15; k <= off0 + 35 && k < n - 1; k++) v.push(Math.abs(slope(s, k))); lim = Math.min(lim, Math.max(0.045, 1.5 * (v.length ? median(v) : 0) + 0.02)); }
      while (off < n - 2 && off - off0 < 20 && Math.abs(slope(s, off)) > lim) off++; }
    // 1.5.8 (foto, caso 18: QRS piccolo seguito da ST sopraslivellato a rampa, «distorsione terminale»): il punto J
    // finiva sulla branca ascendente della T (QRS 240 ms, ST misurato sulla T). Se dopo l'ultima deflessione RAPIDA
    // del QRS (pendenza > 25% della massima) il segnale è già alla linea di base o sopra e SALE in modo monotono e
    // lento (< 30% della pendenza massima) per ≥ 30 ms, il J è posto alla fine della deflessione rapida. Non si
    // applica se il tratto parte sotto la linea di base (S larga del BBDx, ST discordante del BBS)
    if (mo && mo.jSharp) {
      let ks = null; for (let k = Math.min(n - 2, c + 60); k >= c; k--) if (Math.abs(slope(s, k)) > maxSl * 0.25) { ks = k; break; }
      if (ks !== null) {
        const cand = ks + 4;
        if (off - cand >= 15 && cand < n && s[cand] - b0 >= -0.3) {
          let mono = true, mx = 0; for (let q = cand; q < off; q++) { const sl = slope(s, q); mx = Math.max(mx, Math.abs(sl)); if (sl < -0.015) { mono = false; break; } }
          if (mono && mx < maxSl * 0.3 && s[off] - s[cand] >= 0.3) off = cand;
        }
      }
    }
    const blS = s.slice(Math.max(0, onB - 20), Math.max(1, onB - 4));
    const base = median(blS);
    // onda R = massimo locale seguito da una discesa >= 0,3 mm (esclude il punto J sopraslivellato)
    // nadir del QRS: un'onda R dopo il nadir è accettata solo se sporge di ≥ 0,5 mm sul punto J (R′ del BBDx)
    let nI = on; for (let k = on; k <= off; k++) if (raw[k] < raw[nI]) nI = k;
    let rI = -1, rV = -Infinity;
    for (let k = Math.max(1, on - 2); k < Math.min(n - 1, off + 2); k++) {
      if (raw[k] >= raw[k - 1] && raw[k] >= raw[k + 1]) {
        let mnA = Infinity; for (let q = k; q <= Math.min(n - 1, k + 20); q++) mnA = Math.min(mnA, raw[q]);
        if (raw[k] - mnA < 0.3) continue;
        if (k > nI && raw[k] < raw[off] + 0.5) continue;
        if (raw[k] > rV) { rV = raw[k]; rI = k; }
      }
    }
    let mn = Infinity; for (let k = Math.max(0, on - 2); k <= Math.min(n - 1, off + 2); k++) mn = Math.min(mn, raw[k]);
    const baseR = median(raw.slice(Math.max(0, onB - 20), Math.max(1, onB - 4)));
    let R = rI >= 0 ? rV - baseR : 0, Q = 0, S = 0;
    if (R < 0.25) { R = 0; S = Math.max(0, baseR - mn); if (rI < 0) rI = on; }
    else {
      let mq = Infinity; for (let k = on; k <= rI; k++) mq = Math.min(mq, raw[k]); Q = Math.max(0, baseR - mq);
      let ms = Infinity; for (let k = rI; k <= off; k++) ms = Math.min(ms, raw[k]); S = Math.max(0, baseR - ms);
    }
    // 1.8.0 (caso 19, ECG normale con notch/slurring terminale in V5–V6, visibile solo ora che le R sono ricostruite per intero):
    // con un'ONDA J (Macfarlane 2015) la fine del QRS letta cade sul notch o sullo slurring e lo ST risultava «sopraslivellato»
    // di 1,5 mm. Lo ST comincia dove l'onda J finisce (Jt): se dopo la fine del QRS il segnale scende ancora di ≥ 0,35 mm entro
    // 60 ms e poi resta piatto o risale (ST concavo), J e J+60 si misurano da quel punto. Non si applica al QRS largo né
    // quando il segnale continua a scendere (Brugada, ST discendente)
    let jt = off;
    if (mo && mo.jSharp && (off - on - 2 * cut) * DT < 120 && R >= 3 && off + 50 < n) {
      // Jt = primo punto entro 80 ms in cui la discesa si ferma (pendenza media su 20 ms < 0,02 mm/campione, ≈ 1 mm in 100 ms):
      // dopo il notch (ST piatto o ascendente) o alla fine dello slurring (ST lentamente discendente, caso 7)
      for (let k = off + 2; k <= Math.min(n - 25, off + 40); k++) {
        if (s[k - 1] - s[k + 9] >= 0.2) continue;
        let mn = s[k]; for (let q = k; q <= k + 10; q++) mn = Math.min(mn, s[q]);
        if (s[off] - s[k] >= 0.35 && s[k] - mn < 0.2 && s[k] >= base - 0.3) { jt = k; break; }
        // plateau del notch (caso 19 a 1800 px: 1,55 mm per 20 ms, poi 0,85 mm): si prosegue, salvo che il segnale risalga
        if (s[k] > s[off] + 0.15) break;
      }
    }
    const st = s[jt] - base;
    const st60 = jt + 30 < n ? s[jt + 30] - base : null;
    const tEndLim = Math.min(n - 2, off + 230, nextC ? nextC - 60 : n - 2);
    // picco della T cercato entro un limite fisiologico legato all'RR (evita di scambiare la P successiva
    // per la T a frequenze elevate): onset + 560·√RR − 40 ms
    const rrMs = nextC ? (nextC - c) * DT : prevC ? (c - prevC) * DT : 1000;
    const tPeakLim = Math.min(tEndLim, on + Math.round((560 * Math.sqrt(Math.max(0.3, rrMs / 1000)) - 40) / DT));
    let tI = null, tV = 0;
    for (let k = off + 20; k <= tPeakLim; k++) { const v = s[k] - base; if (Math.abs(v) > Math.abs(tV)) { tV = v; tI = k; } }
    let tEnd = null;
    if (tI !== null && Math.abs(tV) > 0.3) {
      let kk = tI, best = 0;
      const tTanLim = Math.min(tEndLim, tI + 100);
      for (let k = tI + 1; k <= tTanLim; k++) {
        const sl = slope(s, k);
        // fine della branca discendente: se il segnale riprende a salire (P successiva sovrapposta alla T
        // nelle tachicardie) la ricerca della tangente si ferma, per non usare la pendenza della P
        if (best !== 0 && ((tV > 0 && sl > 0.01) || (tV < 0 && sl < -0.01))) break;
        if ((tV > 0 && sl < best) || (tV < 0 && sl > best)) { best = sl; kk = k; }
      }
      // 1.8.0 (caso 1, PR sottoslivellato di 0,5 mm: QT letto 467 ms, tangente visiva ≈ 420): la tangente alla fine della T si
      // interseca con la linea TP che segue la T, non con il segmento PR, se il TP è misurabile (216–250 ms prima del QRS seguente)
      let bT = base; if (mo && mo.ink && nextC && best !== 0) { const z = nextC - 20 - 108, a = Math.max(kk + 15, z - 17); if (z - a >= 8) { const tp = median(s.slice(a, z)); if (Math.abs(tp - base) >= 0.4 && Math.abs(tp - base) <= 1.2 && Math.abs(tp - base) < 0.4 * Math.abs(tV)) bT = tp; } }
      if (best !== 0) { tEnd = kk + (bT - s[kk]) / best; if (tEnd < tI || tEnd > tEndLim + 40) tEnd = null; }
    }
    // 1.3.3: livello del tratto TP (prima della P) → sottoslivellamento del PR (pericardite) = base PR − TP
    const rrB = prevC ? (c - prevC) * DT : nextC ? (nextC - c) * DT : 0;
    const tpL = rrB >= 600 && onB - 135 > 0 ? median(s.slice(onB - 135, onB - 115)) : null;
    const prDep = tpL !== null ? base - tpL : null;
    // 1.5.3: morfologia del QRS per il riconoscimento automatico dei blocchi di branca
    // rpt = tempo al picco R (deflessione intrinsecoide, ms); rW = durata della R sopra il 50% dell'ampiezza (R larga);
    // Rp = R′ (onda positiva dopo il nadir della S, rsR′ del BBDx); sW = durata della S sotto il 50% (S larga)
    let rpt = null, rW = null, Rp = 0, sW = null, qW = null;
    // 1.5.4: durata della Q (UDMI: ≥ 30 ms, in V2–V3 > 20 ms): dall'inizio del QRS al ritorno sopra la linea di base
    // prima della R; con complesso QS (nessuna R) = durata del QRS
    if (R >= 0.25 && Q >= 0.5 && rI > on) { let k = on; while (k < rI && raw[k] > baseR - 0.15) k++; let z = k; while (z < rI && raw[z] < baseR) z++; qW = Math.max(0, (z - on - cut) * DT); }
    else if (R < 0.25 && S >= 1) qW = Math.max(0, (off - on - 2 * cut) * DT);
    if (R >= 0.25 && rI >= on) {
      rpt = Math.max(0, (rI - on - cut) * DT);
      const h = baseR + R * 0.5; let a = rI, z = rI; while (a > on && raw[a] > h) a--; while (z < off && raw[z] > h) z++; rW = (z - a) * DT;
      let sI2 = rI; for (let k = rI; k <= off; k++) if (raw[k] < raw[sI2]) sI2 = k;
      if (sI2 > rI) { let mx = -Infinity; for (let k = sI2; k <= off; k++) mx = Math.max(mx, raw[k]); if (mx - raw[sI2] >= 1 && mx - baseR >= 0.5 && mx - raw[off] >= 1) Rp = mx - baseR; } // R′ = vero picco (non la risalita verso un punto J sopraslivellato)
    }
    if (S >= 0.5) { let sI3 = on; for (let k = on; k <= off; k++) if (raw[k] < raw[sI3]) sI3 = k; const h = baseR - S * 0.5; let a = sI3, z = sI3; while (a > on && raw[a] < h) a--; while (z < off && raw[z] < h) z++; sW = (z - a) * DT; }
    const mf = mo && mo.morph === false ? null : morfQRS(s, on, off, rI, base, R, S, tI, (off - on - 2 * cut) * DT, cut, mo && mo.ink);
    // 1.8.3 – MORFOLOGIA DELL'ONDA T (modulo «Onda T», richiesta di Cimox del 22/12), dal punto J (jt) alla fine della T (tEnd):
    //  tSym = posizione del picco nell'intervallo J–fine T (0–1): T normale asimmetrica (salita lenta, discesa rapida) ≈ 0,7–0,8;
    //         T simmetrica ≤ 0,67 (definizione di simmetria delle T iperacute: Meyers HP, Smith SW et al., JACC 2025, abstract
    //         ACC.25, doi:10.1016/S0735-1097(25)02430-1); tArea = area sotto la T dal J alla fine (mm·ms, con segno);
    //  tW50 = durata della T sopra il 50% della sua ampiezza (ms, «base» della T); tBif = T bifasica ('+-' = positiva poi
    //  negativa, Wellens A; '-+' = negativa poi positiva) con lobo opposto ≥ 0,5 mm e ≥ 25% dell'ampiezza; qPP = ampiezza totale
    //  del QRS (massimo − minimo, mm), denominatore della «magnitudine» delle T iperacute (area T / ampiezza QRS)
    let tSym = null, tArea = null, tW50 = null, tBif = null, tUp = null, tDown = null;
    if (tI !== null && tEnd !== null && Math.abs(tV) > 0.3 && tI > jt) {
      const e = Math.min(n - 1, Math.round(tEnd));
      if (e - jt >= 20) {
        tSym = (tI - jt) / (tEnd - jt); tUp = (tI - jt) * DT; tDown = (tEnd - tI) * DT;
        let a = 0; for (let k = jt; k <= e; k++) a += (s[k] - base) * DT; tArea = a;
        const h = Math.abs(tV) * 0.5, sg = Math.sign(tV); let lo = tI, hi = tI;
        while (lo > jt && sg * (s[lo] - base) > h) lo--; while (hi < e && sg * (s[hi] - base) > h) hi++;
        tW50 = (hi - lo) * DT;
        const zB = Math.min(n - 1, e + 50, nextC ? nextC - 100 : n - 1);
        let opp = 0, oI = null; for (let k = jt + 20; k <= zB; k++) { const v = -sg * (s[k] - base); if (v > opp) { opp = v; oI = k; } }
        if (oI !== null && opp >= 0.5 && opp >= 0.25 * Math.abs(tV)) tBif = (sg > 0 ? oI > tI : oI < tI) ? '+-' : '-+';
      }
    }
    let qMx = -Infinity, qMn = Infinity; for (let k = Math.max(0, on); k <= Math.min(n - 1, off); k++) { qMx = Math.max(qMx, raw[k]); qMn = Math.min(qMn, raw[k]); }
    /* 1.9.0 – CRITERI DELLA TACHICARDIA A QRS LARGO (modulo «Aritmie», richiesta di Cimox del 27/12), dal segnale grezzo:
       rsI   = intervallo inizio della R → nadir della S (ms) nei complessi RS (R ≥ 1 mm seguita da S ≥ 1 mm): Brugada 1991 (> 100 ms = TV)
       ttfp  = tempo dall'inizio del QRS al PRIMO PICCO (prima inversione di pendenza dopo una deflessione ≥ 0,5 mm, positiva o
               negativa): «time to first peak» di Basilea 2022 (> 40 ms in II e aVR) e R-wave peak time di Pava 2010 (≥ 50 ms in II)
       vi/vt = escursione di voltaggio nei primi e negli ultimi 40 ms del QRS (Vereckei 2007/2008: vi/vt ≤ 1 = TV)
       iPol  = polarità della deflessione iniziale (+1 r/R iniziale, −1 q/Q iniziale); iDur = durata della deflessione iniziale (ms)
               solo se seguita da una deflessione opposta ≥ 0,5 mm (r o q iniziale > 40 ms in aVR = TV, Vereckei; r iniziale > 40 ms
               in V1/V2 = VT score)
       nDesc = incisura sulla branca DISCENDENTE della S/QS (dall'inizio del QRS o dal picco della R al nadir): Vereckei step 3 in aVR,
               «S incisa in V1» del VT score e criterio morfologico di Brugada nel tipo BBS */
    let rsI = null, ttfp = null, vi = null, vt = null, iPol = 0, iDur = null, iAmp = null, nDesc = false;
    {
      const a0 = Math.max(1, on + cut), z0 = Math.min(n - 2, off - cut), w20 = Math.round(40 / DT);
      if (z0 - a0 >= 20) {
        if (R >= 1 && S >= 1 && rI >= on) { let sI4 = rI; for (let k = rI; k <= z0; k++) if (raw[k] < raw[sI4]) sI4 = k; if (sI4 > rI && baseR - raw[sI4] >= 1) rsI = Math.max(0, (sI4 - a0) * DT); }
        // primo picco ROBUSTO alla quantizzazione della foto (gradini di 1 pixel): estremo locale su ± 10 ms seguito da un ritorno
        // ≥ 0,3 mm verso la linea di base prima di un nuovo superamento
        for (let k = a0 + 2; k < z0 - 2; k++) { const dv = raw[k] - baseR; if (Math.abs(dv) < 0.5) continue; const sg = Math.sign(dv);
          let ext = true; for (let j = Math.max(a0, k - 5); j <= Math.min(z0, k + 5); j++) if (sg * (raw[j] - raw[k]) > 0.02) { ext = false; break; } if (!ext) continue;
          let back = false; for (let j = k + 1; j <= z0; j++) { if (sg * (raw[j] - raw[k]) > 0.05) break; if (sg * (raw[k] - raw[j]) >= 0.3) { back = true; break; } }
          if (back) { let k2 = k; while (k2 > a0 && Math.abs(raw[k2 - 1] - raw[k]) <= 0.02) k2--; ttfp = (Math.round((k + k2) / 2) - a0) * DT; break; } }
        if (z0 - a0 > 2 * w20) { vi = Math.abs(raw[a0 + w20] - raw[a0]); vt = Math.abs(raw[z0] - raw[z0 - w20]); }
        let k = a0; while (k < z0 && Math.abs(raw[k] - baseR) < 0.3) k++;
        if (k < z0) { iPol = Math.sign(raw[k] - baseR); let z = k; iAmp = 0; while (z < z0 && Math.sign(raw[z] - baseR) === iPol) { iAmp = Math.max(iAmp, Math.abs(raw[z] - baseR)); z++; } let opp = 0; for (let j = z; j <= z0; j++) opp = Math.max(opp, -iPol * (raw[j] - baseR)); if (z < z0 && opp >= 0.5) iDur = (z - a0) * DT; }
        let nad = a0; for (let j = a0; j <= z0; j++) if (raw[j] < raw[nad]) nad = j;
        if (baseR - raw[nad] >= 2) { const st0 = R >= 0.5 && rI > a0 && rI < nad ? rI : a0; let mn2 = raw[st0];
          for (let j = st0 + 1; j < nad - 1; j++) { mn2 = Math.min(mn2, raw[j]); if (raw[j] - mn2 >= 0.3 && mn2 - raw[nad] >= 0.8 && raw[st0] - mn2 >= 0.5) { nDesc = true; break; } } }
      }
    }
    return { rpt, rW, Rp, sW, qW, on, onB, off, jt, c, rI, base, R, Q, S, st, st60, prDep, stTP: tpL !== null ? s[off] - tpL : null, T: tI !== null ? tV : null, tEnd, tI, qrs: (off - on - 2 * cut) * DT, qt: tEnd !== null ? (tEnd - on - cut) * DT : null, complete: tI !== null && tI < tPeakLim,
      rsI, ttfp, vi, vt, iPol, iDur, iAmp, nDesc,
      nS: mf && mf.nS, nR: mf && mf.nR, jw: mf ? mf.jw : null, stShape: mf ? mf.stShape : null, sI: mf ? mf.sI : null,
      tSym, tArea, tW50, tBif, tUp, tDown, qPP: isFinite(qMx - qMn) ? qMx - qMn : null };
  }

  /* 1.7.0 – MORFOLOGIA FINE DEL QRS E DELLO ST (richieste B e C di Cimox del 07/12), dal segnale della derivazione:
     • INCISURE di una branca (cambio di pendenza / inversione locale): tratto in cui la pendenza scende sotto il 50%
       della pendenza media della branca, con un minimo < 15% (plateau o inversione), preceduto e seguito da ≥ 0,8 mm
       di salita (incisura DENTRO la branca, non al suo inizio o alla sua fine). Durata = durata del tratto.
       nS = incisura sulla branca ascendente della S (dal nadir della S al punto J): segno di CABRERA in V3–V5;
       nR = incisura sulla branca ascendente della R (dall'inizio del QRS al picco della R): segno di CHAPMAN in I, aVL,
       V6; lvl = livello dell'incisura (0 = inizio della branca, 1 = picco): l'incisura medio-QRS del BBS vero
       (criterio di Strauss, «M» vicino al picco) ha lvl alto e NON è un Chapman (vedi autoread.js).
     • ONDA J (ripolarizzazione precoce, Macfarlane 2015): incisura positiva alla fine della branca discendente della R
       (minimo locale seguito da massimo ≥ 0,3 mm più alto e ≥ 1 mm sopra la linea di base, negli ultimi 30 ms del QRS
       o entro 30 ms dopo il punto J); jw = ampiezza del picco J (Jp, mm). Lo «slurring» non è valutato (non
       distinguibile in modo affidabile dalla foto).
     • FORMA DELLO ST (con ST ≥ 0,8 mm e T più alta del punto J): scostamento medio del tratto J → picco della T dalla
       retta che li unisce: concavo (sotto la retta: ripolarizzazione precoce, pericardite), rettilineo, convesso
       (sopra la retta, «a cupola»: STEMI). */
  function limbNotch(y, i0, i1, cut, ink) {
    const n = i1 - i0; if (n < 12) return null;
    const rise = y[i1] - y[i0]; if (!(rise >= 2)) return null;
    const sAvg = rise / n;
    const d = k => { const a = Math.max(i0, k - 2), b = Math.min(i1, k + 2); return b > a ? (y[b] - y[a]) / (b - a) : 0; };
    let best = null, k = i0 + 1;
    while (k < i1 - 1) {
      if (d(k) < 0.3 * sAvg) {
        const a = k; let mn = Infinity, kMin = k; while (k < i1 - 1 && d(k) < 0.3 * sAvg) { const v = d(k); if (v < mn) mn = v; k++; }
        const b = k;
        // inizio dell'incisura = massimo locale prima del tratto piatto/discendente; minimo nel tratto
        let m1 = a; for (let q = Math.max(i0, a - 3); q <= a + 1; q++) if (y[q] >= y[m1]) m1 = q;
        for (let q = m1; q <= b; q++) if (y[q] < y[kMin]) kMin = q;
        const before = y[m1] - y[i0], after = y[i1] - y[b];
        // pendenza della branca prima dell'incisura (per il punto di «rientro»)
        const sPre = m1 - i0 >= 4 ? Math.max(0.3 * sAvg, (y[m1] - y[i0]) / (m1 - i0)) : sAvg;
        let rj = null; for (let q = kMin + 1; q <= i1; q++) if (y[q] >= y[m1] + sPre * (q - m1) - 0.05) { rj = q; break; }
        // durata del plateau: il tratto con pendenza < 30% è accorciato dalla finestra della pendenza (±4 ms) e, nelle foto,
        // dalla media mobile (10 ms) → +16 ms nelle foto (+12 con il tracciatore sull'inchiostro), +6 ms nei PDF (calibrato su incisure sintetiche di 30, 40, 50 ms)
        const depth = y[m1] - y[kMin], rev = mn < 0 && depth >= 0.3, platDur = (b - a) * DT + (ink ? 12 : cut ? 16 : 6), plat = mn < 0.15 * sAvg && platDur >= 30;
        if ((rev || plat) && before >= 0.8 && after >= 0.8) {
          const dur = Math.max(rev && rj !== null ? (rj - m1) * DT : 0, platDur), lvl = before / rise;
          if (!best || dur > best.dur) best = { dur, lvl: Math.round(lvl * 100) / 100, rev, depth: Math.round(depth * 10) / 10, t: (m1 + (rj || b)) / 2 };
        }
      } else k++;
    }
    return best;
  }
  function morfQRS(s, on, off, rI, base, R, S, tI, qrsMs, cut, ink) {
    const n = s.length; if (on == null || off == null || off <= on + 5) return null;
    const out = { nS: null, nR: null, jw: 0, stShape: null, sI: null };
    // nadir della S (dopo la R, o dall'inizio del QRS nei complessi QS)
    let sI = rI != null && rI >= on && R >= 0.25 ? rI : on; for (let k = sI; k <= off; k++) if (s[k] < s[sI]) sI = k;
    if (S >= 2 && base - s[sI] >= 2 && off - sI >= 12) { out.sI = sI; out.nS = limbNotch(s, sI, Math.min(n - 1, off), cut, ink); }
    if (R >= 2 && rI != null && rI - on >= 12) out.nR = limbNotch(s, on, rI, cut, ink);
    // onda J (QRS stretto)
    // onda J = INTERRUZIONE della branca discendente della R (notch o «spalla»): dopo una discesa ≥ 3 mm dal picco, un
    // tratto piatto o in risalita (pendenza ≥ −0,01 mm/campione per ≥ 8 ms) ancora ≥ 1 mm sopra la linea di base e mai
    // sotto di essa (non una S), seguito da una nuova discesa ≥ 0,4 mm entro 50 ms; Jp = livello massimo della spalla.
    // Posizione: tra 30 ms prima e 30 ms dopo la fine del QRS. Lo «slurring» puro (solo rallentamento) non è valutato
    // 1.8.0: con la fine del QRS letta DOPO l'onda J la durata può superare 120 ms (ripolarizzazione precoce: QRS 90 + J 35 ms):
    // si cerca fino a 140 ms, purché la R salga in fretta (picco ≤ 56 ms) e la spalla inizi entro 100 ms dall'inizio del QRS
    if (R >= 3 && rI != null && (qrsMs < 120 || (qrsMs < 140 && (rI - on) * DT <= 56))) {
      const z = Math.min(n - 30, off + 15);
      for (let k = rI + 2; k < z; k++) {
        if (s[k] - base < -0.2) break;
        // 1.8.0: la fine del QRS comprende ora tutta l'onda J → il notch si cerca nella seconda parte della branca discendente
        if (k < Math.min(off - 15, rI + Math.round((off - rI) * 0.35))) continue;
        const sl = (s[k + 2] - s[k - 2]) / 4, sMin = ink ? -Math.max(0.01, 0.05 * (s[rI] - s[k]) / Math.max(1, k - rI)) : -0.01;
        if (sl < sMin || s[rI] - s[k] < 3 || s[k] - base < 1) continue;
        if (qrsMs >= 120 && (k - on) * DT > 100) break;
        let e = k; while (e < z + 10 && (s[e + 2] - s[e - 2]) / 4 >= sMin) e++;
        if ((e - k) * DT < 8) continue;
        let mx = k; for (let q = k; q <= e; q++) if (s[q] > s[mx]) mx = q;
        let after = Infinity; for (let q = e; q <= Math.min(n - 1, e + 25); q++) after = Math.min(after, s[q]);
        if (s[mx] - after >= 0.4 && s[mx] < base + R * 0.6) { out.jw = Math.round((s[mx] - base) * 10) / 10; break; }
        k = e;
      }
    }
    // forma dello ST
    const stJ = s[off] - base;
    if (tI != null && stJ >= 0.8 && s[tI] - s[off] >= 0.5 && tI - off >= 25) {
      const L = tI - off, rise = s[tI] - s[off]; let dev = 0, c = 0;
      for (let k = off + Math.round(L * 0.25); k <= off + Math.round(L * 0.75); k++) { dev += s[k] - (s[off] + rise * (k - off) / L); c++; }
      dev /= Math.max(1, c);
      out.stShape = dev < -Math.max(0.15, 0.12 * rise) ? 'concavo' : dev > Math.max(0.15, 0.08 * rise) ? 'convesso' : 'rettilineo';
    }
    return out;
  }

  function analyzeLead(seg, ptPerMm, speed, gain, opts) {
    opts = opts || {};
    // seg: punti in pt (pagina, y verso il basso)
    const pts = seg.map(p => [p[0] / ptPerMm, -p[1] / ptPerMm * (10 / gain)]); // mm orizzontali, mm standard verso l'alto
    const x0 = pts[0][0], x1 = pts[pts.length - 1][0];
    const dxmm = DT / (1000 / speed);
    const s = resample(pts, x0, x1)(dxmm);
    // scarta l'impulso di taratura iniziale (gradino ~10 mm piatto)
    let start = 0;
    const b0 = s[0];
    for (let k = 1; k < Math.min(s.length, 150); k++) {
      if (Math.abs(s[k] - b0) > 8 && Math.abs(s[Math.min(s.length - 1, k + 40)] - s[k]) < 0.3) { let e = k + 40; while (e < s.length && Math.abs(s[e] - s[k]) < 0.3) e++; start = e + 10; break; }
    }
    let sig = s.slice(start);
    const raw = sig;
    // 1.7.0 – SPIKE DI STIMOLAZIONE (richiesta A): cancellati (interpolazione lineare) SOLO se riconosciuti in modo
    // ripetuto attorno ai QRS (seconda passata, vedi sotto): mai nella prima lettura (una R sottile di una foto non
    // deve essere scambiata per uno spike)
    const spikes = opts._spikes || [];
    spikes.forEach(sp => { const a2 = Math.max(0, sp.a - 2), z2 = Math.min(raw.length - 1, sp.z), ya = raw[a2], yz = raw[z2]; for (let q = a2 + 1; q < z2; q++) raw[q] = ya + (yz - ya) * (q - a2) / (z2 - a2); });
    if (opts.smooth > 1) { // media mobile (foto: riduce il rumore di quantizzazione dei pixel)
      const w = opts.smooth | 0, h = w >> 1, out = new Array(sig.length);
      for (let i = 0; i < sig.length; i++) { let a = 0, c = 0; for (let k = i - h; k <= i + h; k++) if (k >= 0 && k < sig.length) { a += sig[k]; c++; } out[i] = a / c; }
      sig = out;
    }
    let peaks = detectBeats(sig, opts.smooth > 1);
    const weakIdx = peaks.weak || [];
    // 1.5.0: QRS suggeriti (ascisse in mm dei battiti di consenso delle derivazioni simultanee): picco locale ±60 ms
    if (opts.hintX && opts.hintX.length) {
      const nS = sig.length;
      peaks = opts.hintX.map(xm => Math.round((xm - x0) / dxmm) - start).filter(i => i > 10 && i < nS - 10).map(p => {
        const lo = Math.max(0, p - 30), hi = Math.min(nS - 1, p + 30);
        const loc = median(sig.slice(Math.max(0, p - 150), Math.min(nS, p + 150)));
        let best = p, bv = -1; for (let k = lo; k <= hi; k++) { const v = Math.abs(sig[k] - loc); if (v > bv) { bv = v; best = k; } }
        return best;
      });
    }
    const beats = [];
    // la media mobile (foto) allarga il QRS di ~(w−1)/2 campioni per lato: correzione della sola durata (ST e ampiezze invariati)
    const cut = opts.smooth > 1 ? Math.min(2, (opts.smooth | 0) >> 1) : 0;
    peaks.forEach((c, i) => { const b = measureBeat(sig, c, peaks[i - 1], peaks[i + 1], raw, cut, { jSharp: !!opts.jSharp, ink: !!opts.ink, morph: opts.morph }); if (b) beats.push(b); });
    // spike di stimolazione: deflessione strettissima (≤ 14 ms a metà ampiezza, ≥ 2,5 mm) che torna al livello di
    // partenza entro 12 ms, da 80 ms prima a 80 ms dopo l'inizio del QRS; se presente in ≥ 2 battiti e ≥ 60% dei battiti
    // la derivazione viene riletta con gli spike cancellati (spike reali < 0,5 ms: Kligfield 2007; nella foto/PDF una
    // linea verticale sottile, oppure invisibili per filtri o uscite bipolari)
    if (!opts._spikes && opts.spikes !== false && beats.length >= 2) {
      // 1.8.0: il tracciatore consapevole della griglia (opts.ink) misura l'inchiostro vero e allarga lo spike di ≈ 1–2 px per
      // lato: finestre di salita/discesa di 12–16 ms (≈ 2 px; una R vera sale in ≥ 20 ms), larghezza a metà ampiezza ≤ 16–20 ms
      const rs = s.slice(start), found = [], pMs = opts.pxMs || 5, nU = opts.ink ? Math.max(6, Math.min(8, Math.ceil(1.2 * pMs))) : 3, wMx = Math.max(8, Math.min(10, Math.ceil(1.6 * pMs))), bk = opts.ink ? 0.45 : 0.35;
      beats.forEach(bt => {
        let got = false;
        for (let k = Math.max(13, bt.on - 40); k <= Math.min(rs.length - 7, bt.on + 14); k++) {
          // solo PRIMA dell'inizio del QRS (fino a 8 ms dopo l'inizio letto): dentro il QRS le branche ripide della foto
          // possono dare piccoli «denti di sega»; linea di base piatta nei 24–6 ms precedenti; escursione ≥ 2,5 mm
          const preW = rs.slice(k - 12, k - 3), pre = median(preW), ex = rs[k] - pre, sg = Math.sign(ex), A = Math.abs(ex);
          if (A < 2.5) continue;
          if (Math.max.apply(null, preW) - Math.min.apply(null, preW) > Math.max(0.5, 0.15 * A)) continue;
          if (sg * (rs[k] - rs[k - 1]) < 0 || sg * (rs[k] - rs[k + 1]) < 0) continue;
          // salita ≥ 70% dell'escursione in ≤ 6 ms e discesa ≥ 50% in ≤ 6 ms dopo il picco: nessuna onda del QRS (anche una
          // R sottile della foto) è così ripida su entrambi i lati
          if (sg * (rs[k] - rs[k - nU]) < (opts.ink ? 0.85 : 0.7) * A) continue;
          // ritorno vicino alla linea di base (≤ 35% dell'escursione) entro 6 ms: un «dente di sega» su una branca ripida del
          // QRS non torna alla linea di base
          let mnA = Infinity, jR = 1; for (let j = 1; j <= nU; j++) { const v = sg * (rs[k + j] - pre); if (v < mnA) { mnA = v; jR = j; } }
          if (mnA > bk * A) continue;
          if (opts.ink) { let wd = 1; for (let j = 1; j <= 9 && sg * (rs[k - j] - pre) > A / 2; j++) wd++; for (let j = 1; j <= 9 && sg * (rs[k + j] - pre) > A / 2; j++) wd++; if (wd > wMx) continue; }
          let a = k; while (a > k - (opts.ink ? nU + 2 : 4) && sg * (rs[a - 1] - pre) > A * (opts.ink ? 0.1 : 0.5)) a--;
          const z = k + jR; // punto di ritorno alla linea di base
          found.push({ k, a, z, amp: Math.round(ex * 10) / 10, first: !got }); got = true;
          { const a2 = Math.max(0, a - 2), z2 = Math.min(rs.length - 1, z), ya = rs[a2], yz = rs[z2]; for (let q = a2 + 1; q < z2; q++) rs[q] = ya + (yz - ya) * (q - a2) / (z2 - a2); }
          k = z;
        }
      });
      const qM = median(beats.map(b => b.qrs).filter(v => v != null)), nB = found.filter(f => f.first).length;
      if (nB >= Math.max(3, beats.length * 0.6) && qM != null && qM >= 110) {
        const L2 = analyzeLead(seg, ptPerMm, speed, gain, Object.assign({}, opts, { _spikes: found }));
        L2.spikes = found; L2.nSpike = nB;
        return L2;
      }
    }
    // 1.7.0: spike prima del QRS (0–80 ms) in ogni battito; TP discendente (segno di Spodick): livello 40–70 ms dopo la
    // fine della T precedente meno livello 250–220 ms prima del QRS (prima della P), positivo = TP che scende
    beats.forEach((b, i) => {
      const pv = beats[i - 1];
      // il tratto TP di riferimento (250–230 ms prima del QRS) non deve cadere sulla T precedente (FC alte): PR rispetto al TP non valutabile
      if (pv && pv.tEnd != null && pv.tEnd + 15 > b.on - 135) {
        // 1.8.0 (caso 1, QT 456 ms a 80/min): il TP si cerca nel tratto che resta tra la fine della T (+ 16 ms) e l'inizio della P
        // (216 ms prima del QRS), se è lungo ≥ 16 ms; altrimenti il PR rispetto al TP non è valutabile
        const oB = b.onB != null ? b.onB : b.on, a = Math.ceil(pv.tEnd) + 8, z = oB - 108;
        if (z - a >= 8) { const tpL = median(sig.slice(a, z)), jq = b.jt != null ? b.jt : b.off; b.prDep = b.base - tpL; b.stTP = sig[jq] - tpL; } else { b.prDep = null; b.stTP = null; }
      }
      if (pv && pv.tEnd != null) { const a = Math.round(pv.tEnd) + 20, z = b.on - 110; if (z - a >= 30) b.tpDrop = median(sig.slice(a, a + 15)) - median(sig.slice(z - 15, z)); }
    });
    const good = beats.filter(b => b.complete);
    const use = good.length ? good : beats;
    const pick = k => { const v = use.map(b => b[k]).filter(v => v !== null && v !== undefined && isFinite(v)); return v.length ? median(v) : null; };
    const toX = idx => x0 + (idx + start) * dxmm; // mm
    return {
      sig, raw, start, x0, dxmm, peaks, beats,
      R: pick('R'), S: pick('S'), Q: pick('Q'), rpt: pick('rpt'), rW: pick('rW'), qW: pick('qW'), Rp: pick('Rp'), sW: pick('sW'), st: pick('st'), st60: pick('st60'), T: pick('T'), qrs: pick('qrs'), qt: pick('qt'), prDep: pick('prDep'), stTP: pick('stTP'),
      n: use.length, spikes, nSpike: spikes.length, tpDrop: pick('tpDrop'),
      // 1.8.3: morfologia della T (mediana dei battiti; bifasica se riprodotta in ≥ 2 battiti e ≥ 60%)
      tSym: pick('tSym'), tArea: pick('tArea'), tW50: pick('tW50'), tUp: pick('tUp'), tDown: pick('tDown'), qPP: pick('qPP'),
      // 1.9.0: criteri della tachicardia a QRS largo (mediane; polarità iniziale e incisura discendente se riprodotte in ≥ 60% dei battiti)
      rsI: pick('rsI'), ttfp: pick('ttfp'), vi: pick('vi'), vt: pick('vt'), iDur: pick('iDur'), iAmp: pick('iAmp'),
      iPol: (() => { const p = use.filter(b => b.iPol > 0).length, q = use.filter(b => b.iPol < 0).length; return p >= Math.max(2, use.length * 0.6) ? 1 : q >= Math.max(2, use.length * 0.6) ? -1 : 0; })(),
      nDesc: use.filter(b => b.nDesc).length >= Math.max(2, use.length * 0.6),
      tBif: (() => { const c = {}; use.forEach(b => { if (b.tBif) c[b.tBif] = (c[b.tBif] || 0) + 1; }); const k = Object.keys(c).sort((p, q) => c[q] - c[p])[0]; return k && c[k] >= 2 && c[k] >= use.length * 0.6 ? k : null; })(),
      // incisure e onda J riprodotte nei battiti (conteggio e durata mediana), forma dello ST prevalente
      notch: (() => { const agg = key => { const v = use.filter(b => b[key]); return { n: v.length, of: use.length, dur: v.length ? median(v.map(b => b[key].dur)) : null, lvl: v.length ? median(v.map(b => b[key].lvl)) : null }; }; return { s: agg('nS'), r: agg('nR') }; })(),
      jw: (() => { const v = use.filter(b => b.jw > 0); return v.length >= 2 && v.length >= use.length * 0.6 ? median(v.map(b => b.jw)) : 0; })(),
      stShape: (() => { const c = {}; use.forEach(b => { if (b.stShape) c[b.stShape] = (c[b.stShape] || 0) + 1; }); const k = Object.keys(c).sort((p, q) => c[q] - c[p])[0]; return k && c[k] >= 2 && c[k] >= use.length * 0.6 ? k : null; })(),
      marks: use.map(b => ({ j: toX(b.jt != null ? b.jt : b.off), on: toX(b.on), r: toX(b.rI), base: b.base, jy: sig[b.jt != null ? b.jt : b.off], ry: sig[b.rI] })),
      weakX: opts.hintX && opts.hintX.length ? [] : weakIdx.map(i => toX(i)), // 1.9.4: battiti deboli (mm), solo per il consenso
      toX
    };
  }

  /* 1.5.8 – BATTITO MEDIANO (segnalazione di Cimox 29/11, caso 18: screenshot 3×4 a 3,7 px/mm, STE in I, aVL, V2,
     V3 non riconosciuto perché J/J+60 «incoerenti tra i battiti» in 9/12 derivazioni). Come negli elettrocardiografi
     (battito rappresentativo/mediano: AHA/ACCF/HRS 2007 parte I, Kligfield P et al. Circulation 2007;115:1306) i
     battiti vengono allineati sul picco del QRS e combinati campione per campione con la MEDIANA (robusta a un
     battito disturbato); J e J+60 si misurano sul battito mediano. Ritorna la misura del battito mediano + la
     dispersione dei singoli battiti allo stesso punto J (controllo di coerenza). */
  function medianBeat(L, opts) {
    opts = opts || {};
    const sig = L.sig, raw = L.raw || L.sig, n = sig.length, PRE = 120, POST = 260;
    const bb = (L.beats || []).filter(b => b.c - PRE >= 0 && b.c + POST < n);
    if (bb.length < 2) return null;
    const mk = (src, b) => { const out = new Array(PRE + POST + 1); for (let i = -PRE; i <= POST; i++) out[i + PRE] = src[b.c + i] - b.base; return out; };
    const sigs = bb.map(b => mk(sig, b)), raws = bb.map(b => mk(raw, b));
    const med = arr => { const out = new Array(PRE + POST + 1); for (let i = 0; i < out.length; i++) out[i] = median(arr.map(a => a[i])); return out; };
    const tS = med(sigs), tR = med(raws);
    const rr = []; for (let i = 1; i < (L.beats || []).length; i++) rr.push(L.beats[i].c - L.beats[i - 1].c);
    const rrS = rr.length ? median(rr) : null;
    const m = measureBeat(tS, PRE, rrS ? PRE - rrS : null, rrS ? PRE + Math.min(rrS, POST) : null, tR, opts.cut || 0, { jSharp: opts.jSharp !== false, ink: !!opts.ink });
    if (!m) return null;
    const j = (m.jt != null ? m.jt : m.off) - PRE, j60 = j + 30, b0 = (m.onB != null ? m.onB : m.on) - PRE;
    const at = (a, k) => { const bl = median(a.slice(Math.max(0, b0 + PRE - 20), Math.max(1, b0 + PRE - 4))); return a[k + PRE] - bl; };
    const stB = sigs.map(a => at(a, j)), st60B = j60 + PRE < tS.length ? sigs.map(a => at(a, j60)) : [];
    const iqr = v => v.length >= 3 ? pct(v, 0.75) - pct(v, 0.25) : v.length === 2 ? Math.abs(v[0] - v[1]) : null;
    return Object.assign(m, { nB: bb.length, dSt: iqr(stB), dSt60: iqr(st60B), stMed: median(stB), st60Med: st60B.length ? median(st60B) : null });
  }

  // 1.3.0: punti usati per R e S (battito più vicino alla mediana) – base, apice R, nadir S – trascinabili nell'app
  /* 1.6.0 – TRACCIA DIGITALIZZATA per la «Visualizzazione» (schermata iniziale tipo PMcardio): segnale della
     derivazione già lisciato (mm a 10 mm/mV, verso l'alto), sottocampionato a 4 ms e salvato in interi da 0,05 mm
     (5 µV) per stare leggero nell'archivio locale. x0 e dx in mm sulla carta (posizione reale nella riga). */
  function waveOf(L, stepMs) {
    if (!L || !L.sig || !L.sig.length) return null;
    const step = Math.max(1, Math.round((stepMs || 4) / DT));
    const y = [];
    for (let i = 0; i < L.sig.length; i += step) { const v = L.sig[i]; y.push(isFinite(v) ? Math.round(v * 20) : 0); }
    // 1.6.3: battiti per i pannelli delle derivazioni (inizio QRS, punto J, completo) in campioni della forma d'onda:
    // servono a evidenziare il tratto ST (J → J+80 ms) nelle derivazioni con la lesione
    const b = (L.beats || []).filter(bt => bt && bt.on != null && bt.off != null && bt.off > bt.on)
      .map(bt => [Math.round(bt.on / step), Math.round((bt.jt != null ? bt.jt : bt.off) / step), bt.complete ? 1 : 0]);
    return { x0: Math.round(L.toX(0) * 100) / 100, dx: Math.round(L.dxmm * step * 10000) / 10000, u: 0.05, y, ms: step * DT, b };
  }

  function apexMarks(L, nm, ppm, gain) {
    const bb = L.beats.filter(b => b.complete).length ? L.beats.filter(b => b.complete) : L.beats;
    if (!bb.length) return [];
    const kB = bb.slice().sort((p, q) => Math.abs(p.R - L.R) - Math.abs(q.R - L.R))[0];
    const yPx = v => -v * ppm / (10 / gain), out = [];
    let sI = kB.rI; for (let k = Math.max(kB.on, kB.rI); k <= kB.off; k++) if (L.sig[k] < L.sig[sI]) sI = k;
    const bx = L.toX(kB.on) * ppm, by = yPx(kB.base);
    if (L.R && kB.rI >= 0) out.push({ t: 'apex', lead: nm, k: 'r', x: L.toX(kB.rI) * ppm, y: yPx((L.raw || L.sig)[kB.rI]), bx, by });
    if (L.S) out.push({ t: 'apex', lead: nm, k: 's', x: L.toX(sI) * ppm, y: yPx(L.sig[sI]), bx, by });
    return out;
  }
  function analyzeRhythm(L) {
    const sig = L.sig, beats = L.beats;
    if (beats.length < 2) return null;
    const rr = []; for (let i = 1; i < beats.length; i++) rr.push((beats[i].c - beats[i - 1].c) * DT);
    const ps = [];
    beats.forEach(b => {
      let lo = Math.max(0, b.on - 140); const hi = b.on - 15; // 1.5.2: fino a 30 ms prima del QRS (PR corto ~100 ms: il picco della P cadeva fuori dalla finestra)
      if (lo >= hi) return;
      // 1.8.0 (caso 21, FC 95: PR «330 ms» invece di 121): a FC elevate la finestra comincia sulla branca discendente della T,
      // che all'inizio della finestra supera la P → la ricerca parte dalla fine della T (minimo nei primi 160 ms)
      // (primo minimo: la discesa finisce appena il segnale risale di 0,15 mm, prima della P)
      { let m = lo; for (let k = lo; k <= Math.min(hi - 25, lo + 80); k++) { if (sig[k] < sig[m]) m = k; else if (sig[k] - sig[m] > 0.15) break; } if (sig[lo] - sig[m] > 0.3) lo = m; }
      // 1.3.1: linea di base anche dal tratto TP (prima della P): la base "PR" subito prima del QRS può
      // cadere sulla coda della P e ridurne l'ampiezza (P piccole negli screenshot a bassa risoluzione)
      const tp = b.on - 125 > 5 ? median(sig.slice(Math.max(0, b.on - 135), b.on - 115)) : null;
      const base = tp !== null ? Math.min(b.base, tp) : b.base;
      let pi = lo, pv = -Infinity;
      for (let k = lo; k <= hi; k++) { const v = sig[k] - base; if (v > pv) { pv = v; pi = k; } }
      if (pv < 0.4 && !(tp !== null && pv >= 0.3)) { ps.push(null); return; }
      // 1.8.0: inizio della P riferito al livello che la PRECEDE (minimo tra la fine della T e il picco della P): con PR
      // sottoslivellato o TP inclinato il riferimento sul PR non veniva mai raggiunto e il PR era sovrastimato (caso 21)
      let b0P = sig[pi]; for (let k = lo; k < pi; k++) if (sig[k] < b0P) b0P = sig[k]; if (sig[pi] - b0P < 0.3) b0P = base;
      let st = pi; while (st > lo && sig[st] - b0P > (sig[pi] - b0P) * 0.2) st--;
      let en = pi; while (en < b.on && sig[en] - base > pv * 0.2) en++;
      // se l'inizio della P non è definibile (linea di base rumorosa, immagini a bassa risoluzione) il PR si
      // stima dal picco della P (+ 50 ms, metà della durata tipica)
      const pk = (b.on - pi) * DT; let pr = (b.on - st) * DT, dur = (en - st) * DT;
      let stima = false;
      if (st <= lo || pr - pk < 15 || pr - pk > 90) { pr = pk + 50; dur = null; stima = true; }
      ps.push({ amp: pv, pr, dur, pk, stima });
    });
    let valid = ps.filter(Boolean);
    // 1.3.4: un singolo battito con picco anomalo (coda della T, rumore) non deve annullare il riconoscimento
    // delle P: si tengono le P in posizione coerente (± 40 ms dalla mediana del picco)
    if (valid.length >= 3) { const mk = median(valid.map(p => p.pk)); const coh = valid.filter(p => Math.abs(p.pk - mk) <= 40); if (coh.length >= Math.max(3, ps.length * 0.6)) valid = coh; }
    const prs = valid.map(p => p.pr), pks = valid.map(p => p.pk);
    /* 1.9.4 (caso 33 a 2600 px: PR 132 ms con la stima fissa «picco + 50 ms» in 4 battiti su 7, contro 174–188 ms misurati negli
       altri 3; 178 ms alla risoluzione originale, 166 stampato): se l'inizio della P è MISURATO in ≥ 3 battiti, il PR si calcola
       solo su quelli (la stima resta solo quando l'inizio non è misurabile nella maggior parte dei battiti) */
    const prMis = valid.filter(p => !p.stima).map(p => p.pr);
    const prUse = prMis.length >= 3 ? prMis : prs;
    // coerenza: P presenti in ≥ 70% dei battiti e in posizione costante rispetto al QRS
    const spreadPk = pks.length ? Math.max.apply(null, pks) - Math.min.apply(null, pks) : 999, spreadPr = prs.length ? Math.max.apply(null, prs) - Math.min.apply(null, prs) : 999;
    // 1.5.2: P riconosciute anche se mancano in 1–2 battiti su 6 (inizio del QRS mal individuato), ma solo con
    // posizione molto costante (picco ± 15 ms) e ampiezza ≥ 0,5 mm: evita false P nella FA
    const ampOk = valid.length && median(valid.map(p => p.amp)) >= 0.5;
    const consistent = prs.length && ((valid.length >= Math.max(2, ps.length * 0.7) && (spreadPr <= 60 || spreadPk <= 50)) || (valid.length >= 4 && valid.length >= ps.length * 0.6 && spreadPk <= 30 && ampOk));
    return {
      rr, rrMean: mean(rr), hr: 60000 / mean(rr), rrVar: Math.max.apply(null, rr) - Math.min.apply(null, rr),
      pPresenti: consistent, pAmp: valid.length ? median(valid.map(p => p.amp)) : null,
      pr: consistent ? median(prUse) : null, prSpread: consistent ? spreadPr : null, pkSpread: consistent ? spreadPk : null, nP: valid.length, pDur: consistent && valid.some(p => p.dur) ? median(valid.map(p => p.dur).filter(v => v)) : null
    };
  }

  /* =====================================================================
     5. ASSEGNAZIONE DELLE DERIVAZIONI
     ===================================================================== */
  function assignLeads(cls, texts, ptPerMm, profilo) {
    const labels = [];
    texts.forEach(t => { const n = normLabel(t.str); if (n) labels.push({ name: n, x: t.x, y: t.y }); });
    const traces = cls.traces.map(t => ({ ...t, yMed: median(t.pts.map(p => p[1])) }));
    const segs = [];
    let mode = 'etichette';
    const used = new Set();
    if (labels.length >= 6) {
      traces.forEach(tr => {
        const mine = labels.filter(l => l.x >= tr.b.x0 - 15 * ptPerMm && l.x <= tr.b.x1 && Math.abs(l.y - tr.yMed) < 16 * ptPerMm)
          .filter(l => !traces.some(o => o !== tr && Math.abs(l.y - o.yMed) < Math.abs(l.y - tr.yMed) && l.x >= o.b.x0 - 15 * ptPerMm && l.x <= o.b.x1))
          .sort((a, b) => a.x - b.x);
        if (!mine.length) return;
        mine.forEach((l, i) => {
          const xs = Math.max(tr.b.x0, l.x - 4 * ptPerMm);
          const xe = i < mine.length - 1 ? mine[i + 1].x - 4 * ptPerMm : tr.b.x1;
          const pts = tr.pts.filter(p => p[0] >= xs && p[0] <= xe);
          if (pts.length < 20) return;
          const rhythm = mine.length === 1 && (xe - xs) > 150 * ptPerMm;
          segs.push({ name: l.name, pts, rhythm, x0: xs, x1: xe, y: tr.yMed });
        });
      });
    }
    if (segs.filter(s => !s.rhythm).length < 6) {
      // layout presunto
      mode = 'presunto';
      segs.length = 0;
      const rows = traces.slice().sort((a, b) => a.yMed - b.yMed);
      const wide = rows.filter(r => r.b.w > 180 * ptPerMm);
      if ((profilo === 'eli280' || profilo === 'std6x2') && wide.length >= 6) {
        // 6×2 (ELI 280) senza etichette: ogni riga è una traccia continua di 10 s → metà sinistra periferica, metà destra precordiale
        wide.slice(0, 6).forEach((r, i) => {
          const xm = r.b.x0 + r.b.w / 2;
          segs.push({ name: ORDER12[i], pts: r.pts.filter(p => p[0] <= xm - 1), rhythm: false, x0: r.b.x0, x1: xm - 1, y: r.yMed });
          segs.push({ name: ORDER12[6 + i], pts: r.pts.filter(p => p[0] >= xm + 1), rhythm: false, x0: xm + 1, x1: r.b.x1, y: r.yMed });
        });
      } else if (rows.length >= 12 && wide.length < 3) {
        rows.slice(0, 12).forEach((r, i) => segs.push({ name: ORDER12[i], pts: r.pts, rhythm: false, x0: r.b.x0, x1: r.b.x1, y: r.yMed }));
      } else if (wide.length >= 3) {
        wide.slice(0, 3).forEach((r, ri) => {
          const w = r.b.w / 4;
          for (let c = 0; c < 4; c++) {
            const xs = r.b.x0 + c * w + (c ? 1 : 0), xe = r.b.x0 + (c + 1) * w - 1;
            segs.push({ name: STD_3x4[ri][c], pts: r.pts.filter(p => p[0] >= xs && p[0] <= xe), rhythm: false, x0: xs, x1: xe, y: r.yMed });
          }
        });
        wide.slice(3).forEach(r => segs.push({ name: 'II', pts: r.pts, rhythm: true, x0: r.b.x0, x1: r.b.x1, y: r.yMed }));
      } else if (rows.length >= 6) {
        // 6×2: colonna sinistra periferiche, destra precordiali
        const left = rows.filter(r => r.b.x0 < 100 * ptPerMm).slice(0, 6), right = rows.filter(r => r.b.x0 >= 100 * ptPerMm).slice(0, 6);
        left.forEach((r, i) => segs.push({ name: ORDER12[i], pts: r.pts, rhythm: false, x0: r.b.x0, x1: r.b.x1, y: r.yMed }));
        right.forEach((r, i) => segs.push({ name: ORDER12[6 + i], pts: r.pts, rhythm: false, x0: r.b.x0, x1: r.b.x1, y: r.yMed }));
      }
    }
    segs.forEach(s => used.add(s.name));
    return { segs, mode, labels };
  }

  /* =====================================================================
     6. PIPELINE COMPLETA
     ===================================================================== */
  async function analyzePdf(arrayBuffer, opts) {
    opts = opts || {};
    const lib0 = await lib();
    const doc = await lib0.getDocument({ data: new Uint8Array(arrayBuffer), isEvalSupported: false }).promise;
    const pageNo = Math.min(opts.page || 1, doc.numPages);
    const page = await doc.getPage(pageNo);
    const RS = opts.renderScale || 3;
    const vp = page.getViewport({ scale: RS });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
    const cx = canvas.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: cx, viewport: vp }).promise;

    const ex = await extractPage(page, lib0.OPS);
    const res = analyzeExtracted(ex, opts);
    res.canvas = canvas; res.renderScale = RS; res.numPages = doc.numPages; res.page = pageNo;
    res.pxPerMm = res.ptPerMm * RS;
    return res;
  }

  function analyzeExtracted(ex, opts) {
    const warnings = [];
    const cls = classify(ex);
    const { M, lines } = machineText(ex.texts);
    // calibrazione
    let ptPerMm = null, calMethod = '';
    const gv = gridSpacing(cls.vLines), gh = gridSpacing(cls.hLines);
    const g = gv || gh;
    if (g) {
      const mm = g / PT_PER_MM;
      const unit = mm > 2.5 ? 5 : 1;
      ptPerMm = g / unit; calMethod = 'griglia vettoriale (' + unit + ' mm = ' + g.toFixed(2) + ' pt)';
    }
    const pulses = findCalPulses(cls);
    let gainPulse = null, speedPulse = null;
    if (pulses.length) {
      const h = median(pulses.map(p => p.h)), w = median(pulses.map(p => p.w));
      if (!ptPerMm) { ptPerMm = h / 10; calMethod = 'impulso di taratura (assunto 10 mm)'; }
      gainPulse = h / ptPerMm; speedPulse = w / ptPerMm;
    }
    if (!ptPerMm) { ptPerMm = PT_PER_MM; calMethod = 'scala reale del PDF (1:1, presunta)'; if (cls.traces.length) warnings.push('Griglia e impulso di taratura non trovati: assunta scala 1:1. Verifica su un quadrato grande (5 mm).'); }
    const speed = M.velocita || opts.velocita || 25;
    let gain = M.guadagno || null;
    if (!gain && gainPulse) { const cands = [5, 10, 20]; gain = cands.reduce((a, b) => Math.abs(b - gainPulse) < Math.abs(a - gainPulse) ? b : a); }
    if (!gain) gain = opts.guadagno || 10;
    if (gainPulse && Math.abs(gainPulse - gain) > 1.5) warnings.push('Impulso di taratura alto ' + gainPulse.toFixed(1) + ' mm: verificare il guadagno (' + gain + ' mm/mV).');

    if (!cls.traces.length) {
      warnings.push(ex.nImages ? 'Il PDF contiene un\'immagine (ECG scansionato), non una traccia vettoriale: usa calibro e marker.' : 'Nessuna traccia ECG riconosciuta nel PDF.');
      return { ok: false, ptPerMm, calMethod, speed, gain, machine: M, textLines: lines, warnings, leads: {}, overlay: [] };
    }

    const A = assignLeads(cls, ex.texts, ptPerMm, opts.profilo);
    if (A.mode === 'presunto' && (!opts.profilo || opts.profilo === 'auto')) warnings.push('Formato del PDF non riconoscibile senza etichette: seleziona in Tecnica il profilo dell\'apparecchio (ELI 280 = 6×2) e rileggi.');
    if (A.mode === 'presunto') warnings.push('Etichette delle derivazioni non leggibili: assunta disposizione standard (' + (A.segs.length >= 12 ? 'verificare l\'ordine' : 'incompleta') + ').');
    const leads = {}, overlay = [];
    let rhythmSeg = null;
    A.segs.forEach(sg => {
      if (sg.rhythm) { if (!rhythmSeg || sg.name === 'II') rhythmSeg = sg; return; }
      if (leads[sg.name]) return;
      const r = analyzeLead(sg.pts, ptPerMm, speed, gain);
      leads[sg.name] = r;
      overlay.push({ t: 'label', x: sg.x0, y: sg.y - 9 * ptPerMm, s: sg.name });
      r.marks.forEach(mk => {
        overlay.push({ t: 'j', x: mk.j * ptPerMm, y: -mk.jy * ptPerMm / (10 / gain) });
        overlay.push({ t: 'base', x0: mk.on * ptPerMm - 3 * ptPerMm, x1: mk.on * ptPerMm, y: -mk.base * ptPerMm / (10 / gain) });
      });
      apexMarks(r, sg.name, ptPerMm, gain).forEach(o => overlay.push(o));
    });
    // ritmo
    let rhythm = null;
    const rl = rhythmSeg ? analyzeLead(rhythmSeg.pts, ptPerMm, speed, gain) : (leads.II || leads.V1 || leads.I);
    if (rl) {
      rhythm = analyzeRhythm(rl);
      if (rhythm) {
        rhythm.lead = rhythmSeg ? rhythmSeg.name + ' (striscia)' : (leads.II ? 'II' : 'derivazione breve');
        rl.marks.forEach(mk => overlay.push({ t: 'r', x: mk.r * ptPerMm, y: -mk.ry * ptPerMm / (10 / gain) }));
      }
    }
    // 1.7.0: spike di stimolazione in ≥ 3 derivazioni (≥ 1 periferica e ≥ 1 precordiale) con QRS largo → possibile ritmo stimolato
    { const sp = Object.keys(leads).filter(k => { const L = leads[k]; return L.beats && L.beats.length >= 2 && (L.nSpike || 0) >= Math.max(2, L.beats.length * 0.6); });
      const qM = median(Object.values(leads).map(l => l.qrs).filter(v => v));
      if (rhythm && sp.length >= 3 && sp.some(k => /^V/.test(k)) && sp.some(k => !/^V/.test(k)) && qM != null && qM >= 120) { rhythm.paced = sp; warnings.push('Spike di stimolazione prima del QRS in ' + sp.join(', ') + ' con QRS largo: possibile ritmo stimolato dal ventricolo (spike esclusi dalle misure).'); } }
    // misure globali
    const qrsAll = Object.values(leads).map(l => l.qrs).filter(v => v);
    const qtAll = ['II', 'V2', 'V3', 'V4', 'V5'].map(k => leads[k] && leads[k].qt).filter(v => v);
    const glob = {
      qrs: qrsAll.length ? pct(qrsAll, 0.75) : null,
      qt: qtAll.length ? pct(qtAll, 0.75) : null,
      pr: rhythm ? rhythm.pr : null,
      p: rhythm ? rhythm.pDur : null
    };
    const net = k => leads[k] ? (leads[k].R || 0) - (leads[k].S || 0) - (leads[k].Q || 0) : null;
    if (net('I') !== null && net('aVF') !== null && (net('I') || net('aVF'))) glob.asse = Math.round(Math.atan2(2 * net('aVF'), Math.sqrt(3) * net('I')) * 180 / Math.PI);

    const nLeads = Object.keys(leads).length;
    if (nLeads < 12) warnings.push('Derivazioni lette: ' + nLeads + '/12.');
    if (rhythm && rhythm.hr > 120 && glob.qt) warnings.push('FC > 120/min: la P successiva può sovrapporsi alla fine della T e far sovrastimare il QT (fino a ~30 ms): verifica il QT manualmente.');
    Object.keys(leads).forEach(k => { if (leads[k].n === 0) warnings.push('Nessun battito misurabile in ' + k + '.'); });

    // 1.6.0: tracce digitalizzate per la Visualizzazione (righe ricavate dalla quota delle derivazioni)
    let waves = null;
    try {
      const ys = []; A.segs.forEach(sg => { if (!sg.rhythm && leads[sg.name] && ys.every(y => Math.abs(y - sg.y) > 5 * ptPerMm)) ys.push(sg.y); });
      ys.sort((a, b) => a - b);
      waves = { leads: {}, speed, gain };
      A.segs.forEach(sg => {
        if (sg.rhythm || !leads[sg.name] || waves.leads[sg.name]) return;
        const w = waveOf(leads[sg.name]); if (!w) return;
        let ri = 0; ys.forEach((y, i) => { if (Math.abs(y - sg.y) < Math.abs(ys[ri] - sg.y)) ri = i; });
        waves.leads[sg.name] = Object.assign(w, { ri });
      });
      if (rhythmSeg && rl) { const w = waveOf(rl); if (w) waves.strip = Object.assign(w, { name: rhythmSeg.name }); }
      if (!Object.keys(waves.leads).length) waves = null;
    } catch (e) { waves = null; }

    return { ok: true, ptPerMm, calMethod, speed, gain, layout: A.mode, machine: M, textLines: lines, leads, rhythm, glob, overlay, warnings, waves };
  }

  root.ECGPdf = { analyzePdf, analyzeExtracted, lib, signal: { analyzeLead, analyzeRhythm, apexMarks, waveOf, medianBeat, measureBeat, median, pct, mean }, _test: { classify, gridSpacing, machineText, analyzeLead, normLabel } };
})(typeof window !== 'undefined' ? window : this);
