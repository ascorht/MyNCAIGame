// Atlas slicer: removes the baked checkerboard background, splits each atlas
// into rows/columns automatically, and re-packs every frame into a uniform cell
// anchored at the character's feet so animations don't jitter.
(function () {
  const CELL_W = 280, CELL_H = 260, FOOT_Y = 236;

  function loadImage(src) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('failed to load ' + src));
      im.src = src;
    });
  }

  function getData(im) {
    const c = document.createElement('canvas');
    c.width = im.width; c.height = im.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0);
    return x.getImageData(0, 0, c.width, c.height);
  }

  // Background = neutral grey/white checker pixels. Flood from the borders, then
  // also clear enclosed checker pockets (they contain both checker shades).
  function removeBackground(d) {
    const W = d.width, H = d.height, p = d.data, N = W * H;
    const neutral = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      neutral[i] = mn > 195 && mx - mn < 16 ? 1 : 0;
    }
    const bg = new Uint8Array(N);
    const seen = new Uint8Array(N);
    const stack = new Int32Array(N);
    const fill = (seed, collect) => {
      let sp = 0; stack[sp++] = seed; seen[seed] = 1;
      const comp = collect ? [] : null;
      while (sp) {
        const i = stack[--sp];
        if (collect) comp.push(i); else bg[i] = 1;
        const x = i % W;
        const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W];
        for (const j of nb) {
          if (j >= 0 && j < N && !seen[j] && neutral[j]) { seen[j] = 1; stack[sp++] = j; }
        }
      }
      return comp;
    };
    for (let x = 0; x < W; x++) {
      for (const i of [x, (H - 1) * W + x]) if (neutral[i] && !seen[i]) fill(i, false);
    }
    for (let y = 0; y < H; y++) {
      for (const i of [y * W, y * W + W - 1]) if (neutral[i] && !seen[i]) fill(i, false);
    }
    for (let i = 0; i < N; i++) {
      if (neutral[i] && !seen[i]) {
        const comp = fill(i, true);
        let lo = false, hi = false;
        for (const k of comp) { const v = p[k * 4]; if (v < 248) lo = true; else hi = true; }
        if (comp.length >= 24 && lo && hi) for (const k of comp) bg[k] = 1;
      }
    }
    // Soften the light halo left by anti-aliasing against the checkerboard.
    for (let pass = 0; pass < 2; pass++) {
      const add = [];
      for (let i = 0; i < N; i++) {
        if (bg[i]) continue;
        const x = i % W;
        const touches = (x > 0 && bg[i - 1]) || (x < W - 1 && bg[i + 1]) || (i >= W && bg[i - W]) || (i < N - W && bg[i + W]);
        if (!touches) continue;
        const r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (mn > 150 && mx - mn < 34) add.push(i);
      }
      for (const i of add) bg[i] = 1;
    }
    for (let i = 0; i < N; i++) if (bg[i]) p[i * 4 + 3] = 0;
    return bg;
  }

  function runs(arr, thr, minLen) {
    const r = []; let s = -1;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] > thr) { if (s < 0) s = i; }
      else if (s >= 0) { if (i - s > minLen) r.push([s, i - 1]); s = -1; }
    }
    if (s >= 0 && arr.length - s > minLen) r.push([s, arr.length - 1]);
    return r;
  }

  // Split a row band into `count` frames: cut at the emptiest column near each
  // evenly spaced boundary (handles frames whose effects touch neighbours).
  function columnCuts(colp, W, count) {
    const cuts = [0];
    for (let k = 1; k < count; k++) {
      const target = Math.round((k * W) / count);
      let best = target, bestV = Infinity;
      for (let x = target - 70; x <= target + 70; x++) {
        const v = colp[x] + Math.abs(x - target) * 0.02;
        if (v < bestV) { bestV = v; best = x; }
      }
      cuts.push(best);
    }
    cuts.push(W);
    return cuts;
  }

  async function sliceAtlas(src, cols) {
    const im = await loadImage(src);
    const d = getData(im);
    const W = d.width, H = d.height;
    const bg = removeBackground(d);
    const rowp = new Float32Array(H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!bg[y * W + x]) rowp[y]++;
    const bands = runs(rowp, 2, 20);

    const rows = [];
    for (const [y0, y1] of bands) {
      const colp = new Float32Array(W);
      for (let y = y0; y <= y1; y++) for (let x = 0; x < W; x++) if (!bg[y * W + x]) colp[x]++;
      const cuts = columnCuts(colp, W, cols);
      const cellOf = (x) => { let c = 0; while (c < cols - 1 && x >= cuts[c + 1]) c++; return c; };
      // Label connected blobs in this band; small blobs (slash arcs, sparks)
      // belong wholly to the frame holding their centre, so effects that
      // cross a cut line stay with their own frame.
      const BW = W, BH = y1 - y0 + 1;
      const label = new Int32Array(BW * BH).fill(-1);
      const owner = new Int32Array(BW * BH).fill(-1);
      const stack = [];
      for (let s = 0; s < BW * BH; s++) {
        if (label[s] >= 0 || bg[(s / BW | 0) * W + y0 * W + (s % BW)]) continue;
        const comp = [];
        label[s] = s; stack.push(s);
        let mnx = W, mxx = 0, sx = 0;
        while (stack.length) {
          const k = stack.pop(); comp.push(k);
          const x = k % BW; sx += x;
          if (x < mnx) mnx = x; if (x > mxx) mxx = x;
          const nb = [x > 0 ? k - 1 : -1, x < BW - 1 ? k + 1 : -1, k - BW, k + BW];
          for (const j of nb) {
            if (j < 0 || j >= BW * BH || label[j] >= 0) continue;
            if (bg[(j / BW | 0) * W + y0 * W + (j % BW)]) continue;
            label[j] = s; stack.push(j);
          }
        }
        const wide = mxx - mnx > (W / cols) * 1.15;
        const c0 = cellOf(sx / comp.length);
        for (const k of comp) owner[k] = wide ? cellOf(k % BW) : c0;
      }
      const frames = [];
      for (let c = 0; c < cols; c++) {
        const xa = Math.max(0, cuts[c] - 120), xb = Math.min(W, cuts[c + 1] + 120);
        let minX = W, maxX = -1, minY = H, maxY = -1;
        let sumX = 0, cnt = 0;
        for (let y = y0; y <= y1; y++) {
          for (let x = xa; x < xb; x++) {
            const i = y * W + x;
            if (owner[(y - y0) * BW + x] !== c) continue;
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
            // weight dark armour pixels (body) more than bright glow/effects
            const lum = d.data[i * 4] + d.data[i * 4 + 1] + d.data[i * 4 + 2];
            const w = lum < 360 ? 1 : 0.15;
            sumX += x * w; cnt += w;
          }
        }
        const cx = cnt ? sumX / cnt : (xa + xb) / 2;
        const cell = document.createElement('canvas');
        cell.width = CELL_W; cell.height = CELL_H;
        const g = cell.getContext('2d');
        const dx = Math.round(CELL_W / 2 - cx);
        const dy = Math.round(FOOT_Y - maxY);
        const out = g.createImageData(CELL_W, CELL_H);
        for (let y = minY; y <= maxY; y++) {
          const ty = y + dy; if (ty < 0 || ty >= CELL_H) continue;
          for (let x = minX; x <= maxX; x++) {
            const tx = x + dx; if (tx < 0 || tx >= CELL_W) continue;
            if (owner[(y - y0) * BW + x] !== c) continue;
            const si = (y * W + x) * 4, di = (ty * CELL_W + tx) * 4;
            out.data[di] = d.data[si]; out.data[di + 1] = d.data[si + 1];
            out.data[di + 2] = d.data[si + 2]; out.data[di + 3] = d.data[si + 3];
          }
        }
        g.putImageData(out, 0, 0);
        frames.push(cell);
      }
      rows.push(frames);
    }
    return rows;
  }

  window.Sprites = {
    CELL_W, CELL_H, FOOT_Y,
    async loadAll(onProgress) {
      const step = (n) => onProgress && onProgress(n);
      const hit = await sliceAtlas('assets/hit.webp', 4); step(1);
      const attack = await sliceAtlas('assets/attack.webp', 6); step(2);
      const walk = await sliceAtlas('assets/walk.webp', 6); step(3);
      return { hit, attack, walk };
    },
  };
})();
