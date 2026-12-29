/* =====================================================================
   ECGcheck — Lettura automatica di ECG da FOTO
   Pipeline (tutto sul dispositivo, nessun dato inviato):
   1) carta millimetrata: individuata dalla "trama" della griglia rossa
   2) orientamento 0/90/180/270° e raddrizzamento (rotazione + inclinazione)
      con la griglia come riferimento
   3) calibrazione: passo della griglia (1/5 mm) + impulso di taratura 10 mm
   4) righe del tracciato, inseguimento della traccia colonna per colonna
   5) derivazioni secondo il PROFILO DELL'APPARECCHIO (ELI 280 6×2, 3×4+1…)
   6) misure (R, S, ST, ST60, T, QRS, QT, ritmo) con lo stesso motore dei PDF
   7) INDICE DI QUALITÀ: nitidezza, risoluzione, prospettiva, calibrazione,
      continuità della traccia → "rifai la foto" se insufficiente
   I valori sono PROPOSTE da confermare.
   ===================================================================== */
(function (root) {
  'use strict';

  /* ---------------- profili degli apparecchi ---------------- */
  const PROFILES = {
    auto: { nome: 'Automatico (in base al numero di righe)' },
    eli280: { nome: 'Welch Allyn / Hillrom ELI 280 – 6×2 (5 s + 5 s)', righe: 6, colonne: 2, mappa: [['I', 'V1'], ['II', 'V2'], ['III', 'V3'], ['aVR', 'V4'], ['aVL', 'V5'], ['aVF', 'V6']], ritmo: [1] },
    std6x2: { nome: 'Standard 6×2 (periferiche | precordiali)', righe: 6, colonne: 2, mappa: [['I', 'V1'], ['II', 'V2'], ['III', 'V3'], ['aVR', 'V4'], ['aVL', 'V5'], ['aVF', 'V6']], ritmo: [1] },
    std3x4r: { nome: 'Standard 3×4 + striscia del ritmo (GE, Philips, Mortara, Schiller…)', righe: 4, colonne: 4, mappa: [['I', 'aVR', 'V1', 'V4'], ['II', 'aVL', 'V2', 'V5'], ['III', 'aVF', 'V3', 'V6'], ['II*']], ritmo: [3] },
    std3x4r3: { nome: 'Standard 3×4 + 3 strisce del ritmo (V1, II, V5)', righe: 6, colonne: 4, mappa: [['I', 'aVR', 'V1', 'V4'], ['II', 'aVL', 'V2', 'V5'], ['III', 'aVF', 'V3', 'V6'], ['V1*'], ['II*'], ['V5*']], ritmo: [4] },
    std3x4: { nome: 'Standard 3×4 senza striscia del ritmo', righe: 3, colonne: 4, mappa: [['I', 'aVR', 'V1', 'V4'], ['II', 'aVL', 'V2', 'V5'], ['III', 'aVF', 'V3', 'V6']], ritmo: [1] },
    std12x1: { nome: '12×1 (una derivazione per riga)', righe: 12, colonne: 1, mappa: [['I'], ['II'], ['III'], ['aVR'], ['aVL'], ['aVF'], ['V1'], ['V2'], ['V3'], ['V4'], ['V5'], ['V6']], ritmo: [1] }
  };

  /* ---------------- utilità ---------------- */
  const median = a => { if (!a.length) return null; const s = Float64Array.from(a).sort(); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const pctl = (a, p) => { if (!a.length) return null; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))]; };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  function boxBlur1D(src, n, r) {
    const out = new Float32Array(n); let acc = 0, c = 0;
    for (let i = -r; i < n + r; i++) {
      if (i + r < n && i + r >= 0) { acc += src[i + r]; c++; }
      if (i - r - 1 >= 0 && i - r - 1 < n) { acc -= src[i - r - 1]; c--; }
      if (i >= 0 && i < n) out[i] = acc / Math.max(1, c);
    }
    return out;
  }
  function autocorr(p, maxLag) {
    const n = p.length; let m = 0; for (let i = 0; i < n; i++) m += p[i]; m /= n;
    const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = p[i] - m;
    let v = 0; for (let i = 0; i < n; i++) v += d[i] * d[i];
    const ac = new Float32Array(maxLag + 1);
    for (let L = 0; L <= maxLag; L++) { let s = 0; for (let i = 0; i + L < n; i++) s += d[i] * d[i + L]; ac[L] = v ? s / v : 0; }
    return ac;
  }
  function localMaxima(ac, lo, hi) {
    const out = [];
    for (let i = Math.max(1, lo); i < Math.min(ac.length - 1, hi); i++) if (ac[i] > ac[i - 1] && ac[i] >= ac[i + 1]) {
      const y0 = ac[i - 1], y1 = ac[i], y2 = ac[i + 1]; const d = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2 || 1e-9);
      out.push({ lag: i + clamp(d, -0.5, 0.5), v: y1 });
    }
    return out;
  }

  /* =====================================================================
     1. CANALI E CARTA
     ===================================================================== */
  // 1.3.1: canale della griglia secondo il colore: rosa/rossa (carta), blu/azzurra, verde o grigia
  // (screenshot di visualizzatori e app: PMcardio, cartelle cliniche, PDF esportati come immagine)
  let GRID = 'rosa';
  let SMALL = false; // 1.5.0: immagine piccola ingrandita (screenshot)
  function gridHue(img) {
    const { width: W, height: H, data } = img; const st = Math.max(1, Math.floor(Math.sqrt(W * H / 200000)));
    let rg = 0, br = 0, gr = 0, n = 0, nRed = 0, nW = 0;
    for (let y = 0; y < H; y += st) for (let x = 0; x < W; x += st) {
      const j = (y * W + x) * 4, r = data[j], g = data[j + 1], b = data[j + 2], l = 0.299 * r + 0.587 * g + 0.114 * b;
      // pixel «rossastri» contati anche tra i medio-scuri (linee spesse della griglia sotto luce fredda: L 90–140)
      if (l >= 90 && l <= 252) { nW++; if (r - g >= 5) nRed++; }
      if (l < 140 || l > 252) continue;
      rg += r - g; br += b - r; gr += g - (r + b) / 2; n++;
    }
    if (!n) return 'rosa';
    rg /= n; br /= n; gr /= n;
    if (rg >= 4 && rg >= br && rg >= gr) return 'rosa';
    // 1.5.0: FOTO grande con dominante fredda (bilanciamento del bianco, caso 9b: carta rosa letta «blu») → la
    // griglia blu vera degli screenshot/visualizzatori è satura (B−R ≫ 20); sotto questa soglia vale la carta rosa
    // 1.7.0 (caso 22 salvato in JPEG / inoltrato con WhatsApp): senza il profilo colore Display P3 l'azzurro della
    // griglia scende a B−R ≈ 15 e lo screenshot ingrandito (≥ 1500 px) finiva qui → «carta rosa» → «Carta millimetrata
    // non riconosciuta». Discriminante misurato su tutte le immagini della cartella: con la carta rosa sotto luce
    // fredda le linee della griglia restano più rosse che verdi (R − G ≥ 5 nel 14–15% dei pixel chiari: casi 9b,
    // 19), nella griglia azzurra degli screenshot mai (0%)
    if (br >= 4 && br >= gr && br < 20 && Math.max(W, H) >= 1500 && rg > -8 && nRed / Math.max(1, nW) >= 0.04) return 'rosa';
    if (br >= 4 && br >= gr) return 'blu';
    if (gr >= 4) return 'verde';
    return rg > 1.5 ? 'rosa' : 'grigio';
  }
  function channels(img) {
    const { width: W, height: H, data } = img;
    const n = W * H, lum = new Float32Array(n), rg = new Float32Array(n), sat = new Uint8Array(n), mn = new Float32Array(n), red = new Float32Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const r = data[j], g = data[j + 1], b = data[j + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[i] = l; mn[i] = Math.min(r, g, b); red[i] = r;
      // "rg" = intensità del colore della griglia (storicamente R−G per la carta rosa)
      rg[i] = GRID === 'rosa' ? r - g : GRID === 'blu' ? (b - r) * 1.6 : GRID === 'verde' ? (g - (r + b) / 2) * 1.6 : (l > 150 ? Math.max(0, 250 - l) * 0.8 : 0);
      sat[i] = Math.max(r, g, b) - Math.min(r, g, b);
    }
    return { W, H, lum, rg, sat, mn, red };
  }
  // ingrandimento bilineare delle immagini piccole (screenshot): la traccia sottile e la griglia a
  // 3–4 px/mm diventano inseguibili; le misure in mm/ms non dipendono dalla scala
  function upscale(img, k) {
    const { width: W, height: H, data } = img; const w2 = Math.round(W * k), h2 = Math.round(H * k);
    const out = new Uint8ClampedArray(w2 * h2 * 4);
    for (let y = 0; y < h2; y++) {
      const sy = Math.min(H - 1.001, Math.max(0, (y + 0.5) / k - 0.5)), y0 = sy | 0, fy = sy - y0;
      for (let x = 0; x < w2; x++) {
        const sx = Math.min(W - 1.001, Math.max(0, (x + 0.5) / k - 0.5)), x0 = sx | 0, fx = sx - x0;
        const i00 = (y0 * W + x0) * 4, i10 = i00 + 4, i01 = i00 + W * 4, i11 = i01 + 4, o = (y * w2 + x) * 4;
        for (let c = 0; c < 4; c++) out[o + c] = (data[i00 + c] * (1 - fx) + data[i10 + c] * fx) * (1 - fy) + (data[i01 + c] * (1 - fx) + data[i11 + c] * fx) * fy;
      }
    }
    return { width: w2, height: h2, data: out };
  }

  function paperMask(ch) {
    // blocchi 8×8: la carta ECG ha una "trama" rossa (deviazione standard di R−G alta)
    const { W, H, lum, rg } = ch, B = 8, bw = Math.floor(W / B), bh = Math.floor(H / B);
    const sd = new Float32Array(bw * bh), ml = new Float32Array(bw * bh), feat = new Float32Array(bw * bh);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      let s = 0, s2 = 0, sl = 0;
      for (let y = by * B; y < by * B + B; y++) for (let x = bx * B; x < bx * B + B; x++) { const v = rg[y * W + x]; s += v; s2 += v * v; sl += lum[y * W + x]; }
      const m = s / 64; const k = by * bw + bx;
      sd[k] = Math.sqrt(Math.max(0, s2 / 64 - m * m)); ml[k] = sl / 64;
      // carta ECG: rosata (R−G medio alto) e/o con trama di griglia (deviazione standard)
      feat[k] = Math.max(0, m) + 1.5 * sd[k];
    }
    // soglia di Otsu sulla caratteristica
    const NB = 120, hist = new Float64Array(NB); let tot = 0;
    for (let i = 0; i < feat.length; i++) { hist[Math.min(NB - 1, Math.floor(feat[i] * 2))]++; tot++; }
    let sumAll = 0; for (let i = 0; i < NB; i++) sumAll += i * hist[i];
    let wB = 0, sB = 0, best = 0, thr = 12;
    for (let t = 0; t < NB; t++) { wB += hist[t]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sumAll - sB) / wF; const v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; thr = t; } }
    thr = Math.max(4, (thr + 0.5) / 2);
    let mask = new Uint8Array(bw * bh);
    for (let i = 0; i < mask.length; i++) mask[i] = feat[i] > thr && ml[i] > 90 ? 1 : 0;
    // 1.3.1: screenshot (griglia non rosa): la carta è la zona chiara, con o senza linee di griglia visibili
    // (solo se la griglia è troppo chiara per delimitare il foglio)
    if (GRID !== 'rosa') { let c = 0; for (let i = 0; i < mask.length; i++) c += mask[i]; if (c < mask.length * 0.3) for (let i = 0; i < mask.length; i++) mask[i] = ml[i] > 150 ? 1 : 0; }
    // chiusura morfologica (riempie i buchi lasciati dalla traccia e dal testo)
    const dil = (m, r) => { const o = new Uint8Array(m.length); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { if (!m[y * bw + x]) continue; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < bh && xx >= 0 && xx < bw) o[yy * bw + xx] = 1; } } return o; };
    const ero = (m, r) => { const inv = new Uint8Array(m.length); for (let i = 0; i < m.length; i++) inv[i] = m[i] ? 0 : 1; const d = dil(inv, r); for (let i = 0; i < m.length; i++) d[i] = d[i] ? 0 : 1; return d; };
    mask = ero(dil(mask, 3), 3);
    // componente connessa più grande
    const lab = new Int32Array(bw * bh); let cur = 0, bestLab = 0, bestN = 0; const st = [];
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i] || lab[i]) continue;
      cur++; let cnt = 0; st.push(i); lab[i] = cur;
      while (st.length) { const k = st.pop(); cnt++; const x = k % bw, y = (k / bw) | 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) return; const kk = yy * bw + xx; if (mask[kk] && !lab[kk]) { lab[kk] = cur; st.push(kk); } }); }
      if (cnt > bestN) { bestN = cnt; bestLab = cur; }
    }
    const pm = new Uint8Array(bw * bh); let x0 = bw, x1 = 0, y0 = bh, y1 = 0;
    const lums = [];
    for (let i = 0; i < pm.length; i++) if (lab[i] === bestLab && bestLab) { pm[i] = 1; const x = i % bw, y = (i / bw) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; lums.push(ml[i]); }
    // 1.3.1: griglia chiara non rosa (screenshot): i blocchi chiari senza linee di griglia visibili dentro il
    // rettangolo del foglio fanno parte della carta (altrimenti la traccia resta "a buchi")
    if (GRID !== 'rosa' && bestLab) {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * bw + x; if (!pm[k] && ml[k] > 120) { pm[k] = 1; bestN++; } }
    }
    return { B, bw, bh, mask: pm, frac: bestN / (bw * bh), bbox: { x0: x0 * B, y0: y0 * B, x1: (x1 + 1) * B, y1: (y1 + 1) * B }, paperLum: median(lums) || 170 };
  }
  const inPaper = (pm, x, y) => { const bx = (x / pm.B) | 0, by = (y / pm.B) | 0; return bx >= 0 && by >= 0 && bx < pm.bw && by < pm.bh && pm.mask[by * pm.bw + bx] === 1; };

  /* =====================================================================
     2. ORIENTAMENTO E RADDRIZZAMENTO
     ===================================================================== */
  function blur2D(src, W, H, r) {
    const tmp = new Float32Array(W * H), out = new Float32Array(W * H), col = new Float32Array(H);
    for (let y = 0; y < H; y++) tmp.set(boxBlur1D(src.subarray(y * W, y * W + W), W, r), y * W);
    for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) col[y] = tmp[y * W + x]; const b = boxBlur1D(col, H, r); for (let y = 0; y < H; y++) out[y * W + x] = b[y]; }
    return out;
  }
  function darkThreshold(ch, pm) {
    // contrasto richiesto: metà della distanza tra il nero della traccia e il fondo carta
    const vals = [];
    const { W, H, lum, sat } = ch;
    const st = Math.max(1, Math.floor(Math.sqrt((W * H) / 400000)));
    for (let y = 0; y < H; y += st) for (let x = 0; x < W; x += st) if (inPaper(pm, x, y) && sat[y * W + x] < 60) vals.push(lum[y * W + x]);
    const p1 = pctl(vals, 0.004), p50 = pctl(vals, 0.5);
    return { thr: p1 + (p50 - p1) * 0.35, need: Math.max(28, (p50 - p1) * 0.56), p1, p50 };
  }
  // maschera della traccia:
  // 1) contrasto locale c = fondo − luminanza
  // 2) media 3×3 del contrasto (c3): le linee della griglia (≈ 1 px) si "diluiscono", la traccia
  //    stampata (2–3 px) no → soglia al 50% del livello della traccia (99,5° percentile di c3)
  // 3) isteresi limitata: pixel con c alto a ≤ 2 px da pixel forti (tratti sottili del QRS)
  // 4) rimozione dei puntini isolati (incroci della griglia)
  function traceMask(ch, pm, dk, r, pxmm, noGrid, opts_thin) {
    const { W, H } = ch;
    // griglia non rosa: canale minimo RGB (traccia nera e segni colorati come l'impulso blu risaltano,
    // la griglia chiara no)
    const lum = GRID !== 'rosa' ? ch.mn : ch.lum;
    const bl = blur2D(lum, W, H, r);
    const c = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) c[i] = bl[i] - lum[i];
    const c3 = blur2D(c, W, H, 1);
    const s3 = [], s1 = [];
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (inPaper(pm, x, y)) { s3.push(c3[y * W + x]); s1.push(c[y * W + x]); }
    const lv3 = Math.max(20, pctl(s3, 0.995) || 45), lv1 = Math.max(25, pctl(s1, 0.995) || 60);
    dk.levelT = lv3;
    const strong = lv3 * 0.5, weak = lv1 * 0.45;
    const m = new Uint8Array(W * H); const st = [];
    // 1.3.1: griglia non rosa (screenshot, visualizzatori): traccia sottile e antialiasata, griglia chiara →
    // soglia sul contrasto riferita alla distanza fondo–nero, escludendo scritte e segni colorati (blu)
    const digital = GRID !== 'rosa';
    const span = Math.max(40, (dk.p50 || 235) - (dk.p1 || 60));
    const dS = span * 0.4, dW = span * 0.26;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (!inPaper(pm, x, y)) continue;
      if (digital) { if (c[i] > dS) { m[i] = 2; st.push(i); } else if (c[i] > dW) m[i] = 1; continue; }
      if (c3[i] > strong && c[i] > weak * 0.8) { m[i] = 2; st.push(i); } else if (c[i] > weak) m[i] = 1;
    }
    const out = new Uint8Array(W * H);
    for (const i of st) out[i] = 1;
    for (const i of st) {
      const x = i % W, y = (i / W) | 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const k = yy * W + xx; if (m[k] === 1) out[k] = 1;
      }
    }
    if (digital) {
      // apici sottili e chiari delle onde (antialiasing): crescita limitata (≤ 0,8 mm) su pixel deboli
      const dT = span * 0.15; let front = []; for (let i = 0; i < W * H; i++) if (out[i]) front.push(i);
      const steps = Math.max(3, Math.round((pxmm || 7) * 0.8));
      for (let it = 0; it < steps && front.length; it++) {
        const nf = [];
        for (const i of front) { const x = i % W, y = (i / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue; const k = yy * W + xx; if (!out[k] && c[k] > dT && inPaper(pm, xx, yy)) { out[k] = 1; nf.push(k); } } }
        front = nf;
      }
    }
    if (!digital && ch.red && !noGrid && opts_thin !== false) {
      // 1.4.0: TRACCIA SOTTILE/CHIARA su carta rosa (tratti ripidi del QRS di 1 px, stampante scarica): nel
      // canale ROSSO la griglia rossa è quasi invisibile, la traccia grigia/nera no → crescita (≤ 1,5 mm)
      // dai pixel già accettati verso i pixel scuri nel rosso; nuovi semi dove il contrasto nel rosso è alto
      const R = ch.red, bR = blur2D(R, W, H, r), cR = new Float32Array(W * H);
      for (let i = 0; i < W * H; i++) cR[i] = bR[i] - R[i];
      const sR = [], sS = []; for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (inPaper(pm, x, y)) { sR.push(cR[y * W + x]); sS.push(ch.sat[y * W + x]); }
      // la traccia grigia è MENO satura della carta rosa; le linee della griglia sono PIÙ sature
      const satMax = (pctl(sS, 0.5) || 40) * 1.0;
      const SA = ch.sat;
      const lvR = Math.max(18, pctl(sR, 0.995) || 40);
      dk.levelR = lvR;
      const seedT = lvR * 0.55, growT = lvR * 0.28;
      let front = [];
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (out[i]) front.push(i); else if (cR[i] > seedT && SA[i] < satMax && inPaper(pm, x, y)) { out[i] = 1; front.push(i); } }
      const steps = Math.max(4, Math.round((pxmm || 7) * 1.5));
      for (let it = 0; it < steps && front.length; it++) {
        const nf = [];
        for (const i of front) { const x = i % W, y = (i / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue; const k = yy * W + xx; if (!out[k] && cR[k] > growT && SA[k] < satMax && inPaper(pm, xx, yy)) { out[k] = 1; nf.push(k); } } }
        front = nf;
      }
    }
    // puntini isolati
    const lab = new Int32Array(W * H); const stack = []; let id = 0; const minSpan = Math.max(4, (pxmm || 7) * 0.8);
    for (let i = 0; i < W * H; i++) {
      if (!out[i] || lab[i]) continue;
      id++; const comp = [i]; lab[i] = id; stack.push(i); let x0 = W, x1 = 0, y0 = H, y1 = 0;
      while (stack.length) {
        const k = stack.pop(); const x = k % W, y = (k / W) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (out[q] && !lab[q]) { lab[q] = id; stack.push(q); comp.push(q); } }
      }
      if (x1 - x0 < minSpan && y1 - y0 < minSpan) for (const k of comp) out[k] = 0;
    }
    return out;
  }

  // impulso di taratura cercato nella maschera: plateau orizzontale (3–9 mm) a 4–22 mm dalla base,
  // interno vuoto; l'altezza è misurata rispetto alla linea di base locale subito dopo l'impulso
  function pulseFromMask(dm, W, H, base, pxmm, xa, xb, dir, baseBefore) {
    const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && dm[y * W + x] === 1;
    const y0 = base - dir * pxmm * 24, y1 = base - dir * pxmm * 3;
    const ya = Math.max(0, Math.round(Math.min(y0, y1))), yb = Math.min(H - 1, Math.round(Math.max(y0, y1)));
    const top = new Float32Array(W).fill(NaN);
    for (let x = Math.max(0, xa | 0); x < Math.min(W, xb | 0); x++) {
      // primo pixel incontrato salendo dalla base (oltre 3 mm): il plateau, non la riga precedente
      if (dir > 0) { for (let y = yb; y >= ya; y--) if (at(x, y)) { top[x] = y; break; } }
      else { for (let y = ya; y <= yb; y++) if (at(x, y)) { top[x] = y; break; } }
    }
    const cands = [];
    for (let x = Math.max(0, xa | 0); x < Math.min(W, xb | 0); x++) {
      const t = top[x]; if (isNaN(t)) continue;
      let j = x, gaps = 0;
      while (j + 1 < W) {
        const n = top[j + 1];
        if (!isNaN(n) && Math.abs(n - t) <= Math.max(2, pxmm * 0.3)) { j++; gaps = 0; continue; }
        if (gaps < 2 && j + 2 < W && !isNaN(top[j + 2]) && Math.abs(top[j + 2] - t) <= Math.max(2, pxmm * 0.3)) { j += 2; gaps++; continue; }
        break;
      }
      const len = j - x + 1;
      if (len >= pxmm * 2.5 && len <= pxmm * 9) cands.push({ x, j, y: median(Array.from(top.slice(x, j + 1)).filter(v => !isNaN(v))) });
      x = j;
    }
    let best = null;
    for (const c of cands) {
      // linea di base locale: traccia nei 10 mm successivi
      const ys = [];
      // 1.3.1: impulso diritto alla FINE della riga (screenshot/visualizzatori): linea di base prima dell'impulso
      const after = baseBefore === 'after' ? true : baseBefore ? false : dir > 0;
      const bx0 = after ? Math.round(c.j + pxmm * 0.8) : Math.max(0, Math.round(c.x - pxmm * 12)), bx1 = after ? Math.min(W, c.j + pxmm * 12) : Math.round(c.x - pxmm * 0.8);
      for (let x = bx0; x < bx1; x++) {
        let bestY = null;
        for (let k = 0; k < pxmm * 6; k++) { const yy = Math.round(base + (k % 2 ? 1 : -1) * Math.ceil(k / 2)); if (at(x, yy)) { bestY = yy; break; } }
        if (bestY !== null) ys.push(bestY);
      }
      if (ys.length < pxmm * 3) continue;
      const bl = median(ys);
      const h = (bl - c.y) * dir;
      if (h < pxmm * 4 || h > pxmm * 22) continue;
      // interno vuoto
      let inside = 0, tot = 0;
      const iy0 = Math.min(c.y, bl) + pxmm * 1.2, iy1 = Math.max(c.y, bl) - pxmm * 1.2;
      for (let x = c.x + 3; x <= c.j - 3; x++) for (let y = Math.round(iy0); y <= iy1; y++) { tot++; if (at(x, y)) inside++; }
      if (tot && inside / tot > 0.04) continue;
      // "piedi" dell'impulso: tratti di traccia alla linea di base subito prima e subito dopo il plateau
      // (i lati verticali dell'impulso sono spesso troppo sottili per essere visti nella foto)
      const foot = (xc) => { for (let x = Math.round(xc - pxmm * 1.5); x <= Math.round(xc + pxmm * 1.5); x++) for (let y = Math.round(bl - pxmm * 0.8); y <= Math.round(bl + pxmm * 0.8); y++) if (at(x, y)) return 1; return 0; };
      const sc = foot(c.x) + foot(c.j);
      if (sc < 1) continue;
      // 1.3.1 (immagini digitali): almeno un lato verticale deve collegare il plateau alla PROPRIA linea di
      // base; l'impulso della riga vicina visto "da lontano" ha i lati rivolti verso l'altra riga
      // 1.5.0: solo per le immagini digitali piccole (screenshot ingranditi): in una FOTO con dominante blu (caso 9b,
      // griglia letta come «blu») i lati verticali dell'impulso sono troppo sottili per essere visti
      if ((GRID !== 'rosa' && SMALL) || baseBefore === 'after') {
        const leg = xc => { let best = 0; const ya2 = Math.round(Math.min(c.y, bl) + pxmm * 1), yb2 = Math.round(Math.max(c.y, bl) - pxmm * 1); if (yb2 <= ya2) return 1; for (let x = Math.round(xc - pxmm * 0.6); x <= Math.round(xc + pxmm * 0.6); x++) { let n = 0; for (let y = ya2; y <= yb2; y++) if (at(x, y)) n++; best = Math.max(best, n / (yb2 - ya2 + 1)); } return best; };
        if (Math.max(leg(c.x), leg(c.j)) < 0.6) continue;
      }
      const hmm = Math.abs(h) / pxmm;
      // 1.5.0: impulso a INIZIO riga (diritto, base dopo): prima dell'impulso non c'è traccia (al più il "piede"
      // di ~1–2 mm); un plateau con traccia continua prima e dopo è un'onda o una linea di griglia (caso 9b)
      let pen = 0;
      if (dir > 0 && after && baseBefore !== 'after') {
        let hit = 0, tt = 0;
        for (let x = Math.max(0, Math.round(c.x - pxmm * 12)); x < Math.round(c.x - pxmm * 3); x++) { tt++; for (let y = Math.round(bl - pxmm * 1.5); y <= Math.round(bl + pxmm * 1.5); y++) if (at(x, y)) { hit++; break; } }
        if (tt > pxmm * 3 && hit / tt > 0.5) pen = 1.5;
      }
      const score = -pen + sc * 0.6 + (hmm >= 7.5 && hmm <= 12.5 ? 1.2 : hmm >= 4 && hmm <= 6 ? 0.6 : hmm >= 17 && hmm <= 22 ? 0.6 : 0);
      if (!best || score > best.score) best = { h: Math.abs(h), len: c.j - c.x + 1, xStart: c.x, xEnd: c.j + pxmm * 0.6, base: bl, ok: true, score };
    }
    return best;
  }

  function gridPoints(ch, pm, maxPts) {
    // punti delle linee di griglia: R−G sopra la media locale
    const { W, H, rg } = ch;
    const r = 4; const pts = [];
    // sfocatura orizzontale + verticale (box) di rg
    const tmp = new Float32Array(W * H), bl = new Float32Array(W * H);
    for (let y = 0; y < H; y++) { const row = rg.subarray(y * W, y * W + W); tmp.set(boxBlur1D(row, W, r), y * W); }
    const col = new Float32Array(H);
    for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) col[y] = tmp[y * W + x]; const b = boxBlur1D(col, H, r); for (let y = 0; y < H; y++) bl[y * W + x] = b[y]; }
    const cand = [];
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      const i = y * W + x; const d = rg[i] - bl[i];
      if (d > 6 && inPaper(pm, x, y)) cand.push(i);
    }
    const step = Math.max(1, Math.ceil(cand.length / maxPts));
    for (let k = 0; k < cand.length; k += step) { const i = cand[k]; pts.push([i % W, (i / W) | 0]); }
    return pts;
  }

  function bestAngle(pts, proj, lo, hi, step, len, off) {
    let best = 0, bv = -1;
    const hist = new Float32Array(len);
    for (let a = lo; a <= hi + 1e-9; a += step) {
      const t = a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
      hist.fill(0);
      for (let k = 0; k < pts.length; k++) { const v = proj(pts[k], c, s) + off; const b = v | 0; if (b >= 0 && b < len) hist[b]++; }
      let e = 0; for (let i = 0; i < len; i++) e += hist[i] * hist[i];
      if (e > bv) { bv = e; best = a; }
    }
    return best;
  }

  function orientation(ch, pm, tm) {
    // traccia orizzontale → la proiezione per righe ha picchi netti (le righe del tracciato)
    const { W, H } = ch; const bb = pm.bbox;
    const rp = new Float32Array(H), cp = new Float32Array(W);
    for (let y = bb.y0; y < bb.y1; y++) for (let x = bb.x0; x < bb.x1; x++) if (tm[y * W + x]) { rp[y]++; cp[x]++; }
    const cv = (p, a, b) => { const q = boxBlur1D(p.slice(a, b), b - a, 3); let m = 0; for (const v of q) m += v; m /= q.length; let s = 0; for (const v of q) s += (v - m) * (v - m); return Math.sqrt(s / q.length) / (m || 1); };
    const cvRow = cv(rp, bb.y0, bb.y1), cvCol = cv(cp, bb.x0, bb.x1);
    return { vertical: cvCol > cvRow, cvRow, cvCol };
  }

  // trasformazione affine: coordinate rettificate (u,v) → coordinate originali (x,y)
  function makeAffine(W, H, quarter, th, ph, sy, u0, v0, flip, outW, outH) {
    // passo A: rotazione di quarter*90° (orario) – coordinate ruotate (a,b)
    // passo B: (p,q) = [[cosφ, sinφ],[−sinθ, cosθ]]·(a,b); passo C: u = p − u0, v = (q − v0)·sy; flip 180°
    const ct = Math.cos(th), st = Math.sin(th), cf = Math.cos(ph), sf = Math.sin(ph);
    const det = cf * ct + sf * st; // det di [[cf, sf],[-st, ct]]
    return function (u, v) {
      if (flip) { u = outW - 1 - u; v = outH - 1 - v; }
      const p = u + u0, q = v / sy + v0;
      const a = (ct * p - sf * q) / det, b = (st * p + cf * q) / det;
      if (quarter === 1) return [b, H - 1 - a];
      return [a, b];
    };
  }
  function toRot(W, H, quarter, x, y) { return quarter === 1 ? [H - 1 - y, x] : [x, y]; }

  function render(img, map, outW, outH) {
    const { width: W, height: H, data } = img;
    const out = new Uint8ClampedArray(outW * outH * 4);
    for (let v = 0; v < outH; v++) for (let u = 0; u < outW; u++) {
      const [x, y] = map(u, v); const o = (v * outW + u) * 4;
      if (x < 0 || y < 0 || x >= W - 1 || y >= H - 1) { out[o] = out[o + 1] = out[o + 2] = 255; out[o + 3] = 255; continue; }
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
      const i00 = (y0 * W + x0) * 4, i10 = i00 + 4, i01 = i00 + W * 4, i11 = i01 + 4;
      for (let c = 0; c < 3; c++) out[o + c] = (data[i00 + c] * (1 - fx) + data[i10 + c] * fx) * (1 - fy) + (data[i01 + c] * (1 - fx) + data[i11 + c] * fx) * fy;
      out[o + 3] = 255;
    }
    return { width: outW, height: outH, data: out };
  }

  /* =====================================================================
     3. CALIBRAZIONE (griglia)
     ===================================================================== */
  function gridPeriod(ch, axis, x0, x1, y0, y1) {
    // proiezione di R−G (passa-alto) lungo un asse → autocorrelazione → passo 1 mm e 5 mm
    const { W, rg } = ch;
    const n = axis === 'x' ? x1 - x0 : y1 - y0; const p = new Float32Array(n);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = rg[y * W + x]; if (axis === 'x') p[x - x0] += v; else p[y - y0] += v; }
    const bl = boxBlur1D(p, n, 12); for (let i = 0; i < n; i++) p[i] -= bl[i];
    const ac = autocorr(p, Math.min(n - 2, 260));
    const mx = localMaxima(ac, 3, 260).filter(m => m.v > 0.04);
    return { ac, mx };
  }
  function resolveGrid(gx, hintPxMm) {
    // sceglie l'interpretazione (1 mm, 5 mm) più coerente
    const cands = [];
    gx.mx.forEach(m => {
      [1, 5].forEach(k => {
        const mm = m.lag / k; if (mm < 2.2 || mm > 40) return;
        // conferma: picchi a multipli di 5 mm
        const at = L => { const i = Math.round(L); return i < gx.ac.length ? gx.ac[i] : 0; };
        const s5 = at(5 * mm) + at(10 * mm) * 0.7 + at(15 * mm) * 0.4;
        const s1 = (at(mm) + at(2 * mm)) * 0.3;
        let score = s5 + s1;
        if (hintPxMm) score -= Math.abs(Math.log(mm / hintPxMm)) * 3;
        cands.push({ mm, score, from: m.lag, k });
      });
    });
    cands.sort((a, b) => b.score - a.score);
    return cands[0] || null;
  }
  // 1.3.1: affinamento "a pettine" (screenshot/JPEG con griglia poco contrastata): il passo che massimizza
  // l'autocorrelazione su tutti i multipli di 1 mm entro l'intervallo calcolato
  function combPeriod(gx, mm) {
    const ac = gx.ac, n = ac.length - 1;
    const at = L => { const i = Math.floor(L), f = L - i; return i + 1 <= n ? ac[i] * (1 - f) + ac[i + 1] * f : 0; };
    let best = mm, bs = -Infinity;
    for (let f = 0.9; f <= 1.1; f += 0.001) {
      const m = mm * f, K = Math.floor(n / m); if (K < 3) continue;
      let sc = 0; for (let k = 1; k <= K; k++) sc += at(k * m) * (k % 5 === 0 ? 2 : 1);
      sc /= K;
      if (sc > bs) { bs = sc; best = m; }
    }
    return best;
  }
  // 1.7.0 – passo di 1 mm per gli SCREENSHOT a griglia azzurra/verde (pixel quadrati, nessuna prospettiva): periodogramma
  // delle proiezioni orizzontale e verticale della LUMINANZA (le linee azzurre sono più scure del fondo; la luminanza
  // resta integra nel JPEG, mentre il canale B − R perde le linee sottili per il sottocampionamento del colore).
  // Punteggio = somma delle potenze alle prime 5 armoniche del passo di 5 mm (periodi 5m, 5m/2 … m: le linee spesse
  // ogni 5 mm e quelle sottili ogni 1 mm cadono tutte su queste armoniche solo per il passo vero), normalizzato per
  // asse e sommato sui due assi. Prova sul caso 22: 8,52 px/mm nel PNG e nei JPEG a qualità 60, 80 e 95
  function squarePeriod(ch, hint) {
    const { W, H, lum } = ch;
    const px = new Float64Array(W), py = new Float64Array(H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const l = lum[y * W + x]; if (l <= 150) continue; const v = Math.max(0, 250 - l); px[x] += v; py[y] += v; }
    const prep = p => { const n = p.length, bl = boxBlur1D(Float32Array.from(p), n, 12), o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = (p[i] - bl[i]) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / Math.max(1, n - 1))); return o; };
    const pow = (p, m) => { let re = 0, im = 0; const w = 2 * Math.PI / m; for (let i = 0; i < p.length; i++) { re += p[i] * Math.cos(w * i); im -= p[i] * Math.sin(w * i); } return re * re + im * im; };
    const harm = (p, m) => { let t = 0; for (let k = 1; k <= 5; k++) t += pow(p, 5 * m / k); return t; };
    const ms = []; for (let m = Math.max(2.2, hint / 2.5); m <= hint * 2.5; m += 0.02) ms.push(m);
    if (ms.length < 10) return null;
    const tot = new Float64Array(ms.length);
    [prep(px), prep(py)].forEach(p => {
      const s = ms.map(m => harm(p, m));
      const mx = Math.max.apply(null, s); if (!(mx > 0)) return;
      s.forEach((v, i) => { tot[i] += v / mx; });
    });
    let bi = 0; for (let i = 1; i < ms.length; i++) if (tot[i] > tot[bi]) bi = i;
    const med = median(Array.from(tot)) || 1e-9;
    let best = ms[bi], bs = tot[bi];
    // affinamento ±0,03 px
    const fine = m => { let t = 0; [prep(px), prep(py)].forEach(p => { t += harm(p, m); }); return t; };
    let fb = fine(best); for (let m = best - 0.03; m <= best + 0.03; m += 0.002) { const v = fine(m); if (v > fb) { fb = v; best = m; } }
    return { mm: best, ratio: bs / med };
  }
  function refinePeriod(gx, mm) {
    if (GRID !== 'rosa') return combPeriod(gx, mm);
    // affina usando il picco a 5 mm (o 10 mm) dell'autocorrelazione
    const near = (L) => { let best = null; gx.mx.forEach(m => { if (Math.abs(m.lag - L) < L * 0.08 && (!best || m.v > best.v)) best = m; }); return best; };
    const p10 = near(10 * mm), p5 = near(5 * mm);
    if (p10) return p10.lag / 10;
    if (p5) return p5.lag / 5;
    return mm;
  }

  /* =====================================================================
     4. RIGHE E INSEGUIMENTO DELLA TRACCIA
     ===================================================================== */
  function findRows(dm, W, H, pxmm) {
    const rp = new Float32Array(H);
    for (let y = 0; y < H; y++) { let c = 0; for (let x = 0; x < W; x++) c += dm[y * W + x]; rp[y] = c; }
    const sm = boxBlur1D(rp, H, Math.max(1, Math.round(pxmm * 0.6)));
    // soglia riferita al 3° massimo locale (non al massimo assoluto): i bordi del foglio su fondo scuro
    // producono 1–2 "righe" molto dense che altrimenti farebbero scartare le righe vere (foto a ~6 px/mm)
    const loc = [];
    for (let y = 1; y < H - 1; y++) if (sm[y] >= sm[y - 1] && sm[y] > sm[y + 1]) loc.push(sm[y]);
    loc.sort((a, b) => b - a);
    const mx = loc.length ? loc[Math.min(loc.length - 1, 2)] : 0;
    const pk = [];
    for (let y = 1; y < H - 1; y++) if (sm[y] >= sm[y - 1] && sm[y] > sm[y + 1] && sm[y] > mx * 0.22) pk.push({ y, v: sm[y] });
    // separazione minima 9 mm
    pk.sort((a, b) => b.v - a.v);
    const sel = [];
    pk.forEach(p => { if (sel.every(s => Math.abs(s.y - p.y) > 9 * pxmm)) sel.push(p); });
    sel.sort((a, b) => a.y - b.y);
    // la riga deve essere "lunga" (traccia continua > 35% della larghezza)
    return sel.filter(s => {
      let cols = 0;
      for (let x = 0; x < W; x++) { let hit = 0; for (let y = Math.max(0, s.y - Math.round(pxmm * 2)); y < Math.min(H, s.y + Math.round(pxmm * 2)); y++) if (dm[y * W + x]) { hit = 1; break; } cols += hit; }
      s.cov = cols / W; return s.cov > 0.35;
    }).map(s => s.y);
  }
  /* =====================================================================
     4b. 1.4.0 – FOGLIO INCURVATO: inseguimento delle righe per bande verticali
     Il foglio sollevato (es. foglio bianco sovrapposto in alto) inclina le tracce
     rispetto alla griglia in modo NON uniforme (righe alte più inclinate): una
     correzione globale (taglio) non basta. Si cerca la linea di base di ogni riga in
     bande verticali di ~25 mm (passo 12,5 mm), si collegano i segmenti banda per
     banda e si "raddrizza" l'immagine con uno spostamento verticale che varia con x
     e (linearmente) tra le righe.
     ===================================================================== */
  // 1.4.0: SCALA DEI TEMPI NON UNIFORME (foglio incurvato o foto non frontale): il passo della griglia
  // misurato in strisce verticali di ~40 mm varia da sinistra a destra (foto 5: RR 735 ms a sinistra vs
  // 660 ms a destra) → l'immagine viene ricampionata in orizzontale a passo costante
  // ricampionamento orizzontale a passo costante (pxmm px per mm)
  function hResample(rect, W, H, f, pxmm) {
    // f(x/W) = passo locale della griglia (px/mm): mm(x) cumulativo e mappa inversa u (px a passo costante) → x sorgente
    const mm = new Float64Array(W + 1); for (let x = 0; x < W; x++) mm[x + 1] = mm[x] + 1 / f((x + 0.5) / W);
    const tot = mm[W] * pxmm, outW = Math.round(tot);
    const srcX = new Float32Array(outW); let k = 0;
    for (let u = 0; u < outW; u++) { const m = u / pxmm; while (k < W - 1 && mm[k + 1] < m) k++; srcX[u] = k + (m - mm[k]) / Math.max(1e-6, mm[k + 1] - mm[k]); }
    const src = rect.data, out = new Uint8ClampedArray(outW * H * 4);
    for (let y = 0; y < H; y++) for (let u = 0; u < outW; u++) {
      const x = srcX[u], x0 = Math.min(W - 2, x | 0), fx = x - x0, i0 = (y * W + x0) * 4, o = (y * outW + u) * 4;
      out[o] = src[i0] * (1 - fx) + src[i0 + 4] * fx; out[o + 1] = src[i0 + 1] * (1 - fx) + src[i0 + 5] * fx; out[o + 2] = src[i0 + 2] * (1 - fx) + src[i0 + 6] * fx; out[o + 3] = 255;
    }
    return { width: outW, height: H, data: out };
  }
  function hUnwarp(rect, ch, W, H, pxmm) {
    const sw = Math.round(pxmm * 40), st = Math.round(pxmm * 20), xs = [], ps = [];
    for (let xa = 0; xa + sw <= W; xa += st) {
      const g = gridPeriod(ch, 'x', xa, xa + sw, 0, H);
      const near = L => { let b = null; g.mx.forEach(m => { if (Math.abs(m.lag - L) < L * 0.1 && (!b || m.v > b.v)) b = m; }); return b; };
      const p5 = near(5 * pxmm), p10 = near(10 * pxmm);
      // il picco a 10 mm è più preciso; deve concordare con quello a 5 mm
      let v = p10 && p5 && Math.abs(p10.lag / 10 - p5.lag / 5) < pxmm * 0.04 ? p10.lag / 10 : p5 ? p5.lag / 5 : null;
      if (v) { xs.push((xa + sw / 2) / W); ps.push(v); }
    }
    if (ps.length < 5) return null;
    let use = xs.map((x, i) => i), f = null;
    for (let it = 0; it < 3; it++) {
      f = polyfit2(use.map(i => xs[i]), use.map(i => ps[i])); if (!f) return null;
      const keep = use.filter(i => Math.abs(f(xs[i]) - ps[i]) < pxmm * 0.03);
      if (keep.length === use.length || keep.length < 5) break; use = keep;
    }
    const pv = []; for (let x = 0; x < W; x += Math.max(1, Math.round(W / 50))) pv.push(f(x / W));
    const mn = Math.min.apply(null, pv), mx = Math.max.apply(null, pv);
    if (!(mn > pxmm * 0.8 && mx < pxmm * 1.2)) return null;
    const vari = mx / mn - 1;
    if (vari < 0.03) return { applied: false, vari };
    const o2 = hResample(rect, W, H, f, pxmm);
    return { applied: true, vari, rect: o2, W: o2.width };
  }
  function bandPeaks(dm, W, H, pxmm, xa, xb) {
    const rp = new Float32Array(H);
    for (let y = 0; y < H; y++) { let c = 0; const o = y * W; for (let x = xa; x < xb; x++) c += dm[o + x]; rp[y] = c; }
    const sm = boxBlur1D(rp, H, Math.max(1, Math.round(pxmm * 0.5)));
    const loc = []; for (let y = 1; y < H - 1; y++) if (sm[y] >= sm[y - 1] && sm[y] > sm[y + 1]) loc.push(sm[y]);
    loc.sort((a, b) => b - a);
    const mx = loc.length ? loc[Math.min(loc.length - 1, 2)] : 0;
    const pk = []; for (let y = 1; y < H - 1; y++) if (sm[y] >= sm[y - 1] && sm[y] > sm[y + 1] && sm[y] > mx * 0.25 && sm[y] > (xb - xa) * 0.06) pk.push({ y, v: sm[y] });
    pk.sort((a, b) => b.v - a.v);
    const sel = []; pk.forEach(p => { if (sel.every(s => Math.abs(s.y - p.y) > 9 * pxmm)) sel.push(p); });
    // centro sub-pixel (baricentro locale)
    return sel.map(p => { let s = 0, w = 0; for (let y = Math.max(0, p.y - Math.round(pxmm)); y <= Math.min(H - 1, p.y + Math.round(pxmm)); y++) { s += y * sm[y]; w += sm[y]; } return { y: w ? s / w : p.y, v: p.v }; }).sort((a, b) => a.y - b.y);
  }
  function polyfit2(xs, ys) {
    // y = a + b x + c x² (minimi quadrati, equazioni normali 3×3)
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0;
    xs.forEach((x, i) => { const y = ys[i], x2 = x * x; s0++; s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2; t0 += y; t1 += x * y; t2 += x2 * y; });
    const M = [[s0, s1, s2, t0], [s1, s2, s3, t1], [s2, s3, s4, t2]];
    for (let c = 0; c < 3; c++) { let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-9) return null; for (let r = 0; r < 3; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k]; } }
    const a = M[0][3] / M[0][0], b = M[1][3] / M[1][1], c = M[2][3] / M[2][2];
    return x => a + b * x + c * x * x;
  }
  function rowTracks(dm, W, H, pxmm, ys) {
    const bw = Math.round(pxmm * 25), stp = Math.round(pxmm * 12.5);
    const bands = [];
    for (let xa = 0; xa + bw <= W; xa += stp) bands.push({ xc: xa + bw / 2, pk: bandPeaks(dm, W, H, pxmm, xa, xa + bw) });
    if (bands.length < 4 || !ys.length) return null;
    // collegamento: per ogni riga, partenza dalla banda in cui il picco è più vicino alla riga globale,
    // poi propagazione a destra e a sinistra con predizione lineare (pendenza della banda precedente)
    // semi: righe globali + picchi di alcune bande di riferimento (una riga molto inclinata può mancare
    // nella proiezione globale); i duplicati si eliminano dopo l'inseguimento
    const seeds = ys.slice();
    [0.15, 0.5, 0.85].forEach(f => { const b = bands[Math.min(bands.length - 1, Math.round(f * (bands.length - 1)))]; b.pk.forEach(p => { if (seeds.every(y => Math.abs(y - p.y) > pxmm * 5)) seeds.push(p.y); }); });
    seeds.sort((a, b) => a - b);
    let tracks = seeds.map(y0 => {
      let best = -1, bd = Infinity;
      bands.forEach((b, i) => b.pk.forEach(p => { const d = Math.abs(p.y - y0); if (d < bd) { bd = d; best = i; } }));
      const t = new Array(bands.length).fill(null);
      if (best < 0 || bd > pxmm * 4) return t;
      t[best] = bands[best].pk.reduce((a, p) => Math.abs(p.y - y0) < Math.abs(a.y - y0) ? p : a).y;
      for (const dir of [1, -1]) {
        let last = best, slope = 0, miss = 0;
        for (let i = best + dir; i >= 0 && i < bands.length; i += dir) {
          const pred = t[last] + slope * (i - last);
          let m = null, md = pxmm * (1.2 + 0.8 * miss);
          bands[i].pk.forEach(p => { const d = Math.abs(p.y - pred); if (d < md) { md = d; m = p; } });
          if (m) { const s = (m.y - t[last]) / (i - last); slope = clamp(Math.abs(i - last) === 1 ? 0.5 * slope + 0.5 * s : s, -stp * 0.1, stp * 0.1); t[i] = m.y; last = i; miss = 0; }
          else if (++miss > 3) break;
        }
      }
      return t;
    });
    // tracce duplicate (stessa riga raggiunta da due semi): si tiene quella con più bande
    const cnt = t => t.filter(v => v != null).length;
    tracks = tracks.filter((t, k) => !tracks.some((u, j) => j !== k && (cnt(u) > cnt(t) || (cnt(u) === cnt(t) && j < k)) && t.every((v, i) => v == null || u[i] == null || Math.abs(v - u[i]) < pxmm * 3) && t.some((v, i) => v != null && u[i] != null)));
    tracks.sort((a, b) => median(a.filter(v => v != null)) - median(b.filter(v => v != null)));
    // le tracce non possono incrociarsi né avvicinarsi a meno di 9 mm
    for (let i = 0; i < bands.length; i++) for (let k = 1; k < tracks.length; k++) {
      const a = tracks[k - 1][i], b = tracks[k][i];
      if (a != null && b != null && b - a < pxmm * 9) { tracks[k][i] = null; tracks[k - 1][i] = null; }
    }
    // interpolazione / estrapolazione costante + lisciatura (mediana di 3)
    const xs = bands.map(b => b.xc);
    const out = tracks.map(t => {
      const idx = t.map((v, i) => v != null ? i : -1).filter(i => i >= 0);
      if (idx.length < Math.max(3, bands.length * 0.6)) return null;
      const f = t.slice();
      for (let i = 0; i < f.length; i++) if (f[i] == null) {
        let a = -1, b = -1; for (let j = i - 1; j >= 0; j--) if (t[j] != null) { a = j; break; } for (let j = i + 1; j < f.length; j++) if (t[j] != null) { b = j; break; }
        f[i] = a < 0 ? t[b] : b < 0 ? t[a] : t[a] + (t[b] - t[a]) * (i - a) / (b - a);
      }
      // curva liscia: parabola ai minimi quadrati con esclusione iterativa dei punti anomali (> 1 mm)
      let use = idx.slice(), cf = null;
      for (let it = 0; it < 3; it++) {
        cf = polyfit2(use.map(i => i / (f.length - 1)), use.map(i => t[i]));
        if (!cf) return null;
        const keep = use.filter(i => Math.abs(cf(i / (f.length - 1)) - t[i]) <= pxmm);
        if (keep.length === use.length || keep.length < Math.max(3, bands.length * 0.5)) break;
        use = keep;
      }
      if (use.length < Math.max(3, bands.length * 0.5)) return null;
      return f.map((v, i) => cf(i / (f.length - 1)));
    });
    return { xs, tracks: out };
  }
  // spostamento verticale per colonna x e quota Y (raddrizzata)
  function decurve(rect, dm, W, H, pxmm, ys) {
    const rt = rowTracks(dm, W, H, pxmm, ys);
    if (!rt) return null;
    const T = rt.tracks.map((t, k) => t ? { t, Y: median(t), k } : null).filter(o => o && o.t.every(v => Math.abs(v - o.Y) < pxmm * 12));
    // righe che si incrociano o si avvicinano a < 9 mm dopo la lisciatura: scartate
    for (let k = T.length - 1; k > 0; k--) if (T[k].t.some((v, i) => v - T[k - 1].t[i] < pxmm * 9)) { T.splice(T[k].t.reduce((a, b) => a + Math.abs(b - T[k].Y), 0) > T[k - 1].t.reduce((a, b) => a + Math.abs(b - T[k - 1].Y), 0) ? k : k - 1, 1); }
    if (T.length < 2) return null;
    let dev = 0, tilt = 0;
    T.forEach(o => { o.t.forEach(v => { dev = Math.max(dev, Math.abs(v - o.Y)); }); });
    const xs = rt.xs;
    T.forEach(o => { const n = o.t.length; tilt = Math.max(tilt, Math.abs(Math.atan2(o.t[n - 1] - o.t[0], xs[n - 1] - xs[0]) * 180 / Math.PI)); });
    if (dev < pxmm * 0.8) return { applied: false, dev: dev / pxmm, tilt, n: T.length };
    // spostamento d(x) per ogni riga, interpolato in x
    const D = T.map(o => { const d = new Float32Array(W); for (let x = 0; x < W; x++) { let i = 0; while (i < xs.length - 2 && xs[i + 1] < x) i++; const f = clamp((x - xs[i]) / (xs[i + 1] - xs[i]), 0, 1); d[x] = (o.t[i] + (o.t[i + 1] - o.t[i]) * f) - o.Y; } return d; });
    const Ys = T.map(o => o.Y);
    const src = rect.data, out = new Uint8ClampedArray(src.length);
    for (let y = 0; y < H; y++) {
      let k = 0; while (k < Ys.length - 1 && Ys[k + 1] < y) k++;
      const k1 = Math.min(Ys.length - 1, k + 1);
      const f = y <= Ys[0] ? 0 : y >= Ys[Ys.length - 1] ? 1 : clamp((y - Ys[k]) / Math.max(1, Ys[k1] - Ys[k]), 0, 1);
      const da = y <= Ys[0] ? D[0] : y >= Ys[Ys.length - 1] ? D[Ys.length - 1] : D[k], db = y <= Ys[0] ? D[0] : y >= Ys[Ys.length - 1] ? D[Ys.length - 1] : D[k1];
      for (let x = 0; x < W; x++) {
        const sy = y + da[x] * (1 - f) + db[x] * f; const o = (y * W + x) * 4;
        if (sy < 0 || sy >= H - 1) { out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 255; continue; }
        const y0 = sy | 0, fy = sy - y0, i0 = (y0 * W + x) * 4, i1 = i0 + W * 4;
        out[o] = src[i0] * (1 - fy) + src[i1] * fy; out[o + 1] = src[i0 + 1] * (1 - fy) + src[i1 + 1] * fy; out[o + 2] = src[i0 + 2] * (1 - fy) + src[i1 + 2] * fy; out[o + 3] = 255;
      }
    }
    return { applied: true, rect: { width: W, height: H, data: out }, dev: dev / pxmm, tilt, n: T.length, tracks: T.map(o => ({ Y: o.Y, t: o.t })) };
  }

  function columnRuns(dm, W, x, ya, yb, bridge, skipX) {
    const runs = []; let st = -1;
    for (let y = ya; y <= yb; y++) {
      const d = dm[y * W + x];
      if (d && st < 0) st = y;
      if ((!d || y === yb) && st >= 0) { const en = d ? y : y - 1; if (runs.length && st - runs[runs.length - 1][1] <= 2) runs[runs.length - 1][1] = en; else runs.push([st, en]); st = -1; }
    }
    if (bridge && runs.length > 1) {
      // 1.4.0: tratto ripido sottile spezzato (traccia chiara): i "buchi" coperti dalle colonne vicine
      // (x ± 1) o lunghi ≤ 0,6 mm tra due tratti lunghi sono colmati
      const out = [runs[0]];
      for (let i = 1; i < runs.length; i++) {
        const a = out[out.length - 1], b = runs[i]; let cov = true;
        // 1.6.2: le colonne delle linee della griglia (skipX) non contano come copertura (falso «ponte» verso la riga vicina)
        const ok = k => !(skipX && skipX[k]);
        for (let y = a[1] + 1; y < b[0] && cov; y++) { const l = x > 0 && ok(x - 1) && dm[y * W + x - 1], r = x < W - 1 && ok(x + 1) && dm[y * W + x + 1], l2 = x > 1 && ok(x - 2) && dm[y * W + x - 2], r2 = x < W - 2 && ok(x + 2) && dm[y * W + x + 2]; if (!(l || r || l2 || r2)) cov = false; }
        if (cov && b[0] - a[1] <= bridge) a[1] = b[1]; else out.push(b);
      }
      return out;
    }
    return runs;
  }
  // componenti connesse (8-connessione) della maschera della traccia
  function components(dm, W, H) {
    const lab = new Int32Array(W * H); const info = [null]; const st = [];
    for (let i = 0; i < W * H; i++) {
      if (!dm[i] || lab[i]) continue;
      const id = info.length; let n = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
      lab[i] = id; st.push(i);
      while (st.length) {
        const k = st.pop(); n++; const x = k % W, y = (k / W) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const q = yy * W + xx; if (dm[q] && !lab[q]) { lab[q] = id; st.push(q); }
        }
      }
      info.push({ n, x0, x1, y0, y1 });
    }
    return { lab, info };
  }
  // componenti appartenenti alla traccia di una riga
  function rowComponents(cc, W, base, pxmm, xStart) {
    const ok = new Set();
    const band = pxmm * 2.2;
    // 1) componenti che toccano la linea di base (escluse scritte e impulso a sinistra di xStart)
    cc.info.forEach((c, id) => {
      if (!c || c.x1 < xStart) return;
      if (c.y0 <= base + band && c.y1 >= base - band && (c.x1 - c.x0) >= pxmm * 1.2) ok.add(id);
    });
    // 2) frammenti verticali (tratti ripidi del QRS interrotti) vicini a componenti già accettate
    const acc = Array.from(ok).map(id => cc.info[id]);
    cc.info.forEach((c, id) => {
      if (!c || ok.has(id) || c.x1 < xStart) return;
      const h = c.y1 - c.y0, w = c.x1 - c.x0;
      if (h < w * 1.5 || h < pxmm * 1.5) return;
      if (Math.abs((c.y0 + c.y1) / 2 - base) > pxmm * 14) return;
      if (acc.some(a => c.x0 <= a.x1 + pxmm * 1.5 && c.x1 >= a.x0 - pxmm * 1.5)) ok.add(id);
    });
    return ok;
  }

  /* 1.6.2 – LINEE VERTICALI SPESSE DELLA GRIGLIA ENTRATE NELLA MASCHERA (griglia scura con luce fredda, caso 19; linee da
     5 mm marcate, caso 21): densità della maschera per colonna con picchi PERIODICI a passo 5 mm (± 12%), alti rispetto
     alla mediana. Restituisce le colonne delle linee (null se la griglia non è entrata nella maschera: foto normali). */
  function gridLineCols(dm, W, H, pxmm, y0, y1) {
    const ya = Math.max(0, Math.round(y0)), yb = Math.min(H - 1, Math.round(y1)); if (yb - ya < pxmm * 20) return null;
    const P = new Float32Array(W);
    for (let y = ya; y <= yb; y++) { const o = y * W; for (let x = 0; x < W; x++) if (dm[o + x]) P[x]++; }
    for (let x = 0; x < W; x++) P[x] /= (yb - ya + 1);
    const md = median(Array.from(P).filter(v => v > 0)) || 0.01;
    const thr = Math.max(0.08, md * 4);
    const pk = []; for (let x = 1; x < W - 1; x++) if (P[x] >= thr && P[x] >= P[x - 1] && P[x] > P[x + 1]) { if (pk.length && x - pk[pk.length - 1] < pxmm * 2) { if (P[x] > P[pk[pk.length - 1]]) pk[pk.length - 1] = x; } else pk.push(x); }
    const L = pxmm * 5, per = pk.filter(x => pk.some(z => z !== x && Math.abs(Math.abs(z - x) - L) < L * 0.12));
    if (per.length < 8) return null;
    const out = new Uint8Array(W); const hw = Math.max(1, Math.round(pxmm * 0.4));
    per.forEach(x => { out[x] = 1; for (let k = 1; k <= hw; k++) { if (x - k >= 0 && P[x - k] >= P[x] * 0.45) out[x - k] = 1; else break; } for (let k = 1; k <= hw; k++) { if (x + k < W && P[x + k] >= P[x] * 0.45) out[x + k] = 1; else break; } });
    return { cols: out, n: per.length, md, thr };
  }
  // 1.6.2: maschera «stretta» per le colonne delle linee della griglia: solo i pixel della maschera più scuri della
  // linea (la traccia stampata è più scura delle linee spesse anche con luce fredda: caso 19 ≈ 40–60 contro ≈ 115–125)
  function strictLineMask(dm, lum, W, H, gx, pxmm) {
    const onL = [], offL = [];
    for (let y = 0; y < H; y += 2) { const o = y * W; for (let x = 0; x < W; x++) { if (!dm[o + x]) continue; (gx[x] ? onL : offL).push(lum[o + x]); } }
    if (onL.length < 200 || offL.length < 200) return null;
    const lineL = median(onL), trL = pctl(offL, 0.15);
    if (!(lineL - trL > 25)) return null;
    const thr = trL + (lineL - trL) * 0.55;
    const out = new Uint8Array(W * H);
    for (let x = 0; x < W; x++) { if (!gx[x]) continue; for (let y = 0; y < H; y++) { const i = y * W + x; if (dm[i] && lum[i] < thr) out[i] = 1; } }
    return { mask: out, thr, lineL, trL };
  }
  function trackRow(dm, W, H, base, lim0, lim1, pxmm, xStart, nbU, nbD, gridX, strictM) {
    const ya = Math.max(0, Math.round(lim0)), yb = Math.min(H - 1, Math.round(lim1));
    const cols = new Array(W).fill(null);
    // spessore tipico della linea
    const thick = [];
    for (let x = 0; x < W; x += 3) { columnRuns(dm, W, x, Math.round(base - pxmm * 1.5), Math.round(base + pxmm * 1.5)).forEach(r => { const L = r[1] - r[0] + 1; if (L <= pxmm * 1.2) thick.push(L); }); }
    const th = Math.max(1, median(thick) || 2);
    // punto di partenza: colonna con traccia vicina alla linea di base
    let prev = null, gap = 0, maxJump = pxmm * 3;
    const merged = new Uint8Array(W); let beyond = 0;
    const mid0 = nbU != null ? (nbU + base) / 2 : null, mid1 = nbD != null ? (nbD + base) / 2 : null;
    // la corsa tocca la linea di base della riga vicina (o il bordo della finestra verso di essa)
    const tol = th * 1.5 + pxmm * 0.4;
    const nearNb = (r, nb) => nb != null && (nb < base ? r[0] <= Math.max(nb + tol, ya + 1) : r[1] >= Math.min(nb - tol, yb - 1));
    const ownB = r => r[0] <= base + pxmm * 2.5 && r[1] >= base - pxmm * 2.5;
    /* 1.6.2 – LINEE VERTICALI DELLA GRIGLIA DENTRO LA MASCHERA (caso 19: luce fredda, linee spesse grigio-scure con
       contrasto vicino a quello della traccia; caso 21: linee da 5 mm marcate). Una linea della griglia è una corsa
       verticale che attraversa quasi tutta la finestra della riga (≥ 55% dell'altezza) in una fascia STRETTA di colonne
       (≤ 0,6 mm): nessuna onda dell'ECG lo fa in una sola colonna (R e S cadono in colonne diverse). Queste colonne non
       vengono usate per l'inseguimento (prima venivano prese per un contatto con la riga vicina → R/S «≥», ST scartato,
       e per spike/QRS) e sono ricostruite dopo dalle colonne adiacenti. */
    const winH = yb - ya, lineCol = new Uint8Array(W);
    if (GRID === 'rosa' && winH > pxmm * 8) {
      const x0s = Math.max(0, Math.round(xStart || 0));
      for (let x = x0s; x < W; x++) { if (gridX && gridX[x]) { lineCol[x] = 1; continue; } const rs = columnRuns(dm, W, x, ya, yb, 0); for (const r of rs) if (r[1] - r[0] >= winH * 0.55) { lineCol[x] = 1; break; } }
      const wMax = Math.max(3, Math.round(pxmm * 0.9));
      for (let x = x0s; x < W; x++) { if (!lineCol[x]) continue; let e = x; while (e + 1 < W && lineCol[e + 1]) e++; if (e - x + 1 > wMax) for (let k = x; k <= e; k++) lineCol[k] = 0; x = e; }
    }
    for (let x = Math.max(0, Math.round(xStart || 0)); x < W; x++) {
      if (lineCol[x] && !strictM) continue;
      const srcM = lineCol[x] ? strictM : dm;
      // corse della colonna; quelle "ancorate" alla linea di base della riga vicina appartengono a quella riga
      // (R alta della riga sotto / S profonda della riga sopra, registrate in contemporanea nel 6×2):
      // se non toccano la nostra linea di base sono scartate, se la toccano (tracce fuse) vengono tagliate
      // alla metà della distanza tra le righe e la colonna è marcata come "fusa" (misura da verificare)
      const runs = [];
      columnRuns(srcM, W, x, ya, yb, GRID === 'rosa' && !lineCol[x] ? Math.round(pxmm * 0.7) : 0, lineCol).forEach(r0 => {
        if (lineCol[x] && r0[1] - r0[0] >= winH * 0.5) return;
        const r = r0.slice(); const u = nearNb(r, nbU), d = nearNb(r, nbD);
        if (!u && !d) { runs.push(r); return; }
        if (!ownB(r)) return;
        if (u) { r[0] = Math.max(r[0], mid0); merged[x] |= 1; }
        if (d) { r[1] = Math.min(r[1], mid1); merged[x] |= 2; }
        if (r[1] >= r[0]) runs.push(r);
      });
      if (!runs.length) { gap++; if (gap > pxmm * 4) prev = null; continue; }
      let best = null, bd = Infinity;
      const ref = prev || [base, base];
      runs.forEach(r => {
        const d0 = r[1] < ref[0] ? ref[0] - r[1] : r[0] > ref[1] ? r[0] - ref[1] : 0;
        // a parità di contatto con la colonna precedente vince la corsa con la sovrapposizione maggiore:
        // un puntino residuo della griglia vicino alla base non deve "rubare" la traccia sui tratti ripidi (apice di R/S)
        const ov = d0 === 0 ? Math.min(r[1], ref[1]) - Math.max(r[0], ref[0]) + 1 : 0;
        const d = d0 + 0.08 * Math.abs((r[0] + r[1]) / 2 - base) - 0.5 * ov;
        if (d < bd) { bd = d; best = r; }
      });
      const lim = prev ? maxJump + gap * pxmm * 0.6 : pxmm * 2.5;
      if (bd > lim) { gap++; if (gap > pxmm * 4) prev = null; continue; }
      cols[x] = best; prev = best; gap = 0;
      // traccia "dirottata" sulla riga vicina: oltre la metà della distanza tra le righe per > 2 mm (80 ms)
      // nessuna onda del QRS resta così a lungo lontana dalla linea di base → si cancella e si riaggancia
      const cy = (best[0] + best[1]) / 2;
      const far = (mid0 !== null && best[1] < mid0) || (mid1 !== null && best[0] > mid1);
      if (far) { beyond++; if (beyond > pxmm * 2) { for (let k = x - beyond + 1; k <= x; k++) cols[k] = null; prev = null; beyond = 0; } }
      else beyond = 0;
      void cy;
    }
    const L = r => r ? r[1] - r[0] : 0, C = r => (r[0] + r[1]) / 2;
    // 1.6.2: colonne delle linee verticali della griglia ricostruite dalle colonne adiacenti (≤ 2 px oltre la linea):
    // tratto piano → stessa altezza; tratto ripido o apice → estensione comune delle due colonne (+ 0,5 mm per l'apice)
    const need = x => lineCol[x] && !cols[x];
    for (let x = 0; x < W; x++) {
      if (!need(x)) continue; let e = x; while (e + 1 < W && need(e + 1)) e++;
      let a = null, b = null;
      for (let k = x - 1; k >= Math.max(0, x - 3) && !a; k--) if (cols[k]) a = cols[k];
      for (let k = e + 1; k <= Math.min(W - 1, e + 3) && !b; k++) if (cols[k]) b = cols[k];
      if (a && b && Math.abs(C(a) - C(b)) < pxmm * 6) {
        const flat = L(a) <= th * 1.6 + 1.5 && L(b) <= th * 1.6 + 1.5;
        // apice (R) o nadir (S) dentro la linea: le due colonne adiacenti hanno il bordo superiore (inferiore) simile
        const mT = !flat && Math.abs(a[0] - b[0]) < pxmm && L(a) > th * 2 && L(b) > th * 2 ? pxmm * 0.4 : 0;
        const mB = !flat && Math.abs(a[1] - b[1]) < pxmm && L(a) > th * 2 && L(b) > th * 2 ? pxmm * 0.4 : 0;
        for (let k = x; k <= e; k++) {
          if (flat) { const t = (k - x + 1) / (e - x + 2), y = C(a) + (C(b) - C(a)) * t; cols[k] = [y - th / 2, y + th / 2]; }
          else cols[k] = [Math.max(ya, Math.min(a[0], b[0]) - mT), Math.min(yb, Math.max(a[1], b[1]) + mB)];
        }
      }
      x = e;
    }
    // linee verticali isolate (griglia residua) incrociate dalla traccia: la colonna ha una corsa
    // lunga ma le colonne a ±2 px hanno corse brevi alla stessa altezza → si ignora la linea
    // (solo carta rosa: negli screenshot la griglia chiara non entra nella maschera e un'onda R stretta
    // 2–3 px sembrerebbe una linea verticale isolata)
    for (let x = 2; x < W - 2 && GRID === 'rosa'; x++) {
      const r = cols[x]; if (!r || L(r) < pxmm * 2 || (lineCol[x] && strictM)) continue;
      const a = cols[x - 2] || cols[x - 3], b = cols[x + 2] || cols[x + 3];
      if (!a || !b) continue;
      if (L(a) < pxmm * 0.8 && L(b) < pxmm * 0.8 && Math.abs(C(a) - C(b)) < pxmm * 0.7) {
        const y = (C(a) + C(b)) / 2; cols[x] = [y - th / 2, y + th / 2];
        if (cols[x - 1] && L(cols[x - 1]) >= pxmm * 2) cols[x - 1] = [y - th / 2, y + th / 2];
        if (cols[x + 1] && L(cols[x + 1]) >= pxmm * 2) cols[x + 1] = [y - th / 2, y + th / 2];
      }
    }
    return { cols, th, merged };
  }
  function colsToPoints(cols, th, x0, x1) {
    const pts = []; let prevY = null;
    const h = th / 2;
    for (let x = x0; x <= x1; x++) {
      const r = cols[x]; if (!r) continue;
      let t = r[0] + h, b = r[1] - h; if (b < t) { t = b = (r[0] + r[1]) / 2; }
      // tratto quasi orizzontale (corsa ≈ spessore della linea): un solo punto al centro.
      // 1.3.0: soglia proporzionale allo spessore – con linee spesse (foto a 8 px/mm) i due punti
      // alternati alto/basso creavano un "dente di sega" che allargava QRS e falsava ST
      if (b - t < 0.75 || r[1] - r[0] + 1 <= th * 1.6 + 1.5) { pts.push([x, (r[0] + r[1]) / 2]); prevY = (r[0] + r[1]) / 2; continue; }
      const nxt = cols[x + 1];
      const nyc = nxt ? (nxt[0] + nxt[1]) / 2 : null;
      // ordine verticale: dal lato più vicino al punto precedente verso quello del successivo
      let first = t, second = b;
      if (prevY !== null) { if (Math.abs(prevY - b) < Math.abs(prevY - t)) { first = b; second = t; } }
      else if (nyc !== null && nyc < (t + b) / 2) { first = b; second = t; }
      pts.push([x, first], [x + 0.5, second]);
      prevY = second;
    }
    return pts;
  }
  function rowExtent(cols, pxmm) {
    let x0 = -1, x1 = -1, cnt = 0;
    for (let x = 0; x < cols.length; x++) if (cols[x]) { if (x0 < 0) x0 = x; x1 = x; cnt++; }
    return { x0, x1, cov: x1 > x0 ? cnt / (x1 - x0 + 1) : 0 };
  }

  // impulso di taratura: plateau a ~10 mm sopra la linea di base all'inizio della riga
  function findPulse(pts, base, pxmm, fromLeft) {
    if (pts.length < 10) return null;
    const P = fromLeft ? pts : pts.map(p => p).reverse();
    const x0 = P[0][0];
    const lim = pxmm * 30;
    // ricerca di un plateau orizzontale lungo 2,5–8 mm a 5–25 mm dalla base
    let i = 0;
    while (i < P.length && Math.abs(P[i][0] - x0) < lim) {
      const dy = fromLeft ? base - P[i][1] : P[i][1] - base;
      if (dy > pxmm * 4) {
        let j = i; const ys = [];
        while (j < P.length && Math.abs((fromLeft ? base - P[j][1] : P[j][1] - base) - dy) < pxmm * 0.6) { ys.push(P[j][1]); j++; }
        const len = Math.abs(P[Math.min(j, P.length - 1)][0] - P[i][0]);
        if (len >= pxmm * 2.2 && len <= pxmm * 9) {
          const h = Math.abs(median(ys) - base);
          // fine dell'impulso: ritorno alla base
          let k = j; while (k < P.length && Math.abs(P[k][1] - base) > pxmm * 0.8) k++;
          return { h, len, xStart: P[i][0], xEnd: P[Math.min(k, P.length - 1)][0], ok: true };
        }
        i = Math.max(j, i + 1);
      } else i++;
    }
    return null;
  }

  // selezione delle righe vere: con impulso di taratura (se presente nella maggior parte) e spaziatura regolare
  // 1.5.0 – frazione di campioni "di griglia" (colore della griglia) in una banda di ±4 mm attorno alla riga
  function gridPresence(ch, y, pxmm, xa, xb) {
    const { W, H, rg } = ch; let n = 0, g = 0;
    const ya = Math.max(0, Math.round(y - pxmm * 4)), yb = Math.min(H - 1, Math.round(y + pxmm * 4));
    const sx = Math.max(2, Math.round(pxmm / 2)), sy = Math.max(1, Math.round(pxmm / 3));
    for (let yy = ya; yy <= yb; yy += sy) for (let x = Math.max(0, Math.round(xa)); x <= Math.min(W - 1, Math.round(xb)); x += sx) { n++; if (rg[yy * W + x] > 14) g++; }
    return n ? g / n : 0;
  }
  // 1.5.0 – riga "di testo": la traccia ECG è continua (quasi ogni colonna occupata, escursione verticale
  // modesta tra colonne vicine); una riga di caratteri è fatta di tratti brevi separati da spazi bianchi regolari
  function textLike(r, pxmm) {
    const a = Math.max(0, Math.round(r.ext.x0)), b = Math.round(r.ext.x1); if (b - a < pxmm * 10) return 0;
    let gaps = 0, inGap = false, empty = 0;
    for (let x = a; x <= b; x++) { const e = !r.cols[x]; if (e) { empty++; if (!inGap) { gaps++; inGap = true; } } else inGap = false; }
    const perCm = gaps / ((b - a) / (pxmm * 10));
    // > 4 interruzioni per cm e > 25% di colonne vuote = scritte
    return perCm > 4 && empty / (b - a + 1) > 0.25 ? Math.min(1, perCm / 8) : 0;
  }
  /* 1.6.2 – CATENA DI RIGHE EQUIDISTANTI (caso 21: testata stampata sopra la griglia, piè di pagina, impulsi di taratura
     non riconosciuti nella metà delle righe, tracce sottili con copertura 0,65–0,83 → scelte la riga del testo, l'apice
     degli impulsi e il piè di pagina; derivazioni slittate, falsa tachicardia/flutter, falso QT corto). Le righe vere di
     un formato a N righe sono N righe CONSECUTIVE a passo costante (± 12%), tutte con traccia; le righe spurie (testo,
     bordo, apici degli impulsi, onde alte tra due righe) cadono fuori passo o hanno copertura/escursione minore.
     Si cerca, per ogni passo plausibile (12–50 mm), la catena COMPLETA di N righe con il punteggio maggiore. */
  function bestChain(rows, pxmm, Ns, hasP) {
    const ok = rows.filter(r => r.pts && r.pts.length && r.ext.cov >= 0.3 && !(r.textF > 0.5));
    if (ok.length < 3) return null;
    const exc = r => { const ys = r.pts.map(p => p[1]); return ys.length ? (pctl(ys, 0.98) - pctl(ys, 0.02)) / pxmm : 0; };
    const events = r => { const ys = r.pts.map(p => p[1]); const md = median(ys); let cnt = 0, lastX = -1e9; r.pts.forEach(p => { if (Math.abs(p[1] - md) >= pxmm * 1.5 && p[0] - lastX > pxmm * 5) { cnt++; lastX = p[0]; } }); return cnt; };
    const val = new Map(); ok.forEach(r => val.set(r, r.ext.cov + (hasP(r) ? 0.4 : 0) + 0.3 * Math.min(1, exc(r) / 5) - (events(r) < 3 ? 1 : 0)));
    const st0 = [];
    for (let i = 0; i < ok.length; i++) for (let j = i + 1; j < ok.length; j++) { const d = Math.abs(ok[j].y - ok[i].y); for (let k = 1; k <= 5; k++) { const s = d / k; if (s >= pxmm * 12 && s <= pxmm * 50) st0.push(s); } }
    st0.sort((a, b) => a - b);
    const steps = []; st0.forEach(s => { if (!steps.length || s > steps[steps.length - 1] * 1.02) steps.push(s); });
    let best = null;
    for (const N of Ns) {
      for (const s of steps) for (const a of ok) {
        const run = [a];
        [-1, 1].forEach(dir => {
          let last = a.y, cs = s;
          for (;;) {
            const exp = last + dir * cs;
            const c = ok.filter(r => !run.includes(r) && Math.abs(r.y - exp) < s * 0.12).sort((p, q) => Math.abs(p.y - exp) - Math.abs(q.y - exp))[0];
            if (!c) break;
            cs = 0.5 * cs + 0.5 * Math.abs(c.y - last); last = c.y; run.push(c);
          }
        });
        if (run.length < N) continue;
        run.sort((p, q) => p.y - q.y);
        for (let i = 0; i + N <= run.length; i++) {
          const w = run.slice(i, i + N);
          if (w.some(r => val.get(r) < 0.3)) continue;
          // passo costante: ogni scarto dal passo mediano della finestra penalizza (riga di testo/bordo a 0,8 passi)
          const g = []; for (let k = 1; k < w.length; k++) g.push(w[k].y - w[k - 1].y);
          const mg = median(g), dev = g.reduce((t, v) => t + Math.abs(v - mg) / mg, 0);
          const sc = w.reduce((t, r) => t + val.get(r), 0) - 5 * dev;
          if (!best || sc > best.sc + 1e-6 || (best.N === N && Math.abs(sc - best.sc) <= 1e-6 && s > best.s)) best = { N, s, sc, w };
        }
      }
      if (best) break; // formato con più righe prima (12 → 6 → 4 → 3): una catena completa più lunga è più specifica
    }
    return best;
  }
  // frazione dei punti della traccia entro ±0,3 mm dalla mediana locale (±10 mm): una linea della griglia è quasi tutta «piatta»
  function flatFrac(r, pxmm) {
    const P = r.pts; if (!P || P.length < 20) return 0;
    const half = pxmm * 10; let ok = 0, n = 0, j0 = 0, j1 = 0; const buf = [];
    for (let i = 0; i < P.length; i++) {
      const x = P[i][0];
      while (j0 < P.length && P[j0][0] < x - half) j0++;
      while (j1 < P.length && P[j1][0] <= x + half) j1++;
      if (i % 3) continue;
      buf.length = 0; for (let j = j0; j < j1; j += 2) buf.push(P[j][1]);
      const m = median(buf); n++; if (Math.abs(P[i][1] - m) <= pxmm * 0.3) ok++;
    }
    return n ? ok / n : 0;
  }
  function selectRows(rows, pxmm, nWanted, opts_dbg, noChain) {
    if (rows.length < 2) return rows;
    // 1.7.1 (caso 23, ELI 280 6×2 con griglia rossa marcata, a 2400–2954 px): le LINEE SPESSE ORIZZONTALI della griglia
    // (ogni 5 mm) entrano nella maschera e diventano «righe» a metà strada tra le righe vere, con copertura alta
    // (0,6–0,97) perché la linea è continua e il tracciatore aggancia le onde che la attraversano → passo dimezzato,
    // catena di 6 righe sbagliata, impulsi di taratura «rovesciati» → foto capovolta di 180° per errore e referto
    // inventato (PR 84 ms, asse non letto, BBS letto come ritardo aspecifico). Una linea della griglia è quasi tutta
    // PIATTA: ≥ 62% dei punti entro ±0,3 mm dalla mediana locale (righe ECG vere del caso: 0,28–0,50; linee: 0,67–0,97).
    // Le righe piatte si scartano se cadono FUORI dal passo delle righe non piatte (a metà strada) o fuori dal loro
    // intervallo senza impulso di taratura; una derivazione piatta vera (elettrodo staccato) sta sul passo e resta.
    {
      const ffv = new Map(rows.map(r => [r, flatFrac(r, pxmm)]));
      const nf = rows.filter(r => ffv.get(r) < 0.62 && r.ext.cov >= 0.75).sort((a, b) => a.y - b.y);
      if (nf.length >= 3) {
        const gp = []; for (let i = 1; i < nf.length; i++) gp.push(nf[i].y - nf[i - 1].y);
        const g12 = gp.filter(v => v > pxmm * 12);
        const mn = g12.length ? Math.min.apply(null, g12) : 0;
        const st = mn ? median(g12.filter(v => v <= mn * 1.3)) : 0;
        if (st) {
          const y0 = nf[0].y, y1 = nf[nf.length - 1].y;
          const dropF = r => {
            if (ffv.get(r) < 0.62) return false;
            if ((r.y < y0 - st * 0.3 || r.y > y1 + st * 0.3) && !r.pulseL) {
              // 1.7.4 (caso 26, ELI 280 6×2 con periferiche a basso voltaggio: D1 flatFrac 0,76, le altre 0,61–0,68): D1 sta un
              // passo sopra le righe non piatte e veniva scartata come linea della griglia → 5 righe, impulsi non trovati e foto
              // capovolta di 180° per errore (asse 146°, QT 249 ms, «bassi voltaggi», PR 100 ms). Una riga piatta che fa parte
              // della CATENA di righe a passo costante (± 15%) che contiene le righe non piatte, o che la prolunga di un passo
              // quando mancano righe rispetto al formato atteso, è una derivazione vera a basso voltaggio e resta
              const all = rows.slice().sort((p, q) => p.y - q.y);
              let ch = [];
              for (let i = 0; i < all.length; i++) { const c = [all[i]]; for (let j = i + 1; j < all.length; j++) { const g = all[j].y - c[c.length - 1].y; if (Math.abs(g / st - 1) <= 0.15) c.push(all[j]); else if (g > st * 1.15) break; } if (c.length > ch.length && c.some(o => nf.indexOf(o) >= 0)) ch = c; }
              if (ch.indexOf(r) >= 0 && ch.length <= (nWanted || 6)) return false;
              const c0 = ch[0].y, c1 = ch[ch.length - 1].y;
              const dd = r.y < c0 ? c0 - r.y : r.y > c1 ? r.y - c1 : 0;
              const want = nWanted || (ch.length === 5 ? 6 : 0);
              if (dd && Math.abs(dd / st - 1) <= 0.15 && ch.length < want) return false;
              return true;
            }
            const d = Math.min.apply(null, nf.map(o => Math.abs(r.y - o.y))); const fr = d / st - Math.floor(d / st);
            return fr > 0.25 && fr < 0.75;
          };
          const dr = rows.filter(dropF);
          if (dr.length && rows.length - dr.length >= 3) {
            if (opts_dbg) console.log('righe piatte (linee della griglia) scartate', dr.map(r => Math.round(r.y) + ':' + ffv.get(r).toFixed(2)).join(','), 'passo', st.toFixed(1));
            rows = rows.filter(r => !dropF(r));
          }
        }
      }
    }
    const rows0 = rows;
    // 1.5.4 (caso 16 alla risoluzione del telefono → letto come 12×1, ritmo «non classificato», asse −46°): «righe»
    // spurie a bassa copertura a metà strada tra le righe vere (bordo superiore degli impulsi di taratura, linee di
    // griglia spesse) – a volte con un falso impulso – dimezzavano il passo. Passo vero = distanza tra righe
    // continue (copertura ≥ 0,85) con il maggior supporto (multipli inclusi); le righe a bassa copertura che non
    // cadono a un multiplo intero del passo da una riga continua vengono eliminate prima della scelta delle righe
    {
      const hi = rows.filter(r => r.ext.cov >= 0.85).map(r => r.y).sort((a, b) => a - b);
      if (hi.length >= 4) {
        const gd = []; for (let i = 1; i < hi.length; i++) gd.push(hi[i] - hi[i - 1]);
        const near = (v, t) => Math.abs(v - t) < t * 0.1;
        let best = null;
        gd.filter(g => g > pxmm * 12).forEach(g => { const sup = gd.filter(o => near(o, g) || near(o, 2 * g) || near(o, 3 * g)).length; if (!best || sup > best.sup || (sup === best.sup && g > best.g)) best = { g, sup }; });
        if (best && best.sup >= 3) {
          const st = median(gd.filter(o => near(o, best.g)));
          const keep = r => {
            const d = Math.min.apply(null, hi.map(y => Math.abs(r.y - y))); const fr = d / st - Math.round(d / st); const off = Math.abs(fr);
            if (d < st * 0.5 && d / st < 0.85 && d / st > 0.15 && r.ext.cov < 0.9) return false; // 1.5.7: riga a metà strada da una riga continua (caso 17: copertura 0,78–0,82)
            if (r.ext.cov >= 0.75) return true;
            return off < 0.15 && d >= st * 0.85;
          };
          const drop = rows.filter(r => !keep(r));
          if (drop.length && opts_dbg) console.log('righe spurie fuori passo', st.toFixed(1), drop.map(r => Math.round(r.y)).join(','));
          if (drop.length && rows.length - drop.length >= 3) rows = rows.filter(keep);
        }
      }
    }
    let cand = rows;
    // 1.3.3: vale la disposizione della maggioranza (impulso a inizio riga OPPURE a fine riga): un falso
    // impulso "a fine riga" su una scritta del piè di pagina non deve promuovere quella riga
    const nL = rows.filter(r => r.pulseL).length, nRU = rows.filter(r => r.pulseRU).length;
    const hasP = r => nL >= nRU ? !!r.pulseL : !!r.pulseRU;
    const withP = rows.filter(hasP);
    if (withP.length >= 3 && withP.length >= rows.length * 0.4) {
      // spaziatura tipica tra righe con impulso
      const ys = withP.map(r => r.y).sort((a, b) => a - b);
      const d = []; for (let i = 1; i < ys.length; i++) d.push(ys[i] - ys[i - 1]);
      // 1.3.1: passo = distanza minima plausibile (le righe senza impulso rilevato creano "salti" doppi)
      const dd9 = d.filter(v => v > pxmm * 9);
      const mn9 = dd9.length ? Math.min.apply(null, dd9) : null;
      const step = mn9 ? median(dd9.filter(v => v <= mn9 * 1.5)) : median(d);
      cand = rows.filter(r => {
        if (hasP(r)) return true;
        // riga piatta senza impulso (bordo del foglio su fondo scuro, linea di stampa): escursione < 1 mm
        const ys = r.pts.map(p => p[1]);
        if (ys.length && pctl(ys, 0.98) - pctl(ys, 0.02) < pxmm * 1.5) return false;
        // riga senza impulso: accettata solo se a un passo (±20%) dalla riga con impulso più vicina
        const w = withP.reduce((b, q) => Math.abs(q.y - r.y) < Math.abs(b.y - r.y) ? q : b);
        // a un numero intero di passi (anche le righe vicine possono non avere l'impulso riconosciuto)
        const d = Math.abs(r.y - w.y), k = Math.max(1, Math.round(d / step));
        // 1.5.0: tolleranza 20% → 12% e copertura ≥ 50% per le righe esterne (testata stampata sopra la prima riga,
        // caso 9: riga di testo a 0,82 passi dalla derivazione I accettata come riga del tracciato)
        const outer = r.y < Math.min.apply(null, withP.map(q => q.y)) || r.y > Math.max.apply(null, withP.map(q => q.y));
        if (outer && r.ext.cov < 0.5) return false;
        return Math.abs(d - k * step) < step * 0.12;
      });
    }
    // 1.5.0 – senza impulsi riconosciuti (screenshot, impulso tagliato, foglio intero con testata): le righe vere
    // sono equidistanti e quasi continue; le "righe" spurie (onde R/T alte tra due righe, scritte, linee di
    // griglia da 5 mm) cadono fuori passo → si sceglie il passo che allinea il maggior numero di righe continue
    else if (rows.length >= 3) {
      const good = rows.filter(r => r.ext.cov >= 0.85 && r.pts.length);
      if (good.length >= 2) {
        let best = null;
        // 1.5.0: ogni riga continua fa da àncora (una linea di piè di pagina continua non deve guidare la scelta)
        good.forEach(anchor => {
        const steps = [];
        good.forEach(g => { if (g === anchor) return; const d = Math.abs(g.y - anchor.y); for (let k = 1; k <= 4; k++) { const st = d / k; if (st >= pxmm * 12 && st <= pxmm * 50) steps.push(st); } });
        const chain = st => {
          const al = [anchor];
          [-1, 1].forEach(dir => {
            let last = anchor.y, s = st, miss = 0;
            for (;;) {
              const exp = last + dir * s;
              const c = rows.filter(r => !al.includes(r) && Math.abs(r.y - exp) < s * 0.15).sort((a, b) => (b.ext.cov - a.ext.cov) || (Math.abs(a.y - exp) - Math.abs(b.y - exp)))[0];
              if (c) { s = 0.5 * s + 0.5 * Math.abs(c.y - last); last = c.y; al.push(c); miss = 0; }
              else if (++miss <= 1) last = exp; else break;
              if (last < 0 || last > 1e6) break;
            }
          });
          return al.sort((a, b) => a.y - b.y);
        };
        steps.forEach(st => {
          const al = chain(st);
          const sc = al.reduce((a, r) => a + (r.ext.cov >= 0.85 ? 1 : 0.3), 0);
          if (!best || sc > best.sc + 0.01 || (Math.abs(sc - best.sc) <= 0.01 && st > best.st)) best = { st, sc, al };
        });
        });
        if (best && best.al.filter(r => r.ext.cov >= 0.85).length >= 2) {
          // passo raffinato e righe esterne a bassa copertura (testata, piè di pagina) escluse
          // righe "piatte" (linea di griglia da 5 mm con le croci, bordo): escursione 2–98° percentile < 2,5 mm
          // conteggio degli "eventi" (escursioni ≥ 2,5 mm dalla mediana separate da ≥ 5 mm): una riga ECG ne ha
          // uno per battito, una linea di griglia con le croci al più 1–2 (artefatti)
          const events = r => { const ys = r.pts.map(p => p[1]); const md = median(ys); let cnt = 0, lastX = -1e9; r.pts.forEach(p => { if (Math.abs(p[1] - md) >= pxmm * 2.5 && p[0] - lastX > pxmm * 5) { cnt++; lastX = p[0]; } }); return cnt; };
          cand = best.al.filter(r => r.ext.cov >= 0.6 && events(r) >= 3);
          if (opts_dbg) console.log('passo righe', best.st.toFixed(1), cand.map(r => Math.round(r.y)).join(','));
        }
      }
    }
    // righe troppo vicine (< 60% della spaziatura mediana): tiene la più "densa"
    const ys = cand.map(r => r.y);
    const dd = []; for (let i = 1; i < ys.length; i++) dd.push(ys[i] - ys[i - 1]);
    const md = median(dd) || pxmm * 20;
    const out = [];
    cand.forEach(r => {
      const last = out[out.length - 1];
      if (last && r.y - last.y < md * 0.6) { if (score(r) > score(last)) out[out.length - 1] = r; }
      else out.push(r);
    });
    const res = nWanted && out.length > nWanted ? out.slice().sort((a, b) => score(b) - score(a)).slice(0, nWanted).sort((a, b) => a.y - b.y) : out;
    // 1.6.2: selezione irregolare (passo non costante) o con un numero di righe diverso dal formato → catena di righe
    // equidistanti (vedi bestChain); la selezione abituale resta invariata quando è già regolare
    const regular = a => { if (a.length < 3) return false; const g = []; for (let i = 1; i < a.length; i++) g.push(a[i].y - a[i - 1].y); const mg = median(g); return g.every(v => Math.abs(v - mg) <= mg * 0.15); };
    const fine = nWanted ? res.length === nWanted && regular(res) : [3, 4, 6, 12].indexOf(res.length) >= 0 && regular(res);
    // (non su un'immagine capovolta di 180°: caso 15 a 2600 px, falsi impulsi «rovesciati» a destra → foto ruotata per errore e
    // 6 righe lette capovolte; la lettura capovolta resta con le righe trovate, come nella 1.6.1)
    // 1.6.2 (caso 21 in Chrome a 2600 px: righe I, III, aVL e piè di pagina «regolari» a passo doppio → falso 3×4 + ritmo):
    // in Automatico, con 3–4 righe regolari, se esiste una catena COMPLETA di 6 righe a passo dimezzato (le righe intermedie
    // hanno traccia continua, copertura ≥ 0,6) che contiene almeno 2 delle righe scelte, il formato è un 6×2 letto a righe alterne
    if (fine && !nWanted && !noChain && (res.length === 3 || res.length === 4)) {
      const g = []; for (let i = 1; i < res.length; i++) g.push(res[i].y - res[i - 1].y); const st0 = median(g);
      const c6 = bestChain(rows0, pxmm, [6], hasP);
      if (c6 && c6.s / st0 > 0.4 && c6.s / st0 < 0.6 && c6.w.filter(r => res.includes(r)).length >= 2 && c6.w.filter(r => !res.includes(r)).every(r => r.ext.cov >= 0.6)) {
        if (opts_dbg) console.log('catena righe 6 (passo dimezzato)', c6.s.toFixed(1), c6.w.map(r => Math.round(r.y)).join(','), 'invece di', res.map(r => Math.round(r.y)).join(','));
        return c6.w;
      }
    }
    if (!fine && !noChain) {
      // in Automatico solo i formati a 12 o 6 righe: 4–5 righe regolari restano come sono (3×4 + ritmo, o una riga persa
      // di un 6×2 che non deve diventare un falso 3×4)
      const ch = bestChain(rows0, pxmm, nWanted ? [nWanted] : [12, 6], hasP);
      if (ch && (!nWanted || ch.N === nWanted)) {
        if (opts_dbg) console.log('catena righe', ch.N, ch.s.toFixed(1), ch.w.map(r => Math.round(r.y)).join(','), 'invece di', res.map(r => Math.round(r.y)).join(','));
        return ch.w;
      }
    }
    return res;
    // escursione della traccia: una riga piatta (bordo del foglio, linea della griglia) perde contro una vera
    function score(r) { const ys = r.pts.map(p => p[1]); const ex = ys.length ? (pctl(ys, 0.98) - pctl(ys, 0.02)) / pxmm : 0; return (hasP(r) ? 1 : 0) + r.ext.cov + (r.ext.x1 - r.ext.x0) / (pxmm * 250) + Math.min(1, ex / 5); }
  }

  /* =====================================================================
     5. QUALITÀ
     ===================================================================== */
  function sharpness(ch, thr) {
    // pendenza media del bordo della traccia normalizzata sul contrasto e sui px/mm
    const { W, H, lum } = ch; const g = [], gxs = [], gys = []; let tr = [], bg = [];
    for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x += 2) {
      const i = y * W + x; const l = lum[i];
      if (l < thr) tr.push(l); else if (bg.length < 200000) bg.push(l);
      const gx = lum[i + 1] - lum[i - 1], gy = lum[i + W] - lum[i - W];
      const m = Math.hypot(gx, gy) / 2;
      if (l < thr + 25 && l > thr - 25) { g.push(m); gxs.push(Math.abs(gx) / 2); gys.push(Math.abs(gy) / 2); }
    }
    const contrast = (median(bg) || 170) - (median(tr) || 80);
    // 1.3.0: nitidezza direzionale – il mosso (trascinamento in una direzione) abbassa i bordi in quella
    // direzione ma non nell'altra: si usa il rapporto tra le due e il minimo
    const ex = pctl(gxs, 0.95) || 0, ey = pctl(gys, 0.95) || 0;
    return { edge: pctl(g, 0.9) || 0, contrast, ex, ey, dir: Math.max(ex, ey) > 0 ? Math.min(ex, ey) / Math.max(ex, ey) : 1 };
  }

  /* =====================================================================
     6. PIPELINE
     ===================================================================== */
  function analyzePhotoOnce(img, opts) {
    opts = opts || {}; const img0 = img;
    const S = (root.ECGPdf && root.ECGPdf.signal) || opts.signal;
    const t0 = Date.now();
    const warnings = [];
    const speed = opts.velocita || 25, gainSet = opts.guadagno || 10;
    const profKey = opts.profilo && PROFILES[opts.profilo] ? opts.profilo : 'auto';

    // 1) carta
    // 1.3.1: screenshot / immagini piccole → ingrandimento; colore della griglia rilevato automaticamente
    let upK = opts._upK || 1;
    if (!opts._flipped && Math.max(img.width, img.height) < 1500) { upK = Math.min(3, 2200 / Math.max(img.width, img.height)); img = upscale(img, upK); }
    SMALL = upK > 1;
    GRID = gridHue(img);
    const ch0 = channels(img);
    const pm0 = paperMask(ch0);
    if (pm0.frac < 0.08) return fail('Carta millimetrata non riconosciuta: inquadra tutto il foglio ECG con buona luce.');
    const dk0 = darkThreshold(ch0, pm0);

    // 2) orientamento 0/90
    const tm0 = traceMask(ch0, pm0, dk0, 12, 7, true);
    const ori = orientation(ch0, pm0, tm0);
    // la carta ECG è "orizzontale" (asse dei tempi sul lato lungo): l'aspetto del foglio decide,
    // la distribuzione della traccia solo se il foglio è quasi quadrato
    const asp = (pm0.bbox.x1 - pm0.bbox.x0) / Math.max(1, pm0.bbox.y1 - pm0.bbox.y0);
    ori.aspect = asp;
    const vertical = asp < 0.87 ? true : asp > 1.15 ? false : ori.vertical;
    const quarter = vertical ? 1 : 0;
    const Wr = quarter ? img.height : img.width, Hr = quarter ? img.width : img.height;

    // 3) inclinazione dalla griglia (linee orizzontali → θ, verticali → φ)
    const gp = gridPoints(ch0, pm0, 70000).map(p => toRot(img.width, img.height, quarter, p[0], p[1]));
    if (gp.length < 500) {
      const sh0 = sharpness(ch0, dk0.thr);
      const sn = sh0.contrast > 0 ? sh0.edge / sh0.contrast : 0;
      return fail(sn < 0.3 ? 'Foto mossa o sfocata: griglia non leggibile. Rifai la foto tenendo fermo il telefono, con più luce e messa a fuoco sul tracciato.' : 'Griglia non visibile: la foto è troppo scura o la carta non è millimetrata rossa.');
    }
    const off = Math.max(Wr, Hr);
    const len = Math.ceil(off * 2.6);
    const projH = (p, c, s) => p[1] * c - p[0] * s;
    const projV = (p, c, s) => p[0] * c + p[1] * s;
    let th = bestAngle(gp, projH, -8, 8, 0.25, len, off);
    th = bestAngle(gp, projH, th - 0.3, th + 0.3, 0.025, len, off);
    let ph = bestAngle(gp, projV, -8, 8, 0.25, len, off);
    ph = bestAngle(gp, projV, ph - 0.3, ph + 0.3, 0.025, len, off);
    const tr = th * Math.PI / 180, pr = ph * Math.PI / 180;

    // carta nelle coordinate raddrizzate (p,q)
    const ct = Math.cos(tr), stt = Math.sin(tr), cf = Math.cos(pr), sf = Math.sin(pr);
    const fwd = (a, b) => [a * cf + b * sf, -a * stt + b * ct];
    const pp = [], qq = [];
    for (let by = 0; by < pm0.bh; by++) for (let bx = 0; bx < pm0.bw; bx++) if (pm0.mask[by * pm0.bw + bx]) {
      const [a, b] = toRot(img.width, img.height, quarter, bx * pm0.B + 4, by * pm0.B + 4); const [p, q] = fwd(a, b); pp.push(p); qq.push(q);
    }
    let u0 = pctl(pp, 0.005) - 6, u1 = pctl(pp, 0.995) + 6, v0 = pctl(qq, 0.005) - 6, v1 = pctl(qq, 0.995) + 6;
    let outW = Math.round(u1 - u0), outH = Math.round(v1 - v0);

    // 4) prima rettifica (senza correzione di scala) per misurare la griglia
    let map = makeAffine(img.width, img.height, quarter, tr, pr, 1, u0, v0, false, outW, outH);
    let rect = render(img, map, outW, outH);
    let ch = channels(rect);
    const gxx = gridPeriod(ch, 'x', 0, outW, 0, outH), gyy = gridPeriod(ch, 'y', 0, outW, 0, outH);
    // stima grossolana: carta ECG tipica ~ 200–280 mm sul lato lungo
    const hint = outW / 250;
    const rx = resolveGrid(gxx, hint), ry = resolveGrid(gyy, rx ? rx.mm : hint);
    if (!rx || !ry) return fail('Passo della griglia non misurabile: avvicinati o migliora la messa a fuoco.');
    let pxmmX = refinePeriod(gxx, rx.mm), pxmmY = refinePeriod(gyy, ry.mm);
    if (opts._pxX) pxmmX = opts._pxX; // 1.8.0: passo orizzontale rimisurato sulle linee raddrizzate (vedi gridStepX)
    // 1.7.0 – SCREENSHOT con griglia azzurra/grigia/verde (caso 22): pixel quadrati (nessuna prospettiva) → un solo
    // passo per i due assi, scelto con il «pettine a contrasto» su entrambe le autocorrelazioni. Prima il passo
    // verticale veniva letto 10,7 px/mm invece di 8,5 (impulso di taratura «7,5 mm», ampiezze e ST ridotti del 20%) e
    // nel JPEG anche quello orizzontale (6,1 px/mm → righe e derivazioni non affidabili)
    if (GRID === 'blu' || GRID === 'verde') {
      const sq = squarePeriod(ch, hint);
      if (sq && opts.debug) console.log('passo quadrato', JSON.stringify(sq));
      if (sq && sq.ratio >= 20) { pxmmX = pxmmY = sq.mm; }
    }
    if (opts.debug) console.log('griglia', JSON.stringify({ rx, ry, pxmmX, pxmmY, mxX: gxx.mx.slice(0, 8).map(m => [+m.lag.toFixed(1), +m.v.toFixed(2)]), mxY: gyy.mx.slice(0, 8).map(m => [+m.lag.toFixed(1), +m.v.toFixed(2)]) }));
    if (Math.abs(Math.log(pxmmX / pxmmY)) > 0.25) { // incoerenza: usa il più affidabile
      if (rx.score >= ry.score) pxmmY = pxmmX; else pxmmX = pxmmY;
      warnings.push('Griglia letta in modo diverso nei due assi: verifica la calibrazione.');
    }
    // prospettiva residua: passo della griglia a sinistra vs destra
    const half = Math.floor(outW / 2);
    const gL = gridPeriod(ch, 'x', 0, half, 0, outH), gR = gridPeriod(ch, 'x', half, outW, 0, outH);
    const rL = resolveGrid(gL, pxmmX), rR = resolveGrid(gR, pxmmX);
    const persp = rL && rR ? Math.abs(refinePeriod(gL, rL.mm) - refinePeriod(gR, rR.mm)) / pxmmX * 100 : null;

    // 5) seconda rettifica: scala verticale = orizzontale (pixel quadrati)
    const sy = pxmmX / pxmmY;
    outH = Math.round((v1 - v0) * sy);
    map = makeAffine(img.width, img.height, quarter, tr, pr, sy, u0, v0, false, outW, outH);
    rect = render(img, map, outW, outH);
    ch = channels(rect);
    const pxmm = pxmmX;
    let pm = paperMask(ch);
    let dk = darkThreshold(ch, pm);
    let hu = null, dc = null, dm = null;
    let chS = ch, dkS = dk;
    const prep = () => {
      chS = ch; dkS = darkThreshold(ch, pm); // nitidezza misurata prima dei ricampionamenti
      // 1.4.0: scala dei tempi uniforme (prospettiva/foglio incurvato) e righe raddrizzate una per una
      hu = opts.hunwarp === false ? null : hUnwarp(rect, ch, outW, outH, pxmmX);
      if (hu && hu.applied) { rect = hu.rect; outW = hu.W; ch = channels(rect); pm = paperMask(ch); dk = darkThreshold(ch, pm); }
      dm = traceMask(ch, pm, dk, Math.round(pxmmX * 2.5), pxmmX);
      dc = null;
      if (opts.decurve !== false) {
        dc = decurve(rect, dm, outW, outH, pxmmX, findRows(dm, outW, outH, pxmmX));
        if (dc && dc.applied) { rect = dc.rect; ch = channels(rect); pm = paperMask(ch); dk = darkThreshold(ch, pm); dm = traceMask(ch, pm, dk, Math.round(pxmmX * 2.5), pxmmX); }
      }
    };
    prep();

    // 6) righe e capovolgimento (180°)
    const prefRows = profKey !== 'auto' ? PROFILES[profKey].righe : null;
    let flip = false; // (dichiarato prima di analyseRows, che lo legge)
    let gridDark = 0; // 1.6.2: n. di linee verticali della griglia entrate nella maschera (griglia scura)
    const analyseRows = (dmask, forceYs, keepAll, noPulse) => {
      const ys = forceYs || findRows(dmask, outW, outH, pxmm);
      const cc = components(dmask, outW, outH);
      const gl = ys.length ? gridLineCols(dmask, outW, outH, pxmm, ys[0] - pxmm * 10, ys[ys.length - 1] + pxmm * 10) : null;
      if (gl) gridDark = Math.max(gridDark, gl.n);
      const sl = gl && ch.lum.length === outW * outH ? strictLineMask(dmask, ch.lum, outW, outH, gl.cols, pxmm) : null;
      if (opts.debug && gl) console.log('linee verticali della griglia nella maschera', gl.n, gl.md.toFixed(3), gl.thr.toFixed(3), sl ? 'stretta ' + sl.trL.toFixed(0) + '/' + sl.lineL.toFixed(0) + ' soglia ' + sl.thr.toFixed(0) : 'nessuna maschera stretta');
      const plsOf = M => ys.map(y => ({ L: pulseFromMask(M, outW, outH, y, pxmm, 0, Math.min(outW, pxmm * 45), 1), R: pulseFromMask(M, outW, outH, y, pxmm, Math.max(0, outW - pxmm * 45), outW, -1), RU: pulseFromMask(M, outW, outH, y, pxmm, Math.max(0, outW - pxmm * 45), outW, 1, true), LI: pulseFromMask(M, outW, outH, y, pxmm, 0, Math.min(outW, pxmm * 45), -1, 'after') }));
      let pls;
      if (noPulse) pls = ys.map(() => ({ L: null, R: null, RU: null, LI: null })); // 1.8.0: impulsi cercati a parte (ecgtrace.js, pulses6)
      else pls = plsOf(dmask);
      // 1.3.1: lo stesso impulso fisico può essere visto come impulso ROVESCIATO della riga sopra e come
      // impulso DIRITTO della riga sotto (o viceversa): vale quello con altezza più vicina a 5/10/20 mm
      if (opts.debug && forceYs) console.log('pls0', JSON.stringify(pls.map(o => ({ L: o.L && [Math.round(o.L.xStart), +(o.L.h / pxmm).toFixed(1)], LI: o.LI && [Math.round(o.LI.xStart), +(o.LI.h / pxmm).toFixed(1)] }))));
      const offStd = o => { const hm = o.h / pxmm; return Math.min.apply(null, [5, 10, 20].map(g => Math.abs(hm - g) / g)); };
      for (let i = 0; i + 1 < ys.length; i++) {
        const a = pls[i].R, b = pls[i + 1].RU;
        if (a && b && Math.abs(a.xStart - b.xStart) < pxmm * 2.5) { if (offStd(a) <= offStd(b)) pls[i + 1].RU = null; else pls[i].R = null; }
        // idem a sinistra: impulso rovesciato della riga sopra (foto capovolta con taratura a fine riga) ≡ impulso diritto della riga sotto
        const c = pls[i].LI, e = pls[i + 1].L;
        if (c && e && Math.abs(c.xStart - e.xStart) < pxmm * 2.5) { if (offStd(c) < offStd(e)) pls[i + 1].L = null; else pls[i].LI = null; }
      }
      // impulsi coerenti: altezza e posizione simili tra le righe (scarta falsi plateau)
      ['L', 'R', 'RU', 'LI'].forEach(side => {
        const v = pls.filter(o => o[side]);
        if (v.length >= 3) {
          const mh = median(v.map(o => o[side].h)), mx = median(v.map(o => o[side].xStart));
          v.forEach(o => { if (Math.abs(o[side].h - mh) > mh * 0.18 || Math.abs(o[side].xStart - mx) > pxmm * 20) o[side] = null; });
        }
      });
      const ends = pls.filter(o => o.L).map(o => o.L.xEnd);
      const commonStart = ends.length ? median(ends) : null;
      let rows = ys.map((y, i) => {
        // 1.3.0: la traccia può estendersi fino a ~1 mm dalla linea di base della riga vicina (R/S alte):
        // prima il limite era la metà della distanza + 3 mm (R > ~16 mm "tagliate")
        const nbU = i ? ys[i - 1] : null, nbD = i < ys.length - 1 ? ys[i + 1] : null;
        const lim0 = nbU !== null ? Math.min(nbU + pxmm * 1.2, (nbU + y) / 2 - pxmm * 3) : y - pxmm * 25;
        const lim1 = nbD !== null ? Math.max(nbD - pxmm * 1.2, (nbD + y) / 2 + pxmm * 3) : y + pxmm * 25;
        const xStart = pls[i].L ? pls[i].L.xEnd + pxmm * 0.6 : commonStart !== null ? commonStart + pxmm * 0.6 : 0;
        const okc = rowComponents(cc, outW, y, pxmm, xStart);
        const sub = new Uint8Array(outW * outH);
        const ya = Math.max(0, Math.round(lim0)), yb = Math.min(outH - 1, Math.round(lim1));
        // impulso a destra: la traccia termina prima dell'impulso
        const xLim = pls[i].RU && !pls[i].L ? Math.round(pls[i].RU.xStart - pxmm * 0.8) : outW;
        for (let yy = ya; yy <= yb; yy++) for (let x = Math.round(xStart); x < xLim; x++) { const k = yy * outW + x; if (dmask[k] && okc.has(cc.lab[k])) sub[k] = 1; }
        const tk = trackRow(sub, outW, outH, y, lim0, lim1, pxmm, xStart, nbU, nbD, gl && gl.cols, sl && sl.mask);
        return { y, cols: tk.cols, th: tk.th, pulseL: pls[i].L, pulseR: pls[i].R, pulseRU: pls[i].RU, pulseLI: pls[i].LI, xStart, merged: tk.merged };
      });
      // 1.3.0 – tracce sovrapposte tra righe adiacenti (6×2: QRS simultanei; R alta della riga sotto che
      // incontra la S profonda della riga sopra): nelle colonne in cui le due righe rivendicano gli stessi
      // pixel la proprietà non è decidibile → entrambe vengono limitate alla metà della distanza e la colonna
      // è marcata "fusa": la misura diventa un limite inferiore ("≥") da verificare, mai una sovrastima.
      for (let i = 1; i < rows.length; i++) {
        const A = rows[i - 1], B = rows[i]; const mid = (A.y + B.y) / 2;
        if (B.y - A.y > pxmm * 60) continue;
        const w = Math.max(2, Math.round(pxmm * 0.6));
        const hit = (C, x, test) => { for (let k = Math.max(0, x - w); k <= Math.min(outW - 1, x + w); k++) if (C[k] && test(C[k])) return true; return false; };
        const clipA = [], clipB = [];
        for (let x = 0; x < outW; x++) {
          const a = A.cols[x], b = B.cols[x];
          // la parte oltre la metà tocca (±0,6 mm) la traccia dell'altra riga → tracce fuse
          if (a && a[1] > mid && hit(B.cols, x, r => r[0] <= a[1] + 1)) clipA.push(x);
          if (b && b[0] < mid && hit(A.cols, x, r => r[1] >= b[0] - 1)) clipB.push(x);
        }
        clipA.forEach(x => { const a = A.cols[x]; A.cols[x] = [Math.min(a[0], mid), mid]; A.merged[x] |= 2; });
        clipB.forEach(x => { const b = B.cols[x]; B.cols[x] = [mid, Math.max(b[1], mid)]; B.merged[x] |= 1; });
      }
      rows.forEach(r => { r.ext = rowExtent(r.cols, pxmm); r.pts = r.ext.x0 >= 0 ? colsToPoints(r.cols, r.th, r.ext.x0, r.ext.x1) : []; });
      rows = rows.filter(r => r.ext.x1 - r.ext.x0 > pxmm * 40);
      // 1.5.0 – TESTATA STAMPATA (foglio intero: righe di testo anagrafica/misure sopra il tracciato): le
      // scritte formano "righe" dense ma fuori dalla carta millimetrata e senza traccia continua → escluse
      rows.forEach(r => { r.gridF = gridPresence(ch, r.y, pxmm, r.ext.x0, r.ext.x1); r.textF = textLike(r, pxmm); });
      if (opts.debug) console.log('righe', JSON.stringify(rows.map(r => ({ y: Math.round(r.y), g: +r.gridF.toFixed(2), t: +r.textF.toFixed(2), x0: Math.round(r.ext.x0), x1: Math.round(r.ext.x1), cov: +r.ext.cov.toFixed(2) }))));
      if (keepAll) return rows;
      // (filtro per presenza di griglia provato e scartato: l'ombra al centro della foto 3 abbassa la griglia
      // visibile della riga aVR; resta solo l'esclusione delle righe "di testo")
      if (rows.length > 3) rows = rows.filter(r => !(r.textF > 0.5));
      const selR = selectRows(rows, pxmm, prefRows, opts.debug, !!(opts._flipped || flip));
      // 1.5.0: righe spurie eliminate (onde alte tra due righe, testata) e nessun impulso riconosciuto → gli impulsi
      // e l'inizio delle tracce si ricalcolano con le sole righe vere (le righe spurie "rubano" gli impulsi, caso 9b)
      const nPl = a => Math.max(a.filter(r => r.pulseL).length, a.filter(r => r.pulseRU).length);
      if (!forceYs && selR.length >= 3 && selR.length < ys.length && nPl(selR) < selR.length / 2) {
        const again = analyseRows(dmask, selR.map(r => r.y));
        if (opts.debug) console.log("rianalisi", again.length, JSON.stringify(again.map(r => [Math.round(r.y), !!r.pulseL, !!r.pulseRU, !!r.pulseR])));
        if (again.length === selR.length && nPl(again) > nPl(selR)) return again;
      }
      return selR;
    };
    /* 1.8.0 – RIGHE CERCATE SULL'INCHIOSTRO SENZA GRIGLIA (ecgtrace.js): le linee spesse orizzontali non diventano più «righe»
       (caso 17 a 2600 px: 6 righe scelte a metà strada tra le vere → 5 derivazioni senza battiti) e gli impulsi di taratura si
       leggono puliti (caso 23 a 2954 px: foto capovolta per errore). Se le righe trovate sono 6 a passo regolare con impulsi
       diritti, guidano il capovolgimento e il nuovo tracciatore; altrimenti restano quelle del percorso precedente */
    const TR = root.ECGTrace; let clean = null;
    const regular6 = a => { if (a.length !== 6) return false; const g = []; for (let i = 1; i < 6; i++) g.push(a[i].y - a[i - 1].y); const mg = median(g); return mg > pxmm * 14 && g.every(v => Math.abs(v - mg) <= mg * 0.15); };
    const cleanRows = () => {
      if (opts.debug && TR) TR.dbg(true);
      clean = null; if (!TR || opts.trace === false || GRID !== 'rosa' || (prefRows && prefRows !== 6)) return;
      try {
        const bb = pm.bbox, Q = TR.prepare(rect, pxmm, Math.max(0, bb.y0 - pxmm), Math.min(outH - 1, bb.y1 + pxmm));
        const m = TR.inkMask(Q), ys6 = TR.rows6(Q, m); let rw = [], pl = null;
        if (ys6) {
          TR.setRows(Q, ys6); pl = TR.pulses6(Q, ys6); rw = analyseRows(TR.inkMask(Q), ys6, true, true);
          rw.forEach(r => { const i = ys6.indexOf(r.y); r.pulseL = i >= 0 ? pl.L[i] : null; r.pulseR = i >= 0 ? pl.R[i] : null; r.pulseRU = r.pulseLI = null; });
        }
        const sx = TR.gridStepX(Q);
        clean = { Q, sx, rows: rw, ok: regular6(rw), nL: pl ? pl.nL : 0, nR: pl ? pl.nR : 0 };
        if (opts.debug) console.log('righe sull\'inchiostro pulito', rw.map(r => Math.round(r.y)).join(','), clean.ok, 'impulsi', clean.nL, clean.nR);
      } catch (e) { clean = null; if (opts.debug) console.log('ecgtrace.prepare', e && e.stack); }
    };
    cleanRows();
    // 1.8.0 (caso 14 a 2215 px: linee verticali oblique per la prospettiva → passo orizzontale letto 6,67 px/mm invece di 7,4: FC 64
    // invece di 72, PR e QRS lunghi): se il passo misurato sulle linee raddrizzate differisce di > 2% si rilegge con quello
    if (opts.debug && clean && clean.sx) console.log('passo orizzontale sulla griglia raddrizzata', clean.sx.m.toFixed(3), 'invece di', pxmm.toFixed(3), 'forza', clean.sx.v.toFixed(2));
    if (!opts._pxX && clean && clean.ok && clean.sx && clean.sx.v > 0.8 && Math.abs(clean.sx.m / pxmm - 1) > 0.02) return analyzePhotoOnce(img0, Object.assign({}, opts, { _pxX: clean.sx.m }));
    // percorso rapido: righe e impulsi leggibili sull'inchiostro pulito → si usa solo il nuovo tracciatore; il percorso della
    // 1.7.x si esegue (dall'inizio, con _noQuick) solo se la lettura risultante non è coerente
    const quick = !opts._noQuick && !!clean && clean.ok && clean.nL >= 3 && clean.nL > clean.nR && opts.flip !== true;
    // 1.8.0 (casi 4, 19, 25, 27): il passo orizzontale della griglia può variare ancora del 5–12% da un lato all'altro del foglio
    // (prospettiva) → RR diversi a sinistra e a destra, colonne di 5 s tagliate troppo presto. Misurato sulle linee raddrizzate; se
    // varia di > 2% la scala dei tempi si rende uniforme sui PUNTI della traccia (l'immagine su cui si cerca l'inchiostro non cambia)
    let hw2 = null, hMap = null;
    if (quick && opts.hunwarp !== false && TR.gridLocalX) {
      const lx = TR.gridLocalX(clean.Q, clean.sx ? clean.sx.m : pxmm);
      if (lx && lx.vari > 0.02) {
        const F = new Float64Array(outW + 1); for (let x = 0; x < outW; x++) F[x + 1] = F[x] + pxmm / lx.f(x + 0.5);
        const fwd = x => { const c = Math.max(0, Math.min(outW - 1, x)), i = Math.floor(c); return F[i] + (F[i + 1] - F[i]) * (c - i); };
        const inv = u => { let p = 0, q = outW - 1; while (p < q) { const m = (p + q) >> 1; if (F[m + 1] < u) p = m + 1; else q = m; } return p + Math.max(0, Math.min(1, (u - F[p]) / (F[p + 1] - F[p]))); };
        hw2 = lx.vari; hMap = { fwd, inv, f: lx.f, W: outW };
        if (opts.debug) console.log('scala dei tempi: passo', lx.mn.toFixed(2), '–', lx.mx.toFixed(2), 'px/mm, finestre', lx.n + '/' + lx.of);
      }
    }
    let rows = quick ? clean.rows : analyseRows(dm);
    let ps = rows.map(r => ({ L: r.pulseL, R: r.pulseR, RU: r.pulseRU, LI: r.pulseLI }));
    const pulsesL = ps.filter(o => o.L).length, pulsesR = ps.filter(o => o.R).length, pulsesRU = ps.filter(o => o.RU).length, pulsesLI = ps.filter(o => o.LI).length;
    flip = false;
    // capovolto di 180° se gli impulsi sono ROVESCIATI: a destra (taratura a inizio riga) o a sinistra
    // (taratura a fine riga, es. screenshot di visualizzatori ruotati); impulsi diritti = orientamento corretto
    const upEv = pulsesL + pulsesRU, downEv = pulsesR + pulsesLI;
    if (opts.debug) console.log("impulsi", JSON.stringify({ pulsesL, pulsesR, pulsesRU, pulsesLI, rows: rows.map(r => Math.round(r.y)), L: ps.map(o => o.L && [Math.round(o.L.xStart), +(o.L.h / pxmm).toFixed(1)]), R: ps.map(o => o.R && [Math.round(o.R.xStart), +(o.R.h / pxmm).toFixed(1)]), LI: ps.map(o => o.LI && [Math.round(o.LI.xStart), +(o.LI.h / pxmm).toFixed(1)]) }));
    // 1.8.0: gli impulsi letti sull'inchiostro pulito (≥ 3 diritti o ≥ 3 rovesciati, senza dubbi) decidono il verso
    const wantFlip = opts.flip === true || (opts.flip !== false && (clean && clean.ok && clean.nL >= 3 && clean.nL > clean.nR ? false : clean && clean.ok && clean.nR >= 3 && clean.nR > clean.nL ? true : downEv > upEv));
    // 1.3.1: immagini digitali o taratura a fine riga: il capovolgimento si fa ruotando di 180° l'immagine di
    // partenza e ripetendo l'intera lettura (più robusto del ribaltamento della sola finestra raddrizzata)
    if (wantFlip && !opts._flipped && (GRID !== 'rosa' || pulsesLI > pulsesR)) {
      const d = img.data, n = img.width * img.height, o = new Uint8ClampedArray(d.length);
      for (let i = 0; i < n; i++) { const j = (n - 1 - i) * 4, k = i * 4; o[k] = d[j]; o[k + 1] = d[j + 1]; o[k + 2] = d[j + 2]; o[k + 3] = d[j + 3]; }
      const res2 = analyzePhoto({ width: img.width, height: img.height, data: o }, Object.assign({}, opts, { flip: false, _flipped: true, _upK: upK }));
      if (res2.ok) res2.rotation = ((res2.rotation || 0) + 180) % 360;
      return res2;
    }
    if (wantFlip && !opts._flipped) {
      flip = true;
      map = makeAffine(img.width, img.height, quarter, tr, pr, sy, u0, v0, true, outW, outH);
      outW = Math.round(u1 - u0);
      rect = render(img, map, outW, outH);
      ch = channels(rect); pm = paperMask(ch); dk = darkThreshold(ch, pm); prep();
      rows = analyseRows(dm); cleanRows();
      ps = rows.map(r => ({ L: r.pulseL, R: r.pulseR, RU: r.pulseRU, LI: r.pulseLI }));
    }
    const pulseRight = !flip && ps.filter(o => o.RU).length > ps.filter(o => o.L).length;
    if (!rows.length && clean && clean.ok) { rows = clean.rows; ps = rows.map(r => ({ L: r.pulseL, R: r.pulseR, RU: r.pulseRU, LI: r.pulseLI })); }
    if (!rows.length) return fail('Tracciato non trovato nella foto.');
    // 1.6.2: consiglio (non blocca la lettura) quando le linee spesse della griglia sono così scure da entrare nella traccia
    if (gridDark >= 8) warnings.push('Griglia molto scura o marcata nella foto (luce fredda o scarsa?): le linee spesse vengono separate dalla traccia in automatico; se le misure non convincono rifai la foto con luce bianca diffusa, senza ombre.');

    // 7) impulsi di taratura → guadagno
    const pulses = rows.map((r, i) => ({ r, p: ps[i] && (pulseRight ? ps[i].RU : ps[i].L) }));
    const hs = pulses.filter(o => o.p).map(o => o.p.h / pxmm);
    let gain = gainSet, pulseMm = null;
    if (hs.length) {
      pulseMm = median(hs);
      const g = [5, 10, 20].reduce((a, b) => Math.abs(b - pulseMm) < Math.abs(a - pulseMm) ? b : a);
      // 1.4.1 (sicurezza): il guadagno si cambia rispetto a quello impostato solo con un impulso riconosciuto in
      // ≥ 2 righe e altezza entro ±10% di 5/20 mm; un falso «impulso» su uno screenshot senza taratura
      // (4,6 mm) portava il guadagno a 5 mm/mV → ampiezze raddoppiate, falsa IVS (segnalazione 17/11)
      const sure = g === gainSet || (!(clean && clean.ok && clean.nL < 3) && hs.length >= 2 && Math.abs(pulseMm - g) / g < 0.10);
      if (Math.abs(pulseMm - g) / g < 0.18 && sure) { if (g !== gainSet) warnings.push('Impulso di taratura di ' + pulseMm.toFixed(1) + ' mm: guadagno impostato a ' + g + ' mm/mV.'); gain = g; }
      else if (Math.abs(pulseMm - g) / g < 0.18) warnings.push('Possibile impulso di taratura di ' + pulseMm.toFixed(1) + ' mm (' + g + ' mm/mV?) non confermato: mantenuto il guadagno impostato di ' + gainSet + ' mm/mV. Se il tracciato è registrato a ' + g + ' mm/mV impostalo nella scheda ECG.');
      else warnings.push('Impulso di taratura di ' + pulseMm.toFixed(1) + ' mm (atteso 10 mm): calibrazione o foto non frontale da verificare.');
    } else warnings.push('Impulso di taratura non trovato: calibrazione solo dalla griglia.');

    // 1.8.0: la parte finale (derivazioni, misure, qualità) si esegue sulla traccia della 1.7.x e su quella del nuovo tracciatore
    // consapevole della griglia (ecgtrace.js); resta la lettura più coerente (readScore)
    const warn0 = warnings.slice();
    const gain0 = gain, pulse0 = pulseMm;
    const finish = (rows, pulses, rect, traceInfo, gain, pulseMm) => {
    const warnings = gain === gain0 ? warn0.slice() : warn0.filter(w => !/mpulso di taratura/.test(w));
    // 8) profilo e derivazioni
    let prof = PROFILES[profKey];
    if (profKey === 'auto') {
      const n = rows.length;
      prof = n >= 11 ? PROFILES.std12x1 : n >= 6 ? (rows.some(r => (r.ext.x1 - r.ext.x0) / pxmm > 0) && guessColumns(rows, pxmm) === 4 ? PROFILES.std3x4r3 : PROFILES.std6x2) : n === 4 ? PROFILES.std3x4r : n === 3 ? PROFILES.std3x4 : null;
      if (!prof) { warnings.push('Righe trovate: ' + n + '. Formato non riconosciuto: seleziona il profilo dell\'apparecchio.'); prof = PROFILES.std6x2; }
    }
    if (rows.length < prof.righe) warnings.push('Righe trovate ' + rows.length + ' su ' + prof.righe + ' attese per il profilo scelto.');
    let leads = {}, overlay = [], segs = [], limLeads = [];
    let rhythmPts = null, rhythmName = null;
    // inizio comune delle derivazioni: fine degli impulsi (mediana), altrimenti inizio della traccia
    const pEnds = pulseRight ? [] : pulses.filter(o => o.p).map(o => o.p.xEnd);
    const startX = pEnds.length ? median(pEnds) + pxmm * 1.2 : null;
    const rEnds = pulseRight ? pulses.filter(o => o.p).map(o => o.p.xStart) : [];
    const endX = rEnds.length ? median(rEnds) - pxmm * 0.8 : null;
    let forcedX = {}; // 1.9.4: battiti accettati nel consenso grazie ai battiti deboli (per colonna)
    const pass = hints => {
    leads = {}; overlay = []; segs = []; limLeads = []; rhythmPts = null; rhythmName = null;
    rows.slice(0, prof.mappa.length).forEach((r, ri) => {
      const pu = pulses[ri] && pulses[ri].p;
      const names = prof.mappa[ri];
      const totMm = 10 * speed; // 10 s per riga
      let xs, xe, w;
      if (pulseRight) {
        // taratura a fine riga: la riga termina all'impulso e dura 10 s
        xe = Math.min(r.ext.x1, (pu ? pu.xStart - pxmm * 0.8 : endX !== null ? endX : r.ext.x1));
        // il "piede" dell'impulso può attaccarsi alla fine della traccia: la riga finisce al primo spazio vuoto
        // (≥ 0,4 mm) entro gli ultimi 4 mm prima dell'impulso
        { const g = Math.max(2, Math.round(pxmm * 0.4)); let run = 0; for (let x = Math.round(xe); x > xe - pxmm * 4 && x > 0; x--) { if (!r.cols[x]) { run++; if (run >= g) { xe = x + run - 1; let k = Math.round(xe); while (k > 0 && !r.cols[k]) k--; xe = k; break; } } else run = 0; } }
        xe -= pxmm * 0.3;
        xs = Math.max(r.ext.x0 + pxmm * 0.2, xe - totMm * pxmm);
        w = (xe - xs) / names.length;
      } else {
        xs = pu ? pu.xEnd + pxmm * 1.2 : startX !== null ? startX : Math.max(r.xStart, r.ext.x0) + pxmm * 0.5;
        xe = Math.min(r.ext.x1, xs + totMm * pxmm) - pxmm * 0.3;
        w = names.length === 1 ? xe - xs : (totMm * pxmm) / names.length;
      }
      names.forEach((nm, ci) => {
        const mg = pulseRight ? 1.4 : 1.0; // con l'impulso a destra l'inizio della riga è stimato: margine maggiore
        const a = xs + ci * w + (ci ? pxmm * mg : 0), b = Math.min(xe, xs + (ci + 1) * w - (ci < names.length - 1 ? pxmm * mg : 0));
        const pts = r.pts.filter(p => p[0] >= a && p[0] <= b);
        segs.push({ name: nm, x0: a, x1: b, y: r.y, ci, ri });
        overlay.push({ t: 'label', x: a + pxmm, y: r.y - pxmm * 9, s: nm.replace('*', '') });
        if (nm.endsWith('*')) { if (!rhythmPts) { rhythmPts = pts; rhythmName = nm.replace('*', '') + ' (striscia)'; } return; }
        if (pts.length < pxmm * 20 || leads[nm]) return;
        let L = S.analyzeLead(pts, pxmm, speed, gain, { smooth: 5, jSharp: true, ink: !!traceInfo, pxMs: 1000 / speed / (pxmm / upK) });
        // 1.5.0 – BATTITI DI CONSENSO anche per la MISURA: se la derivazione ha riconosciuto meno QRS di quelli
        // sincroni delle altre derivazioni della stessa colonna, i QRS si cercano alle ascisse di consenso
        if (hints && hints[ci] && hints[ci].length >= 2) {
          const good0 = L.beats.filter(bt => bt.complete).length;
          const hx = hints[ci].map(x => x + offOf(nm)).filter(x => x >= a + pxmm * 2 && x <= b - pxmm * 2);
          // 1.5.8 (caso 18: V2 con QRS piccolo e T alta, «battiti» riconosciuti sulle onde T): conta solo i battiti
          // ALLINEATI ai QRS sincroni (± 2 mm = 80 ms); se sono meno dell'80% si rianalizza sulle ascisse di consenso
          const aligned = L.beats.filter(bt => bt.complete && hx.some(x => Math.abs(L.toX(bt.c) * pxmm - x) <= pxmm * 2)).length;
          // 1.9.4: rilettura anche se manca un battito accettato nel consenso grazie ai battiti deboli (extrasistole larga)
          const missF = (forcedX[ci] || []).map(x => x + offOf(nm)).some(x => x >= a + pxmm * 2 && x <= b - pxmm * 2 && !L.beats.some(bt => Math.abs(L.toX(bt.c) * pxmm - x) <= pxmm * 2));
          if (hx.length >= 2 && (good0 < hx.length * 0.8 || aligned < hx.length * 0.8 || missF)) {
            const L2 = S.analyzeLead(pts, pxmm, speed, gain, { smooth: 5, jSharp: true, ink: !!traceInfo, pxMs: 1000 / speed / (pxmm / upK), hintX: hx.map(x => x / pxmm) });
            const g2 = L2.beats.filter(bt => bt.complete).length;
            if (g2 > good0 || (aligned < good0 * 0.8 && g2 >= good0)) { L = L2; L.consenso = true; }
          }
        }
        L.cov = coverage(r.cols, a, b);
        leads[nm] = L;
        L.marks.forEach(mk => {
          overlay.push({ t: 'j', x: mk.j * pxmm, y: -mk.jy * pxmm / (10 / gain) });
          overlay.push({ t: 'base', x0: (mk.on - 3) * pxmm, x1: mk.on * pxmm, y: -mk.base * pxmm / (10 / gain) });
        });
        // 1.3.0: tracce fuse con la riga vicina nel QRS → R (lato alto) / S (lato basso) = limite inferiore
        const usedB = L.beats.filter(b => b.complete); const bb = usedB.length ? usedB : L.beats;
        let mR = 0, mS = 0;
        bb.forEach(b => { const xa = Math.floor(L.toX(b.on) * pxmm), xb = Math.ceil(L.toX(b.off) * pxmm); let f = 0; for (let x = Math.max(0, xa); x <= Math.min(outW - 1, xb); x++) f |= (r.merged ? r.merged[x] : 0); if (f & 1) mR++; if (f & 2) mS++; });
        L.rLim = bb.length > 0 && mR >= bb.length / 2; L.sLim = bb.length > 0 && mS >= bb.length / 2;
        // ST misurato solo sui battiti con il punto J lontano (> 1,5 mm) da colonne fuse
        if (r.merged && (mR || mS)) {
          // battiti con colonne fuse nel QRS: punto J (e quindi ST, ST60, QRS) non affidabile
          const okB = bb.filter(b => { const xa = L.toX(b.on) * pxmm - pxmm, xb = L.toX(b.off) * pxmm + pxmm * 1.5; for (let x = Math.max(0, Math.floor(xa)); x <= Math.min(outW - 1, Math.ceil(xb)); x++) if (r.merged[x]) return false; return true; });
          let useB = okB;
          // 1.6.1 (segnalazione di Cimox 30/11: ECG normale ELI 280 «non conclusivo», ST non letto in V2, V3, V4, V6, aVR):
          // con voltaggi precordiali alti le R/S toccano la riga vicina in TUTTI i battiti e lo ST veniva scartato in
          // blocco. La traccia si ferma al punto di contatto (R/S = valore minimo «≥»), ma il punto J, il tratto ST
          // (J → J+100 ms) e la linea di base PR restano separati: se le colonne fuse sono SOLO nel corpo del QRS lo ST
          // si misura su questi battiti, purché coerente (≥ 2 battiti, J e J+60 entro 0,5 mm tra loro)
          if (!okB.length) {
            const clean = (a, b) => { for (let x = Math.max(0, Math.floor(a)); x <= Math.min(outW - 1, Math.ceil(b)); x++) if (r.merged[x]) return false; return true; };
            const nb = bb.filter(b => { const on = L.toX(b.on) * pxmm, off = L.toX(b.off) * pxmm; return clean(on - pxmm * 3, on - pxmm * 0.3) && clean(off - pxmm * 0.5, off + pxmm * 2.5); });
            const sp = k => { const v = nb.map(b => b[k]).filter(v => v != null && isFinite(v)); return v.length >= 2 ? Math.max.apply(null, v) - Math.min.apply(null, v) : 99; };
            if (nb.length >= 2 && sp('st') <= 0.5 && sp('st60') <= 0.5) { useB = nb; L.stCore = true; }
          }
          const md = k => { const v = useB.map(b => b[k]).filter(v => v != null && isFinite(v)); return v.length ? median(v) : null; };
          if (okB.length < bb.length) { L.st = md('st'); L.st60 = md('st60'); L.qrs = md('qrs'); L.stLim = L.st === null; }
        }
        // punti usati per R e S (battito più vicino alla mediana): base, apice R, nadir S – trascinabili nell'app
        const kB = bb.length ? bb.slice().sort((p, q) => Math.abs(p.R - L.R) - Math.abs(q.R - L.R))[0] : null;
        if (kB) {
          const yPx = v => -v * pxmm / (10 / gain);
          let sI = kB.rI; for (let k = Math.max(kB.on, kB.rI); k <= kB.off; k++) if (L.sig[k] < L.sig[sI]) sI = k;
          const rawR = kB.rI >= 0 ? (L.raw || L.sig)[kB.rI] : null;
          const bx = L.toX(kB.on) * pxmm;
          if (L.R) overlay.push({ t: 'apex', lead: nm, k: 'r', x: L.toX(kB.rI) * pxmm, y: yPx(rawR != null ? rawR : L.sig[kB.rI]), bx, by: yPx(kB.base), lim: L.rLim });
          if (L.S) overlay.push({ t: 'apex', lead: nm, k: 's', x: L.toX(sI) * pxmm, y: yPx(L.sig[sI]), bx, by: yPx(kB.base), lim: L.sLim });
        }
        // 1.3.3: pochi battiti analizzabili rispetto a quelli attesi (FC dalle derivazioni vicine) → misure
        // della derivazione non affidabili: niente valori proposti (evita ST/R fittizi da tracce intrecciate)
        L.durS = (b - a) / pxmm / speed;
        if (L.unrel) limLeads.push(nm + ' (battiti non riconosciuti)');
        if (L.rLim || L.sLim || L.stLim) limLeads.push(nm + (L.rLim ? ' (R)' : '') + (L.sLim ? ' (S)' : '') + (L.stLim ? ' (ST non misurabile)' : ''));
      });
    });
    };
    pass(null);
    /* 1.6.2 – SFASAMENTO ORIZZONTALE TRA LE RIGHE (prospettiva residua: foto 19 con il foglio inclinato, QRS di aVF ~6 mm
       a sinistra di quelli di I nella foto raddrizzata). Le derivazioni della stessa colonna sono simultanee: lo
       spostamento di ogni riga si stima per correlazione dell'«attività» della traccia (corse verticali = tratti ripidi
       dei QRS) con la riga di riferimento, regolarizzato con una retta in funzione di y; serve ai battiti di consenso. */
    const segOff = {};
    {
      const actOf = (r, x0, x1) => { const n = Math.max(0, Math.round(x1) - Math.round(x0)); const a = new Float32Array(n); for (let i = 0; i < n; i++) { const c = r.cols[Math.round(x0) + i]; a[i] = c ? Math.min(c[1] - c[0], pxmm * 3) : 0; } return boxBlur1D(a, n, Math.max(1, Math.round(pxmm * 0.4))); };
      const byC = {}; segs.forEach(sg => { if (!sg.name.endsWith('*')) (byC[sg.ci] = byC[sg.ci] || []).push(sg); });
      Object.keys(byC).forEach(ci => {
        const list = byC[ci]; if (list.length < 3) return;
        const x0 = Math.max.apply(null, list.map(s => s.x0)), x1 = Math.min.apply(null, list.map(s => s.x1));
        const M = Math.round(pxmm * 10); if (x1 - x0 < pxmm * 40) return;
        const acts = list.map(s => actOf(rows[s.ri], x0 + M, x1 - M));
        const tot = acts.map(a => a.reduce((t, v) => t + v, 0));
        const ref = tot.indexOf(Math.max.apply(null, tot));
        const pts = [];
        list.forEach((s, k) => {
          if (k === ref) { pts.push([s.y, 0, 1]); return; }
          const A = actOf(rows[s.ri], x0, x1), B = acts[ref]; let best = 0, bl = 0, b2 = 0;
          for (let lag = -M; lag <= M; lag++) { let sum = 0; for (let i = 0; i < B.length; i++) sum += B[i] * A[i + M + lag]; if (sum > best) { b2 = best; best = sum; bl = lag; } }
          const nrm = Math.sqrt(B.reduce((t, v) => t + v * v, 0) * A.reduce((t, v) => t + v * v, 0)) || 1;
          if (best / nrm > 0.3) pts.push([s.y, bl, best / nrm]);
        });
        if (pts.length < 3) return;
        // retta offset = a + b·y (minimi quadrati pesati)
        let sw = 0, sy = 0, so = 0, syy = 0, syo = 0; pts.forEach(([y, o, w]) => { sw += w; sy += w * y; so += w * o; syy += w * y * y; syo += w * y * o; });
        const den = sw * syy - sy * sy; if (Math.abs(den) < 1e-6) return;
        const b = (sw * syo - sy * so) / den, a0 = (so - b * sy) / sw;
        const res = pts.map(([y, o]) => Math.abs(o - (a0 + b * y)));
        const span = Math.abs(b * (Math.max.apply(null, list.map(s => s.y)) - Math.min.apply(null, list.map(s => s.y))));
        if (span < pxmm * 1.5 || median(res) > pxmm * 1.5) return;
        const refY = list[ref].y;
        list.forEach(s => { segOff[s.name] = b * (s.y - refY); });
        if (opts.debug) console.log('sfasamento righe col', ci, 'mm/riga', list.map(s => s.name + ' ' + (segOff[s.name] / pxmm).toFixed(1)).join(', '));
      });
    }
    const offOf = nm => segOff[nm] || 0;
    // 1.5.0: ascisse (px) dei QRS sincroni per colonna (≥ 2 derivazioni, almeno il 40% di quelle lette)
    let consX = null;
    const hints = (() => {
      const byCol = {};
      const weakC = {};
      segs.forEach(sg => { const L = leads[sg.name]; if (!L) return; (byCol[sg.ci] = byCol[sg.ci] || []).push(L.beats.map(bt => L.toX(bt.c) * pxmm - offOf(sg.name))); (weakC[sg.ci] = weakC[sg.ci] || []).push((L.weakX || []).map(xm => xm * pxmm - offOf(sg.name))); });
      const out = {}; let need = false;
      Object.keys(byCol).forEach(ci => {
        const list = byCol[ci]; if (list.length < 3) return;
        const ev = []; list.forEach((xs, li) => xs.forEach(x => ev.push({ x, li }))); ev.sort((p, q) => p.x - q.x);
        const cl = []; ev.forEach(e => { const c = cl[cl.length - 1]; if (c && e.x - c.x0 <= pxmm * 3 && !c.l.has(e.li)) { c.xs.push(e.x); c.l.add(e.li); } else cl.push({ x0: e.x, xs: [e.x], l: new Set([e.li]) }); });
        const minL = Math.max(2, Math.ceil(list.length * 0.4));
        const acc = [];
        cl.filter(c => c.l.size >= minL).sort((p, q) => q.l.size - p.l.size).forEach(c => { const x = median(c.xs); if (acc.every(u => Math.abs(u - x) >= pxmm * 6.25)) acc.push(x); });
        /* 1.9.4 (Daily ECG 34: extrasistole ventricolare larga delle periferiche forte solo in III e aVL, debole – 13–30%
           dell'energia dei QRS sinusali – in I, II, aVR, aVF → esclusa dal consenso e poi persa in tutte le derivazioni riletto
           con i suggerimenti): un gruppo FORTE in ≥ 2 derivazioni è accettato se, contando i battiti deboli simultanei (± 3 mm)
           delle altre derivazioni, raggiunge il consenso + 1, e solo fuori dalla zona della T dei battiti accettati
           (≥ 360 ms dopo, ≥ 200 ms prima: un'onda T sincrona non diventa un battito). */
        const wk = weakC[ci] || [], msPx = 1000 / speed / pxmm;
        // 1.9.5 (Daily ECG 35, extrasistole interpolata forte nella sola aVL e debole in II, III, aVF): basta anche UNA
        // derivazione forte se i battiti deboli simultanei sono ≥ 3 (stessa soglia complessiva: consenso + 1)
        cl.filter(c => c.l.size >= 1 && c.l.size < minL).forEach(c => {
          const x = median(c.xs); let nW = 0;
          wk.forEach((xs, li) => { if (!c.l.has(li) && xs.some(w => Math.abs(w - x) <= pxmm * 3)) nW++; });
          const libero = acc.every(u => { const dt = (x - u) * msPx; return dt >= 360 || dt <= -200; });
          if (libero && (c.l.size >= 2 || nW >= 3) && c.l.size + nW >= minL + 1) { acc.push(x); (forcedX[ci] = forcedX[ci] || []).push(x); if (list.some(xs => !xs.some(v => Math.abs(v - x) <= pxmm * 2))) need = true; if (opts.debug) console.log('consenso col', ci, 'battito forte in', c.l.size, '+ deboli', nW, 'a', Math.round(x * msPx), 'ms'); }
        });
        acc.sort((p, q) => p - q);
        out[ci] = acc;
        if (list.some(xs => xs.length < acc.length * 0.8)) need = true;
      });
      consX = out;
      return need ? out : null;
    })();
    if (hints && !opts.noHints) pass(hints);
    /* 1.6.2 – BATTITI ECTOPICI (caso 20: ritmo sinusale con 2 extrasistoli ventricolari in 10 s → R/S «variabili» in quasi
       tutte le derivazioni, ST scartato, P non riconosciute, falso «ritardo aspecifico»). Sui QRS sincroni di ogni colonna
       (≥ 2 derivazioni): battito PREMATURO (RR precedente < 85% della mediana) seguito da PAUSA (RR successivo > 108%) =
       battito ectopico; ventricolare se il QRS è diverso (ampiezze o durata) dai battiti di base nella maggioranza delle
       derivazioni. I battiti ectopici sono esclusi dalle misure di ogni derivazione e dalla ricerca delle onde P. */
    const ectopic = { times: {}, n: 0, nV: 0, nS: 0 };
    {
      const byCol = {};
      segs.forEach(sg => { const L = leads[sg.name]; if (!L) return; const oMs = offOf(sg.name) / pxmm / speed * 1000; (byCol[sg.ci] = byCol[sg.ci] || []).push({ nm: sg.name, L, ts: L.beats.map(b => L.toX(b.c) / speed * 1000 - oMs) }); });
      // 1.8.5 (Daily ECG 31): battiti di consenso di TUTTE le colonne calcolati prima, per poter cercare la pausa che segue
      // un'extrasistole caduta come ULTIMO battito di una colonna nel primo battito della colonna successiva (formati 6×2 e
      // 3×4 in sequenza temporale: le ascisse della pagina sono continue nel tempo)
      const colAcc = {};
      Object.keys(byCol).forEach(ci => {
        const list = byCol[ci]; if (list.length < 3) return;
        const ev = []; list.forEach((o, li) => o.ts.forEach(t => ev.push({ t, li }))); ev.sort((a, b) => a.t - b.t);
        const cl = []; ev.forEach(e => { const c = cl[cl.length - 1]; if (c && e.t - c.ts[0] <= 110 && !c.l.has(e.li)) { c.ts.push(e.t); c.l.add(e.li); } else cl.push({ ts: [e.t], l: new Set([e.li]) }); });
        const accN = []; cl.filter(c => c.l.size >= Math.max(2, Math.ceil(list.length * 0.4))).sort((a, b) => b.l.size - a.l.size).forEach(c => { const t = median(c.ts); if (accN.every(u => Math.abs(u.t - t) >= 250)) accN.push({ t, n: c.l.size }); });
        accN.sort((a, b) => a.t - b.t);
        const ends = list.map(o => { const sg = segs.find(x => x.name === o.nm); return sg ? (sg.x1 / pxmm / speed * 1000 - offOf(o.nm) / pxmm / speed * 1000) : null; }).filter(v => v !== null);
        colAcc[ci] = { acc: accN.map(a => a.t), end: ends.length ? median(ends) : null };
        ectopic.colAcc = colAcc; // 1.9.3: battiti di consenso per l'RR di base N–N
        if (opts.debug) console.log('ect col', ci, 'fine', colAcc[ci].end && Math.round(colAcc[ci].end), list.map(o => o.nm + ':' + o.ts.map(Math.round).join('/')).join(' '));
      });
      Object.keys(byCol).forEach(ci => {
        const list = byCol[ci]; if (list.length < 3) return;
        const ev = []; list.forEach((o, li) => o.ts.forEach(t => ev.push({ t, li }))); ev.sort((a, b) => a.t - b.t);
        const cl = []; ev.forEach(e => { const c = cl[cl.length - 1]; if (c && e.t - c.ts[0] <= 110 && !c.l.has(e.li)) { c.ts.push(e.t); c.l.add(e.li); } else cl.push({ ts: [e.t], l: new Set([e.li]) }); });
        const accN = []; cl.filter(c => c.l.size >= Math.max(2, Math.ceil(list.length * 0.4))).sort((a, b) => b.l.size - a.l.size).forEach(c => { const t = median(c.ts); if (accN.every(u => Math.abs(u.t - t) >= 250)) accN.push({ t, n: c.l.size }); });
        accN.sort((a, b) => a.t - b.t); if (accN.length < 4) return;
        const acc = accN.map(a => a.t), supp = accN.map(a => a.n);
        const rr = []; for (let i = 1; i < acc.length; i++) rr.push(acc[i] - acc[i - 1]);
        const md = median(rr);
        if (opts.debug) console.log('ect col', ci, 'battiti', acc.map(Math.round).join(','), 'supporto', supp.join(','), 'RR', rr.map(Math.round).join(','));
        const ect = [], fullC = {};
        // pausa compensatoria completa (prematuro + pausa ≈ 2 RR di base): tipica dell'extrasistole ventricolare
        for (let i = 1; i < acc.length - 1; i++) { const pre = acc[i] - acc[i - 1], post = acc[i + 1] - acc[i]; if (pre < md * 0.85 && post > md * 1.08 && post - pre > md * 0.3 && supp[i] >= Math.max(3, Math.ceil(list.length * 0.6))) { ect.push(acc[i]); fullC[acc[i]] = Math.abs(pre + post - 2 * md) <= md * 0.12; } }
        /* 1.8.5 (Daily ECG 31: extrasistole ventricolare come ULTIMO battito della colonna delle periferiche, a 0,45 s dalla
           fine della colonna; non riconosciuta perché la ricerca richiedeva un battito successivo nella stessa colonna):
           l'ultimo battito della colonna è un'extrasistole candidata se è chiaramente prematuro (RR precedente < 75% della
           mediana), è sincrono in ≥ 3 derivazioni (≥ 50%), dista ≥ 200 ms dalla fine della colonna (niente frammenti di
           bordo) ed è seguito da una pausa: primo battito della colonna successiva a > 108% della mediana oppure, se non c'è,
           nessun battito fino alla fine della colonna per > 108% della mediana. Viene dichiarata SOLO se il QRS è diverso dai
           battiti di base (ventricolare); altrimenti non si esclude nulla. */
        const lastOnly = {};
        {
          const iL = acc.length - 1, tL = acc[iL], preL = tL - acc[iL - 1], cA = colAcc[ci] || {}, cEnd = cA.end;
          const nxCol = colAcc[+ci + 1], nx = nxCol ? nxCol.acc.find(t => t > tL + 200) : undefined;
          const post = nx !== undefined ? nx - tL : null;
          const pausa = post !== null ? post > md * 1.08 : (cEnd !== null && cEnd !== undefined && cEnd - tL > md * 1.08);
          if (preL < md * 0.75 && supp[iL] >= Math.max(3, Math.ceil(list.length * 0.5)) && cEnd != null && cEnd - tL >= 200 && pausa && !ect.length) {
            ect.push(tL); lastOnly[tL] = true; fullC[tL] = post !== null && Math.abs(preL + post - 2 * md) <= md * 0.15;
            if (opts.debug) console.log('  ectopico candidato a fine colonna', Math.round(tL), 'pre', Math.round(preL), 'post', post === null ? '-' : Math.round(post), 'fine colonna', Math.round(cEnd));
          }
        }
        /* 1.9.5 (Daily ECG 35, ELI 280 «ritmo sinusale con occasionali extrasistoli ventricolari»): EXTRASISTOLE VENTRICOLARE
           INTERPOLATA nella colonna delle periferiche (accoppiamento ~590 ms, battito sinusale successivo dopo ~610 ms con PR
           allungato per conduzione retrograda occulta nel nodo AV, poi RR accorciato ~780 ms): nessuna pausa compensatoria →
           non riconosciuta dalla regola «prematuro + pausa». Candidato interpolato se: accoppiamento < 75% e ciclo successivo
           < 85% dell'RR di riferimento, la loro somma (il ciclo sinusale che «contiene» l'extrasistole) è 0,9–1,45 × RR e, se
           c'è il ciclo seguente, somma + ciclo seguente ≈ 2 RR (± 15%: le P sinusali restano in orario, l'allungamento del PR
           si recupera nel ciclo successivo); accoppiamento ≥ 400 ms e ≥ 90% del QT dei battiti di base (mai il picco della T
           scambiato per un battito), sincrono in ≥ 3 derivazioni (≥ 50%). RR di riferimento = mediana dei cicli della colonna
           non adiacenti al candidato, coerente (± 15%) con il gruppo più numeroso di cicli simili (± 10%) di tutte le colonne.
           Dichiarato SOLO se il QRS è ventricolare: diverso in ≥ 75% dei confronti, oppure in ≥ 2/3 con un QRS AMPIO
           (≥ 3 mm e ≥ 60% del QRS di base) in ≥ 2 derivazioni (le extrasistoli piccole in I/aVR non devono bastare a
           scartarla; un'onda U o un artefatto piccolo non diventano un'extrasistole). */
        const interp = {};
        {
          const allRR = []; Object.keys(colAcc).forEach(k => { const a = colAcc[k].acc || []; for (let j = 1; j < a.length; j++) allRR.push(a[j] - a[j - 1]); });
          let refG = null, nG = 0;
          allRR.forEach(x => { const c = allRR.filter(y => Math.abs(y - x) <= x * 0.1); if (c.length > nG) { nG = c.length; refG = median(c); } });
          if (nG < 3 || nG < allRR.length * 0.3) refG = null;
          const qtB = []; list.forEach(o => o.L.beats.forEach(b => { if (b.qt > 0) qtB.push(b.qt); }));
          const qtBase = qtB.length >= 3 ? median(qtB) : 400;
          for (let i = 1; i < acc.length - 1; i++) {
            if (ect.indexOf(acc[i]) >= 0) continue;
            const pre = rr[i - 1], post = rr[i], S = pre + post, nx = i + 1 < rr.length ? rr[i + 1] : null;
            const oth = rr.filter((x, k) => k < i - 1 || k > i + 1);
            const ref = oth.length ? median(oth) : refG; if (ref == null) continue;
            if (refG != null && Math.abs(ref - refG) > refG * 0.15) continue;
            if (!oth.length && refG == null) continue;
            const ok = pre >= Math.max(400, qtBase * 0.9) && pre < ref * 0.75 && post < ref * 0.85 && S >= ref * 0.9 && S <= ref * 1.45 &&
              (nx === null ? S <= ref * 1.15 : Math.abs(S + nx - 2 * ref) <= ref * 0.15) && supp[i] >= Math.max(3, Math.ceil(list.length * 0.5));
            if (opts.debug && pre < ref * 0.75) console.log('  interpolata?', Math.round(acc[i]), 'pre', Math.round(pre), 'post', Math.round(post), 'succ', nx === null ? '-' : Math.round(nx), 'RR rif', Math.round(ref), 'globale', refG && Math.round(refG), 'QT', Math.round(qtBase), 'supporto', supp[i], ok);
            if (ok) { ect.push(acc[i]); interp[acc[i]] = true; }
          }
          ect.sort((a, b) => a - b);
        }
        /* 1.9.3 (Daily ECG 34, ELI 280 «ritmo sinusale con frequenti extrasistoli ventricolari»: nella colonna delle
           precordiali battiti N–EV–N–EV–N con accoppiamento 560–580 ms e pausa 1010–1030 ms): con più di 1/3 di battiti
           prematuri la colonna veniva scartata («bigeminismo/FA: non si escludono battiti») → extrasistoli non dichiarate e
           QRS/ST delle extrasistoli mescolati alle misure di V1–V6 (R alta senza S in V3 → falsa distorsione terminale).
           BIGEMINISMO accettato solo se: battiti prematuri ALTERNATI ai battiti di base (indici i, i+2, …), accoppiamenti e
           pause coerenti (max ≤ 1,2 × min), accoppiamento < 80% della pausa, al massimo metà dei battiti, e QRS
           VENTRICOLARE in tutti (sotto); nella FA e nella TA a conduzione variabile i cicli non alternano in modo regolare
           e il QRS non cambia (casi 10 e 17 invariati). */
        let bigem = false;
        if (ect.length > acc.length * 0.34) {
          const idx = ect.map(t => acc.indexOf(t));
          const pres = idx.map(i => acc[i] - acc[i - 1]), posts = idx.map(i => acc[i + 1] - acc[i]);
          const coer = a => Math.max.apply(null, a) <= Math.min.apply(null, a) * 1.2;
          bigem = ect.length >= 2 && ect.length <= Math.ceil(acc.length / 2) && !Object.keys(lastOnly).length &&
            idx.every((i, k) => k === 0 || i - idx[k - 1] === 2) && coer(pres) && coer(posts) && Math.max.apply(null, pres) < Math.min.apply(null, posts) * 0.8;
          if (opts.debug) console.log('  bigeminismo?', bigem, 'accoppiamenti', pres.map(Math.round).join('/'), 'pause', posts.map(Math.round).join('/'));
          if (!bigem) return; // FA / TA a conduzione variabile / battiti mal riconosciuti: non si escludono battiti
        }
        if (!ect.length) return;
        // morfologia: per ogni derivazione confronto del battito ectopico con la mediana dei battiti di base
        const cls = {};
        ect.forEach(te => {
          let diff = 0, nCmp = 0, big = 0;
          list.forEach(o => {
            const k = o.ts.findIndex(t => Math.abs(t - te) <= 110); if (k < 0) return;
            const be = o.L.beats[k]; const base = o.L.beats.filter((b, j) => j !== k && !ect.some(u => Math.abs(o.ts[j] - u) <= 110));
            if (base.length < 2) return; nCmp++;
            const mR = median(base.map(b => b.R || 0)), mS = median(base.map(b => b.S || 0)), mQ = median(base.map(b => b.qrs || 0));
            if (Math.abs((be.R || 0) - mR) > Math.max(2.5, 0.4 * mR) || Math.abs((be.S || 0) - mS) > Math.max(2.5, 0.4 * mS) || (be.qrs || 0) > mQ + 30) diff++;
            if (Math.max(Math.abs(be.R || 0), Math.abs(be.S || 0)) >= Math.max(3, 0.6 * Math.max(Math.abs(mR), Math.abs(mS)))) big++;
          });
          // ventricolare: QRS diverso in ≥ 75% delle derivazioni, o in ≥ 50% con pausa compensatoria completa;
          // sopraventricolare: QRS uguale (≤ 1 derivazione diversa) e chiaramente prematuro; altrimenti incerto (non dichiarato:
          // un battito mal riconosciuto in una foto con tracce sovrapposte non deve diventare un'extrasistole – caso 14)
          const preI = acc.indexOf(te) > 0 ? te - acc[acc.indexOf(te) - 1] : md;
          const vent = nCmp >= 3 && (diff >= nCmp * 0.75 || (fullC[te] && diff >= nCmp * 0.5));
          const sopra = !vent && nCmp >= 3 && diff <= 1 && preI < md * 0.8;
          if (opts.debug) console.log('  ectopico', Math.round(te), 'confronti', nCmp, 'diversi', diff, 'ampi', big, 'pausa compensatoria', !!fullC[te], interp[te] ? 'interpolato' : '', vent ? 'ventricolare' : sopra ? 'sopraventricolare' : 'incerto');
          cls[te] = { vent, sopra, nCmp, diff, big };
        });
        // 1.9.3: il bigeminismo vale solo se TUTTI i battiti prematuri hanno QRS ventricolare
        if (bigem && !ect.every(te => cls[te] && cls[te].vent)) { if (opts.debug) console.log('  bigeminismo scartato: QRS non ventricolare in tutti'); return; }
        ect.forEach(te => {
          const { vent, sopra, nCmp, diff, big } = cls[te];
          // 1.9.5: interpolata con QRS diverso in ≥ 2/3 dei confronti e ampio in ≥ 2 derivazioni → ventricolare
          if (interp[te] && !vent && nCmp >= 3 && diff >= 2 && diff >= nCmp * 0.66 && big >= 2) { cls[te].vent = true; ectopic.n++; ectopic.nV++; ectopic.nI = (ectopic.nI || 0) + 1; return; }
          // 1.8.5: il candidato a fine colonna vale solo come extrasistole ventricolare (QRS diverso in ≥ 75% dei confronti)
          // 1.9.5: lo stesso per l'extrasistole interpolata (senza pausa: solo se il QRS è chiaramente ventricolare)
          if ((lastOnly[te] || interp[te]) && !(nCmp >= 3 && diff >= nCmp * 0.75)) { lastOnly[te] = 'no'; return; }
          ectopic.n++; if (vent) ectopic.nV++; else if (sopra) ectopic.nS++;
          if (interp[te]) ectopic.nI = (ectopic.nI || 0) + 1;
        });
        if (bigem) ectopic.bigem = true;
        for (let k = ect.length - 1; k >= 0; k--) if (lastOnly[ect[k]] === 'no') ect.splice(k, 1);
        if (!ect.length) return;
        ectopic.times[ci] = ect;
        if (opts.debug) console.log('battiti ectopici col', ci, ect.map(t => Math.round(t)).join(','), 'RR mediano', Math.round(md));
      });
      // esclusione dalle misure delle derivazioni (le mediane si ricalcolano sui battiti di base)
      segs.forEach(sg => {
        const L = leads[sg.name], et = ectopic.times[sg.ci]; if (!L || !et || !et.length) return;
        const oMs = offOf(sg.name) / pxmm / speed * 1000;
        const isE = b => et.some(u => Math.abs(L.toX(b.c) / speed * 1000 - oMs - u) <= 110);
        const keep = L.beats.filter(b => !isE(b)); if (keep.length === L.beats.length || keep.length < 2) return;
        L.beatsEct = L.beats.filter(isE); L.beats = keep;
        const good = keep.filter(b => b.complete), use = good.length ? good : keep;
        const pick = k => { const v = use.map(b => b[k]).filter(v => v !== null && v !== undefined && isFinite(v)); return v.length ? median(v) : null; };
        ['R', 'S', 'Q', 'rpt', 'rW', 'qW', 'Rp', 'sW', 'st', 'st60', 'T', 'qrs', 'qt', 'prDep', 'stTP', 'tSym', 'tArea', 'tW50', 'tUp', 'tDown', 'qPP', 'rsI', 'ttfp', 'vi', 'vt', 'iDur', 'iAmp'].forEach(k => { L[k] = pick(k); });
        L.n = use.length;
      });
    }
    // ritmo: striscia dedicata, altrimenti la riga indicata dal profilo (es. II + V2 nell'ELI 280)
    let rhythm = null;
    const RR = [];
    let pInfo = null, pLead = null;
    const rhythmSources = [];
    if (rhythmPts) rhythmSources.push({ pts: rhythmPts, name: rhythmName });
    else {
      const ri = (prof.ritmo || [1])[0]; const r = rows[ri];
      if (r) prof.mappa[ri].forEach(nm => { const sg = segs.find(s => s.name === nm); if (sg) rhythmSources.push({ pts: r.pts.filter(p => p[0] >= sg.x0 && p[0] <= sg.x1), name: nm, ci: sg.ci, x0: sg.x0, x1: sg.x1 }); });
    }
    // 1.5.6 (caso 16 sul telefono: «ritmo non classificato», RR 588–1088 ms con ritmo sinusale regolare): nella riga
    // del ritmo (II a bassi voltaggi) un QRS perso o una T contata come QRS rendeva l'RR irregolare e le P incoerenti.
    // Si rianalizza la riga con i QRS SINCRONI delle altre derivazioni della stessa colonna (consenso) e si tiene la
    // lettura con RR più regolari / P più coerenti
    const relVar = a => { if (!a || a.rr.length < 2) return 9; const v = a.rr.slice().sort((p, q) => p - q); const md = v[v.length >> 1]; return (v[Math.floor(v.length * 0.9)] - v[Math.floor(v.length * 0.1)]) / md; };
    let stripL = null; // 1.6.0: striscia del ritmo per la Visualizzazione
    // 1.6.2: battiti ectopici esclusi dalla ricerca delle onde P (nessuna P sinusale prima di un'extrasistole ventricolare)
    const dropEct = (L, src) => { const et = src.ci != null ? ectopic.times[src.ci] : null; if (!L || !et || !et.length) return L; const oMs = offOf(src.name) / pxmm / speed * 1000; const keep = L.beats.filter(b => !et.some(u => Math.abs(L.toX(b.c) / speed * 1000 - oMs - u) <= 110)); return keep.length >= 2 && keep.length < L.beats.length ? Object.assign({}, L, { beats: keep }) : L; };
    rhythmSources.forEach((src, k) => {
      let L = S.analyzeLead(src.pts, pxmm, speed, gain, { smooth: 5, jSharp: true, ink: !!traceInfo, pxMs: 1000 / speed / (pxmm / upK) });
      if (k === 0 && rhythmPts) stripL = L;
      L = dropEct(L, src);
      let rr = S.analyzeRhythm(L);
      const hx = consX && src.ci != null && consX[src.ci] ? consX[src.ci].map(x => x + offOf(src.name)).filter(x => x >= src.x0 + pxmm * 2 && x <= src.x1 - pxmm * 2) : null;
      if (hx && hx.length >= 3) {
        const L2 = dropEct(S.analyzeLead(src.pts, pxmm, speed, gain, { smooth: 5, jSharp: true, ink: !!traceInfo, pxMs: 1000 / speed / (pxmm / upK), hintX: hx.map(x => x / pxmm) }), src);
        const rr2 = S.analyzeRhythm(L2);
        // per le P si tiene la lettura con P presenti e PR più coerente; gli RR irregolari della riga sono corretti
        // più sotto con i QRS sincroni (consenso) se questi sono regolari
        const sc = a => !a ? -1 : (a.pPresenti ? 1000 - (a.prSpread || 0) : 0) - relVar(a) * 10;
        // una lettura «di ripiego» non deve mai creare da sola un BAV I: P accettate solo con PR 100–200 ms (caso 11:
        // PR 229 letto vs 190 stampato; caso 10: onde F del flutter prese per P)
        const prOk = a => a && a.pPresenti && a.pr >= 100 && a.pr <= 200;
        const better = rr2 && (!rr || (rr.pPresenti ? sc(rr2) > sc(rr) + 1 && prOk(rr2) : prOk(rr2) || (!rr2.pPresenti && relVar(rr2) < relVar(rr) - 0.05)));
        if (opts.debug) console.log('ritmo consenso', src.name, rr ? relVar(rr).toFixed(2) + '/' + rr.pPresenti + '/' + rr.prSpread : '-', rr2 ? relVar(rr2).toFixed(2) + '/' + rr2.pPresenti + '/' + rr2.prSpread : '-', better ? 'usato' : 'non usato');
        if (better) { L = L2; rr = rr2; }
      }
      // 1.6.2 (caso 19 alla risoluzione originale: «BAV I, PR 321 ms» da 2 soli battiti riconosciuti in II): onde P
      // accettate solo se riconosciute in ≥ 3 battiti
      if (rr && rr.pPresenti && rr.nP != null && rr.nP < 3) rr = Object.assign({}, rr, { pPresenti: false, pr: null });
      if (rr) { RR.push.apply(RR, rr.rr); if (k === 0 || (rr.pPresenti && rr.pr >= 100 && rr.pr <= 200 && rr.prSpread != null && rr.prSpread <= 30 && !(pInfo && pInfo.pPresenti))) { pInfo = rr; pLead = L; pInfo.src = src.name; /* 1.5.6: P cercate anche nella 2ª derivazione della riga del ritmo se mancano nella 1ª */ if (opts.debug) console.log('ritmo', src.name, JSON.stringify({ pr: rr.pr, prSpread: rr.prSpread, pkSpread: rr.pkSpread, nP: rr.nP, nB: L.beats.length })); } L.marks.forEach(mk => overlay.push({ t: 'r', x: mk.r * pxmm, y: -mk.ry * pxmm / (10 / gain) })); }
    });
    // 1.4.0: BATTITI DI CONSENSO – nel 6×2 (e nel 3×4) le derivazioni della stessa colonna sono registrate in
    // contemporanea: un QRS vero compare alla stessa ascissa (± 70 ms) in più derivazioni; battiti persi in una
    // derivazione (traccia sottile) o onde T contate come QRS in un'altra non cambiano la FC
    const cons = (() => {
      const byCol = {};
      segs.forEach(sg => { const L = leads[sg.name]; if (!L) return; const key = sg.ci; const oMs = offOf(sg.name) / pxmm / speed * 1000; const ms = i => L.toX(i) / speed * 1000 - oMs, cut = 2 * 2; const allB = L.beatsEct ? L.beats.concat(L.beatsEct).sort((p, q) => p.c - q.c) : L.beats; (byCol[key] = byCol[key] || []).push(allB.map(b => ({ t: ms(b.c), on: ms(b.on) + cut, off: ms(b.off) - cut, unrel: !!L.unrel }))); });
      const allRR = [], consBeats = []; let nCols = 0;
      Object.keys(byCol).forEach(ck => { const list = byCol[ck];
        if (list.length < 2) return;
        const ev = []; list.forEach((ts, li) => ts.forEach(b => ev.push({ t: b.t, li, b })));
        ev.sort((a, b) => a.t - b.t);
        const cl = []; ev.forEach(e => { const c = cl[cl.length - 1]; if (c && e.t - c.ts[0] <= 110 && !c.l.has(e.li)) { c.t1 = e.t; c.ts.push(e.t); c.bs.push(e.b); c.l.add(e.li); } else cl.push({ t1: e.t, ts: [e.t], bs: [e.b], l: new Set([e.li]) }); });
        // scelta greedy: prima i gruppi presenti in più derivazioni; periodo refrattario 250 ms (onde T o S
        // contate come battito in alcune derivazioni non entrano); gruppi di una sola derivazione ignorati
        const acc = [];
        cl.filter(c => c.l.size >= 2).sort((a, b) => b.l.size - a.l.size).forEach(c => { const t = median(c.ts); if (acc.every(u => Math.abs(u.t - t) >= 250)) acc.push({ t, c }); });
        acc.sort((a, b) => a.t - b.t);
        const bt = acc.map(a => a.t);
        // durata GLOBALE del QRS (come gli elettrocardiografi): dal 2° inizio più precoce alla 2ª fine più tardiva
        // tra le derivazioni simultanee (≥ 3 derivazioni affidabili)
        acc.forEach(a => { const bs = a.c.bs.filter(b => !b.unrel); if (bs.length < 3) return; const on = bs.map(b => b.on).sort((p, q) => p - q), off = bs.map(b => b.off).sort((p, q) => q - p); consBeats.push({ t: a.t, qrs: off[1] - on[1], on: on[1], n: bs.length, ci: ck }); });
        for (let i = 1; i < bt.length; i++) allRR.push(bt[i] - bt[i - 1]);
        nCols++;
      });
      return allRR.length >= 3 ? { rr: allRR, med: median(allRR), nCols, beats: consBeats } : null;
    })();
    // FC robusta: mediana degli RR di tutte le derivazioni (ogni derivazione = 2,5–10 s)
    const leadRR = [];
    // 1.6.2: con i battiti ectopici esclusi dalle misure, gli RR si calcolano comunque su TUTTI i battiti (nessun RR doppio)
    Object.values(leads).forEach(L => { const p = (L.beatsEct ? L.beats.concat(L.beatsEct) : L.beats).map(bt => bt.c).sort((a, b) => a - b); for (let i = 1; i < p.length; i++) leadRR.push((p[i] - p[i - 1]) * 2); });
    RR.forEach(v => leadRR.push(v));
    const rrMed = leadRR.length ? median(leadRR.filter(v => v > 240 && v < 2400)) : null;
    if (RR.length || rrMed) {
      // RR anomali (battito non rilevato o doppio conteggio) esclusi dalla valutazione della regolarità
      const clean = arr => { const md = median(arr); return arr.filter(v => v > md * 0.6 && v < md * 1.6); };
      let useRR = RR.length >= 2 ? clean(RR) : clean(leadRR);
      if (useRR.length < 2) useRR = RR.length >= 2 ? RR : leadRR;
      if ((RR.length >= 2 ? RR : leadRR).length - useRR.length > 0) warnings.push('Alcuni battiti non sono stati riconosciuti con certezza: verifica FC e regolarità sul tracciato.');
      // 1.3.4: con ≥ 3 RR della riga del ritmo si usa la loro mediana (prima: mediana di tutte le derivazioni →
      // RR medio fuori dall'intervallo min–max mostrato, es. 965 ms con min 934 – max 944)
      let m = useRR.length >= 3 ? median(useRR) : (rrMed || useRR.reduce((a, b) => a + b, 0) / useRR.length);
      // 1.4.0: la riga del ritmo non concorda con i battiti di consenso (battiti persi o T contate come QRS)
      if (cons && Math.abs(cons.med - m) / cons.med > 0.08) {
        warnings.push('FC: la riga del ritmo (' + Math.round(60000 / m) + '/min) non concorda con i QRS sincroni delle altre derivazioni (' + Math.round(60000 / cons.med) + '/min): proposta la seconda, verificala sul tracciato.');
        m = cons.med; useRR = clean(cons.rr); if (useRR.length < 2) useRR = cons.rr;
      } else if (cons && cons.rr.length >= 6 && useRR.length < 3) {
        // 1.5.7: riga del ritmo con pochi QRS riconosciuti (bassi voltaggi, caso 17) → RR dai QRS sincroni di tutte le
        // derivazioni (necessari anche per riconoscere la FA dagli RR)
        useRR = clean(cons.rr); if (useRR.length < 2) useRR = cons.rr.slice(); m = median(useRR);
      } else if (cons && cons.rr.length >= 4 && relVar({ rr: cons.rr }) <= 0.12 && (relVar({ rr: useRR }) > 0.15 || useRR.some(v => Math.abs(v - cons.med) > cons.med * 0.25))) {
        // 1.5.6: riga del ritmo irregolare ma QRS sincroni regolari → battito perso/in più nella riga del ritmo
        useRR = clean(cons.rr); if (useRR.length < 2) useRR = cons.rr;
      }
      const pr = pInfo && pInfo.pPresenti ? pInfo.pr : null;
      // 1.6.2: le extrasistoli si dichiarano solo su un ritmo con onde P riconosciute (ritmo sinusale di base): nel flutter/
      // nella TA a conduzione variabile e nella FA i cicli «prematuri» non sono extrasistoli (caso 10)
      const ectOk = ectopic.n && pInfo && pInfo.pPresenti;
      rhythm = { rr: useRR, rrMean: m, hr: 60000 / m, rrVar: useRR.length >= 3 ? pctl(useRR, 0.9) - pctl(useRR, 0.1) : 0, pPresenti: pInfo ? pInfo.pPresenti : false, pSrc: pInfo ? pInfo.src : null, pr, prSpread: pInfo ? pInfo.prSpread : null, pkSpread: pInfo ? pInfo.pkSpread : null, pDur: pInfo && pInfo.pPresenti ? pInfo.pDur : null, lead: rhythmSources.map(s => s.name).join(' + '), ectopic: ectOk ? ectopic.n : 0, pvc: ectOk ? ectopic.nV : 0, esv: ectOk ? ectopic.nS : 0, bigem: !!(ectOk && ectopic.bigem), interp: ectOk ? ectopic.nI || 0 : 0 };
      // 1.6.2: con extrasistoli l'RR di base esclude il battito prematuro e la pausa che lo segue (RR entro ± 15% dell'RR
      // del ritmo già stimato: mai un RR di base costruito su battiti persi, caso 20 alla risoluzione originale)
      /* 1.9.3 (Daily ECG 34, bigeminismo nelle precordiali): l'RR «del ritmo» mescolava cicli sinusali (790–800 ms) e pause
         post-extrasistoliche (1010–1030 ms) → mediana 1007 ms, FC 60 invece di 74–75. Prima scelta: i soli intervalli N–N
         dei battiti di consenso (nessuno dei due battiti ectopico), entro ± 15% della loro mediana; altrimenti la regola 1.6.2 */
      let nnDone = false;
      if (ectOk && ectopic.colAcc) {
        const nn = [];
        Object.keys(ectopic.colAcc).forEach(ci => { const a = ectopic.colAcc[ci].acc || [], et = ectopic.times[ci] || []; const isE = t => et.some(u => Math.abs(u - t) <= 110); for (let i = 1; i < a.length; i++) if (!isE(a[i]) && !isE(a[i - 1])) nn.push(a[i] - a[i - 1]); });
        if (nn.length >= 2) { const near = (a, c) => a.filter(v => v > c * 0.85 && v < c * 1.15); let base = near(nn, median(nn)); if (base.length >= 2) base = near(base, median(base)); if (base.length >= 2) { rhythm.rr = base; rhythm.rrMean = median(base); rhythm.hr = 60000 / rhythm.rrMean; rhythm.rrVar = pctl(base, 0.9) - pctl(base, 0.1); nnDone = true; } }
      }
      if (!nnDone && ectOk && cons && cons.rr.length >= 4) { const base = cons.rr.filter(v => v > m * 0.85 && v < m * 1.15); if (base.length >= 3) { rhythm.rr = base; rhythm.rrMean = median(base); rhythm.hr = 60000 / rhythm.rrMean; rhythm.rrVar = pctl(base, 0.9) - pctl(base, 0.1); } }
    }
    if (rrMed) Object.keys(leads).forEach(k => {
      const L = leads[k]; const exp = (L.durS || 0) * 1000 / rrMed;
      const good = L.beats.filter(bt => bt.complete).length;
      if (exp >= 3 && good < Math.max(2, exp * 0.45)) {
        L.unrel = true; L.st = L.st60 = L.T = L.R = L.S = L.Q = null; L.stLim = L.rLim = L.sLim = true;
        warnings.push('Derivazione ' + k + ': riconosciuti solo ' + good + ' battiti su ~' + Math.round(exp) + ' (tracce intrecciate o disturbate): ampiezze e ST non proposti, misurali con gli strumenti «Onda» e «ST».');
      }
    });
    let GQ = null;
    // 1.5.8: BATTITI ANOMALI (caso 18, 3×4: 2–3 battiti per colonna; il primo/ultimo battito tagliato dal bordo della
    // colonna o da un artefatto ha QRS 240 ms e ST misurato sulla T). Durata globale di riferimento = mediana dei QRS
    // di tutti i battiti completi; i battiti con QRS > max(1,5×, +50 ms) sono esclusi dalle misure della derivazione
    { const allQ = []; Object.values(leads).forEach(L => { if (!L.unrel) L.beats.forEach(bt => { if (bt.complete && bt.qrs > 0) allQ.push(bt.qrs); }); });
      const gQ = allQ.length >= 6 ? median(allQ) : null; GQ = gQ;
      if (gQ) Object.keys(leads).forEach(k => {
        const L = leads[k]; if (L.unrel) return;
        const lim = Math.max(1.5 * gQ, gQ + 50);
        const okB = L.beats.filter(bt => bt.complete && bt.qrs <= lim), all = L.beats.filter(bt => bt.complete);
        if (okB.length && okB.length < all.length) {
          const md = q => { const v = okB.map(bt => bt[q]).filter(x => x != null && isFinite(x)); return v.length ? median(v) : null; };
          L.beatsAll = L.beats; L.beats = L.beats.filter(bt => !bt.complete || bt.qrs <= lim); L.outl = all.length - okB.length;
          L.st = md('st'); L.st60 = md('st60'); L.T = md('T'); L.stRobust = true; // R/S/Q restano le mediane di tutti i battiti (controllo di Einthoven invariato)
          if (gQ < 110) { L.qrs = md('qrs'); L.qt = md('qt'); } // durata ricalcolata solo con QRS globale stretto (nei BBB i battiti larghi sono veri: caso 15)
        }
      }); }
    /* 1.7.0 – PUNTO J GLOBALE CON QRS LARGO (richiesta A di Cimox: Smith-Sgarbossa automatico con BBS o ritmo
       stimolato). Negli elettrocardiografi il punto J è comune alle 12 derivazioni (fine del QRS globale). Con QRS
       largo nelle derivazioni a basso voltaggio o con la parte finale del QRS piatta la fine del QRS letta nella
       singola derivazione cadeva DENTRO il QRS (es. aVR del BBS sintetico: J a 52 ms, ST −1,5 mm → falso Barcellona).
       Per ogni battito i battiti simultanei della stessa colonna (± 110 ms) danno la fine globale del QRS (2ª fine più
       tardiva tra le derivazioni con QRS ≥ 3 mm); se la fine della singola derivazione è più precoce di > 16 ms, ST e
       ST60 si rimisurano al punto J globale. Solo con QRS globale ≥ 120 ms (con QRS stretto resta la misura validata). */
    const jGlobL = [];
    if (GQ != null && GQ >= 120) {
      const byCol = {};
      segs.forEach(sg => { const L = leads[sg.name]; if (!L || L.unrel) return; (byCol[sg.ci] = byCol[sg.ci] || []).push({ nm: sg.name, L, oMs: offOf(sg.name) / pxmm / speed * 1000 }); });
      Object.values(byCol).forEach(list => {
        if (list.length < 3) return;
        const ev = [];
        list.forEach(o => o.L.beats.forEach(bt => { if (!bt.complete) return; const ms = i => o.L.toX(i) / speed * 1000 - o.oMs; ev.push({ o, bt, t: ms(bt.c), off: ms(bt.off), amp: (bt.R || 0) + (bt.S || 0) }); }));
        ev.sort((a, b) => a.t - b.t);
        const cl = []; ev.forEach(e => { const c = cl[cl.length - 1]; if (c && e.t - c.t0 <= 110 && !c.es.some(x => x.o === e.o)) c.es.push(e); else cl.push({ t0: e.t, es: [e] }); });
        cl.forEach(c => {
          const rel = c.es.filter(e => e.amp >= 3); if (rel.length < 3) return;
          const offs = rel.map(e => e.off).sort((p, q) => q - p), gOff = offs[1];
          c.es.forEach(e => {
            const dMs = gOff - e.off; if (!(dMs > 16 && dMs <= 160)) return;
            const L = e.o.L, j = e.bt.off + Math.round(dMs * speed / 1000 / L.dxmm);
            if (j + 30 >= L.sig.length) return;
            e.bt.stJ0 = e.bt.st; e.bt.st = L.sig[j] - e.bt.base; e.bt.st60 = L.sig[j + 30] - e.bt.base; e.bt.jGlob = true;
            if (jGlobL.indexOf(e.o.nm) < 0) jGlobL.push(e.o.nm);
          });
        });
      });
      jGlobL.forEach(k => { const L = leads[k]; const bb = L.beats.filter(bt => bt.complete && bt.st != null); if (!bb.length) return; L.st = median(bb.map(bt => bt.st)); const v6 = bb.map(bt => bt.st60).filter(v => v != null && isFinite(v)); L.st60 = v6.length ? median(v6) : L.st60; L.jGlob = true; });
      if (jGlobL.length) warnings.push('QRS largo: punto J globale (fine del QRS nelle derivazioni simultanee) usato per lo ST in ' + jGlobL.join(', ') + '.');
    }
    /* 1.8.0 – PUNTO J DELLE PERIFERICHE E LEGGE DI EINTHOVEN (QRS stretto): in III, aVR, aVL o aVF a basso voltaggio la fine del
       QRS può essere letta DENTRO il QRS (nadir della piccola S finale) e lo ST si discosta di oltre 0,5 mm dal valore atteso da
       I e II (III = II − I; aVF = II − I/2; aVL = I − II/2; aVR = −(I + II)/2). Si rimisura J alla fine del QRS dei battiti
       simultanei di I e II e il nuovo valore si accetta solo se rispetta l'identità (scarto ≤ 0,35 mm). */
    if (traceInfo && GQ != null && GQ < 120) {
      const sv = k => { const L = leads[k]; return L && !L.unrel && !L.stLim && L.st != null && isFinite(L.st) ? L.st : null; }, a = sv('I'), b = sv('II');
      const sgOf = {}; segs.forEach(sg => { sgOf[sg.name] = sg; });
      if (a != null && b != null && sgOf.I && sgOf.II && sgOf.I.ci === sgOf.II.ci) {
        const exp = { III: b - a, aVF: b - a / 2, aVL: a - b / 2, aVR: -(a + b) / 2 }, msOf = (k, i) => leads[k].toX(i) / speed * 1000 - offOf(k) / pxmm / speed * 1000;
        Object.keys(exp).forEach(k => {
          const L = leads[k], v = sv(k); if (v == null || Math.abs(v - exp[k]) <= 0.5 || !sgOf[k] || sgOf[k].ci !== sgOf.I.ci) return;
          const nw = [];
          L.beats.forEach(bt => {
            if (!bt.complete || bt.st == null) return; const t = msOf(k, bt.c);
            const off = ['I', 'II'].map(q => { const m = leads[q].beats.filter(x => x.complete && Math.abs(msOf(q, x.c) - t) <= 80); return m.length ? msOf(q, m[0].off) : null; }).filter(x => x != null); if (off.length < 2) return;
            const d = (off[0] + off[1]) / 2 - msOf(k, bt.off); if (d < 6 || d > 60) return;
            const j = bt.off + Math.round(d * speed / 1000 / L.dxmm); if (j + 30 >= L.sig.length) return;
            nw.push({ bt, st: L.sig[j] - bt.base, st60: L.sig[j + 30] - bt.base });
          });
          if (nw.length < 2 || nw.length < 0.6 * L.beats.filter(x => x.complete).length) return;
          const m = median(nw.map(x => x.st)); if (Math.abs(m - exp[k]) > 0.35) return;
          nw.forEach(x => { x.bt.stJ0 = x.bt.st; x.bt.st = x.st; x.bt.st60 = x.st60; x.bt.jGlob = true; });
          L.st = m; L.st60 = median(nw.map(x => x.st60)); L.jGlob = true;
          if (opts.debug) console.log('J di', k, 'dalle simultanee:', v.toFixed(2), '→', m.toFixed(2), 'atteso', exp[k].toFixed(2));
        });
      }
    }
    /* 1.7.0 – R/S CHE TOCCANO LA RIGA VICINA: AMPIEZZA RICOSTRUITA DALLE BRANCHE (richiesta A). Con la traccia fusa con
       la riga vicina la R o la S è un valore minimo («≥»). Le due branche (discendente e ascendente) fuori dalle
       colonne fuse vengono prolungate con una retta (minimi quadrati) fino all'intersezione: ampiezza stimata, solo se
       le rette sono ripide, il punto d'incontro cade nel tratto fuso e l'ampiezza è tra 1 e 2,5 volte il valore minimo.
       Usata SOLO per il rapporto ST/S di Smith-Sgarbossa (come stima dichiarata), mai per altri criteri. */
    const ampEst = (L, bt, side, merged) => {
      const raw = L.raw || L.sig, base = bt.base, fl = side === 's' ? 2 : 1, sg = side === 's' ? -1 : 1;
      const col = i => Math.round(L.toX(i) * pxmm);
      const idx = []; for (let i = bt.on; i <= bt.off; i++) if ((merged[col(i)] || 0) & fl) idx.push(i);
      if (idx.length < 2) return null;
      const a = idx[0], b = idx[idx.length - 1];
      let clip = 0; for (let i = a; i <= b; i++) clip = Math.max(clip, sg * (raw[i] - base));
      if (clip < 3) return null;
      const fit = (i0, i1) => { const P = []; for (let i = i0; i <= i1; i++) { const v = sg * (raw[i] - base); if (v >= 0.2 * clip && v <= 0.92 * clip && !((merged[col(i)] || 0) & fl)) P.push([i, v]); } if (P.length < 4) return null; const n = P.length, mx = P.reduce((s2, p) => s2 + p[0], 0) / n, my = P.reduce((s2, p) => s2 + p[1], 0) / n; let sxx = 0, sxy = 0, syy = 0; P.forEach(p => { sxx += (p[0] - mx) ** 2; sxy += (p[0] - mx) * (p[1] - my); syy += (p[1] - my) ** 2; }); if (!sxx || !syy) return null; const m = sxy / sxx; return { m, c: my - m * mx, r2: sxy * sxy / (sxx * syy) }; };
      const f1 = fit(Math.max(bt.on, a - 25), a - 1), f2 = fit(b + 1, Math.min(bt.off + 10, b + 25));
      if (!f1 || !f2 || f1.m <= 0.15 || f2.m >= -0.15 || f1.r2 < 0.9 || f2.r2 < 0.9) return null;
      const ti = (f2.c - f1.c) / (f1.m - f2.m), yi = f1.m * ti + f1.c;
      if (ti < a - 3 || ti > b + 3 || yi < clip || yi > 2.5 * clip || yi > 45) return null;
      return yi;
    };
    Object.keys(leads).forEach(k => {
      const L = leads[k]; if (L.unrel || !(L.sLim || L.rLim)) return;
      const sg = segs.find(x => x.name === k); const r = sg ? rows[sg.ri] : null; if (!r || !r.merged) return;
      const bb = L.beats.filter(bt => bt.complete);
      ['s', 'r'].forEach(side => {
        if (side === 's' ? !L.sLim : !L.rLim) return;
        const v = bb.map(bt => ampEst(L, bt, side, r.merged)).filter(x => x != null);
        if (v.length >= 1) { L[side + 'Est'] = Math.round(median(v) * 10) / 10; L[side + 'EstN'] = v.length; }
      });
    });
    // 1.7.0 – RITMO STIMOLATO (richiesta A): spike di stimolazione prima del QRS in ≥ 60% dei battiti in ≥ 2 derivazioni
    // con QRS largo (≥ 120 ms). Senza spike visibili nessuna proposta (gli spike possono essere filtrati o invisibili)
    { const sp = Object.keys(leads).filter(k => { const L = leads[k]; const nb = L.beats.length; return !L.unrel && nb >= 2 && (L.nSpike || 0) >= Math.max(2, nb * 0.6); });
      // ≥ 3 derivazioni, di cui ≥ 1 periferica e ≥ 1 precordiale (gli spike sono visibili in più derivazioni; i «denti di
      // sega» delle branche ripide della foto restano in 1–2 derivazioni con S profonde)
      const spOk = sp.length >= 3 && sp.some(k => /^V/.test(k)) && sp.some(k => !/^V/.test(k));
      if (spOk && GQ != null && GQ >= 120) { warnings.push('Spike di stimolazione prima del QRS in ' + sp.join(', ') + ' con QRS largo: possibile ritmo stimolato dal ventricolo (spike esclusi dalle misure).'); }
      var pacedLeads = spOk && GQ != null && GQ >= 120 ? sp : null; if (rhythm && pacedLeads) rhythm.paced = pacedLeads; }
    // ampiezze molto diverse da battito a battito (tracce intrecciate con la riga vicina): valore da verificare
    Object.keys(leads).forEach(k => {
      const L = leads[k]; if (L.unrel) return; const bb = (L.beatsAll || L.beats).filter(bt => bt.complete); if (bb.length < 3) return;
      // 1.8.0 (caso 7: R di V4 28, 29, 29 e 4 mm nell'ultimo battito, tagliato): con il nuovo tracciatore UN solo battito discordante su ≥ 4
      // non rende incerta la mediana se gli altri concordano entro il 12% (o 1,5 mm)
      const sp = q => { let v = bb.map(bt => bt[q]); const md = median(v), rg = a => Math.max.apply(null, a) - Math.min.apply(null, a); if (rg(v) <= Math.max(2.5, 0.5 * md)) return false; if (traceInfo && v.length >= 4) { const f = v.reduce((a, b) => Math.abs(b - md) > Math.abs(a - md) ? b : a); v = v.slice(); v.splice(v.indexOf(f), 1); if (rg(v) <= Math.max(1.5, 0.12 * median(v))) return false; } return true; };
      if (sp('R')) { L.rLim = true; L.rVar = true; } if (sp('S')) { L.sLim = true; L.sVar = true; }
      if (L.rVar || L.sVar) warnings.push('Derivazione ' + k + ': ' + (L.rVar ? 'R' : '') + (L.rVar && L.sVar ? ' e ' : '') + (L.sVar ? 'S' : '') + ' molto diverse da battito a battito: valore incerto, verificalo sul tracciato.');
    });
    const stBad = [];
    // 1.4.0: INDICE DI AFFIDABILITÀ DELLO ST per derivazione: ≥ 3 battiti completi e dispersione (scarto
    // interquartile) di J e J+60 ≤ 0,5 mm; altrimenti lo ST non viene proposto (n.m.)
    Object.keys(leads).forEach(k => {
      const L = leads[k]; if (L.unrel || L.stLim) return;
      const bb = L.beats.filter(bt => bt.complete && bt.st != null && isFinite(bt.st));
      const iqr = q => { const v = bb.map(bt => bt[q]).filter(x => x != null && isFinite(x)); return v.length >= 3 ? pctl(v, 0.75) - pctl(v, 0.25) : null; };
      const d0 = iqr('st'), d6 = iqr('st60');
      L.stRel = bb.length >= 3 && d0 !== null && d0 <= 0.5 && (d6 === null || d6 <= 0.6);
      // 1.6.2 (caso 19): R/S variabili tra i battiti per un difetto della traccia (apice sottile perso nella maschera, linea
      // della griglia accanto alla R) ma J e J+60 coerenti in ≥ 4 battiti (IQR ≤ 0,5/0,6 mm) → ST affidabile (le ampiezze
      // restano «da verificare»); prima lo ST veniva scartato e la scheda Infarto diventava «Non conclusivo»
      // non se lo ST «scende» da J a J+60 di oltre 0,6 mm: punto J probabilmente sulla fine della R/S (falso STE in V5–V6
      // del caso 19 a 2200 px)
      // (non con QRS largo: nel BBS/BBDx lo ST è secondario e i valori dalla foto con R/S variabili danno falsi Sgarbossa – caso 14)
      if (L.stRel && (L.rVar || L.sVar) && bb.length >= 4 && GQ != null && GQ < 120 && L.st != null && !(L.st60 != null && L.st - L.st60 > 0.6)) L.stRobust = true;
      // 1.5.8: un solo battito pulito (gli altri tagliati dal bordo della colonna o da artefatti) con QRS di durata
      // coerente con quella globale: ST accettato ma segnalato «da un solo battito» (meglio di un falso negativo)
      if (!L.stRel && bb.length === 1 && GQ && GQ < 120 && !(/^V[1-4]$/.test(k) && bb[0].st <= -0.5) && bb[0].qrs >= 0.6 * GQ && bb[0].qrs <= 1.4 * GQ && L.outl) { L.stRel = true; L.stOne = true; L.st = bb[0].st; L.st60 = bb[0].st60; }
      // 1.5.8: formato 3×4 (2,5 s per colonna, 2–3 battiti): due battiti concordi (J ± 0,5 mm, J+60 ± 0,6 mm) bastano
      if (!L.stRel && bb.length === 2 && Math.abs(bb[0].st - bb[1].st) <= 0.5 && (bb[0].st60 == null || bb[1].st60 == null || Math.abs(bb[0].st60 - bb[1].st60) <= 0.6)) L.stRel = true;
      if (!L.stRel) {
        // 1.5.8: prima di scartare lo ST si misura sul BATTITO MEDIANO (battiti allineati sul QRS): accettato se i
        // singoli battiti, misurati allo stesso punto J, sono coerenti (IQR J ≤ 0,6 mm, J+60 ≤ 0,8 mm) – caso 18
        // non con QRS larghi (BBS/BBDx: ST secondario, rapporti ST/S instabili dalla foto – caso 14, falso Sgarbossa)
        const mb = S.medianBeat && GQ != null && GQ < 120 ? S.medianBeat(L, { cut: 2, ink: !!traceInfo, pxMs: 1000 / speed / (pxmm / upK) }) : null;
        if (opts.debug) console.log('medianBeat', k, mb && JSON.stringify({ st: +mb.st.toFixed(2), st60: mb.st60 != null ? +mb.st60.toFixed(2) : null, d: mb.dSt, d6: mb.dSt60, nB: mb.nB, qrs: mb.qrs }));
        // sottoslivellamenti in V1–V4 NON recuperati (BBDx con QRS sottostimato dalla foto, caso 4: falso OMI posteriore)
        if (mb && !(/^V[1-4]$/.test(k) && mb.st <= -0.5) && mb.nB >= 2 && mb.dSt != null && mb.dSt <= 0.6 && (mb.dSt60 == null || mb.dSt60 <= 0.8) && mb.qrs >= 50 && mb.qrs <= 200) {
          L.st = mb.st; L.st60 = mb.st60; if (mb.T != null) L.T = mb.T; L.stRel = true; L.stMed = true; L.stRobust = true; L.stLim = false; L.stDisp = mb.dSt;
          if (L.mbQrs == null) L.mbQrs = mb.qrs;
        } else { L.stLim = true; L.stDisp = d0; stBad.push(k); }
      }
    });
    const stMedL = Object.keys(leads).filter(k => leads[k].stMed);
    if (stMedL.length) warnings.push('ST misurato sul battito mediano (battiti allineati sul QRS) in ' + stMedL.join(', ') + ': verifica J e J+60 sul tracciato.');
    if (stBad.length) warnings.push('ST non proposto in ' + stBad.join(', ') + ': valori di J/J+60 incoerenti tra i battiti o battiti insufficienti (misuralo con lo strumento «ST»).');
    // 1.7.0: QRS globale misurato nelle derivazioni SENZA onda J (Macfarlane 2015: la durata del QRS si misura dove non
    // c'è notch/slurring terminale, che altrimenti la allunga e simula un ritardo di conduzione)
    const qrsNoJ = Object.values(leads).filter(l => !l.unrel && !(l.jw > 0)).map(l => l.qrs).filter(v => v);
    const qrsAll = qrsNoJ.length >= 6 ? qrsNoJ : Object.values(leads).filter(l => !l.unrel).map(l => l.qrs).filter(v => v);
    const qtT = Object.keys(leads).filter(k => leads[k].qt && leads[k].T !== null && Math.abs(leads[k].T) >= 1.5).map(k => leads[k].qt);
    const qtAll = qtT.length >= 3 ? qtT : Object.values(leads).map(l => l.qt).filter(v => v);
    // durata globale del QRS dalle derivazioni simultanee: calcolata (cons.beats) ma non ancora applicata
    // (dispersione elevata sulle foto reali: in valutazione per la 1.4.1)
    const glob = { qrs: qrsAll.length ? S.pct(qrsAll, 0.75) : null, qt: qtAll.length ? median(qtAll) : null, pr: rhythm ? rhythm.pr : null, p: rhythm ? rhythm.pDur : null };
    /* 1.8.0 – INTERVALLI GLOBALI (come negli elettrocardiografi: dall'inizio più precoce alla fine più tardiva tra le derivazioni
       simultanee; Kligfield 2007). Applicati solo alla traccia del nuovo tracciatore (derivazioni allineate): per ogni battito dei
       QRS sincroni inizio = 2° più precoce, fine della T = 2ª più tardiva (derivazioni con |T| ≥ 1 mm); QRS = media tra il valore
       per derivazione (75° percentile) e la durata massima globale. Taratura su 21 tracciati con le misure stampate: QRS da
       −8 a 0 ms di errore medio, QT da −20 a −4 ms. Con QRS largo il PR si misura fino all'inizio globale del QRS (nel BBS
       l'inizio in II è tardivo: PR sovrastimato, falsi BAV I) */
    if (traceInfo) {
      const ev = []; segs.forEach(sg => { const L = leads[sg.name]; if (!L || L.unrel) return; const o = offOf(sg.name) / pxmm / speed * 1000, ms = i => L.toX(i) / speed * 1000 - o; L.beats.forEach(b => { if (b.complete && (b.R || 0) + (b.S || 0) >= 1.5) ev.push({ n: sg.name, t: ms(b.c), on: ms(b.on) + 4, off: ms(b.off) - 4, te: b.tEnd != null && Math.abs(b.T) >= 1 ? ms(b.tEnd) : null, jw: L.jw > 0 }); }); });
      ev.sort((p, q) => p.t - q.t); const cl = []; ev.forEach(e => { const c = cl[cl.length - 1]; if (c && e.t - c[0].t <= 110 && !c.some(x => x.n === e.n)) c.push(e); else cl.push([e]); });
      const g = cl.filter(c => c.length >= 4), q1 = [], tq = [], dP = [], rN = pInfo && pInfo.src ? pInfo.src : 'II';
      g.forEach(c => { const on = c.map(e => e.on).sort((p, q) => p - q), nj = c.filter(e => !e.jw), off = (nj.length >= 4 ? nj : c).map(e => e.off).sort((p, q) => q - p); /* le derivazioni con onda J non allungano il QRS (Macfarlane 2015) */ q1.push(off[0] - on[0]); const te = c.map(e => e.te).filter(v => v != null).sort((p, q) => q - p); if (te.length >= 3) {
          /* 1.9.4 (revisione dei casi 21–34: QT dalla foto sottostimato in media di 12 ms, fino a −25 ms nei casi 32–33 con QTc
             475 non riconosciuto come lungo): (1) fine della T solo dalle derivazioni con T ampia (|T| ≥ 1,5 mm e ≥ 30% della T
             più ampia della colonna): con T piccole la tangente è quasi orizzontale e la sua intersezione con la linea di base è
             instabile (caso 27: T ≤ 1 mm in II/III/aVF, QT 366–443 ms tra le derivazioni); (2) +25 ms: il metodo della tangente
             anticipa la fine della T rispetto al ritorno alla linea di base usato dagli elettrocardiografi (Postema & Wilde, Curr
             Cardiol Rev 2014;10:287), scarto medio misurato sui casi reali; senza derivazioni con T ampia resta la regola precedente.
             Errore medio rispetto al QT stampato (16 letture, casi 21–34): da 17,6 a 5,5 ms. */
          const tA = c.filter(e => e.te != null).map(e => ({ t: e.te, a: leads[e.n] && leads[e.n].T != null ? Math.abs(leads[e.n].T) : 0 }));
          const mA = tA.reduce((m, x) => Math.max(m, x.a), 0), selT = tA.filter(x => x.a >= Math.max(1.5, 0.3 * mA)).map(x => x.t);
          // +25 ms solo con onde P riconosciute (calibrato sul ritmo sinusale): in FA/flutter la fine della T è già spostata dalle onde atriali (caso 10)
          const kQT = pInfo && pInfo.pPresenti ? 25 : 0;
          tq.push(selT.length ? median(selT) + kQT - on[1] : Math.min(te[1], median(te) + 20) - on[1]); /* regola precedente: mai oltre 20 ms dopo la fine mediana della T (caso 13) */
        }
        const e = c.find(x => x.n === rN); if (e) dP.push(e.on - on[1]); });
      if (g.length >= 4) {
        const q0 = glob.qrs, t0g = glob.qt;
        const nJ = Object.values(leads).filter(l => !l.unrel && l.jw >= 1).length; // con onde J in ≥ 2 derivazioni: durata dalle sole derivazioni senza onda J
        if (q0 != null && pxmm / upK >= 4.5 && nJ < 2) glob.qrs = Math.round(0.7 * q0 + 0.3 * median(q1));
        if (tq.length >= 3) glob.qt = Math.round(median(tq));
        glob.prOnDelay = dP.length >= 3 ? Math.round(median(dP)) : null; // ritardo dell'inizio del QRS nella derivazione delle P rispetto all'inizio globale
        if (glob.pr != null && glob.qrs >= 120 && dP.length >= 3) { const d = median(dP); if (d > 0 && d <= 40) { glob.pr = Math.round(glob.pr - d); if (rhythm) rhythm.pr = glob.pr; } }
        if (opts.debug) console.log('intervalli globali: QRS', q0, '→', glob.qrs, 'QT', t0g, '→', glob.qt, 'PR', glob.pr);
      }
    }
    if (limLeads.length) warnings.push('Tracce sovrapposte alla riga vicina in ' + limLeads.join(', ') + ': ampiezza misurata fino al punto di contatto (di norma un valore minimo, «≥», da verificare). Trascina il punto dell\'apice sul tracciato o misura con lo strumento «Onda R».');
    if (rhythm && rhythm.hr > 120 && glob.qt) warnings.push('FC > 120/min: la P successiva può sovrapporsi alla fine della T e far sovrastimare il QT (fino a ~30 ms): verifica il QT manualmente.');
    // asse: minimi quadrati sulle 6 periferiche (sistema esassiale)
    const ANG = { I: 0, II: 60, III: 120, aVR: -150, aVL: -30, aVF: 90 };
    let sxx = 0, sxy = 0, syy = 0, bx = 0, by = 0, nl = 0;
    Object.keys(ANG).forEach(k => { const L = leads[k]; if (!L || L.R === null) return; const n = (L.R || 0) - (L.S || 0) - (L.Q || 0); const t = ANG[k] * Math.PI / 180, cx = Math.cos(t), cy = Math.sin(t); sxx += cx * cx; sxy += cx * cy; syy += cy * cy; bx += n * cx; by += n * cy; nl++; });
    if (nl >= 3) { const det = sxx * syy - sxy * sxy; if (Math.abs(det) > 1e-6) { const ax = (bx * syy - by * sxy) / det, ay = (by * sxx - bx * sxy) / det; if (Math.hypot(ax, ay) > 0.3) glob.asse = Math.round(Math.atan2(ay, ax) * 180 / Math.PI); } }

    // 1.3.7: CONTROLLO DI COERENZA delle derivazioni (sicurezza). Righe mancanti o derivazioni periferiche che
    // violano le identità di Einthoven/Goldberger (II = I + III; aVR + aVL + aVF = 0; aVR = −(I+II)/2;
    // aVL = (I−III)/2; aVF = (II+III)/2, sul QRS netto R−S) indicano righe slittate o scambiate (foglio
    // incurvato: segnalazioni tracciati 5 e 7) → i valori delle derivazioni non vengono proposti.
    let leadsUnreliable = null;
    if (rows.length < prof.righe) leadsUnreliable = 'trovate ' + rows.length + ' righe su ' + prof.righe + ': l\'assegnazione delle derivazioni non è sicura';
    else {
      // 1.4.0: le derivazioni con ampiezze già segnalate come incerte (R/S variabili, tracce fuse) non entrano nel
      // controllo (un valore incerto non deve far scartare tutte le derivazioni)
      const net = k => { const L = leads[k]; return !L || L.unrel || L.R == null || L.rVar || L.sVar ? null : L.R - Math.abs(L.S || 0); };
      const v = { I: net('I'), II: net('II'), III: net('III'), aVR: net('aVR'), aVL: net('aVL'), aVF: net('aVF') };
      const ids = [[['II', 'I', 'III'], () => v.II - v.I - v.III], [['aVR', 'aVL', 'aVF'], () => v.aVR + v.aVL + v.aVF], [['aVR', 'I', 'II'], () => v.aVR + (v.I + v.II) / 2], [['aVL', 'I', 'III'], () => v.aVL - (v.I - v.III) / 2], [['aVF', 'II', 'III'], () => v.aVF - (v.II + v.III) / 2]];
      let nEv = 0, nKo = 0;
      ids.forEach(([ks, fn]) => { if (ks.some(k => v[k] === null)) return; nEv++; const tol = Math.max(1.5, 0.3 * Math.max.apply(null, ks.map(k => Math.abs(v[k])))); if (Math.abs(fn()) > tol) nKo++; });
      // 1.8.0 (caso 15, BBS): con QRS largo i picchi di R e S delle derivazioni cadono in momenti diversi e R − S non rispetta
      // esattamente Einthoven; l'AREA netta del QRS sì (è lineare) → derivazioni scartate solo se falliscono entrambi i controlli
      if (nEv >= 2 && nKo * 2 > nEv) {
        const ar = k => { const L = leads[k]; if (!L || L.unrel) return null; const a = L.beats.filter(b => b.complete).map(b => { let t = 0; for (let q = b.on; q <= b.off; q++) t += L.sig[q] - b.base; return t * 2 / 40; }); return a.length ? median(a) : null; };
        ['I', 'II', 'III', 'aVR', 'aVL', 'aVF'].forEach(k => { v[k] = v[k] === null ? null : ar(k); });
        let e2 = 0, k2 = 0; ids.forEach(([ks, fn]) => { if (ks.some(k => v[k] === null)) return; e2++; const tol = Math.max(1.5, 0.3 * Math.max.apply(null, ks.map(k => Math.abs(v[k])))); if (Math.abs(fn()) > tol) k2++; });
        if (opts.debug) console.log('Einthoven: ampiezze', nKo + '/' + nEv, 'aree', k2 + '/' + e2, JSON.stringify(v));
        if (e2 >= 2 && k2 * 2 <= e2) nKo = 0;
      }
      if (nEv >= 2 && nKo * 2 > nEv) leadsUnreliable = 'le derivazioni periferiche non rispettano la legge di Einthoven (' + nKo + ' controlli su ' + nEv + '): righe probabilmente slittate o scambiate';
    }
    if (leadsUnreliable) warnings.unshift('DERIVAZIONI NON AFFIDABILI: ' + leadsUnreliable + '. Ampiezze, ST e asse dalla foto NON vengono proposti (solo FC e ritmo): rifai la foto con il foglio ben piatto (senza fogli sovrapposti) oppure misura con gli strumenti.');

    // 9) indice di qualità
    const sh = sharpness(chS, dkS.thr);
    // 1.5.2: il fattore 7/px_mm penalizzava le foto ad ALTA risoluzione (telefoni moderni, foto ridotte a 2600 px →
    // ~9 px/mm): una foto nitida risultava «mossa» (qualità 40, nessuna lettura; segnalazione 27/11). Sopra 7 px/mm
    // non si penalizza più; sotto 7 px/mm resta la compensazione delle immagini piccole.
    const kRes = Math.max(1, 7 / pxmm);
    const sharpN0 = sh.contrast > 0 ? sh.edge / sh.contrast * kRes : 0;
    // 1.3.0: nitidezza direzionale (foto mossa: bordi persi in una sola direzione)
    const sharpD = sh.contrast > 0 ? Math.min(sh.ex, sh.ey) / sh.contrast * kRes : 0;
    const sharpN = Math.min(sharpN0, sharpD);
    // 1.7.0 (caso 22 ingrandito ×2,7 da un'altra app): uno SCREENSHOT (griglia digitale) ingrandito ha bordi morbidi ma
    // isotropi – non è una foto mossa. Con la scala verticale corretta (passo quadrato) la nitidezza scendeva a 0,21 e la
    // lettura veniva rifiutata: per le immagini digitali ad alta risoluzione si accetta 0,15–0,22 (punteggio ridotto)
    const softDig = GRID !== 'rosa' && pxmm >= 7 && sh.dir >= 0.6 && sharpD >= 0.15 && sharpD < 0.22;
    const mossa = !softDig && (sh.dir < 0.5 || sharpD < 0.22);
    const covs = Object.values(leads).map(l => l.cov).filter(v => v != null);
    const cov = covs.length ? median(covs) : 0;
    const Q = [];
    const add = (nome, val, punti, nota) => Q.push({ nome, val, punti, nota });
    add('Nitidezza', sharpN, mossa ? 0 : softDig ? 6 : sharpN >= 0.30 ? 30 : sharpN >= 0.2 ? 18 : sharpN >= 0.14 ? 6 : 0, mossa ? 'foto mossa o sfocata' : softDig ? 'bordi morbidi (immagine digitale ingrandita)' : sharpN >= 0.3 ? 'buona' : sharpN >= 0.2 ? 'accettabile' : 'foto mossa o sfocata');
    const pxO = pxmm / upK, digital = GRID !== 'rosa';
    if (digital) add('Risoluzione', pxO, pxO >= 4.5 ? 20 : pxO >= 3 ? 12 : pxO >= 2.5 ? 5 : 0, pxO.toFixed(1) + ' px/mm' + (upK > 1 ? ' (immagine ingrandita ×' + upK.toFixed(1).replace('.', ',') + ')' : '') + (pxO < 3 ? ' – screenshot troppo piccolo: ingrandisci prima di catturare' : ''));
    else add('Risoluzione', pxO, pxO >= 6 ? 20 : pxO >= 4.5 ? 12 : pxO >= 3.5 ? 5 : 0, pxO.toFixed(1) + ' px/mm' + (upK > 1 ? ' (immagine ingrandita ×' + upK.toFixed(1).replace('.', ',') + ')' : '') + (pxO < 4.5 ? ' (avvicinati)' : ''));
    add('Continuità della traccia', cov, cov >= 0.97 ? 20 : cov >= 0.9 ? 12 : cov >= 0.8 ? 5 : 0, Math.round(cov * 100) + '%');
    add('Righe del tracciato', rows.length, rows.length >= prof.righe ? 10 : 0, rows.length + '/' + prof.righe);
    add('Taratura', pulseMm, pulseMm == null ? 4 : Math.abs(pulseMm - gain) / gain < 0.06 ? 10 : Math.abs(pulseMm - gain) / gain < 0.12 ? 6 : 0, pulseMm == null ? 'impulso non trovato' : 'impulso ' + pulseMm.toFixed(1) + ' mm');
    add('Prospettiva', persp, persp == null ? 5 : persp < 3 ? 10 : persp < 6 ? 6 : 0, persp == null ? 'non valutabile' : persp.toFixed(1) + '% di differenza sx/dx' + (persp >= 6 ? ' (foto non frontale)' : ''));
    let score = Math.round(Q.reduce((a, q) => a + q.punti, 0));
    // derivazioni mancanti: la lettura non può essere "buona" anche se la foto è nitida
    if (rows.length < prof.righe) score = Math.min(score, 74);
    if (leadsUnreliable) score = Math.min(score, 55);
    if (softDig) warnings.push('Immagine digitale ingrandita (bordi della traccia morbidi): lettura eseguita, ma la sensibilità per ST < 1 mm è ridotta. Se possibile carica lo screenshot originale (non uno screenshot dell\'immagine ingrandita) o il PDF.');
    if (mossa) { score = Math.min(score, 40); warnings.unshift('Foto mossa o sfocata (bordi della traccia ' + (sh.dir < 0.5 ? 'trascinati in una direzione' : 'poco definiti') + '): le misure non sono affidabili.'); }
    const level = score >= 75 ? 'buona' : score >= 50 ? 'accettabile' : 'insufficiente';
    if (level === 'insufficiente') warnings.unshift('Qualità insufficiente: rifai la foto (foglio piatto, telefono parallelo, buona luce, niente movimento).');

    // 1.6.0 – TRACCE DIGITALIZZATE per la «Visualizzazione» della schermata iniziale (tipo PMcardio): segnale di ogni
    // derivazione con riga/colonna di origine, più la striscia del ritmo se presente
    let waves = null;
    try {
      if (S.waveOf) {
        waves = { leads: {}, speed, gain };
        segs.forEach(sg => {
          const nm = sg.name; if (nm.endsWith('*') || !leads[nm] || waves.leads[nm]) return;
          const wv = S.waveOf(leads[nm]); if (wv) waves.leads[nm] = Object.assign(wv, { ri: sg.ri, ci: sg.ci });
        });
        if (stripL) { const wv = S.waveOf(stripL); if (wv) waves.strip = Object.assign(wv, { name: rhythmName }); }
        if (!Object.keys(waves.leads).length) waves = null;
      }
    } catch (e) { waves = null; }

    return {
      ok: Object.keys(leads).length > 0, source: 'foto', profile: prof.nome, quality: { score, level, items: Q },
      rotation: (quarter ? 90 : 0) + (flip ? 180 : 0), skew: th, shear: ph - th, pxPerMm: pxmm, ptPerMm: pxmm, persp,
      calMethod: (digital ? 'griglia ' + GRID + ' (immagine digitale/screenshot' + (pulseRight ? ', taratura a fine riga' : '') + ')' : 'griglia della foto') + ' – ' + pxO.toFixed(2) + ' px/mm' + (pulseMm ? ' + impulso ' + pulseMm.toFixed(1) + ' mm' : ''),
      digital, gridColor: GRID, upscale: upK, gridDark, pxOrig: pxO, jGlob: jGlobL,
      speed, gain, layout: profKey === 'auto' ? 'auto: ' + prof.nome : prof.nome, rows: rows.length,
      leads, rhythm, glob, overlay, warnings, leadsUnreliable, trace: traceInfo, machine: {}, textLines: [], rect, waves, ms: Date.now() - t0,
      decurve: dc ? { applied: !!dc.applied, dev: +dc.dev.toFixed(1), n: dc.n, hv: hu ? +(hu.vari * 100).toFixed(1) : null, hv2: hw2 ? +(hw2 * 100).toFixed(1) : null } : null,
      debug: opts.debug ? { dc: dc && dc.tracks, dm: opts.debug === 2 ? dm : undefined, W: outW, H: outH, rows: rows.map(r => ({ y: r.y, th: r.th, pts: opts.debug === 3 ? r.pts : r.pts.filter((p, i) => i % 2 === 0) })), pulses: pulses.map(o => o.p), segs, dkThr: dk.thr, pulsesL, pulsesR, ori } : undefined
    };

    };
    const resA = quick ? null : finish(rows, pulses, rect, null, gain0, pulse0);
    const useClean = clean && (clean.ok || rows.length === 6);
    if (opts.debug && TR) TR.dbg(false);
    if (!quick && (!useClean || (profKey === 'auto' && !clean.ok && !/6×2/.test(resA.profile || '')) || (pulseRight && !(clean.ok && clean.nL >= 3)))) return resA;
    let resB = null;
    try {
      // righe e impulsi dal percorso sull'inchiostro pulito (già nelle coordinate raddrizzate) o, se non regolari, dal precedente
      const Q = clean.Q, own = clean.ok, src = own ? clean.rows.map(r => ({ r, y: r.y, p: r.pulseL ? Object.assign({}, r.pulseL) : null })) : rows.map((r, i) => { const p = pulses[i] && pulses[i].p; return { r, y: r.y, p: p ? Object.assign({}, p, { xStart: Q.toU(p.xStart, r.y), xEnd: Q.toU(p.xEnd, r.y) }) : null }; });
      const pE = src.filter(o => o.p).map(o => o.p.xEnd), sx = pE.length ? median(pE) + pxmm * 1.2 : median(src.map(o => Math.max(o.r.xStart, o.r.ext.x0))) + pxmm * 0.5;
      // impulsi incoerenti con gli altri (> 4 mm dalla mediana): si usa l'inizio comune
      src.forEach(o => { if (o.p && Math.abs(o.p.xEnd + pxmm * 1.2 - sx) > pxmm * 4) o.p = null; });
      const xsOf = o => o.p ? o.p.xEnd + pxmm * 1.2 : sx, half = 5 * speed * pxmm;
      let g2 = gain0, p2 = pulse0;
      { const cp = src.map(o => o.p).filter(Boolean);
        // guadagno dagli impulsi letti senza griglia (caso 24 a 3272 px: linea spessa presa per il plateau → «4,9 mm», 5 mm/mV)
        if (cp.length >= 3) { const m = median(cp.map(o => o.h)) / pxmm, coh = cp.filter(o => Math.abs(o.h / pxmm - m) < m * 0.08).length, g = [5, 10, 20].reduce((a, b) => Math.abs(b - m) < Math.abs(a - m) ? b : a); if (coh >= 3 && Math.abs(m - g) / g < 0.12) { g2 = g; p2 = m; } if (opts.debug) console.log('impulsi sull\'inchiostro pulito', cp.length, m.toFixed(1), 'coerenti', coh, 'guadagno', g2); } }
      const adv = (x, d) => hMap ? hMap.inv(hMap.fwd(x) + d) : x + d; // d px a passo uniforme (tempo) → ascissa sull'immagine
      const T = TR.trace(Q, src.map(o => ({ y: o.y, xS: xsOf(o) - pxmm * 0.8, xE: Math.min(outW - 4, adv(xsOf(o), 2 * half + pxmm)) })), [sx, adv(sx, half)]);
      let W2 = outW, rectB = Q.rect;
      if (hMap) { rectB = hResample(Q.rect, outW, outH, u => hMap.f(u * outW), pxmm); W2 = rectB.width; }
      const uni = q => { // colonne e punti sulla scala dei tempi uniforme
        if (!hMap) return q; const c = new Array(W2).fill(null);
        for (let u = 0; u < W2; u++) { const a = Math.floor(hMap.inv(u)), z = Math.max(a, Math.floor(hMap.inv(u + 1)) - 1); let v = null; for (let x = a; x <= z; x++) { const k = q.cols[x]; if (k) v = v ? [Math.min(v[0], k[0]), Math.max(v[1], k[1])] : k.slice(); } c[u] = v; }
        return Object.assign({}, q, { cols: c, pts: q.pts.map(p => [hMap.fwd(p[0]), p[1]]) });
      };
      const fw = x => hMap ? hMap.fwd(x) : x;
      const nr = src.map((o, i) => { const q = uni(TR.toPoints(T, i)); return Object.assign({}, o.r, { cols: q.cols, pts: q.pts, th: q.th, ext: rowExtent(q.cols, pxmm), merged: new Uint8Array(W2), xStart: fw(xsOf(o)) - pxmm }); });
      const np = src.map((o, i) => ({ r: nr[i], p: o.p && hMap ? Object.assign({}, o.p, { xStart: fw(o.p.xStart), xEnd: fw(o.p.xEnd) }) : o.p }));
      outW = W2;
      resB = finish(nr, np, rectB, { metodo: 'griglia', ms: T.ms, tipici: T.info.tipici, secondo: T.info.alt, battiti: T.info.map(q => q.n + '/' + q.tpl), righe: own ? 'pulite' : 'precedenti' }, g2, p2);
    } catch (e) { if (opts.debug) console.log('ecgtrace', e && e.stack); }
    if (quick) {
      const sq = resB && resB.ok ? readScore(resB) : null;
      if (opts.debug) console.log('percorso rapido', JSON.stringify(sq));
      // QRS largo senza P riconosciute a bassa risoluzione (< 7 px/mm): uno spike di stimolazione è largo 1–2 px e sul percorso
      // dell'inchiostro si confonde con una r sottile → si rilegge anche con la traccia della 1.7.x, che lo riconosce
      const spk = resB && resB.ok && pxmm / upK < 7 && resB.glob && resB.glob.qrs >= 120 && resB.glob.pr == null && !(resB.rhythm && resB.rhythm.paced);
      if (sq && sq.v >= 20 && !sq.ko && !spk) { resB.traceInfo = Object.assign({ usata: 'nuova', punti: [null, sq.v] }, resB.trace); resB.ms = Date.now() - t0; return resB; }
      return analyzePhotoOnce(img0, Object.assign({}, opts, { _noQuick: true }));
    }
    if (!resB || !resB.ok) return resA;
    if (!resA.ok) return resB;
    const sA = readScore(resA), sB = readScore(resB);
    if (opts.debug) console.log('confronto tracce', JSON.stringify(sA), JSON.stringify(sB));
    const pcA = !!(resA.rhythm && resA.rhythm.paced), pcB = !!(resB.rhythm && resB.rhythm.paced);
    const out = pcA !== pcB && pxmm / upK < 7 ? (pcA ? resA : resB) : (opts.trace === 'force' || sB.v >= sA.v || resB.gain !== resA.gain) ? resB : resA;
    out.traceInfo = Object.assign({ usata: out === resB ? 'nuova' : 'precedente', punti: [sA.v, sB.v] }, resB.trace);
    out.ms = Date.now() - t0;
    return out;

    function fail(msg) { return { ok: false, source: 'foto', quality: { score: 0, level: 'insufficiente', items: [] }, warnings: [msg], leads: {}, overlay: [], machine: {}, textLines: [], glob: {}, rhythm: null, ms: Date.now() - t0 }; }
  }
  /* 1.8.0 – COERENZA DI UNA LETTURA (scelta tra la traccia della 1.7.x e quella del nuovo tracciatore): derivazioni senza battiti
     persi, ampiezze ripetibili tra i battiti, ST leggibile, identità di Einthoven/Goldberger */
  function readScore(r) {
    const Ls = Object.values(r.leads || {}); let v = 0, unr = 0, lim = 0, st = 0, sp = 0;
    Ls.forEach(L => {
      if (L.unrel) { unr++; return; }
      if (L.rLim || L.rVar) lim++; if (L.sLim || L.sVar) lim++;
      if (!L.stLim && L.st != null) st++;
      const bb = L.beats.filter(b => b.complete); if (bb.length >= 3) { const c = q => { const a = bb.map(b => b[q]).filter(x => x != null); const m = median(a); return median(a.map(x => Math.abs(x - m))) / Math.max(2, Math.abs(m)); }; sp += Math.min(1, c('R') + c('S')); }
    });
    v = Ls.length * 2 - unr * 4 - lim * 1.2 + st - sp * 2 - (r.leadsUnreliable ? 12 : 0);
    return { v: Math.round(v * 10) / 10, unr, lim, st, sp: Math.round(sp * 100) / 100, ko: r.leadsUnreliable ? 1 : 0 };
  }
  /* 1.5.8 – PROFILO SBAGLIATO (caso 18: profilo fisso «ELI 280 6×2» con uno screenshot 3×4 → «trovate 3 righe su 6 –
     lettura non affidabile»). Se con il profilo impostato le righe trovate non bastano, le derivazioni non sono
     assegnabili o la lettura fallisce, si prova il riconoscimento automatico del formato e si tiene la lettura
     migliore, avvisando l'operatore (il profilo impostato non viene modificato). */
  function analyzePhoto(img, opts) {
    opts = opts || {};
    const r = analyzePhotoOnce(img, opts);
    const pk = opts.profilo && PROFILES[opts.profilo] && opts.profilo !== 'auto' ? opts.profilo : null;
    if (!pk || opts._noFallback) return r;
    const bad = !r.ok || r.leadsUnreliable || (r.rows != null && r.rows < PROFILES[pk].righe);
    if (!bad) return r;
    const ra = analyzePhotoOnce(img, Object.assign({}, opts, { profilo: 'auto' }));
    const sc = x => !x.ok ? -1 : (x.quality ? x.quality.score : 0) - (x.leadsUnreliable ? 40 : 0) + Object.keys(x.leads || {}).length;
    if (ra.ok && !ra.leadsUnreliable && sc(ra) > sc(r)) {
      ra.profileNote = 'Formato riconosciuto automaticamente: ' + ra.profile + ' (profilo impostato: ' + PROFILES[pk].nome + ', non corrispondente al tracciato: ' + (r.rows != null ? r.rows + ' righe trovate su ' + PROFILES[pk].righe + ' attese' : 'lettura non riuscita') + ').';
      ra.warnings.unshift(ra.profileNote);
      ra.profileFallback = pk;
      return ra;
    }
    return r;
  }
  function coverage(cols, a, b) { let c = 0, n = 0; for (let x = Math.max(0, Math.round(a)); x <= Math.min(cols.length - 1, Math.round(b)); x++) { n++; if (cols[x]) c++; } return n ? c / n : 0; }
  function guessColumns(rows, pxmm) {
    // 3×4 + strisce: le prime 3 righe contengono 4 derivazioni (2,5 s); difficile da distinguere: preferisci 6×2
    return 2;
  }

  /* ---------------- interfaccia browser ---------------- */
  async function analyzeImageFile(file, opts) {
    const url = URL.createObjectURL(file);
    try {
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Immagine non leggibile')); i.src = url; });
      // 1.5.7: riduzione con interpolazione di alta qualità; se la lettura fallisce o è scadente si riprova ad altre
      // risoluzioni e si tiene la migliore (caso 17: a 3200 px «griglia non visibile», a 2400/4000 px lettura corretta)
      const read = MAX => {
        const k = Math.min(1, MAX / Math.max(im.naturalWidth, im.naturalHeight));
        const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
        const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
        return { c, res: analyzePhoto(g.getImageData(0, 0, c.width, c.height), opts) };
      };
      const MAX = opts && opts.maxSide || 2600;
      const big = Math.max(im.naturalWidth, im.naturalHeight);
      let best = read(MAX);
      // 1.6.2 (caso 21 in Chrome a 2600 px: qualità 73 ma 5 derivazioni con battiti non riconosciuti → falsa FA): ogni
      // derivazione «non affidabile» (battiti persi, tracce intrecciate) abbassa il punteggio e con ≥ 3 si riprova a 2200/3000 px
      const nUnrel = r => Object.values(r.leads || {}).filter(l => l.unrel).length;
      const qOf = r => !r.ok ? -1 : (r.quality ? r.quality.score : 0) - (r.leadsUnreliable ? 30 : 0) - 4 * nUnrel(r);
      if (!(opts && opts.maxSide) && (qOf(best.res) < 70 || nUnrel(best.res) >= 3)) {
        [2200, 3000].filter(m => m !== MAX && (m < big || m === 2200)).forEach(m => { const alt = read(m); if (qOf(alt.res) > qOf(best.res) + 5) best = alt; });
      }
      const c = best.c, res = best.res;
      let out = c;
      if (res.rect) {
        out = document.createElement('canvas'); out.width = res.rect.width; out.height = res.rect.height;
        out.getContext('2d').putImageData(new ImageData(res.rect.data, res.rect.width, res.rect.height), 0, 0);
      }
      res.canvas = out; res.original = c; delete res.rect;
      return res;
    } finally { URL.revokeObjectURL(url); }
  }

  root.ECGPhoto = { analyzePhoto, analyzeImageFile, PROFILES, _t: { pulseFromMask, traceMask, channels, paperMask, darkThreshold } };
})(typeof window !== 'undefined' ? window : this);
