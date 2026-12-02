// Procedural "cyber circuit" arena that matches the knight's navy + cyan
// binary-armour look: circuit-board floor, glowing traces with travelling data
// pulses, server-rack walls with blinking LEDs, and binary rain.
(function () {
  function rng(seed) {
    let s = seed >>> 0;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }

  function generate(W, H, floor, seed) {
    const R = rng(seed || (Math.random() * 1e9) | 0);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');

    // --- base -------------------------------------------------------------
    const bgGrad = g.createRadialGradient(W / 2, H * 0.55, 60, W / 2, H * 0.55, W * 0.7);
    bgGrad.addColorStop(0, '#0d1d3a');
    bgGrad.addColorStop(1, '#050a18');
    g.fillStyle = bgGrad;
    g.fillRect(0, 0, W, H);

    // floor plate
    const { x: fx, y: fy, w: fw, h: fh } = floor;
    g.fillStyle = '#081428';
    g.fillRect(fx, fy, fw, fh);

    // tile grid (40px), every 4th line brighter
    const T = 40;
    for (let x = fx; x <= fx + fw; x += T) {
      g.strokeStyle = ((x - fx) / T) % 4 === 0 ? 'rgba(60,140,255,0.16)' : 'rgba(60,140,255,0.07)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x + 0.5, fy); g.lineTo(x + 0.5, fy + fh); g.stroke();
    }
    for (let y = fy; y <= fy + fh; y += T) {
      g.strokeStyle = ((y - fy) / T) % 4 === 0 ? 'rgba(60,140,255,0.16)' : 'rgba(60,140,255,0.07)';
      g.beginPath(); g.moveTo(fx, y + 0.5); g.lineTo(fx + fw, y + 0.5); g.stroke();
    }

    // faint binary engraving
    g.font = '10px monospace';
    for (let i = 0; i < 420; i++) {
      g.fillStyle = `rgba(80,170,255,${0.04 + R() * 0.06})`;
      g.fillText(R() < 0.5 ? '0' : '1', fx + R() * fw, fy + 10 + R() * (fh - 10));
    }

    // --- chips --------------------------------------------------------------
    const chips = [];
    for (let i = 0; i < 7; i++) {
      const cw = (2 + ((R() * 3) | 0)) * T, ch = (2 + ((R() * 2) | 0)) * T;
      const cx = fx + T + Math.floor(R() * ((fw - cw - 2 * T) / T)) * T;
      const cy = fy + T + Math.floor(R() * ((fh - ch - 2 * T) / T)) * T;
      if (chips.some((o) => cx < o.x + o.w + T && cx + cw + T > o.x && cy < o.y + o.h + T && cy + ch + T > o.y)) continue;
      chips.push({ x: cx, y: cy, w: cw, h: ch });
    }
    // keep the spawn centre clear
    const clear = (x, y) => Math.abs(x - W / 2) < 140 && Math.abs(y - (fy + fh / 2)) < 110;
    for (let k = chips.length - 1; k >= 0; k--) {
      const o = chips[k];
      if (clear(o.x + o.w / 2, o.y + o.h / 2)) chips.splice(k, 1);
    }

    // --- traces -------------------------------------------------------------
    const traces = [];
    const step = T / 2;
    for (let i = 0; i < 34; i++) {
      let x = fx + step * (1 + Math.floor(R() * (fw / step - 2)));
      let y = fy + step * (1 + Math.floor(R() * (fh / step - 2)));
      const pts = [[x, y]];
      let dir = (R() * 4) | 0;
      const len = 6 + ((R() * 14) | 0);
      for (let s = 0; s < len; s++) {
        if (R() < 0.3) dir = (dir + (R() < 0.5 ? 1 : 3)) % 4;
        const dx = [1, 0, -1, 0][dir] * step, dy = [0, 1, 0, -1][dir] * step;
        const nx = x + dx, ny = y + dy;
        if (nx < fx + step || nx > fx + fw - step || ny < fy + step || ny > fy + fh - step) break;
        x = nx; y = ny; pts.push([x, y]);
      }
      if (pts.length > 3) traces.push(pts);
    }
    for (const pts of traces) {
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(40,120,255,0.18)'; g.lineWidth = 6;
      g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      g.strokeStyle = 'rgba(90,190,255,0.55)'; g.lineWidth = 1.6;
      g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      for (const [x, y] of [pts[0], pts[pts.length - 1]]) {
        g.fillStyle = '#0a1a33'; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill();
        g.strokeStyle = 'rgba(120,210,255,0.9)'; g.lineWidth = 1.5; g.stroke();
      }
    }

    for (const o of chips) {
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(o.x + 6, o.y + 8, o.w, o.h);
      g.fillStyle = '#0b1830';
      g.fillRect(o.x, o.y, o.w, o.h);
      g.strokeStyle = 'rgba(90,180,255,0.6)'; g.lineWidth = 2;
      g.strokeRect(o.x + 1, o.y + 1, o.w - 2, o.h - 2);
      g.fillStyle = 'rgba(90,180,255,0.5)';
      for (let x = o.x + 8; x < o.x + o.w - 4; x += 10) { g.fillRect(x, o.y - 5, 4, 5); g.fillRect(x, o.y + o.h, 4, 5); }
      for (let y = o.y + 8; y < o.y + o.h - 4; y += 10) { g.fillRect(o.x - 5, y, 5, 4); g.fillRect(o.x + o.w, y, 5, 4); }
      g.strokeStyle = 'rgba(70,160,255,0.25)'; g.lineWidth = 1;
      g.strokeRect(o.x + 10, o.y + 10, o.w - 20, o.h - 20);
      g.fillStyle = 'rgba(120,210,255,0.55)';
      g.font = 'bold 11px monospace'; g.textAlign = 'center';
      g.fillText(['</>', '0x1F', 'SYS', 'FW', 'AES', '{ }'][(R() * 6) | 0], o.x + o.w / 2, o.y + o.h / 2 + 4);
      g.textAlign = 'left';
    }

    // --- walls: server racks ---------------------------------------------
    const leds = [];
    const drawRack = (x, y, w, h, vertical) => {
      g.fillStyle = '#0a1224';
      g.fillRect(x, y, w, h);
      g.strokeStyle = 'rgba(70,150,255,0.35)'; g.lineWidth = 1;
      if (!vertical) {
        for (let u = x; u < x + w; u += 64) {
          g.fillStyle = '#0d1a33'; g.fillRect(u + 3, y + 6, 58, h - 12);
          g.strokeRect(u + 3.5, y + 6.5, 57, h - 13);
          for (let r = y + 14; r < y + h - 12; r += 11) {
            g.fillStyle = 'rgba(30,60,110,0.9)'; g.fillRect(u + 9, r, 34, 5);
            leds.push({ x: u + 50, y: r + 2, p: R() * 6, s: 0.5 + R() * 3, c: R() < 0.82 ? 0 : 1 });
          }
        }
      } else {
        for (let v = y; v < y + h; v += 48) {
          g.fillStyle = '#0d1a33'; g.fillRect(x + 4, v + 3, w - 8, 42);
          g.strokeRect(x + 4.5, v + 3.5, w - 9, 41);
          leds.push({ x: x + w / 2, y: v + 24, p: R() * 6, s: 0.5 + R() * 3, c: R() < 0.85 ? 0 : 1 });
        }
      }
    };
    drawRack(0, 0, W, fy - 6, false);
    drawRack(0, fy - 6, fx - 6, fh + 12, true);
    drawRack(fx + fw + 6, fy - 6, W - (fx + fw + 6), fh + 12, true);
    g.fillStyle = '#0a1224'; g.fillRect(0, fy + fh + 6, W, H - (fy + fh + 6));

    // neon border around the floor
    g.shadowColor = '#3cc8ff'; g.shadowBlur = 16;
    g.strokeStyle = 'rgba(110,215,255,0.95)'; g.lineWidth = 2.5;
    g.strokeRect(fx - 3, fy - 3, fw + 6, fh + 6);
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(60,140,255,0.35)'; g.lineWidth = 1;
    g.strokeRect(fx - 8, fy - 8, fw + 16, fh + 16);

    // vignette
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,10,0.55)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);

    // Pulses travel along traces
    const pulses = traces.map((pts) => {
      let total = 0; const seg = [];
      for (let k = 1; k < pts.length; k++) {
        const l = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
        seg.push(l); total += l;
      }
      return { pts, seg, total, off: R() * total, speed: 40 + R() * 90 };
    });

    const rain = [];
    for (let i = 0; i < 26; i++) rain.push({ x: 8 + R() * (W - 16), y: R() * (fy - 10), v: 20 + R() * 40 });

    return { canvas: c, pulses, leds, rain, floor };
  }

  function pointOn(p, d) {
    d = ((d % p.total) + p.total) % p.total;
    for (let k = 0; k < p.seg.length; k++) {
      if (d <= p.seg[k]) {
        const t = d / p.seg[k], a = p.pts[k], b = p.pts[k + 1];
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      }
      d -= p.seg[k];
    }
    return p.pts[p.pts.length - 1];
  }

  function draw(ctx, map, t, dt) {
    ctx.drawImage(map.canvas, 0, 0);
    // data pulses
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of map.pulses) {
      p.off += p.speed * dt;
      for (let k = 0; k < 4; k++) {
        const [x, y] = pointOn(p, p.off - k * 6);
        ctx.fillStyle = `rgba(120,220,255,${0.75 - k * 0.18})`;
        ctx.beginPath(); ctx.arc(x, y, 2.6 - k * 0.4, 0, 7); ctx.fill();
      }
    }
    // LEDs
    for (const l of map.leds) {
      const on = Math.sin(t * l.s + l.p) > 0.1;
      ctx.fillStyle = l.c ? (on ? 'rgba(255,90,170,0.95)' : 'rgba(90,30,60,0.6)') : (on ? 'rgba(90,220,255,0.95)' : 'rgba(30,70,110,0.6)');
      ctx.fillRect(l.x, l.y, 4, 3);
    }
    // binary rain on the top wall
    ctx.font = '11px monospace';
    for (const r of map.rain) {
      r.y += r.v * dt;
      if (r.y > map.floor.y - 14) r.y = -10;
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = `rgba(80,200,255,${0.32 - k * 0.07})`;
        ctx.fillText(((r.x * 7 + k + ((t * 6) | 0)) | 0) % 2 ? '1' : '0', r.x, r.y - k * 12);
      }
    }
    ctx.restore();
    // scan line sweep
    const f = map.floor;
    const sy = f.y + ((t * 90) % (f.h + 80)) - 40;
    const sg = ctx.createLinearGradient(0, sy - 30, 0, sy + 30);
    sg.addColorStop(0, 'rgba(80,200,255,0)');
    sg.addColorStop(0.5, 'rgba(80,200,255,0.06)');
    sg.addColorStop(1, 'rgba(80,200,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(f.x, Math.max(f.y, sy - 30), f.w, Math.min(60, f.y + f.h - Math.max(f.y, sy - 30)));
  }

  window.CyberMap = { generate, draw };
})();
