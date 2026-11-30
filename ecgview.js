/* =====================================================================
   ECGcheck 1.6.0 — VISUALIZZAZIONE del tracciato digitalizzato (stile PMcardio)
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
    const top = opts.top || 12, bottom = 12;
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

  const api = { render, layout };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ECGView = api;
})(typeof window !== 'undefined' ? window : this);
