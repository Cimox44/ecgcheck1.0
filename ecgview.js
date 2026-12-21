/* =====================================================================
   ECGcheck 1.6.0–1.8.0 — VISUALIZZAZIONE del tracciato digitalizzato (stile PMcardio)
   Ridisegna su griglia pulita le tracce lette dalla foto/PDF (ecgphoto.js / ecgpdf.js → waves):
   stessa disposizione del foglio originale (righe e colonne), linea di base allineata,
   impulso di taratura 1 mV a fine riga, 25 mm/s · 10 mm/mV.
   ===================================================================== */
(function (root) {
  'use strict';
  function median(a) { if (!a.length) return 0; const v = a.slice().sort((p, q) => p - q); return v[v.length >> 1]; }

  function layout(W) {
    const L = W && W.leads ? W.leads : {};
    const names = Object.keys(L);
    if (!names.length) return null;
    const byRow = {};
    names.forEach(n => { const r = L[n].ri != null ? L[n].ri : 0; (byRow[r] = byRow[r] || []).push(n); });
    const rows = Object.keys(byRow).map(Number).sort((a, b) => a - b).map(r => byRow[r].sort((a, b) => L[a].x0 - L[b].x0).map(n => ({ n, w: L[n] })));
    if (W.strip && W.strip.y && W.strip.y.length) rows.push([{ n: String(W.strip.name || 'II').replace(/\s*\(.*\)/, ''), w: W.strip, strip: true }]);
    let minX = Infinity, maxX = -Infinity;
    rows.forEach(r => r.forEach(o => { minX = Math.min(minX, o.w.x0); maxX = Math.max(maxX, o.w.x0 + o.w.dx * (o.w.y.length - 1)); }));
    return { rows, minX, maxX };
  }

  // disegna nel canvas (larghezza CSS = larghezza del contenitore); restituisce l'altezza CSS usata
  function render(cv, W, opts) {
    opts = opts || {};
    const Lo = layout(W);
    const D = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const cssW = opts.width || cv.clientWidth || (cv.parentElement && cv.parentElement.clientWidth) || 360;
    const g = cv.getContext('2d');
    if (!Lo) { cv.width = cssW * D; cv.height = 10 * D; cv.style.height = '10px'; return 10; }
    const nR = Lo.rows.length;
    const padL = 3, padR = 9; // mm (a destra l'impulso di taratura)
    const widthMm = (Lo.maxX - Lo.minX) + padL + padR;
    const pitch = opts.pitch || (nR >= 7 ? 19 : nR >= 5 ? 21 : nR >= 4 ? 24 : 28);
    // 1.8.0: margini sopra la prima riga e sotto l'ultima adattati alle onde (R alte e S profonde mai tagliate)
    const extent = row => { let u = 0, d = 0; row.forEach(o => { const q = o.w.u || 0.05, m = median(o.w.y); o.w.y.forEach(v => { const e = (v - m) * q; if (e > u) u = e; if (-e > d) d = -e; }); }); return { u, d }; };
    const top = Math.max(opts.top || 12, Math.min(34, extent(Lo.rows[0]).u + 2)), bottom = Math.max(12, Math.min(34, extent(Lo.rows[nR - 1]).d + 5));
    const heightMm = top + pitch * (nR - 1) + bottom;
    let k = cssW / widthMm;
    let cssH = Math.round(heightMm * k);
    if (opts.maxHeight && cssH > opts.maxHeight) { k = opts.maxHeight / heightMm; cssH = opts.maxHeight; }
    const usedW = widthMm * k, offX = Math.max(0, (cssW - usedW) / 2);
    cv.width = Math.round(cssW * D); cv.height = Math.round(cssH * D);
    cv.style.height = cssH + 'px';
    g.setTransform(D, 0, 0, D, 0, 0);
    const C = Object.assign({ bg: '#ffffff', minor: '#e3ecfb', major: '#b9cff3', ink: '#0f172a', label: '#1d4ed8', muted: '#64748b' }, opts.colors || {});
    g.fillStyle = C.bg; g.fillRect(0, 0, cssW, cssH);
    // griglia: 1 mm solo se abbastanza larga, 5 mm sempre
    const X = mm => offX + mm * k, Y = mm => mm * k;
    if (k >= 2.6) {
      g.strokeStyle = C.minor; g.lineWidth = 0.5; g.beginPath();
      for (let x = 0; x <= widthMm; x += 1) { g.moveTo(X(x), 0); g.lineTo(X(x), cssH); }
      for (let y = 0; y <= heightMm; y += 1) { g.moveTo(offX, Y(y)); g.lineTo(offX + usedW, Y(y)); }
      g.stroke();
    }
    g.strokeStyle = C.major; g.lineWidth = k >= 2.6 ? 0.9 : 0.6; g.beginPath();
    for (let x = 0; x <= widthMm; x += 5) { g.moveTo(X(x), 0); g.lineTo(X(x), cssH); }
    for (let y = 0; y <= heightMm; y += 5) { g.moveTo(offX, Y(y)); g.lineTo(offX + usedW, Y(y)); }
    g.stroke();
    // tracce
    const fs = Math.max(9, Math.min(14, k * 3.2));
    g.font = '700 ' + fs + 'px system-ui, -apple-system, sans-serif';
    g.lineJoin = 'round'; g.lineCap = 'round';
    Lo.rows.forEach((row, i) => {
      const base = top + i * pitch;
      row.forEach((o, ci) => {
        const w = o.w, u = w.u || 0.05;
        const med = median(w.y) * u;
        const x0 = w.x0 - Lo.minX + padL;
        g.strokeStyle = C.ink; g.lineWidth = Math.max(1, Math.min(1.8, k * 0.32));
        g.beginPath();
        const step = Math.max(1, Math.floor(0.25 / (w.dx * k))); // ~4 campioni per pixel al massimo
        for (let j = 0; j < w.y.length; j += step) {
          const px = X(x0 + j * w.dx), py = Y(base - (w.y[j] * u - med));
          if (j === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.stroke();
        // separatore di colonna (come sul foglio) ed etichetta
        if (ci > 0) { g.strokeStyle = C.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(X(x0) - 1, Y(base - 3)); g.lineTo(X(x0) - 1, Y(base + 3)); g.stroke(); }
        g.fillStyle = C.label; g.fillText(o.n, X(x0) + 2, Y(base - pitch * 0.42) + fs * 0.35);
      });
      // impulso di taratura 1 mV (10 mm) · 200 ms (5 mm a 25 mm/s)
      const xe = Lo.maxX - Lo.minX + padL + 1.5;
      g.strokeStyle = C.ink; g.lineWidth = Math.max(1, Math.min(1.8, k * 0.32)); g.beginPath();
      g.moveTo(X(xe), Y(base)); g.lineTo(X(xe + 1), Y(base)); g.lineTo(X(xe + 1), Y(base - 10)); g.lineTo(X(xe + 6), Y(base - 10)); g.lineTo(X(xe + 6), Y(base)); g.lineTo(X(xe + 7), Y(base));
      g.stroke();
    });
    g.fillStyle = C.muted; g.font = '600 ' + Math.max(9, fs * 0.8) + 'px system-ui, sans-serif';
    g.fillText((W.speed || 25) + ' mm/s · 10 mm/mV', X(padL), cssH - 4);
    const t = 'ricostruzione ECGcheck'; g.fillText(t, X(widthMm) - g.measureText(t).width - 4, cssH - 4);
    return cssH;
  }

  /* 1.6.3: PANNELLO DI UNA DERIVAZIONE (schermata iniziale, sezione «Derivazioni»): finestra di ~2,5–3 s su griglia
     pulita a 25 mm/s · 10 mm/mV, linea di base tratteggiata e, nelle derivazioni con la lesione, il tratto ST di ogni
     battito (punto J → J+80 ms) evidenziato in rosso (sopraslivellamento) o in blu (sottoslivellamento reciproco). */
  function lead(cv, w, opts) {
    opts = opts || {};
    const D = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const cssW = opts.width || cv.clientWidth || (cv.parentElement && cv.parentElement.clientWidth) || 170;
    const g = cv.getContext('2d');
    // 1.8.0: altezza e linea di base adattate all'escursione della derivazione (prima: 24 mm fissi con la base al 62% → S > 9 mm
    // e R > 15 mm tagliate anche se lette bene); 24 mm quando bastano, fino a 60 mm con voltaggi molto alti
    let up = 0, down = 0; if (w && w.y && w.y.length) { const q = w.u || 0.05, m0 = median(w.y); w.y.forEach(v => { const e = (v - m0) * q; if (e > up) up = e; if (-e > down) down = -e; }); }
    const spanMm = opts.spanMm || 62.5, fits = up <= 14 && down <= 8.2, hMm = opts.heightMm || (fits ? 24 : Math.min(60, Math.max(24, Math.ceil(Math.max(up + 1.5, 6) + Math.max(down + 1.5, 6)))));
    const k = cssW / spanMm, cssH = Math.round(hMm * k);
    cv.width = Math.round(cssW * D); cv.height = Math.round(cssH * D); cv.style.height = cssH + 'px';
    g.setTransform(D, 0, 0, D, 0, 0);
    const C = Object.assign({ bg: '#ffffff', minor: '#e3ecfb', major: '#b9cff3', ink: '#0f172a', ste: 'rgba(220,38,38,0.20)', std: 'rgba(37,99,235,0.20)', base: '#94a3b8' }, opts.colors || {});
    g.fillStyle = C.bg; g.fillRect(0, 0, cssW, cssH);
    const X = mm => mm * k, Y = mm => mm * k;
    if (k >= 2.4) { g.strokeStyle = C.minor; g.lineWidth = 0.5; g.beginPath(); for (let x = 0; x <= spanMm; x += 1) { g.moveTo(X(x), 0); g.lineTo(X(x), cssH); } for (let y = 0; y <= hMm; y += 1) { g.moveTo(0, Y(y)); g.lineTo(cssW, Y(y)); } g.stroke(); }
    g.strokeStyle = C.major; g.lineWidth = 0.8; g.beginPath(); for (let x = 0; x <= spanMm; x += 5) { g.moveTo(X(x), 0); g.lineTo(X(x), cssH); } for (let y = 0; y <= hMm; y += 5) { g.moveTo(0, Y(y)); g.lineTo(cssW, Y(y)); } g.stroke();
    if (!w || !w.y || !w.y.length) {
      g.fillStyle = '#94a3b8'; g.font = '600 12px system-ui, sans-serif'; const t = 'traccia non disponibile'; g.fillText(t, (cssW - g.measureText(t).width) / 2, cssH / 2 + 4);
      return cssH;
    }
    const u = w.u || 0.05, n = w.y.length, msPer = w.ms || 4;
    // finestra: ~spanMm a partire da 200 ms prima del primo battito completo (le derivazioni del 6×2/12×1 sono più lunghe)
    const per = Math.max(1, Math.round(spanMm / w.dx));
    let i0 = 0;
    if (n > per) {
      const bb = (w.b || []).filter(b => b[2]).concat(w.b || []);
      const first = bb.length ? bb[0][0] : 0;
      i0 = Math.max(0, Math.min(n - per, first - Math.round(200 / msPer)));
    }
    const i1 = Math.min(n, i0 + per);
    const seg = w.y.slice(i0, i1).map(v => v * u);
    const med = median(seg);
    const base = opts.baseFrac || opts.heightMm || fits ? hMm * (opts.baseFrac || 0.62) : Math.min(hMm - 2, Math.max(up + 1.5, 6));
    // tratto ST evidenziato
    if (opts.hi && w.b) {
      g.fillStyle = opts.hi === 'std' ? C.std : C.ste;
      const st80 = Math.max(1, Math.round(80 / msPer));
      w.b.forEach(b => { const a = b[1] - i0, e = b[1] + st80 - i0; if (e < 0 || a > i1 - i0) return; g.fillRect(X(Math.max(0, a) * w.dx), 0, X((Math.min(i1 - i0, e) - Math.max(0, a)) * w.dx), cssH); });
    }
    // linea di base (riferimento per lo ST)
    g.save(); g.setLineDash([3, 3]); g.strokeStyle = C.base; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, Y(base)); g.lineTo(cssW, Y(base)); g.stroke(); g.restore();
    g.strokeStyle = C.ink; g.lineWidth = Math.max(1, Math.min(1.6, k * 0.45)); g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath();
    const step = Math.max(1, Math.floor(0.25 / (w.dx * k)));
    for (let j = 0; j < seg.length; j += step) { const px = X(j * w.dx), py = Y(base - (seg[j] - med)); if (j === 0) g.moveTo(px, py); else g.lineTo(px, py); }
    g.stroke();
    return cssH;
  }

  const api = { render, layout, lead };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ECGView = api;
})(typeof window !== 'undefined' ? window : this);
