/* =====================================================================
   ECGcheck 1.8.0 — TRACCIATORE CONSAPEVOLE DELLA GRIGLIA (foto 6×2 su carta rosa)
   ===================================================================== */
(function (root) {
  'use strict';
  let DBG = false;
  const pct = (a, p) => { if (!a.length) return 0; const s = Float32Array.from(a).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))]; };
  const cl = (v, m) => v < 0 ? 0 : v > m ? m : v;
  const now = () => Date.now();

  /* fondo carta: 82° percentile in celle di 5 mm, interpolato (ombre e luce non uniforme) */
  function paperLevel(ch, W, H, mm) {
    // livello generale (celle di 5 mm); dove una fascia d'ombra stretta è più scura di oltre l'8% vale il livello locale
    const a = paperGrid(ch, W, H, mm, false), b = paperGrid(ch, W, H, mm, true), t = new Float32Array(W);
    return (y, out) => { a(y, out); b(y, t); for (let x = 0; x < W; x++) { const v = t[x] / 0.92; if (v < out[x]) out[x] = v; } };
  }
  function paperGrid(ch, W, H, mm, fine) {
    // celle basse e larghe (5 × 2 mm) e mediana solo in orizzontale: le ombre delle pieghe del foglio sono fasce orizzontali strette
    // (caso 11: con celle di 5 mm la traccia di aVF nell'ombra si perdeva e l'IM inferiore non veniva riconosciuto)
    const B = Math.max(8, Math.round(mm * 5)), Y = fine ? Math.max(6, Math.round(mm * 2)) : B, nx = Math.max(2, Math.ceil(W / B)), ny = Math.max(2, Math.ceil(H / Y));
    const g = new Float32Array(nx * ny), hist = new Uint32Array(256);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      hist.fill(0); let n = 0; const x1 = Math.min(W, (i + 1) * B), y1 = Math.min(H, (j + 1) * Y);
      for (let y = j * Y; y < y1; y += fine ? 1 : 2) for (let x = i * B; x < x1; x += 2) { hist[ch[y * W + x]]++; n++; }
      let c = 0, k = 255; const t = n * 0.18; while (k > 0 && c < t) { c += hist[k]; k--; } g[j * nx + i] = k + 1;
    }
    const m = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = []; if (fine) for (let a = -2; a <= 2; a++) { const ii = i + a; if (ii >= 0 && ii < nx) v.push(g[j * nx + ii]); } else for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < nx && jj < ny) v.push(g[jj * nx + ii]); } m[j * nx + i] = pct(v, 0.5); }
    // riga per riga (interpolazione bilineare)
    return (y, out) => { const fy = Math.min(ny - 1.001, Math.max(0, (y + 0.5) / Y - 0.5)), j = fy | 0, b = fy - j; for (let x = 0; x < W; x++) { const fx = Math.min(nx - 1.001, Math.max(0, (x + 0.5) / B - 0.5)), i = fx | 0, a = fx - i; out[x] = (m[j * nx + i] * (1 - a) + m[j * nx + i + 1] * a) * (1 - b) + (m[(j + 1) * nx + i] * (1 - a) + m[(j + 1) * nx + i + 1] * a) * b; } };
  }
  // mediana mobile (istogramma) lungo le righe (step = 1) o le colonne (step = W)
  function runMedian(src, out, start, step, n, r) {
    const h = new Uint16Array(256); let cnt = 0, med = 0, below = 0;
    const m0 = Math.min(n, r);
    for (let i = 0; i < m0; i++) { const v = src[start + i * step]; h[v]++; cnt++; if (v < med) below++; }
    for (let i = 0; i < n; i++) {
      if (i + r < n) { const v = src[start + (i + r) * step]; h[v]++; cnt++; if (v < med) below++; }
      if (i - r - 1 >= 0) { const v = src[start + (i - r - 1) * step]; h[v]--; cnt--; if (v < med) below--; }
      const half = cnt >> 1;
      while (below > half) { med--; below -= h[med]; }
      while (below + h[med] <= half && med < 255) { below += h[med]; med++; }
      out[start + i * step] = med;
    }
  }

  /* 0) DEFORMAZIONE RESIDUA DELLA GRIGLIA: dopo il raddrizzamento globale le linee restano leggermente oblique o curve
     (prospettiva, foglio non piano). In strisce di 5 mm il profilo proiettato delle linee si confronta con quello della
     striscia vicina (correlazione a finestre di 30 mm, ± 0,35 mm, sub-pixel); gli scarti cumulati dalla striscia centrale =
     polinomio di 3° grado + correzione locale lisciata: la griglia si può così sottrarre lungo linee lunghe ed esatte */
  function warpField(c, W, H, mm, vert, a0, a1, l0, l1) {
    // vert = true: spostamento orizzontale u(l = x, t = y) delle linee verticali; false: verticale delle orizzontali (l = y, t = x)
    const L = l1 - l0, step = Math.round(mm * 5), nS = Math.max(3, Math.floor((a1 - a0) / step)), prof = [], dS = (a1 - a0) / nS;
    const w = Math.round(mm * 2.5);
    for (let j = 0; j < nS; j++) {
      const p = new Float32Array(L), s0 = Math.round(a0 + j * dS), s1 = Math.round(a0 + (j + 1) * dS);
      // contrasto troncato: la traccia (molto più scura delle linee) non deve spostare il profilo
      if (vert) { for (let t = s0; t < s1; t += 2) { const o = t * W + l0; for (let k = 0; k < L; k++) { const v = c[o + k]; p[k] += v > 70 ? 70 : v; } } }
      else for (let k = 0; k < L; k++) { const o = (k + l0) * W; let a = 0; for (let t = s0; t < s1; t += 2) { const v = c[o + t]; a += v > 70 ? 70 : v; } p[k] = a; }
      const q = new Float32Array(L); let acc = 0, n = 0;
      for (let k = -w; k < L + w; k++) { if (k + w < L && k + w >= 0) { acc += p[k + w]; n++; } if (k - w - 1 >= 0 && k - w - 1 < L) { acc -= p[k - w - 1]; n--; } if (k >= 0 && k < L) q[k] = p[k] - acc / Math.max(1, n); }
      prof.push(q);
    }
    const win = Math.min(L, Math.round(mm * 30)), hop = Math.round(mm * 15), nW = Math.max(2, Math.floor((L - win) / hop) + 1), M = Math.max(2, Math.round(mm * 0.35));
    // correlazione cercata a ± M attorno allo spostamento atteso c0 (l'inclinazione delle linee varia lentamente: strisce e
    // finestre vicine) → si seguono anche linee inclinate di 4–6° ai bordi del foglio senza saltare di una linea
    const sh = (A, B, x0, c0) => { const o = Math.round(c0); let best = 0, bv = -1; const cc = []; let ea = 0, eb = 0; const k0 = x0 + Math.max(M, M - o), k1 = x0 + win - Math.max(M, M + o); if (k1 - k0 < win * 0.5) return null; for (let k = k0; k < k1; k++) { ea += A[k] * A[k]; eb += B[k + o] * B[k + o]; }
      for (let l = -M; l <= M; l++) { let t = 0; for (let k = k0; k < k1; k++) t += A[k] * B[k + l + o]; cc.push(t); if (t > bv) { bv = t; best = l; } }
      const i = best + M, r = bv / Math.sqrt(ea * eb + 1e-9); if (i === 0 || i === 2 * M) return null; const y0 = cc[i - 1], y1 = cc[i], y2 = cc[i + 1], den = y0 - 2 * y1 + y2; return { d: o + best + (den ? 0.5 * (y0 - y2) / den : 0), r }; };
    const mid = nS >> 1, P = [], ST = Array.from({ length: nW }, () => ({}));
    const iC = nW >> 1, ord = Array.from({ length: nW }, (_, i) => i).sort((p, q) => Math.abs(p - iC) - Math.abs(q - iC));
    for (const i of ord) {
      const x0 = Math.min(L - win, i * hop), xc = x0 + win / 2, nb = i < iC ? ST[i + 1] : i > iC ? ST[i - 1] : {}; P.push([xc, a0 + (mid + 0.5) * dS, 0, i, mid]);
      for (const dir of [1, -1]) { let acc = 0, prev = null; for (let j = mid; j + dir >= 0 && j + dir < nS; j += dir) {
        const key = Math.min(j, j + dir), side = nb[key]; // spostamento per striscia nella finestra vicina (segno riferito a j crescente)
        const c0 = prev != null && side != null ? (prev + side) / 2 : prev != null ? prev : side != null ? side : 0;
        let o = sh(prof[j], prof[j + dir], x0, dir * c0); if (!o || o.r < 0.35) { o = sh(prof[j], prof[j + dir], x0, dir * (side != null ? side : 0)); if (!o || o.r < 0.35) break; }
        acc += o.d; prev = dir * o.d; ST[i][key] = prev; P.push([xc + acc, a0 + (j + dir + 0.5) * dS, acc, i, j + dir]); } }
    }
    const tc = a0 + (mid + 0.5) * dS, ts = (a1 - a0) / 2, nK = 6, ph = new Float64Array(nK);
    const phi = (l, t) => { const a = (l - L / 2) / (L / 2), b = (t - tc) / ts; ph[0] = b; ph[1] = b * b; ph[2] = a * b; ph[3] = a * b * b; ph[4] = a * a * b; ph[5] = b * b * b; return ph; };
    let use = P, co = null;
    for (let it = 0; it < 3; it++) {
      const A = Array.from({ length: nK }, () => new Float64Array(nK + 1));
      use.forEach(([l, t, d]) => { const f = phi(l, t); for (let i = 0; i < nK; i++) { for (let j = 0; j < nK; j++) A[i][j] += f[i] * f[j]; A[i][nK] += f[i] * d; } });
      for (let i = 0; i < nK; i++) A[i][i] += 1e-3 * use.length;
      for (let k = 0; k < nK; k++) { let pv = k; for (let r = k + 1; r < nK; r++) if (Math.abs(A[r][k]) > Math.abs(A[pv][k])) pv = r; const tmp = A[k]; A[k] = A[pv]; A[pv] = tmp; for (let r = 0; r < nK; r++) if (r !== k) { const f = A[r][k] / A[k][k]; for (let q = k; q <= nK; q++) A[r][q] -= f * A[k][q]; } }
      co = A.map((r, i) => r[nK] / r[i]);
      const e = use.map(([l, t, d]) => { const f = phi(l, t); let v = 0; for (let i = 0; i < nK; i++) v += co[i] * f[i]; return Math.abs(v - d); });
      const lim = Math.max(0.6, pct(e, 0.7) * 2.2), nx = use.filter((_, i) => e[i] <= lim); if (nx.length === use.length || nx.length < 12) break; use = nx;
    }
    const poly = (l, t) => { const f = phi(l, t); let v = 0; for (let i = 0; i < nK; i++) v += co[i] * f[i]; return v; };
    const loc = new Float32Array(nW * nS).fill(NaN); P.forEach(([l, t, d, i, j]) => { const e = d - poly(l, t); if (Math.abs(e) < mm * 0.45) loc[j * nW + i] = e; });
    // finestre non misurabili (fuori dal foglio, scritte): stesso spostamento della finestra misurata più vicina nella stessa
    // striscia (l'inclinazione delle linee varia lentamente di lato), mai l'estrapolazione del polinomio
    { const M2 = new Float32Array(nW * nS).fill(NaN); P.forEach(q => { const e = q[2] - poly(q[0], q[1]); if (Math.abs(e) < mm * 0.45) M2[q[4] * nW + q[3]] = q[2]; });
      for (let j = 0; j < nS; j++) for (let i = 0; i < nW; i++) { if (!isNaN(M2[j * nW + i])) continue; let bi = -1; for (let k = 1; k < nW && bi < 0; k++) { if (i - k >= 0 && !isNaN(M2[j * nW + i - k])) bi = i - k; else if (i + k < nW && !isNaN(M2[j * nW + i + k])) bi = i + k; } if (bi >= 0) loc[j * nW + i] = M2[j * nW + bi] - poly(win / 2 + i * hop, a0 + (j + 0.5) * dS); } }
    const flt = (src, f) => { const o = new Float32Array(nW * nS); for (let j = 0; j < nS; j++) for (let i = 0; i < nW; i++) { const v = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < nW && jj < nS && !isNaN(src[jj * nW + ii])) v.push(src[jj * nW + ii]); } o[j * nW + i] = v.length ? f(v) : 0; } return o; };
    const g2 = flt(flt(loc, v => pct(v, 0.5)), v => v.reduce((a, b) => a + b, 0) / v.length);
    // campo su una griglia regolare fitta (8 mm), letto con interpolazione bilineare
    const C = Math.max(16, Math.round(mm * 6)), nl = Math.ceil(L / C) + 1, nt = Math.ceil((a1 - a0) / C) + 1, F = new Float32Array(nl * nt);
    for (let j = 0; j < nt; j++) for (let i = 0; i < nl; i++) { const l = Math.min(L, i * C), t = Math.min(a1, a0 + j * C); const fx = Math.min(nW - 1.001, Math.max(0, (l - win / 2) / hop)), fy = Math.min(nS - 1.001, Math.max(0, (t - a0) / dS - 0.5)), ii = fx | 0, jj = fy | 0, a = fx - ii, b = fy - jj;
      F[j * nl + i] = poly(l, t) + (g2[jj * nW + ii] * (1 - a) + g2[jj * nW + ii + 1] * a) * (1 - b) + (g2[(jj + 1) * nW + ii] * (1 - a) + g2[(jj + 1) * nW + ii + 1] * a) * b; }
    const max = pct(Array.from(F).map(Math.abs), 0.95);
    return { F, C, nl, nt, l0, a0, max, n: use.length, tot: P.length };
  }
  const fat = (f, l, t) => { const fx = Math.min(f.nl - 1.001, Math.max(0, (l - f.l0) / f.C)), fy = Math.min(f.nt - 1.001, Math.max(0, (t - f.a0) / f.C)), i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, F = f.F, n = f.nl; return (F[j * n + i] * (1 - a) + F[j * n + i + 1] * a) * (1 - b) + (F[(j + 1) * n + i] * (1 - a) + F[(j + 1) * n + i + 1] * a) * b; };
  // somma (composizione) di un campo e della sua correzione
  const fadd = (A, B) => { const F = new Float32Array(A.F.length); for (let j = 0; j < A.nt; j++) for (let i = 0; i < A.nl; i++) { const l = A.l0 + i * A.C, t = A.a0 + j * A.C, b = fat(B, l, t); F[j * A.nl + i] = b + fat(A, l + b, t); } return Object.assign({}, A, { F }); };

  /* 1) PREPARAZIONE: raddrizza in orizzontale le linee verticali della griglia (le righe diventano simultanee sulla stessa
     ascissa) e calcola l'INCHIOSTRO RESIDUO = contrasto della carta meno la griglia attesa (mediana mobile lungo le linee) */
  function prepare(rect, mm, y0, y1) {
    const W = rect.width, H = rect.height, d = rect.data, N = W * H, tt = now();
    const ya = Math.max(0, Math.round(y0)), yb = Math.min(H - 1, Math.round(y1));
    const ch = new Uint8Array(N), c = new Uint8Array(N), T = new Uint8Array(N);
    for (let i = 0, j = 0; i < N; i++, j += 4) ch[i] = (d[j] * 179 + d[j + 1] * 51 + d[j + 2] * 26) >> 8;
    { const bg = paperLevel(ch, W, H, mm), b = new Float32Array(W); for (let y = ya; y <= yb; y++) { bg(y, b); const o = y * W; for (let x = 0; x < W; x++) { const v = b[x] > 40 ? (b[x] - ch[o + x]) / b[x] * 255 : 0; c[o + x] = v < 0 ? 0 : v > 255 ? 255 : v; } } }
    // linee verticali: T(u, y) = c(u + U, y)
    let U = warpField(c, W, H, mm, true, ya, yb, 0, W); const E = new Float32Array(W);
    const uRow = y => { let q0 = fat(U, 0, y); for (let x = 0; x < W; x += 16) { const x1 = Math.min(W - 1, x + 16), q1 = fat(U, x1, y); for (let k = x; k <= x1; k++) E[k] = q0 + (q1 - q0) * (k - x) / Math.max(1, x1 - x); q0 = q1; } };
    const strV = () => { for (let y = ya; y <= yb; y++) { uRow(y); const o = y * W; for (let x = 0; x < W; x++) { const f = cl(x + E[x], W - 1.001), i = f | 0, a = f - i; T[o + x] = c[o + i] * (1 - a) + c[o + i + 1] * a + 0.5; } } };
    for (let it = 0; it < 4; it++) { strV(); const B = warpField(T, W, H, mm, true, ya, yb, 0, W); if (DBG) console.log('  U', it, U.max.toFixed(1), B.max.toFixed(2), B.n + '/' + B.tot); if (B.max < 0.4) break; U = fadd(U, B); }
    strV();
    // immagine raddrizzata (serve all'app per mostrare i segni sulla foto) – stesse dimensioni
    const out = new Uint8ClampedArray(d.length);
    for (let y = 0; y < H; y++) { uRow(cl(y, H - 1)); const o = y * W; for (let x = 0; x < W; x++) { const f = cl(x + E[x], W - 1.001), i = f | 0, a = f - i, s = (o + i) * 4, z = (o + x) * 4; out[z] = d[s] * (1 - a) + d[s + 4] * a; out[z + 1] = d[s + 1] * (1 - a) + d[s + 5] * a; out[z + 2] = d[s + 2] * (1 - a) + d[s + 6] * a; out[z + 3] = 255; } }
    const vv = new Uint8Array(N), hh = new Uint8Array(N), rh = Math.round(mm * 9), rv = Math.round(mm * 12);
    for (let x = 0; x < W; x++) runMedian(T, vv, ya * W + x, W, yb - ya + 1, rv);
    // linee orizzontali (campo V verticale): Q(x, w) = T(x, w + V) → mediana → riportata sull'immagine
    const xa = Math.round(W * 0.03), xb = Math.round(W * 0.97), Q = new Uint8Array(N), O = new Uint8Array(N);
    let V = warpField(T, W, H, mm, false, xa, xb, ya, yb + 1); const vf = new Float32Array(W * 2);
    const vRow = (y, o) => { let q0 = fat(V, y, 0); for (let x = 0; x < W; x += 16) { const x1 = Math.min(W - 1, x + 16), q1 = fat(V, y, x1); for (let k = x; k <= x1; k++) vf[o + k] = q0 + (q1 - q0) * (k - x) / Math.max(1, x1 - x); q0 = q1; } };
    const strH = () => { for (let y = ya; y <= yb; y++) { vRow(y, 0); for (let x = 0; x < W; x++) { const f = Math.min(yb - 1.001, Math.max(ya, y + vf[x])), i = f | 0, a = f - i, s = i * W + x; Q[y * W + x] = T[s] * (1 - a) + T[s + W] * a + 0.5; } } };
    for (let it = 0; it < 2; it++) { strH(); const B = warpField(Q, W, H, mm, false, xa, xb, ya, yb + 1); if (DBG) console.log('  V', it, V.max.toFixed(1), B.max.toFixed(2), B.n + '/' + B.tot); if (B.max < 0.4) break; V = fadd(V, B); }
    strH();
    for (let y = ya; y <= yb; y++) runMedian(Q, O, y * W, 1, W, rh);
    for (let y = ya; y <= yb; y++) { vRow(y, 0); for (let x = 0; x < W; x++) { const f = Math.min(yb - 1.001, Math.max(ya, y - vf[x])), i = f | 0, a = f - i, s = i * W + x; hh[y * W + x] = O[s] * (1 - a) + O[s + W] * a + 0.5; } }
    const Q0 = { W, H, ya, yb, T, hh, vv, mm, R: new Uint8Array(N), G: new Uint8Array(N), U, rect: { width: W, height: H, data: out }, toU: (x, y) => { let u = x - fat(U, x, y); for (let i = 0; i < 4; i++) u = x - fat(U, u, y); return u; } };
    setRows(Q0, null);
    if (DBG) console.log('  griglia sottratta ms', now() - tt, 'linee', Q0.hCap.toFixed(0), Q0.vCap.toFixed(0), Q0.hThin, Q0.vThin);
    return Q0;
  }
  // inchiostro residuo e livello della traccia; rowsY = linee di base (null = non ancora note)
  function setRows(Q, rowsY) {
    const { W, H, ya, yb, T, hh, vv, mm, R, G } = Q;
    // livelli delle linee (lontano dalle linee di base): spesse = 97,5° percentile, sottili = 80°
    const sh = [], sv = [];
    for (let y = Math.max(ya, rowsY ? Math.round(rowsY[0] - mm * 8) : ya); y < Math.min(yb, rowsY ? rowsY[rowsY.length - 1] + mm * 8 : yb); y++) {
      const far = !rowsY || rowsY.every(b => Math.abs(b - y) > mm * 2.5);
      for (let x = Math.round(W * 0.1) + (y % 5); x < W * 0.9; x += 5) { sv.push(vv[y * W + x]); if (far) sh.push(hh[y * W + x]); }
    }
    const hCap = pct(sh, rowsY ? 0.975 : 0.955) * 1.1, vCap = pct(sv, 0.975) * 1.1, hThin = Math.max(4, pct(sh, 0.8)), vThin = Math.max(4, pct(sv, 0.8));
    for (let i = ya * W; i < (yb + 1) * W; i++) {
      const h = hh[i] < hCap ? hh[i] : hCap, v = vv[i] < vCap ? vv[i] : vCap;
      const e = h > v ? h + 0.2 * v : v + 0.2 * h, q = T[i] - e; R[i] = q > 0 ? q : 0;
      G[i] = (h >= hThin * 0.6 ? 1 : 0) | (v >= vThin * 0.6 ? 2 : 0);
    }
    // livello d'inchiostro della traccia: mediana del massimo per colonna attorno alle linee di base (o 99° percentile)
    const bl = []; if (rowsY) rowsY.forEach(y => { for (let x = Math.round(W * 0.12); x < W * 0.88; x += 4) { let m = 0; for (let k = -Math.round(mm * 1.5); k <= mm * 1.5; k++) { const yy = Math.round(y + k); if (yy > 0 && yy < H) m = Math.max(m, R[yy * W + x]); } bl.push(m); } });
    else for (let y = ya; y <= yb; y += 3) for (let x = Math.round(W * 0.08); x < W * 0.92; x += 3) bl.push(R[y * W + x]);
    Object.assign(Q, { hCap, vCap, hThin, vThin, dark: Math.max(20, pct(bl, rowsY ? 0.5 : 0.988)) });
    return Q;
  }
  // maschera binaria della sola traccia (senza griglia): per la ricerca delle righe e degli impulsi di taratura
  function inkMask(Q, f) { const { W, H, R, dark } = Q, m = new Uint8Array(W * H), t = dark * (f || 0.38); for (let i = Q.ya * W; i < (Q.yb + 1) * W; i++) if (R[i] >= t) m[i] = 1; return m; }

  /* RIGHE DEL 6×2 sull'inchiostro senza griglia: candidati = picchi della proiezione orizzontale con traccia continua; si sceglie la
     catena di 6 righe a passo costante (15–35 mm, ± 10%) con la copertura maggiore. null se manca una riga o se esistono righe
     intermedie (12×1) */
  function rows6(Q, m) {
    const { W, H, mm, ya, yb } = Q, x0 = Math.round(W * 0.08), x1 = Math.round(W * 0.84), pr = new Float32Array(H), r = Math.max(1, Math.round(mm * 0.35));
    for (let y = ya; y <= yb; y++) { let c = 0; const o = y * W; for (let x = x0; x < x1; x++) c += m[o + x]; pr[y] = c; }
    const S = new Float32Array(H); let a = 0; for (let y = ya; y <= yb; y++) { a = 0; for (let k = -r; k <= r; k++) if (y + k >= ya && y + k <= yb) a += pr[y + k]; S[y] = a; }
    const cov = y => { const hb = Math.round(mm * 2); let n = 0, c = 0; for (let x = x0; x < x1; x += 2) { n++; let hit = false; for (let k = -hb; k <= hb && !hit; k++) { const yy = y + k; if (yy >= ya && yy <= yb && m[yy * W + x]) hit = true; } if (hit) c++; } return c / n; };
    let cd = []; for (let y = ya + 1; y < yb; y++) if (S[y] >= S[y - 1] && S[y] > S[y + 1] && S[y] > (x1 - x0) * 0.12) cd.push({ y, v: S[y] });
    cd.sort((p, q) => q.v - p.v); const sel = []; cd.forEach(c => { if (sel.length < 40 && sel.every(q => Math.abs(q.y - c.y) > mm * 3)) sel.push(c); });
    sel.forEach(c => { c.cov = cov(c.y); c.f = c.v / (x1 - x0); }); cd = sel.filter(c => c.cov >= 0.7).sort((p, q) => p.y - q.y);
    let best = null;
    for (let i = 0; i < cd.length; i++) for (let j = i + 1; j < cd.length; j++) for (let k = 1; k <= 5; k++) {
      const s = (cd[j].y - cd[i].y) / k; if (s < mm * 15 || s > mm * 35) continue;
      const ch = [cd[i]]; let last = cd[i].y, st = s;
      while (ch.length < 6) { const ex = last + st, c = cd.filter(q => Math.abs(q.y - ex) < s * 0.1).sort((p, q) => q.cov + q.f * 0.3 - Math.abs(q.y - ex) / s - (p.cov + p.f * 0.3 - Math.abs(p.y - ex) / s))[0]; if (!c) break; st = 0.6 * st + 0.4 * (c.y - last); last = c.y; ch.push(c); }
      if (ch.length < 6) continue;
      const g = []; for (let q = 1; q < 6; q++) g.push(ch[q].y - ch[q - 1].y); const mg = pct(g, 0.5), dev = g.reduce((t, v) => t + Math.abs(v - mg) / mg, 0), sc = ch.reduce((t, c) => t + c.cov + 0.3 * Math.min(1, c.f), 0) - 3 * dev;
      if (!best || sc > best.sc) best = { sc, ch, mg };
    }
    if (DBG) console.log('  righe candidate', cd.map(c => c.y + ':' + c.cov.toFixed(2) + '/' + c.f.toFixed(2)).join(' '), best ? '→ ' + best.ch.map(c => c.y).join(',') : '→ nessuna catena');
    if (!best) return null;
    let mid = 0; for (let q = 1; q < 6; q++) { const y = (best.ch[q].y + best.ch[q - 1].y) / 2; if (cd.some(c => Math.abs(c.y - y) < best.mg * 0.1 && c.cov >= 0.85 && c.f > 0.3)) mid++; }
    return mid >= 4 ? null : best.ch.map(c => c.y);
  }

  /* IMPULSO DI TARATURA per confronto con la sua forma (gradino di 5 × 10 mm: plateau, due lati verticali, interno vuoto)
     sull'inchiostro senza griglia: a sinistra diritto (foto dritta) o a destra rovesciato (foto capovolta di 180°) */
  function pulses6(Q, ys) {
    const { W, H, R, mm, dark, ya, yb } = Q, nrm = v => v >= dark * 0.6 ? 1 : v / (dark * 0.6);
    const at = (x, y) => x >= 0 && x < W && y >= ya && y <= yb ? nrm(R[Math.round(y) * W + Math.round(x)]) : 0; void H;
    // punteggio della forma in ogni ascissa di ogni riga (massimo sullo scarto verticale ± 2,4 mm)
    const st = Math.max(1, mm / 5), nX = Math.floor(mm * 40 / st), xa = right => right ? W - mm * 46 : 0;
    const shape = (yB, right, h) => {
      const dir = right ? -1 : 1, out = new Array(nX).fill(null), sx = right ? -1 : 1;
      for (let j = 0; j < nX; j++) {
        const x = xa(right) + j * st; let best = null;
        for (let dy = -2.4; dy <= 2.41; dy += 0.4) {
          const y0 = yB + dy * mm, yT = y0 - dir * h * mm; if (yT < ya || yT > yb) continue;
          let P = 0, n = 0; for (let k = 0.4; k <= 4.6; k += 0.35) { P += Math.max(at(x + k * mm, yT), at(x + k * mm, yT - 1), at(x + k * mm, yT + 1)); n++; } P /= n; if (P < 0.3) continue;
          const side = xs => { let s = 0, m = 0; for (let t = 0.8; t <= h - 0.8; t += 0.5) { const y = y0 - dir * t * mm; let v = 0; for (let e = -0.45; e <= 0.45; e += 0.15) v = Math.max(v, at(xs + e * mm, y)); s += v; m++; } return s / m; };
          const V1 = side(x), V2 = side(x + mm * 5);
          let E = 0, m = 0; for (let t = 1.2; t <= h - 1.2; t += 0.7) for (let k = 1.2; k <= 3.8; k += 0.5) { E += at(x + k * mm, y0 - dir * t * mm); m++; } E /= m;
          // il segnale comincia (o finisce, se capovolta) dopo l'impulso: linea di base subito oltre il lato interno
          const x2 = right ? x : x + mm * 5; let B = 0, q = 0; for (let k = 0.6; k <= 2.4; k += 0.3) { let v = 0; for (let e = -1.2; e <= 1.2; e += 0.2) v = Math.max(v, at(x2 + sx * k * mm, y0 + e * mm)); B += v; q++; } B /= q;
          const sc = P + 0.8 * Math.min(V1, V2) + 0.3 * Math.max(V1, V2) - 2.5 * E + 0.3 * B - 0.04 * Math.abs(dy);
          if (!best || sc > best.score) best = { score: sc, xStart: x, xEnd: x + mm * 5, h: h * mm, base: y0, len: mm * 5, ok: true };
        }
        out[j] = best;
      }
      return out;
    };
    // gli impulsi delle 6 righe sono allineati (retta x = a + b·y, ± 0,8 mm): punteggio congiunto, molto più robusto della
    // singola riga quando la linea dell'impulso è chiara
    const ym = (ys[0] + ys[ys.length - 1]) / 2, joint = right => {
      let best = null;
      for (const h of [10, 5, 20]) {
        const M = ys.map(y => shape(y, right, h)), tol = Math.max(1, Math.round(mm * 0.8 / st));
        for (let b = -0.08; b <= 0.081; b += 0.01) for (let j = 0; j < nX; j += 1) {
          let s = 0; const pk = []; M.forEach((o, i) => { const c = Math.round(j + b * (ys[i] - ym) / st); let q = null; for (let k = c - tol; k <= c + tol; k++) if (k >= 0 && k < nX && o[k] && (!q || o[k].score > q.score)) q = o[k]; const v = q ? Math.max(-0.2, q.score) : -0.2; s += Math.min(1.8, v); pk.push(q); });
          s = s / ys.length - (h === 10 ? 0 : 0.2); if (!best || s > best.s) best = { s, pk, h, n: pk.filter(p => p && p.score > 0.9).length };
        }
      }
      return best;
    };
    const jL = joint(false), jR = joint(true), okL = jL && jL.s >= 0.85 && jL.n >= 3, okR = jR && jR.s >= 0.85 && jR.n >= 3;
    const L = ys.map((y, i) => okL && jL.pk[i] && jL.pk[i].score > 0.6 ? jL.pk[i] : null), Rr = ys.map((y, i) => okR && (!okL || jR.s > jL.s) && jR.pk[i] && jR.pk[i].score > 0.6 ? jR.pk[i] : null);
    if (DBG) console.log('  impulsi (forma): diritti a sinistra', jL && jL.s.toFixed(2), jL && jL.h, L.map(p => p ? Math.round(p.xStart) + '/' + p.score.toFixed(2) : '-').join(' '), '· rovesciati a destra', jR && jR.s.toFixed(2));
    return { L, R: Rr, nL: L.filter(Boolean).length, nR: Rr.filter(Boolean).length, sL: jL ? jL.s : 0, sR: jR ? jR.s : 0 };
  }
  // passo orizzontale della griglia (px/mm) misurato sulle linee verticali raddrizzate: autocorrelazione del profilo a 5 e 10 mm
  function gridStepX(Q) {
    const { W, vv, mm, ya, yb } = Q, a = Math.round(W * 0.06), b = Math.round(W * 0.94), n = b - a, p = new Float32Array(n);
    for (let y = ya; y <= yb; y += 3) { const o = y * W + a; for (let k = 0; k < n; k++) p[k] += vv[o + k]; }
    let acc = 0, c = 0; const r = Math.round(mm * 2.5), q = new Float32Array(n); for (let k = -r; k < n + r; k++) { if (k + r < n && k + r >= 0) { acc += p[k + r]; c++; } if (k - r - 1 >= 0 && k - r - 1 < n) { acc -= p[k - r - 1]; c--; } if (k >= 0 && k < n) q[k] = p[k] - acc / Math.max(1, c); }
    let e0 = 0; for (let k = 0; k < n; k++) e0 += q[k] * q[k]; if (!(e0 > 0)) return null;
    const ac = l => { const i = Math.floor(l), f = l - i; let s = 0, t = 0; for (let k = 0; k + i + 1 < n; k++) { s += q[k] * q[k + i]; t += q[k] * q[k + i + 1]; } return (s * (1 - f) + t * f) / e0; };
    let best = null; for (let m = mm * 0.84; m <= mm * 1.18; m += mm * 0.004) { const v = ac(5 * m) + 0.7 * ac(10 * m) + 0.5 * ac(15 * m); if (!best || v > best.v) best = { v, m }; }
    for (let m = best.m * 0.996; m <= best.m * 1.004; m += best.m * 0.0005) { const v = ac(5 * m) + 0.7 * ac(10 * m) + 0.5 * ac(15 * m); if (v > best.v) best = { v, m }; }
    return best;
  }

  /* 2) TRATTI RIPIDI: integrale lungo segmenti quasi verticali (lunghezza 1,3 o 3,6 mm) dell'inchiostro residuo; le righe della
     griglia (dove l'inchiostro chiaro non si distingue) pesano poco; cresta = valore meno la media a ± 0,35 mm → i tratti sottili
     e chiari del QRS emergono dal rumore degli incroci della griglia */
  const SL = [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36], SL2 = [-0.24, -0.18, -0.12, -0.06, 0, 0.06, 0.12, 0.18, 0.24];
  function steep(Q, mm, long) {
    const { W, H, R, G, ya, yb } = Q, h = long ? Math.round(mm * 1.8) : Math.max(3, Math.round(mm * 0.65)), out = new Uint8Array(W * H);
    const A = new Int32Array(W * 2 + H), Wt = new Int32Array(W * 2 + H), Oc = new Int32Array(W * 2 + H);
    // OCCUPAZIONE: un tratto vero è inchiostrato quasi ovunque lungo il segmento; gli incroci della griglia (un punto ogni mm) e
    // la linea di base attraversata di traverso (scura ma sottile) no → il valore pesa per la frazione di pixel inchiostrati
    const cap = Math.max(20, Q.dark * 0.55), r0 = Q.r0 || Math.max(4, Q.dark * 0.09);
    const lut = new Float32Array(1025); for (let i = 0; i <= 1024; i++) { const f = i / 1024; lut[i] = f <= 0.4 ? 0 : f >= 0.75 ? 1 : (f - 0.4) / 0.35; }
    for (const s of long ? SL2 : SL) {
      // somme mobili lungo le linee digitali x = u + off(y), riga per riga (accesso alla memoria sequenziale)
      const off = new Int32Array(H); for (let y = ya; y <= yb; y++) off[y] = Math.round(s * (y - ya));
      const u0 = -Math.max(0, off[yb]) - 1; A.fill(0); Wt.fill(0); Oc.fill(0);
      const add = (y, sg) => { const o = y * W, f = off[y]; for (let x = 0; x < W; x++) { const i = o + x, w = (G[i] & 1) ? sg : sg * 4, k = x - f - u0; let r = R[i]; if (r > cap) r = cap; A[k] += r * w; Wt[k] += w; if (r >= r0) Oc[k] += w; } };
      for (let y = ya; y < ya + h; y++) add(y, 1);
      for (let y = ya; y <= yb; y++) { if (y + h <= yb) add(y + h, 1); if (y - h - 1 >= ya) add(y - h - 1, -1); const o = y * W, f = off[y]; for (let x = 0; x < W; x++) { const k = x - f - u0, w = Wt[k]; if (w > 0) { const v = A[k] / w * lut[(Oc[k] / w * 1024) | 0]; if (v > out[o + x]) out[o + x] = v; } } }
    }
    const k = Math.max(2, Math.round(mm * 0.35)), D = new Uint8Array(W * H);
    for (let y = ya; y <= yb; y++) { const o = y * W; for (let x = k; x < W - k; x++) { const v = out[o + x] - 0.5 * (out[o + x - k] + out[o + x + k]); D[o + x] = v > 0 ? v : 0; } }
    // linee verticali della griglia non del tutto sottratte: creste PERSISTENTI (> 18 mm nella stessa colonna)
    if (Q.box) return D;
    const M = new Uint8Array(W * H), rr = Math.round(mm * 9);
    for (let x = 0; x < W; x++) runMedian(D, M, ya * W + x, W, yb - ya + 1, rr);
    for (let y = ya; y <= yb; y++) { const o = y * W; for (let x = 1; x < W - 1; x++) { const i = o + x, m = Math.max(M[i - 1], M[i], M[i + 1]); if (m) { const v = D[i] - 1.4 * m; D[i] = v > 0 ? v : 0; } } }
    return D;
  }

  /* 3) PERCORSO DI UNA RIGA (programmazione dinamica): dalla prima all'ultima colonna, un passo a destra (dy −1, 0, +1) o tratti
     verticali nella stessa colonna in una sola direzione. L'inchiostro dà un guadagno (così la punta di R e S viene
     percorsa fino in fondo), la carta pulita un costo; il cambio di direzione costa K (niente zig-zag dentro la linea) */
  function rowPath(F, y0, up, dn, xS, xE, mm, fix) {
    const { W, H, cH, cV } = F, ya = Math.max(F.ya + 1, Math.round(y0 - up)), yb = Math.min(F.yb - 1, Math.round(y0 + dn)), n = yb - ya + 1, m = xE - xS + 1; void H;
    const K = Math.max(2, mm * 0.35), DG = 0.12, INF = 1e9;
    let pU = new Float32Array(n).fill(INF), pD = new Float32Array(n).fill(INF), qU = new Float32Array(n), qD = new Float32Array(n);
    const eU = new Float32Array(n), eD = new Float32Array(n);
    // codici: bit 0–2 = ingresso dalla colonna precedente (0,1,2 = dy −1,0,+1; 7 = inizio); 8 = tratto verticale; 16 = verticale con cambio di direzione
    const bU = new Uint8Array(n * m), bD = new Uint8Array(n * m);
    const s0 = Math.round(y0) - ya, sr = Math.round(mm * 4), sx = Math.round(mm * 15);
    // distanza dalla linea di base: ogni onda ci ritorna in fretta; un residuo della griglia a molti mm dalla base non deve
    // sostituire la traccia vera (costo per colonna 0,06 per mm oltre 2 mm: ininfluente sui QRS, piccolo sulle T)
    const db = new Float32Array(n); for (let j = 0; j < n; j++) db[j] = 0.06 * Math.max(0, Math.abs(j - s0) / mm - 2);
    let bestV = INF, bestX = 0, bestY = 0, bestS = 0;
    for (let k = 0; k < m; k++) {
      const x = xS + k, o = k * n; let mn = INF, my = 0, ms = 0;
      for (let j = 0; j < n; j++) {
        const c = cH[(ya + j) * W + x] + db[j];
        let u = pU[j], cu = 1; if (j > 0 && pU[j - 1] + DG < u) { u = pU[j - 1] + DG; cu = 0; } if (j < n - 1 && pU[j + 1] + DG < u) { u = pU[j + 1] + DG; cu = 2; }
        let d = pD[j], cd = 1; if (j > 0 && pD[j - 1] + DG < d) { d = pD[j - 1] + DG; cd = 0; } if (j < n - 1 && pD[j + 1] + DG < d) { d = pD[j + 1] + DG; cd = 2; }
        if (fix) { if (k === 0) { u = d = Math.abs(j - fix[0] + ya) * 1.5; cu = cd = 7; } } else if (k < sx) { const a = Math.abs(j - s0); if (a <= sr) { const v = a * 0.3; if (v < u) { u = v; cu = 7; } if (v < d) { d = v; cd = 7; } } }
        eU[j] = u + c; eD[j] = d + c; bU[o + j] = cu; bD[o + j] = cd; qU[j] = eU[j]; qD[j] = eD[j];
      }
      for (let j = n - 2; j >= 0; j--) { const c = cV[(ya + j) * W + x], a = qU[j + 1] + c, b = eD[j + 1] + K + c; if (a <= b) { if (a < qU[j]) { qU[j] = a; bU[o + j] |= 8; } } else if (b < qU[j]) { qU[j] = b; bU[o + j] |= 16; } }
      for (let j = 1; j < n; j++) { const c = cV[(ya + j) * W + x], a = qD[j - 1] + c, b = eU[j - 1] + K + c; if (a <= b) { if (a < qD[j]) { qD[j] = a; bD[o + j] |= 8; } } else if (b < qD[j]) { qD[j] = b; bD[o + j] |= 16; } }
      for (let j = 0; j < n; j++) { if (qU[j] < mn) { mn = qU[j]; my = j; ms = 0; } if (qD[j] < mn) { mn = qD[j]; my = j; ms = 1; } }
      if (fix && k === m - 1) { bestV = INF; for (let j = 0; j < n; j++) { const pn = Math.abs(j - fix[1] + ya) * 1.5; if (qU[j] + pn < bestV) { bestV = qU[j] + pn; bestX = k; bestY = j; bestS = 0; } if (qD[j] + pn < bestV) { bestV = qD[j] + pn; bestX = k; bestY = j; bestS = 1; } } }
      else if (!fix && mn < bestV) { bestV = mn; bestX = k; bestY = my; bestS = ms; }
      let t = pU; pU = qU; qU = t; t = pD; pD = qD; qD = t;
    }
    // ricostruzione all'indietro: per ogni colonna ingresso (yi) e uscita (yo)
    const yi = new Int16Array(W).fill(-1), yo = new Int16Array(W).fill(-1);
    let k = bestX, j = bestY, st = bestS;
    while (k >= 0) {
      const x = xS + k, o = k * n; yo[x] = ya + j;
      let b = st ? bD[o + j] : bU[o + j];
      while (b & 8) { j += st ? -1 : 1; b = st ? bD[o + j] : bU[o + j]; }
      if (b & 16) { j += st ? -1 : 1; st = 1 - st; b = st ? bD[o + j] : bU[o + j]; }
      yi[x] = ya + j;
      const c = b & 7; if (c === 7) break;
      j += c - 1; k--;
    }
    return { yi, yo, cost: bestV, x0: xS + Math.max(0, k), x1: xS + bestX, ya, yb };
  }

  /* 4) COSTI: orizzontale (cH) e verticale (cV) dall'inchiostro non ancora attribuito */
  function levels(Q, D, D2, mm, rowsY) {
    const { W, H } = Q;
    const dark = Q.dark;
    const dv = [], dl = []; const y0 = Math.max(0, Math.round(rowsY[0] - mm * 10)), y1 = Math.min(H - 1, Math.round(rowsY[rowsY.length - 1] + mm * 10));
    for (let y = y0; y <= y1; y += 2) for (let x = Math.round(W * 0.1); x < W * 0.9; x += 3) { dv.push(D[y * W + x]); dl.push(D2[y * W + x]); }
    const v0 = Math.max(2.5, pct(dv, 0.95) * 1.2), v1 = Math.max(8, Math.min(dark * 0.5, pct(dv, 0.985) * 1.3));
    const l0 = Math.max(1, pct(dl, 0.95) * 1.2), l1 = Math.max(4, pct(dl, 0.985) * 1.3);
    return { dark, v0, v1, l0, l1, h0: dark * 0.14, h1: dark * 0.42, PH: 14, PV: 1 };
  }
  // F: { R, D, D2 (Int16, scalati dalle attribuzioni), G, C (inchiostro già attribuito), Z (zona delle etichette) }
  function fillCosts(F, xa, xb, ya, yb) {
    const { W, R, D, D2, G, C, Z, P, cH, cV } = F, { v0, v1, h0, h1, l0, l1, PH, PV } = P;
    for (let y = ya; y <= yb; y++) { const o = y * W; for (let x = Math.max(1, xa); x <= Math.min(W - 2, xb); x++) {
      const i = o + x; if (Z[i]) { cH[i] = 2; cV[i] = 0.5; continue; }
      const r = R[i], d = D[i], ct = C[i];
      const g = r <= h0 ? 0 : r >= h1 ? 1 : (r - h0) / (h1 - h0);
      const e = D2[i], gl = e <= l0 ? 0 : e >= l1 ? 1 : (e - l0) / (l1 - l0), gs = d <= v0 ? 0 : d >= v1 ? 1 : (d - v0) / (v1 - v0);
      const gv = Math.max(gs, d > v0 * 0.4 ? gl : gl * 0.4);
      // il GUADAGNO spetta solo all'inchiostro scuro (g sul massimo dei 3 pixel vicini): un tratto chiaro (branca del QRS o residuo
      // di una linea della griglia) è percorribile quasi gratis ma non «attira» il percorso (niente andata e ritorno sui residui)
      const r3 = Math.max(r, R[i - 1], R[i + 1]); let g3 = r3 <= h0 ? 0 : r3 >= h1 ? 1 : (r3 - h0) / (h1 - h0); if (F.tg && g3 < F.tg) g3 = F.tg;
      cH[i] = g >= 0.35 ? -g : gv > 0.15 ? 0.4 * (1 - gv) - g : g > 0 ? PH * 0.35 * (1 - g / 0.35) - g : ct ? PH * 0.7 : (G[i] & 2) ? PH * 0.6 : PH;
      const ridge = gv > 0 && ((d >= D[i - 1] && d > D[i + 1]) || (gl > gs && e >= D2[i - 1] && e > D2[i + 1]));
      cV[i] = ridge ? 0.5 * (1 - gv) - 0.04 * gv - gv * g3 : gv > 0 || g > 0.3 ? 0.25 + 0.75 * (1 - g) : ct ? 0.15 : (G[i] & 1) ? 0.8 : (G[i] & 2) ? PV * 0.6 : PV;
    } }
  }
  /* 5) SCRITTE «I…aVF», «V1…V6»: componenti scure isolate (1,2–4,5 mm) sopra la riga, alla stessa distanza dall'inizio della
     colonna in ≥ 3 righe: zona in cui l'inchiostro non dà guadagno (le T alte e le R possono attraversarla) */
  function labelZones(Q, rows, mm, colX, P) {
    const { W, H, R } = Q, Z = new Uint8Array(W * H), thr = P.dark * 0.7, zones = [];
    colX.forEach(cx => {
      const cand = [];
      rows.forEach((r, ri) => {
        const x0 = Math.max(1, Math.round(cx - mm * 6)), x1 = Math.min(W - 2, Math.round(cx + mm * 14)), y0 = Math.max(Q.ya + 1, Math.round(r.y - mm * 16)), y1 = Math.min(Q.yb - 1, Math.round(r.y - mm * 5));
        const seen = new Set();
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const i = y * W + x; if (R[i] < thr || seen.has(i)) continue;
          const st = [i]; seen.add(i); let a0 = x, a1 = x, b0 = y, b1 = y, n = 0;
          while (st.length) { const q = st.pop(), qx = q % W, qy = (q / W) | 0; n++; if (qx < a0) a0 = qx; if (qx > a1) a1 = qx; if (qy < b0) b0 = qy; if (qy > b1) b1 = qy; if (n > 4000) break; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const z = q + b * W + a; if (z > 0 && z < W * H && R[z] >= thr && !seen.has(z)) { seen.add(z); st.push(z); } } }
          const w = (a1 - a0 + 1) / mm, h = (b1 - b0 + 1) / mm;
          if (h >= 1.2 && h <= 4.5 && w >= 0.3 && w <= 4.5 && n >= mm * mm * 0.25) cand.push({ ri, dx: (a0 + a1) / 2 - cx, dy: (b0 + b1) / 2 - r.y, w: a1 - a0, h: b1 - b0, a0: a0 - cx, a1: a1 - cx, b0: b0 - r.y, b1: b1 - r.y });
        }
      });
      // gruppo di posizioni coerenti tra le righe
      let best = null;
      cand.forEach(c => { const g = cand.filter(o => Math.abs(o.dy - c.dy) < mm * 1.6 && Math.abs(o.dx - c.dx) < mm * 5), nr = new Set(g.map(o => o.ri)).size; if (!best || nr > best.nr || (nr === best.nr && g.length > best.g.length)) best = { g, nr }; });
      if (!best || best.nr < 3) return;
      const g = best.g, x0 = pct(g.map(o => o.a0), 0.05) - mm * 0.5, x1 = pct(g.map(o => o.a1), 0.95) + mm * 0.5, y0 = pct(g.map(o => o.b0), 0.1) - mm * 0.5, y1 = pct(g.map(o => o.b1), 0.9) + mm * 0.6;
      rows.forEach(r => { const own = g.filter(o => rows[o.ri] === r); const ex0 = Math.min(x0, ...own.map(o => o.a0 - mm * 0.4)), ex1 = Math.max(x1, ...own.map(o => o.a1 + mm * 0.4)); zones.push([cx + ex0, cx + ex1, r.y + y0, r.y + y1]); for (let y = Math.max(0, Math.round(r.y + y0)); y <= Math.min(H - 1, r.y + y1); y++) for (let x = Math.max(0, Math.round(cx + ex0)); x <= Math.min(W - 1, cx + ex1); x++) Z[y * W + x] = 1; });
    });
    return { Z, zones };
  }

  /* 6) ATTRIBUZIONE DELL'INCHIOSTRO: il percorso di una riga toglie il proprio inchiostro (quanto ne ha un tratto semplice: dove
     due righe si sovrappongono ne resta per l'altra) */
  function claim(F, p, xa, xb, box) {
    const { W, R, D, D2, C } = F, [bx0, bx1, by0, by1] = box;
    // branche: colonne consecutive con la stessa direzione verticale
    let x = Math.max(xa, p.x0); const x1 = Math.min(xb, p.x1), w = F.w;
    const run = q => p.yo[q] - p.yi[q];
    while (x <= x1) {
      const s = Math.sign(run(x)); let e = x;
      if (s === 0) { const y = p.yi[x]; if (y >= 0) for (let k = -w; k <= w; k++) { const yy = y + k; if (yy >= by0 && yy <= by1 && x >= bx0 && x <= bx1) { const i = yy * W + x; R[i] = 0; D[i] = 0; D2[i] = 0; C[i] = 1; } } x++; continue; }
      while (e + 1 <= x1 && Math.sign(run(e + 1)) === s) e++;
      const vr = [], vd = [], vl = []; for (let q = x; q <= e; q++) for (let y = Math.min(p.yi[q], p.yo[q]); y <= Math.max(p.yi[q], p.yo[q]); y++) { const i = y * W + q; vr.push(R[i]); vd.push(D[i]); vl.push(D2[i]); }
      const mr = pct(vr, 0.5) * 1.5 + 3, md = pct(vd, 0.5) * 1.5 + 1, ml = pct(vl, 0.5) * 1.5 + 1;
      for (let q = x; q <= e; q++) for (let y = Math.min(p.yi[q], p.yo[q]); y <= Math.max(p.yi[q], p.yo[q]); y++) { if (y < by0 || y > by1) continue; for (let k = -w; k <= w; k++) { const xx = q + k; if (xx < bx0 || xx > bx1) continue; const i = y * W + xx; if (C[i] === 2) continue; R[i] = Math.max(0, R[i] - mr); D[i] = Math.max(0, D[i] - md); D2[i] = Math.max(0, D2[i] - ml); C[i] = 2; } }
      // il marcatore 2 evita di togliere due volte per la stessa branca (colonne adiacenti)
      for (let q = x; q <= e; q++) for (let y = Math.min(p.yi[q], p.yo[q]); y <= Math.max(p.yi[q], p.yo[q]); y++) { if (y < by0 || y > by1) continue; for (let k = -w; k <= w; k++) { const xx = q + k; if (xx >= bx0 && xx <= bx1) C[y * W + xx] = 1; } }
      x = e + 1;
    }
  }

  /* 7) QRS simultanei: attività verticale dei percorsi sommata sulle righe della stessa colonna del foglio */
  function findBeats(paths, a, b, mm) {
    const n = b - a + 1, A = new Float32Array(n);
    paths.forEach(p => { for (let x = Math.max(a, p.x0); x <= Math.min(b, p.x1); x++) if (p.yo[x] >= 0) A[x - a] += Math.min(mm * 4, Math.max(0, Math.abs(p.yo[x] - p.yi[x]) - 1)); });
    const r = Math.max(1, Math.round(mm * 0.8)), S = new Float32Array(n); let acc = 0; for (let i = -r; i < n; i++) { if (i + r < n) acc += A[i + r]; if (i - r - 1 >= 0) acc -= A[i - r - 1]; if (i >= 0) S[i] = acc; }
    const pk = []; for (let i = 1; i < n - 1; i++) if (S[i] >= S[i - 1] && S[i] > S[i + 1]) pk.push([S[i], i]); pk.sort((p, q) => q[0] - p[0]);
    const sel = []; const top = pk.length ? pk[Math.min(2, pk.length - 1)][0] : 0;
    pk.forEach(([v, i]) => { if (v > top * 0.35 && sel.every(q => Math.abs(q - i) > mm * 6.25)) sel.push(i); });
    // centro = baricentro dell'attività entro ± 2,5 mm
    return sel.map(i => { let s = 0, w = 0; for (let k = Math.max(0, i - Math.round(mm * 2.5)); k <= Math.min(n - 1, i + mm * 2.5); k++) { s += A[k] * k; w += A[k]; } return a + Math.round(w ? s / w : i); }).sort((p, q) => p - q);
  }
  /* 8) FUSIONE TRA I BATTITI: i QRS della stessa colonna si ripetono, la griglia no (cade in una fase diversa in ogni battito):
     le creste dei battiti simili (correlazione > 0,35, allineati ± 0,4 mm) si mediano → i tratti chiari emergono, i residui
     della griglia si cancellano. I battiti diversi (extrasistoli) restano da soli */
  function fuse(Q, D, bts, mm, y0, y1, hw, opts) {
    const { W } = Q, w = 2 * hw + 1, h = y1 - y0 + 1, M = Math.max(2, Math.round(mm * 0.4)), out = [];
    const ok = bts.filter(b => b - hw - M >= 0 && b + hw + M < W);
    if (ok.length < 3) return null;
    const corr = (a, b, dx) => { let s = 0, ea = 0, eb = 0; for (let y = y0; y <= y1; y += 2) { const o = y * W; for (let k = -hw; k <= hw; k++) { const u = D[o + a + k], v = D[o + b + k + dx]; s += u * v; ea += u * u; eb += v * v; } } return s / Math.sqrt(ea * eb + 1); };
    const n = ok.length, sh = Array.from({ length: n }, () => new Float32Array(n)), cr = Array.from({ length: n }, () => new Float32Array(n));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { let bc = -1, bd = 0; for (let dx = -M; dx <= M; dx++) { const c = corr(ok[i], ok[j], dx); if (c > bc) { bc = c; bd = dx; } } sh[i][j] = bd; sh[j][i] = -bd; cr[i][j] = cr[j][i] = bc; }
    for (let i = 0; i < n; i++) {
      const oth = []; for (let j = 0; j < n; j++) if (j !== i && cr[i][j] > 0.3) oth.push(j);
      const P = new Float32Array(w * h);
      if (opts && oth.length >= 2) { oth.forEach(j => { const b = ok[j] + sh[i][j]; for (let y = 0; y < h; y++) { const o = (y0 + y) * W + b; for (let k = -hw; k <= hw; k++) P[y * w + k + hw] += 0.25 * D[o + k - 1] + 0.5 * D[o + k] + 0.25 * D[o + k + 1]; } }); for (let q = 0; q < P.length; q++) P[q] /= oth.length; }
      out.push({ b: ok[i], n: oth.length, sh: Array.from(sh[i]), cr: Array.from(cr[i]).map(v => +v.toFixed(2)) }); void P;
    }
    return { out, w, h };
  }

  /* 9) SOLUZIONE DEL QRS IN UNA FINESTRA (tutte le righe insieme): ogni riga cerca il suo percorso con l'inchiostro lasciato
     libero dalle altre; più ordini di precedenza, vince il costo totale minore. tpl = percorsi del modello del gruppo (battito
     medio): vicino al modello la carta «vuota» non costa (tratto troppo chiaro in quel battito), l'inchiostro vero decide */
  function solveBox(B, rowsY, lims, act, ends, P, mm, orders, sweeps, tpl) {
    const { w, h, R, D, D2, G, Z } = B, n = rowsY.length, N = w * h;
    const F = { W: w, H: h, ya: 0, yb: h - 1, R: new Float32Array(N), D: new Float32Array(N), D2: new Float32Array(N), G, C: new Uint8Array(N), Z, P, w: Math.max(1, Math.round(mm * 0.25)), cH: new Float32Array(N), cV: new Float32Array(N), tg: B.tg || 0 };
    let best = null; const tots = [];
    // partenze: libera (0), prima solo le R (1) o solo le S (2) di ogni riga – la soluzione congiunta parte così da attribuzioni
    // diverse dell'inchiostro sovrapposto e non resta bloccata sulla prima
    orders.forEach(([order, init], oi) => {
      const pp = rowsY.map(() => null); let tot = 0;
      for (let sw = 0; sw < sweeps; sw++) {
        tot = 0; let ch = false;
        for (const i of order) {
          if (!act[i]) continue;
          const e0 = Math.max(Math.abs(ends[i][0] - rowsY[i]), Math.abs(ends[i][1] - rowsY[i])) + mm * 2.5, u = sw === 0 && init === 2 ? Math.min(e0, lims[i][0]) : lims[i][0], d = sw === 0 && init === 1 ? Math.min(e0, lims[i][1]) : lims[i][1];
          const y0 = Math.max(1, Math.round(rowsY[i] - u) - 2), y1 = Math.min(h - 2, Math.round(rowsY[i] + d) + 2), i0 = y0 * w, i1 = (y1 + 1) * w;
          F.R.set(R.subarray(i0, i1), i0); F.D.set(D.subarray(i0, i1), i0); F.D2.set(D2.subarray(i0, i1), i0); F.C.fill(0, i0, i1);
          for (let q = 0; q < n; q++) if (q !== i && pp[q]) claim(F, pp[q], 0, w - 1, [0, w - 1, y0, y1]);
          fillCosts(F, 0, w - 1, y0, y1);
          if (tpl && tpl[i]) { const m = tpl[i]; for (let k = i0; k < i1; k++) if (m[k]) { if (F.cV[k] > 0.02) F.cV[k] = 0.02; if (F.cH[k] > 1) F.cH[k] = 1; } }
          const p = rowPath(F, rowsY[i], u, d, 1, w - 2, mm, ends[i]);
          if (!pp[i] || Math.abs(p.cost - pp[i].cost) > 0.5) ch = true; pp[i] = p; tot += p.cost;
        }
        if (!ch && sw > (init ? 1 : 0)) break;
      }
      tots.push(Math.round(tot)); if (!best || tot < best.tot - 1) best = { pp, tot, oi };
    });
    best.tots = tots; return best;
  }

  /* TRACCIAMENTO COMPLETO: Q = prepare(…); rows = [{ y, xS, xE }] e colX (inizio delle colonne) già sull'immagine raddrizzata */
  function trace(Q, rows, colX, opts) {
    opts = opts || {}; const t0 = now(), mm = Q.mm, ys = rows.map(r => r.y), { W, H, ya, yb } = Q; setRows(Q, ys);
    const D0 = steep(Q, mm), L0 = steep(Q, mm, true), t1 = now(), N = W * H, nR = rows.length;
    const P = levels(Q, D0, L0, mm, ys);
    const RU = rows.map(r => ({ y: Math.round(r.y), xS: Math.max(2, Math.round(r.xS)), xE: Math.min(W - 3, Math.round(r.xE)) }));
    const cU = colX.slice();
    const lz = labelZones(Q, RU, mm, cU, P);
    const F = { W, H, ya, yb, R: Q.R, D: D0, D2: L0, G: Q.G, C: new Uint8Array(N), Z: lz.Z, P, cH: new Float32Array(N).fill(P.PH), cV: new Float32Array(N).fill(P.PV) };
    fillCosts(F, 0, W - 1, ya, yb);
    const lims = RU.map((r, i) => [i ? r.y - RU[i - 1].y + mm * 4 : mm * 22, i < nR - 1 ? RU[i + 1].y - r.y + mm * 4 : mm * 18]);
    const paths = RU.map((r, i) => rowPath(F, r.y, lims[i][0] - mm * 5, lims[i][1] - mm * 5, r.xS, r.xE, mm));
    const t2 = now();
    // colonne del foglio (metà sinistra e destra): QRS simultanei, modello del gruppo, attribuzione congiunta
    const hw = Math.round(mm * 4.2), bw = 2 * hw + 1, bh = yb - ya + 1, info = [], beatsU = [], yB = RU.map(r => r.y - ya);
    const od = RU.map((_, i) => i), orders = nR === 6 ? [od, od.slice().reverse(), [0, 5, 1, 4, 2, 3], [2, 3, 1, 4, 0, 5]] : [od, od.slice().reverse()];
    const cut = (src, b, T) => { const A = new T(bw * bh); for (let y = 0; y < bh; y++) { const o = (y + ya) * W + b - hw; for (let x = 0; x < bw; x++) A[y * bw + x] = src[o + x]; } return A; };
    const edges = cU.map((x, i) => [Math.round(i ? x : Math.min(...RU.map(r => r.xS))), Math.round(i < cU.length - 1 ? cU[i + 1] : Math.max(...RU.map(r => r.xE)))]);
    const win = new Float32Array(bw); for (let k = 0; k < bw; k++) { const a = Math.abs(k - hw) / mm; win[k] = a <= 2.7 ? 1 : a >= 3.7 ? 0 : 3.7 - a; }
    edges.forEach(([ea, eb], ci) => {
      const bts = findBeats(paths, Math.max(3, ea), Math.min(W - 4, eb), mm).filter(b => b - hw >= 2 && b + hw <= W - 3);
      const fD = fuse(Q, D0, bts, mm, ya, yb, hw);
      beatsU.push(bts);
      // gruppo di battiti simili al battito più rappresentativo
      let tplP = null, grp = [], ref = -1, sh = null;
      if (fD) {
        const O = fD.out; let bs = -1; O.forEach((o, i) => { const t = o.cr.reduce((a, v) => a + (v > 0.3 ? v : 0), 0); if (t > bs) { bs = t; ref = i; } });
        grp = O.map((o, i) => i).filter(i => i === ref || O[ref].cr[i] > 0.3); sh = grp.map(i => i === ref ? 0 : O[ref].sh[i]);
        if (grp.length >= 3) {
          const avg = src => { const A = new Float32Array(bw * bh); grp.forEach((g, k) => { const b = O[g].b + sh[k]; for (let y = 0; y < bh; y++) { const o = (y + ya) * W + b - hw; for (let x = 0; x < bw; x++) A[y * bw + x] += 0.25 * src[o + x - 1] + 0.5 * src[o + x] + 0.25 * src[o + x + 1]; } }); for (let i = 0; i < A.length; i++) A[i] /= grp.length; return A; };
          // la media di più battiti ha un rumore di fondo molto più basso: soglie proprie, riportate sulla scala del singolo battito
          // la media di più battiti ha un rumore di fondo proprio (residui della griglia più forti dove il foglio è deformato):
          // soglia locale dai bordi della finestra, in fasce di 12 mm
          const norm = (A, q0, q1) => { const bd = Math.round(mm * 6), nb = Math.ceil(bh / bd), T0 = new Float32Array(nb); for (let j = 0; j < nb; j++) { const ed = []; for (let y = Math.max(0, Math.round((j - 0.5) * bd)); y < Math.min(bh, (j + 1.5) * bd); y++) { if (yB.some(v => Math.abs(v - y) < mm * 2)) continue; for (let k = 0; k < bw; k++) if (Math.abs(k - hw) > hw * 0.6) ed.push(A[y * bw + k]); } T0[j] = Math.max(q0 * 0.3, pct(ed, 0.97) * 1.25); }
            for (let y = 0; y < bh; y++) { const n0 = T0[Math.min(nb - 1, (y / bd) | 0)], n1 = Math.max(q0, n0 * 2.6); for (let x = 0; x < bw; x++) { const i = y * bw + x, u = q0 + (A[i] - n0) / (n1 - n0) * (q1 - q0); A[i] = u < 0 ? 0 : u * win[x]; } } return A; };
          // tratti ripidi cercati direttamente sull'inchiostro MEDIO del gruppo (×3): anche le branche che nel singolo battito
          // sono invisibili emergono
          const RA = avg(Q.R), R3 = RA.map(v => Math.min(255, v * 3)), QB = { W: bw, H: bh, ya: 0, yb: bh - 1, R: R3, G: new Uint8Array(bw * bh), dark: Q.dark * 3, r0: Math.max(5, Q.dark * 0.09), box: true };
          const TB = { tg: 0.8, w: bw, h: bh, R: RA, D: norm(Float32Array.from(steep(QB, mm)), P.v0, P.v1), D2: norm(Float32Array.from(steep(QB, mm, true)), P.l0, P.l1), G: new Uint8Array(bw * bh), Z: cut(lz.Z, O[ref].b, Uint8Array) };
          const act = RU.map((r, i) => grp.filter(g => paths[i].x0 <= O[g].b - hw && paths[i].x1 >= O[g].b + hw).length >= grp.length / 2);
          const ends = RU.map((r, i) => { const e0 = [], e1 = []; grp.forEach((g, k) => { const b = O[g].b + sh[k]; const a = paths[i].yo[b - hw + 1], z = paths[i].yi[b + hw - 1]; if (a >= 0 && z >= 0) { e0.push(a - ya); e1.push(z - ya); } }); return [e0.length ? pct(e0, 0.5) : yB[i], e1.length ? pct(e1, 0.5) : yB[i]]; });
          const s = solveBox(TB, yB, lims, act, ends, P, mm, [[od, 0], [orders[1], 0], [od, 1], [orders[1], 1], [od, 2], [orders[1], 2]], 5, null);
          tplP = { pp: s.pp, oi: s.oi, TB }; info.tb = info.tb || []; info.tb.push(tplP); if (DBG) console.log('  modello', ci, 'battiti', grp.length + '/' + bts.length, s.tots.join(' '), '→', s.oi);
        }
      }
      let nT = 0;
      bts.forEach(b => {
        const gi = tplP ? grp.findIndex(g => fD.out[g].b === b) : -1, xa = b - hw;
        const act = RU.map((r, i) => paths[i].x0 <= xa + 1 && paths[i].x1 >= b + hw - 1 && r.xS <= xa + 1);
        const BB = { w: bw, h: bh, R: cut(Q.R, b, Float32Array), D: cut(D0, b, Float32Array), D2: cut(L0, b, Float32Array), G: cut(Q.G, b, Uint8Array), Z: cut(lz.Z, b, Uint8Array) };
        let tpl = null;
        if (gi >= 0) {
          nT++; const dx = sh[gi], T = tplP.TB;
          for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const xs = x - dx, i = y * bw + x; if (xs < 0 || xs >= bw) continue; const q = y * bw + xs, k = win[x]; BB.D[i] = BB.D[i] * (1 - 0.65 * k) + T.D[q] * 0.65 * k; BB.D2[i] = BB.D2[i] * (1 - 0.65 * k) + T.D2[q] * 0.65 * k; }
          const c = Math.max(1, Math.round(mm * 0.3));
          tpl = tplP.pp.map(p => { if (!p) return null; const m = new Uint8Array(bw * bh); for (let x = 1; x < bw - 1; x++) { if (p.yo[x] < 0 || !win[x]) continue; const y0 = Math.min(p.yi[x], p.yo[x]), y1 = Math.max(p.yi[x], p.yo[x]); if (y1 - y0 < 2) continue; for (let y = y0; y <= y1; y++) for (let k = -c; k <= c; k++) { const xx = x + dx + k; if (xx >= 0 && xx < bw) m[y * bw + xx] = 1; } } return m; });
        }
        const ends = RU.map((r, i) => [paths[i].yo[xa + 1] - ya, paths[i].yi[b + hw - 1] - ya]);
        const s = solveBox(BB, yB, lims, act, ends, P, mm, gi >= 0 ? [[od, 0]] : [[od, 0], [orders[1], 0], [od, 1]], gi >= 0 ? 2 : 4, tpl);
        s.pp.forEach((p, i) => { if (!p) return; for (let x = 1; x < bw - 1; x++) if (p.yo[x] >= 0) { paths[i].yi[xa + x] = p.yi[x] + ya; paths[i].yo[xa + x] = p.yo[x] + ya; } });
      });
      info.push({ n: bts.length, tpl: nT });
    });
    // PUNTE SPURIE fuori dai QRS (residui di una linea della griglia, scritte): escursioni più strette di 1,2 mm (< 48 ms) che
    // si allontanano di > 0,5 mm dalla mediana locale non sono onde dell'ECG (P ≥ 2 mm, T ≥ 4 mm) → interpolate
    let nSp = 0;
    paths.forEach((p, i) => {
      const inQ = new Uint8Array(W); beatsU.forEach(b => b.forEach(c => { for (let x = Math.max(0, Math.round(c - mm * 2.7)); x <= Math.min(W - 1, c + mm * 2.7); x++) inQ[x] = 1; }));
      const y = new Float32Array(W).fill(NaN), r = Math.max(2, Math.round(mm * 1.2)); for (let x = p.x0; x <= p.x1; x++) if (p.yo[x] >= 0) y[x] = (p.yi[x] + p.yo[x]) / 2;
      const bad = new Uint8Array(W);
      for (let x = p.x0; x <= p.x1; x++) { if (inQ[x] || isNaN(y[x])) continue; const v = []; for (let k = -r; k <= r; k++) if (x + k >= p.x0 && x + k <= p.x1 && !isNaN(y[x + k])) v.push(y[x + k]); v.sort((a, b) => a - b); const m = v[v.length >> 1]; if (Math.max(Math.abs(p.yi[x] - m), Math.abs(p.yo[x] - m)) > mm * 0.5 && Math.abs(y[x] - m) > mm * 0.25) bad[x] = 1; }
      for (let x = p.x0; x <= p.x1; x++) { if (!bad[x]) continue; let e = x; while (e < p.x1 && (bad[e + 1] || (e + 2 <= p.x1 && bad[e + 2]))) e++; let jump = 0; for (let k = Math.max(p.x0, x - 2); k <= Math.min(p.x1, e + 2); k++) jump = Math.max(jump, Math.abs(p.yo[k] - p.yi[k])); if (jump < mm * 1.3) { x = e; continue; } // apice di una T alta: nessun salto verticale
        const a = x > p.x0 ? p.yo[x - 1] : p.yi[Math.min(p.x1, e + 1)], z = e < p.x1 ? p.yi[e + 1] : p.yo[Math.max(p.x0, x - 1)]; for (let k = x; k <= e; k++) { const v = Math.round(a + (z - a) * (k - x + 1) / (e - x + 2)); p.yi[k] = p.yo[k] = v; } nSp++; x = e; }
      void i;
    });
    info.punte = nSp;
    if (DBG) console.log('  tempi: preparazione', t1 - t0, 'righe', t2 - t1, 'QRS', now() - t2, 'punte tolte', nSp);
    return { Q, D: D0, paths, rows: RU, colU: cU, beats: beatsU, zones: lz.zones, info, P, ms: now() - t0 };
  }
  /* 10) DAL PERCORSO AI PUNTI del segnale (px): tratti piani = baricentro dell'inchiostro (sub-pixel); tratti ripidi = ingresso e
     uscita della colonna; le punte di R e S (cambio di direzione) si accorciano di metà dello spessore della linea */
  function toPoints(T, i) {
    const { Q, paths, P } = T, { W, R, G } = Q, p = paths[i], cols = new Array(W).fill(null), pts = [];
    // spessore tipico della linea nei tratti piani
    const th = []; const lv = P.dark * 0.35;
    for (let x = p.x0; x <= p.x1; x += 3) { if (p.yo[x] < 0 || Math.abs(p.yo[x] - p.yi[x]) > 1) continue; const y = p.yi[x]; let a = y, b = y; while (a > Q.ya && R[(a - 1) * W + x] >= lv && y - a < 12) a--; while (b < Q.yb && R[(b + 1) * W + x] >= lv && b - y < 12) b++; th.push(b - a + 1); }
    const thick = Math.max(1.5, pct(th, 0.5)), h = thick / 2, r = Math.max(2, Math.round(thick * 0.9));
    const cen = (x, y) => { let s = 0, w = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy <= Q.ya || yy >= Q.yb) continue; const v = Math.max(0, R[yy * W + x] - lv * 0.5); s += v * yy; w += v; } return w > lv ? s / w : y; };
    let gap = 0;
    for (let x = p.x0; x <= p.x1; x++) {
      const a = p.yi[x], b = p.yo[x]; if (a < 0 || b < 0) continue;
      const d = b - a;
      if (Math.abs(d) <= 2) { const c = cen(x, Math.round((a + b) / 2)); cols[x] = [c - h, c + h]; pts.push([x, c]); }
      else {
        let ya2 = a, yb2 = b; const nx = x < p.x1 && p.yo[x + 1] >= 0 ? p.yo[x + 1] - p.yi[x + 1] : 0, pv = x > p.x0 && p.yo[x - 1] >= 0 ? p.yo[x - 1] - p.yi[x - 1] : 0, sg = Math.sign(d);
        if (Math.sign(nx) !== sg) yb2 -= sg * Math.min(h * 0.8, Math.abs(d) * 0.4);
        if (pv && Math.sign(pv) !== sg) ya2 += sg * Math.min(h * 0.8, Math.abs(d) * 0.4);
        cols[x] = [Math.min(ya2, yb2) - h, Math.max(ya2, yb2) + h]; pts.push([x, ya2], [x + 0.5, yb2]);
      }
      void G; void gap;
    }
    return { cols, pts, th: thick, x0: p.x0, x1: p.x1 };
  }
  root.ECGTrace = { trace, toPoints, dbg: v => { DBG = v; }, prepare, setRows, inkMask, rows6, pulses6, gridStepX, steep, rowPath, levels, fillCosts, _t: { fuse, runMedian, paperLevel, pct, warpField } };
})(typeof window !== 'undefined' ? window : this);
