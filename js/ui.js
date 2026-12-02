(function () {
  const $ = (id) => document.getElementById(id);
  const menu = $('menu'), play = $('play'), over = $('over');

  function show(el) {
    for (const s of document.querySelectorAll('.screen')) s.classList.toggle('active', s === el);
  }

  // ---- animated background (binary rain) -----------------------------------
  const bg = $('bgfx'), bctx = bg.getContext('2d');
  let cols = [];
  function resizeBg() {
    bg.width = innerWidth; bg.height = innerHeight;
    cols = Array.from({ length: Math.ceil(innerWidth / 22) }, () => ({ y: Math.random() * innerHeight, v: 30 + Math.random() * 70 }));
  }
  resizeBg(); addEventListener('resize', resizeBg);

  // ---- character preview on the menu ---------------------------------------
  const pv = $('preview'), pctx = pv.getContext('2d');
  let sprites = null;
  const SEQ = [
    { set: 'walk', dir: 0, n: 6, fps: 10, label: 'MOVE ▼' },
    { set: 'walk', dir: 3, n: 6, fps: 10, label: 'MOVE ▶' },
    { set: 'attack', dir: 3, n: 6, fps: 12, label: 'ATTACK' },
    { set: 'walk', dir: 1, n: 6, fps: 10, label: 'MOVE ▲' },
    { set: 'walk', dir: 2, n: 6, fps: 10, label: 'MOVE ◀' },
    { set: 'attack', dir: 0, n: 6, fps: 12, label: 'ATTACK' },
    { set: 'hit', dir: 0, n: 4, fps: 6, label: 'HIT' },
  ];

  let last = performance.now(), t = 0;
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    if (menu.classList.contains('active')) {
      // bg rain
      bctx.fillStyle = 'rgba(4,8,20,0.18)'; bctx.fillRect(0, 0, bg.width, bg.height);
      bctx.font = '14px monospace';
      cols.forEach((c, i) => {
        c.y += c.v * dt; if (c.y > bg.height + 20) c.y = -20;
        bctx.fillStyle = 'rgba(70,180,255,0.35)';
        bctx.fillText(Math.random() < 0.5 ? '0' : '1', i * 22 + 4, c.y);
      });
      if (sprites) {
        const step = Math.floor(t / 1.6) % SEQ.length, s = SEQ[step];
        const local = t % 1.6;
        const f = s.set === 'walk' || s.set === 'hit' ? Math.floor(local * s.fps) % s.n : Math.min(s.n - 1, Math.floor(local * s.fps));
        const img = sprites[s.set][s.dir][f];
        pctx.clearRect(0, 0, pv.width, pv.height);
        // pedestal
        const g = pctx.createRadialGradient(150, 262, 4, 150, 262, 110);
        g.addColorStop(0, 'rgba(90,210,255,0.55)'); g.addColorStop(1, 'rgba(90,210,255,0)');
        pctx.fillStyle = g; pctx.beginPath(); pctx.ellipse(150, 262, 110, 26, 0, 0, 7); pctx.fill();
        pctx.strokeStyle = 'rgba(120,220,255,0.7)'; pctx.lineWidth = 2;
        pctx.beginPath(); pctx.ellipse(150, 262, 78, 17, 0, 0, 7); pctx.stroke();
        const sc = 1.0;
        pctx.drawImage(img, 150 - (Sprites.CELL_W * sc) / 2, 262 - Sprites.FOOT_Y * sc, Sprites.CELL_W * sc, Sprites.CELL_H * sc);
        $('previewLabel').textContent = s.label;
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // ---- HUD -----------------------------------------------------------------
  const shieldSvg = '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z"/></svg>';
  Game.onHud = (h) => {
    let html = '';
    for (let i = 0; i < h.maxHp; i++) html += `<span class="${i < h.hp ? 'on' : ''}">${shieldSvg}</span>`;
    $('hp').innerHTML = html;
    $('score').textContent = h.score.toLocaleString();
    $('time').textContent = h.time.toFixed(1);
    $('level').textContent = h.level;
    $('dashBar').style.width = `${(1 - Math.min(1, h.dashCd / 1.1)) * 100}%`;
  };
  // ---- typing revive minigame ---------------------------------------------
  const typingEl = $('typing'), tInput = $('tInput');
  let curWord = '';
  function paintWord() {
    const v = tInput.value.toLowerCase();
    $('tWord').innerHTML = [...curWord].map((ch, i) =>
      `<span class="${i < v.length ? (v[i] === ch ? 'ok' : 'bad') : ''}">${ch.toUpperCase()}</span>`).join('');
  }
  tInput.addEventListener('input', () => {
    paintWord();
    const v = tInput.value.toLowerCase();
    if (v.length >= curWord.length && v !== curWord) {
      typingEl.querySelector('.card').classList.remove('shake');
      void typingEl.offsetWidth;
      typingEl.querySelector('.card').classList.add('shake');
    }
    Game.typingSubmit(tInput.value);
  });
  tInput.addEventListener('keydown', (e) => { if (e.code === 'Enter') Game.typingSubmit(tInput.value); });
  Game.onTyping = (s) => {
    if (s.phase === 'start') {
      curWord = s.word;
      tInput.value = ''; tInput.disabled = false;
      $('tRound').textContent = s.round;
      $('tLimit').textContent = s.limit;
      $('tNext').textContent = s.next;
      $('tResult').textContent = ''; $('tResult').className = 'type-result';
      $('tBar').style.width = '100%'; $('tBar').classList.remove('low');
      $('tLeft').textContent = s.limit.toFixed(1);
      paintWord();
      typingEl.classList.add('show');
      setTimeout(() => tInput.focus(), 0);
    } else if (s.phase === 'tick') {
      const left = Math.max(0, s.limit - s.t);
      $('tLeft').textContent = left.toFixed(1);
      $('tBar').style.width = `${(left / s.limit) * 100}%`;
      $('tBar').classList.toggle('low', left < Math.min(1.5, s.limit * 0.4));
    } else {
      const ok = s.phase === 'success';
      tInput.disabled = true; tInput.blur();
      $('tResult').textContent = ok ? 'REBOOT COMPLETE — LIFE +1' : 'TIME OUT';
      $('tResult').className = 'type-result ' + (ok ? 'ok' : 'bad');
      setTimeout(() => typingEl.classList.remove('show'), ok ? 450 : 700);
    }
  };

  Game.onGameOver = (r) => {
    $('oRevives').textContent = r.revives || 0;
    $('oScore').textContent = r.score.toLocaleString();
    $('oTime').textContent = r.time.toFixed(1) + 's';
    $('oKills').textContent = r.kills;
    $('oBest').textContent = r.best.toLocaleString();
    $('newBest').style.display = r.isBest ? 'block' : 'none';
    over.classList.add('show');
    $('retryBtn').focus();
  };

  function begin() {
    over.classList.remove('show');
    typingEl.classList.remove('show');
    show(play);
    Game.start();
  }
  $('playBtn').addEventListener('click', begin);
  $('retryBtn').addEventListener('click', begin);
  $('menuBtn').addEventListener('click', () => {
    over.classList.remove('show');
    Game.stop();
    $('bestMenu').textContent = Game.best.toLocaleString();
    show(menu);
  });
  addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && menu.classList.contains('active') && !$('playBtn').disabled) begin();
  });

  // ---- boot ----------------------------------------------------------------
  $('bestMenu').textContent = Game.best.toLocaleString();
  Game.init((n) => { $('previewLabel').textContent = `LOADING ${n}/3`; })
    .then((s) => {
      sprites = s;
      $('playBtn').disabled = false;
    })
    .catch((err) => {
      $('previewLabel').textContent = 'LOAD ERROR';
      console.error(err);
    });
})();
