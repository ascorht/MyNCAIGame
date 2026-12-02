// FIREWALL KNIGHT — dodge game
(function () {
  const W = 1280, H = 720;
  const FLOOR = { x: 40, y: 96, w: 1200, h: 590 };
  const DIR = { DOWN: 0, UP: 1, LEFT: 2, RIGHT: 3 };
  const DIR_VEC = [[0, 1], [0, -1], [-1, 0], [1, 0]];
  const SCALE = 0.22;            // sprite cell -> screen (half of the original 0.44)
  const BODY_Y = 22;             // body centre above the feet
  const BODY_R = 9;              // player hit radius (proportional 7.5, slightly enlarged)
  const MAX_HP = 5;
  const ATTACK_CD = 0.96;        // delay between attacks (doubled)
  const TYPE_BASE = 5, TYPE_MIN = 1; // typing revive time limit: 5s, -1s per attempt
  const WORDS = ['firewall', 'packet', 'kernel', 'malware', 'cipher', 'router', 'binary', 'socket',
    'encrypt', 'server', 'patch', 'token', 'proxy', 'debug', 'reboot', 'shield', 'access', 'syntax',
    'buffer', 'cache', 'vector', 'daemon', 'script', 'signal', 'backup', 'domain', 'hacker', 'virus'];

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.width = W; canvas.height = H;

  let sprites = null, map = null, state = 'menu';
  let player, bullets, drones, lasers, nodes, pickups, particles, floaters;
  let time, score, kills, level, spawnT, shake, best = 0, flash;
  let onGameOver = () => {}, onHud = () => {}, onTyping = () => {};
  let typing = null, typingCount = 0, revives = 0;

  try { best = +localStorage.getItem('fk_best') || 0; } catch (e) {}

  // ---------------------------------------------------------------- audio --
  let actx = null;
  function beep(freq, dur, type, vol, slide) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), gn = actx.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, actx.currentTime);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, actx.currentTime + dur);
      gn.gain.setValueAtTime(vol || 0.05, actx.currentTime);
      gn.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      o.connect(gn); gn.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + dur);
    } catch (e) {}
  }
  const sfx = {
    slash: () => beep(900, 0.12, 'sawtooth', 0.035, 240),
    pop: () => beep(520, 0.09, 'square', 0.04, 1400),
    hurt: () => beep(180, 0.3, 'sawtooth', 0.07, 50),
    dash: () => beep(300, 0.14, 'triangle', 0.05, 900),
    heal: () => { beep(660, 0.1, 'triangle', 0.05); setTimeout(() => beep(990, 0.14, 'triangle', 0.05), 90); },
    warn: () => beep(1200, 0.06, 'square', 0.02),
    over: () => beep(400, 0.8, 'sawtooth', 0.06, 40),
  };

  // ---------------------------------------------------------------- input --
  const keys = new Set();
  const pressed = new Set();
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    KeyJ: 'attack', Space: 'attack', KeyK: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash',
    KeyP: 'pause', Escape: 'pause',
  };
  window.addEventListener('keydown', (e) => {
    const a = KEYMAP[e.code];
    if (!a || state === 'menu' || state === 'typing') return;
    e.preventDefault();
    if (!keys.has(a)) pressed.add(a);
    keys.add(a);
  });
  window.addEventListener('keyup', (e) => { const a = KEYMAP[e.code]; if (a) keys.delete(a); });
  window.addEventListener('blur', () => { keys.clear(); if (state === 'play') togglePause(true); });

  // ---------------------------------------------------------------- setup --
  function reset() {
    map = CyberMap.generate(W, H, FLOOR);
    player = {
      x: W / 2, y: FLOOR.y + FLOOR.h / 2 + 40, dir: DIR.DOWN,
      anim: 'idle', at: 0, hp: MAX_HP, inv: 0, hitT: 0, atkT: 0, atkCd: 0,
      dashT: 0, dashCd: 0, kx: 0, ky: 0, trail: [], swung: false,
    };
    bullets = []; drones = []; lasers = []; nodes = []; pickups = []; particles = []; floaters = [];
    time = 0; score = 0; kills = 0; level = 1; shake = 0; flash = 0;
    typing = null; typingCount = 0; revives = 0;
    spawnT = { bit: 1.2, node: 6, laser: 10, drone: 8, heal: 18 };
  }

  function start() { reset(); state = 'play'; keys.clear(); pressed.clear(); emitHud(); }

  function togglePause(force) {
    if (state === 'play') state = 'pause';
    else if (state === 'pause' && !force) state = 'play';
    emitHud();
  }

  // ------------------------------------------------------------- spawning --
  const rand = (a, b) => a + Math.random() * (b - a);
  function edgePoint() {
    const side = (Math.random() * 4) | 0;
    if (side === 0) return [rand(0, W), -20];
    if (side === 1) return [rand(0, W), H + 20];
    if (side === 2) return [-20, rand(0, H)];
    return [W + 20, rand(0, H)];
  }
  function spawnBit() {
    const [x, y] = edgePoint();
    const tx = player.x + rand(-160, 160), ty = player.y - BODY_Y + rand(-120, 120);
    const a = Math.atan2(ty - y, tx - x);
    const sp = rand(150, 210) + level * 14;
    bullets.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 9, kind: 'bit', life: 12 });
  }
  function spawnNode() {
    nodes.push({ x: rand(FLOOR.x + 80, FLOOR.x + FLOOR.w - 80), y: rand(FLOOR.y + 60, FLOOR.y + FLOOR.h - 60), t: 0, warn: 1.2, n: 10 + Math.min(level * 2, 14) });
  }
  function spawnLaser() {
    const horiz = Math.random() < 0.5;
    const pos = horiz ? rand(FLOOR.y + 40, FLOOR.y + FLOOR.h - 20) : rand(FLOOR.x + 40, FLOOR.x + FLOOR.w - 40);
    lasers.push({ horiz, pos, t: 0, warn: 1.1, on: 0.45, w: 26 });
  }
  function spawnDrone() {
    const [x, y] = edgePoint();
    drones.push({ x, y, hp: 2, r: 20, t: 0, flash: 0, sp: 70 + level * 6 });
  }

  // ------------------------------------------------------------- particles --
  function burst(x, y, color, n, sp) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 7, s = rand(40, sp || 220);
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.7), max: 0.7, c: color, sz: rand(2, 4) });
    }
  }
  function floatText(x, y, txt, c) { floaters.push({ x, y, txt, c, t: 0 }); }

  // --------------------------------------------------------------- update --
  function hurt(fromX, fromY) {
    if (player.inv > 0 || player.hp <= 0) return;
    player.hp--;
    player.inv = 1.5; player.hitT = 0.55; player.atkT = 0;
    player.anim = 'hit'; player.at = 0;
    const a = Math.atan2(player.y - BODY_Y - fromY, player.x - fromX);
    player.kx = Math.cos(a) * 300; player.ky = Math.sin(a) * 300;
    shake = 14; flash = 0.25;
    burst(player.x, player.y - BODY_Y, '#7fe6ff', 18);
    sfx.hurt();
    emitHud();
    if (player.hp <= 0) startTyping();
  }

  // ------------------------------------------------- typing revive minigame --
  function startTyping() {
    const limit = Math.max(TYPE_MIN, TYPE_BASE - typingCount);
    typingCount++;
    let word = WORDS[(Math.random() * WORDS.length) | 0];
    if (typing && typing.word === word) word = WORDS[(WORDS.indexOf(word) + 1) % WORDS.length];
    typing = { word, limit, t: 0, round: typingCount, next: Math.max(TYPE_MIN, limit - 1) };
    state = 'typing';
    keys.clear(); pressed.clear();
    sfx.warn();
    onTyping({ phase: 'start', ...typing });
  }

  function typingSubmit(text) {
    if (state !== 'typing' || !typing) return false;
    if (text.trim().toLowerCase() !== typing.word) return false;
    // success: revive with one extra life
    revives++;
    player.hp = 1;
    player.inv = 2.2; player.hitT = 0; player.kx = player.ky = 0;
    player.anim = 'idle'; player.at = 0;
    const cx = player.x, cy = player.y - BODY_Y;
    for (const b of bullets) if (Math.hypot(b.x - cx, b.y - cy) < 260) { b.dead = true; burst(b.x, b.y, '#7fe6ff', 4, 120); }
    lasers = [];
    burst(cx, cy, '#6dffb0', 30, 300);
    floatText(cx, cy - 20, 'REBOOT +1', '#6dffb0');
    sfx.heal();
    onTyping({ phase: 'success', ...typing });
    typing = null;
    state = 'play';
    emitHud();
    return true;
  }

  function typingFail() {
    onTyping({ phase: 'fail', ...typing });
    typing = null;
    state = 'dying'; player.anim = 'dead'; player.at = 0;
    setTimeout(() => {
      state = 'over';
      const final = Math.floor(score);
      const isBest = final > best;
      if (isBest) { best = final; try { localStorage.setItem('fk_best', String(best)); } catch (e) {} }
      sfx.over();
      onGameOver({ score: final, time, kills, best, isBest, revives });
    }, 1300);
  }

  function update(dt) {
    time += dt;
    level = 1 + Math.floor(time / 15);
    score += dt * 10;
    const p = player;
    const alive = state === 'play';

    // timers
    p.inv = Math.max(0, p.inv - dt);
    p.atkCd = Math.max(0, p.atkCd - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.at += dt;

    if (alive) {
      // --- movement
      let mx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
      let my = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
      const moving = mx || my;
      if (moving) { const l = Math.hypot(mx, my); mx /= l; my /= l; }

      if (p.hitT > 0) {
        p.hitT -= dt;
        if (p.hitT <= 0) { p.anim = 'idle'; }
      } else {
        if (pressed.has('dash') && p.dashCd <= 0 && p.atkT <= 0) {
          const [dx, dy] = moving ? [mx, my] : DIR_VEC[p.dir];
          p.dashT = 0.18; p.dashCd = 1.1; p.dvx = dx * 820; p.dvy = dy * 820;
          p.inv = Math.max(p.inv, 0.26);
          sfx.dash();
        }
        if (pressed.has('attack') && p.atkCd <= 0 && p.dashT <= 0) {
          p.atkT = 0.42; p.atkCd = ATTACK_CD; p.anim = 'attack'; p.at = 0; p.swung = false;
          sfx.slash();
        }
        if (moving && p.atkT <= 0) {
          if (mx && Math.abs(mx) >= Math.abs(my) * 0.7) p.dir = mx < 0 ? DIR.LEFT : DIR.RIGHT;
          else p.dir = my < 0 ? DIR.UP : DIR.DOWN;
        }
        const sp = p.atkT > 0 ? 90 : 270;
        if (p.dashT > 0) {
          p.dashT -= dt;
          p.x += p.dvx * dt; p.y += p.dvy * dt;
          p.trail.push({ x: p.x, y: p.y, dir: p.dir, f: Math.floor(p.at * 10) % 6, life: 0.25 });
        } else {
          p.x += mx * sp * dt; p.y += my * sp * dt;
        }
        if (p.atkT > 0) {
          p.atkT -= dt;
          if (p.atkT <= 0) p.anim = moving ? 'walk' : 'idle';
        } else {
          const want = moving ? 'walk' : 'idle';
          if (p.anim !== want) { p.anim = want; p.at = 0; }
        }
      }
      // knockback
      p.x += p.kx * dt; p.y += p.ky * dt;
      p.kx *= Math.pow(0.002, dt); p.ky *= Math.pow(0.002, dt);
      p.x = Math.max(FLOOR.x + 12, Math.min(FLOOR.x + FLOOR.w - 12, p.x));
      p.y = Math.max(FLOOR.y + 36, Math.min(FLOOR.y + FLOOR.h - 4, p.y));

      // --- sword hitbox (active during the swing frames)
      if (p.atkT > 0 && p.atkT < 0.32 && p.atkT > 0.12) {
        const [vx, vy] = DIR_VEC[p.dir];
        const cx = p.x, cy = p.y - BODY_Y;
        const inArc = (x, y, r) => {
          const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
          if (d > 52 + r) return false;
          if (d < 14) return true;
          return (dx * vx + dy * vy) / d > 0.2;
        };
        for (const b of bullets) {
          if (!b.dead && inArc(b.x, b.y, b.r)) {
            b.dead = true; kills++; score += 15;
            burst(b.x, b.y, '#ff5fa8', 10, 160); sfx.pop();
            floatText(b.x, b.y, '+15', '#ff9fd0');
          }
        }
        for (const d of drones) {
          if (!d.dead && d.flash <= 0 && inArc(d.x, d.y, d.r)) {
            d.hp--; d.flash = 0.3;
            d.x += vx * 40; d.y += vy * 40;
            burst(d.x, d.y, '#ffb347', 10, 180); sfx.pop();
            if (d.hp <= 0) {
              d.dead = true; kills++; score += 60; shake = Math.max(shake, 6);
              burst(d.x, d.y, '#ffb347', 26, 260);
              floatText(d.x, d.y, '+60', '#ffd08a');
            }
          }
        }
      }

      // --- spawn schedule (gets faster with level)
      for (const k in spawnT) spawnT[k] -= dt;
      if (spawnT.bit <= 0) { const n = 1 + Math.floor(level / 3); for (let i = 0; i < n; i++) spawnBit(); spawnT.bit = Math.max(0.28, 1.0 - level * 0.08); }
      if (spawnT.node <= 0 && level >= 2) { spawnNode(); spawnT.node = Math.max(2.6, 7 - level * 0.5); }
      if (spawnT.laser <= 0 && level >= 2) { spawnLaser(); if (level >= 5) spawnLaser(); spawnT.laser = Math.max(2.8, 8 - level * 0.5); }
      if (spawnT.drone <= 0 && level >= 3) { spawnDrone(); spawnT.drone = Math.max(4, 11 - level * 0.6); }
      if (spawnT.heal <= 0) {
        if (p.hp < MAX_HP) pickups.push({ x: rand(FLOOR.x + 80, FLOOR.x + FLOOR.w - 80), y: rand(FLOOR.y + 90, FLOOR.y + FLOOR.h - 30), t: 0 });
        spawnT.heal = 20;
      }
    } else if (p.anim === 'dead') {
      p.x += p.kx * dt; p.y += p.ky * dt;
      p.kx *= Math.pow(0.002, dt); p.ky *= Math.pow(0.002, dt);
    }

    const bx = p.x, by = p.y - BODY_Y, BR = BODY_R;

    // bullets
    for (const b of bullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.x < -60 || b.x > W + 60 || b.y < -60 || b.y > H + 60) b.dead = true;
      if (!b.dead && alive && Math.hypot(b.x - bx, b.y - by) < b.r + BR) { b.dead = true; hurt(b.x, b.y); }
    }
    // spawner nodes
    for (const n of nodes) {
      n.t += dt;
      if (n.t > n.warn && !n.fired) {
        n.fired = true;
        const off = Math.random() * 7;
        for (let i = 0; i < n.n; i++) {
          const a = off + (i / n.n) * Math.PI * 2, sp = 150 + level * 8;
          bullets.push({ x: n.x, y: n.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 7, kind: 'ring', life: 8 });
        }
        burst(n.x, n.y, '#ff5fa8', 16); sfx.warn();
      }
      if (n.t > n.warn + 0.4) n.dead = true;
    }
    // lasers
    for (const l of lasers) {
      const prev = l.t; l.t += dt;
      if (prev < l.warn && l.t >= l.warn) { shake = Math.max(shake, 5); sfx.warn(); }
      if (l.t > l.warn && l.t < l.warn + l.on && alive) {
        const d = l.horiz ? Math.abs(by - l.pos) : Math.abs(bx - l.pos);
        if (d < l.w / 2 + BR * 0.7) hurt(l.horiz ? bx : l.pos, l.horiz ? l.pos : by);
      }
      if (l.t > l.warn + l.on) l.dead = true;
    }
    // drones chase
    for (const d of drones) {
      d.t += dt; d.flash = Math.max(0, d.flash - dt);
      const a = Math.atan2(by - d.y, bx - d.x);
      d.x += Math.cos(a) * d.sp * dt; d.y += Math.sin(a) * d.sp * dt;
      if (alive && !d.dead && Math.hypot(d.x - bx, d.y - by) < d.r + BR) hurt(d.x, d.y);
    }
    // pickups
    for (const k of pickups) {
      k.t += dt;
      if (alive && Math.hypot(k.x - bx, k.y - by) < 26) {
        k.dead = true; p.hp = Math.min(MAX_HP, p.hp + 1); sfx.heal();
        burst(k.x, k.y, '#6dffb0', 16); floatText(k.x, k.y, 'PATCH +1', '#6dffb0'); emitHud();
      }
      if (k.t > 9) k.dead = true;
    }
    for (const q of particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.92; q.life -= dt; }
    for (const f of floaters) { f.t += dt; f.y -= 40 * dt; }
    for (const t of p.trail) t.life -= dt;

    bullets = bullets.filter((b) => !b.dead);
    nodes = nodes.filter((n) => !n.dead);
    lasers = lasers.filter((l) => !l.dead);
    drones = drones.filter((d) => !d.dead);
    pickups = pickups.filter((k) => !k.dead);
    particles = particles.filter((q) => q.life > 0);
    floaters = floaters.filter((f) => f.t < 0.9);
    p.trail = p.trail.filter((t) => t.life > 0);
    shake = Math.max(0, shake - dt * 40);
    flash = Math.max(0, flash - dt);
    pressed.clear();
  }

  // ----------------------------------------------------------------- draw --
  function playerFrame() {
    const p = player, d = p.dir;
    switch (p.anim) {
      case 'walk': return sprites.walk[d][Math.floor(p.at * 11) % 6];
      case 'attack': return sprites.attack[d][Math.min(5, Math.floor(p.at * 14.5))];
      case 'hit': { const seq = [1, 1, 2, 2, 2, 3]; return sprites.hit[d][seq[Math.min(seq.length - 1, Math.floor(p.at * 11))]]; }
      case 'dead': return sprites.hit[d][2];
      default: return sprites.hit[d][0];
    }
  }

  function drawSprite(img, x, y, alpha) {
    const w = Sprites.CELL_W * SCALE, h = Sprites.CELL_H * SCALE;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, x - w / 2, y - Sprites.FOOT_Y * SCALE, w, h);
    ctx.globalAlpha = 1;
  }

  function drawPlayer() {
    const p = player;
    // dash afterimages
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const t of p.trail) drawSprite(sprites.walk[t.dir][t.f], t.x, t.y, t.life * 1.6);
    ctx.restore();
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 1, 13, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(80,200,255,0.18)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 1, 17, 5.5, 0, 0, 7); ctx.fill();

    let alpha = 1;
    if (p.anim === 'dead') alpha = Math.max(0, 1 - p.at / 1.3);
    else if (p.inv > 0 && p.hitT <= 0 && Math.floor(p.inv * 18) % 2 === 0) alpha = 0.35;
    const bob = p.anim === 'idle' ? Math.round(Math.sin(time * 3) * 0.6) : 0;
    drawSprite(playerFrame(), p.x, p.y + bob, alpha);

    // sword swing glow arc
    if (p.anim === 'attack' && p.atkT < 0.34 && p.atkT > 0.1) {
      const base = [Math.PI / 2, -Math.PI / 2, Math.PI, 0][p.dir];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(120,230,255,${(p.atkT - 0.1) * 2.2})`;
      ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(p.x, p.y - BODY_Y, 40, base - 1.1, base + 1.1); ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(230,255,255,0.8)';
      ctx.beginPath(); ctx.arc(p.x, p.y - BODY_Y, 40, base - 0.9, base + 0.9); ctx.stroke();
      ctx.restore();
    }
  }

  function drawHazards() {
    const t = time;
    // lasers
    for (const l of lasers) {
      ctx.save();
      if (l.t < l.warn) {
        const k = l.t / l.warn;
        ctx.strokeStyle = `rgba(255,70,140,${0.25 + 0.5 * (Math.sin(t * 30) * 0.5 + 0.5) * k})`;
        ctx.setLineDash([14, 10]); ctx.lineWidth = 2;
        ctx.beginPath();
        if (l.horiz) { ctx.moveTo(FLOOR.x, l.pos); ctx.lineTo(FLOOR.x + FLOOR.w, l.pos); }
        else { ctx.moveTo(l.pos, FLOOR.y); ctx.lineTo(l.pos, FLOOR.y + FLOOR.h); }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,70,140,0.9)'; ctx.font = 'bold 14px Orbitron, monospace';
        const [wx, wy] = l.horiz ? [FLOOR.x + 10, l.pos - 8] : [l.pos + 8, FLOOR.y + 20];
        ctx.fillText('⚠ FIREWALL BREACH', wx, wy);
      } else {
        const k = 1 - (l.t - l.warn) / l.on;
        ctx.globalCompositeOperation = 'lighter';
        ctx.shadowColor = '#ff3d8b'; ctx.shadowBlur = 30;
        ctx.fillStyle = `rgba(255,60,140,${0.6 * k})`;
        const w = l.w * (0.6 + 0.4 * k);
        if (l.horiz) ctx.fillRect(0, l.pos - w / 2, W, w); else ctx.fillRect(l.pos - w / 2, 0, w, H);
        ctx.fillStyle = `rgba(255,230,245,${0.9 * k})`;
        if (l.horiz) ctx.fillRect(0, l.pos - 3, W, 6); else ctx.fillRect(l.pos - 3, 0, 6, H);
      }
      ctx.restore();
    }
    // spawner nodes (warning)
    for (const n of nodes) {
      const k = Math.min(1, n.t / n.warn);
      ctx.save();
      ctx.translate(n.x, n.y); ctx.rotate(t * 3);
      ctx.strokeStyle = `rgba(255,80,160,${0.4 + 0.6 * k})`; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ctx.lineTo(Math.cos(a) * (40 - 22 * k), Math.sin(a) * (40 - 22 * k)); }
      ctx.closePath(); ctx.stroke();
      ctx.fillStyle = `rgba(255,80,160,${0.25 * k})`; ctx.fill();
      ctx.restore();
    }
    // pickups
    for (const k of pickups) {
      const y = k.y + Math.sin(k.t * 4) * 4, a = k.t > 7 && Math.floor(k.t * 10) % 2 ? 0.3 : 1;
      ctx.save(); ctx.globalAlpha = a;
      ctx.shadowColor = '#6dffb0'; ctx.shadowBlur = 18;
      ctx.fillStyle = '#0b2a22'; ctx.strokeStyle = '#6dffb0'; ctx.lineWidth = 2;
      ctx.fillRect(k.x - 14, y - 14, 28, 28); ctx.strokeRect(k.x - 14, y - 14, 28, 28);
      ctx.fillStyle = '#6dffb0'; ctx.fillRect(k.x - 2.5, y - 8, 5, 16); ctx.fillRect(k.x - 8, y - 2.5, 16, 5);
      ctx.restore();
    }
    // drones
    for (const d of drones) {
      ctx.save(); ctx.translate(d.x, d.y);
      ctx.shadowColor = '#ff9a3c'; ctx.shadowBlur = 18;
      ctx.fillStyle = d.flash > 0 ? '#fff' : '#2a1206';
      ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2.5;
      ctx.rotate(Math.sin(d.t * 4) * 0.2);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? d.r * 0.7 : d.r; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff5a3c'; ctx.beginPath(); ctx.arc(0, 0, 6 + Math.sin(d.t * 8), 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd08a'; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center';
      ctx.fillText(d.hp > 1 ? 'MAL' : 'ERR', 0, -d.r - 6);
      ctx.restore();
    }
    // bullets ("virus bits")
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of bullets) {
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 2.4);
      g.addColorStop(0, 'rgba(255,240,250,1)');
      g.addColorStop(0.35, b.kind === 'ring' ? 'rgba(255,90,200,0.9)' : 'rgba(255,60,120,0.9)');
      g.addColorStop(1, 'rgba(255,40,120,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 2.4, 0, 7); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#300818'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
    for (const b of bullets) if (b.kind === 'bit') ctx.fillText((b.x | 0) % 2 ? '1' : '0', b.x, b.y + 3.5);
    ctx.textAlign = 'left';
  }

  function drawFx() {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const q of particles) { ctx.globalAlpha = Math.max(0, q.life / q.max); ctx.fillStyle = q.c; ctx.fillRect(q.x, q.y, q.sz, q.sz); }
    ctx.restore();
    ctx.font = 'bold 16px Orbitron, monospace'; ctx.textAlign = 'center';
    for (const f of floaters) { ctx.globalAlpha = 1 - f.t / 0.9; ctx.fillStyle = f.c; ctx.fillText(f.txt, f.x, f.y); }
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }

  function render(dt) {
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
    CyberMap.draw(ctx, map, time, state === 'pause' ? 0 : dt);
    drawHazards();
    // depth-sort: player vs drones by y
    drawPlayer();
    drawFx();
    ctx.restore();
    if (flash > 0) { ctx.fillStyle = `rgba(255,40,110,${flash * 0.9})`; ctx.fillRect(0, 0, W, H); }
    if (state === 'pause') {
      ctx.fillStyle = 'rgba(2,6,18,0.6)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#9fe8ff'; ctx.font = 'bold 48px Orbitron, monospace'; ctx.textAlign = 'center';
      ctx.fillText('PAUSED', W / 2, H / 2);
      ctx.font = '18px "Noto Sans KR", sans-serif'; ctx.fillText('P / Esc 키로 계속하기', W / 2, H / 2 + 40);
      ctx.textAlign = 'left';
    }
  }

  // ----------------------------------------------------------------- loop --
  let last = performance.now(), hudT = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (sprites && map) {
      if (state === 'play' || state === 'pause') {
        if (pressed.has('pause')) { togglePause(); pressed.delete('pause'); }
      }
      if (state === 'play' || state === 'dying') update(dt);
      if (state === 'typing' && typing) {
        // wall-clock timer so a slow frame rate can't stretch the limit
        if (!typing.start) typing.start = now;
        typing.t = (now - typing.start) / 1000;
        onTyping({ phase: 'tick', ...typing });
        if (typing.t >= typing.limit) typingFail();
      }
      if (state !== 'menu') render(state === 'typing' ? 0 : dt);
      hudT += dt;
      if (hudT > 0.1 && state === 'play') { hudT = 0; emitHud(); }
    }
    requestAnimationFrame(frame);
  }

  function emitHud() {
    if (!player) return;
    onHud({ hp: player.hp, maxHp: MAX_HP, score: Math.floor(score), time, level, best, dashCd: player.dashCd, paused: state === 'pause' });
  }

  window.Game = {
    async init(onProgress) {
      sprites = await Sprites.loadAll(onProgress);
      reset(); state = 'menu';
      requestAnimationFrame(frame);
      return sprites;
    },
    start,
    stop() { state = 'menu'; },
    pause: () => togglePause(),
    get best() { return best; },
    set onGameOver(f) { onGameOver = f; },
    set onHud(f) { onHud = f; },
    set onTyping(f) { onTyping = f; },
    typingSubmit,
    // debug hooks for testing
    _advance(sec, god) {
      for (let i = 0; i < sec * 60 && state === 'play'; i++) { if (god) player.inv = 1; update(1 / 60); }
      render(1 / 60);
    },
    _debug: () => ({ state, player, typing, typingCount, bullets: bullets.length, drones: drones.length, lasers: lasers.length, level }),
  };
})();
