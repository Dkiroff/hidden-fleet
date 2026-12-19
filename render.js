/* Hidden Fleet: canvas drawing. Ocean, ship silhouettes, flares, ripples, sonar rings. */
(function (HF) {
  'use strict';
  const N = HF.N, TAU = Math.PI * 2;
  const FOAM = '143,240,224', FLARE = '255,90,31', SIGNAL = '255,210,74';
  HF.reduceMotion = false;

  const geo = (size) => { const L = size * 0.075; return { size, L, c: (size - L) / N, ox: L, oy: L }; };
  HF.geo = geo;
  HF.cellAt = (g, px, py) => {
    const x = Math.floor((px - g.ox) / g.c), y = Math.floor((py - g.oy) / g.c);
    return x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x;
  };
  const org = (g, i) => [g.ox + (i % N) * g.c, g.oy + Math.floor(i / N) * g.c];
  const mid = (g, i) => { const o = org(g, i); return [o[0] + g.c / 2, o[1] + g.c / 2]; };

  /* keep the canvas square and sharp */
  HF.fit = (cv) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.max(160, Math.round(cv.clientWidth));
    if (cv._w !== w || cv._dpr !== dpr) {
      cv._w = w; cv._dpr = dpr;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(w * dpr);
    }
    return w;
  };

  /* ---------- water and grid ---------- */
  function ocean(ctx, g, t) {
    const S = g.c * N;
    const gr = ctx.createLinearGradient(0, g.oy, 0, g.oy + S);
    gr.addColorStop(0, '#0f4a68');
    gr.addColorStop(1, '#06263a');
    ctx.fillStyle = gr;
    ctx.fillRect(g.ox, g.oy, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.rect(g.ox, g.oy, S, S);
    ctx.clip();
    const tt = HF.reduceMotion ? 0 : t;
    for (let k = 0; k < 9; k++) {
      ctx.beginPath();
      const base = g.oy + ((k + 0.5) * S) / 9;
      for (let x = 0; x <= S + 1; x += g.c / 3) {
        const y = base + Math.sin((x / g.c) * 1.1 + tt * 0.0007 * (1 + k * 0.07) + k * 1.7) * g.c * 0.12 +
          Math.sin((x / g.c) * 0.45 - tt * 0.0004 + k) * g.c * 0.08;
        if (x) ctx.lineTo(g.ox + x, y); else ctx.moveTo(g.ox + x, y);
      }
      ctx.strokeStyle = 'rgba(' + FOAM + ',' + (0.05 + 0.014 * (k % 3)) + ')';
      ctx.lineWidth = Math.max(1, g.c * 0.05);
      ctx.stroke();
    }
    ctx.restore();
  }

  function grid(ctx, g) {
    const S = g.c * N;
    ctx.strokeStyle = 'rgba(' + FOAM + ',.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k <= N; k++) {
      const p = Math.round(g.ox + k * g.c) + 0.5, q = Math.round(g.oy + k * g.c) + 0.5;
      ctx.moveTo(p, g.oy); ctx.lineTo(p, g.oy + S);
      ctx.moveTo(g.ox, q); ctx.lineTo(g.ox + S, q);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(' + FOAM + ',.5)';
    ctx.strokeRect(g.ox + 0.5, g.oy + 0.5, S, S);
    ctx.fillStyle = 'rgba(195,210,220,.8)';
    ctx.font = '600 ' + g.L * 0.6 + 'px "Barlow Semi Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let k = 0; k < N; k++) {
      ctx.fillText('ABCDEFGHIJ'[k], g.ox + (k + 0.5) * g.c, g.L * 0.5);
      ctx.fillText(String(k + 1), g.L * 0.5, g.oy + (k + 0.5) * g.c);
    }
  }

  /* ---------- ships ---------- */
  const PAL = {
    own: { a: '#b4c7d3', b: '#6c8598', edge: '#1b2f3d', detail: '#4d6678', accent: '#e4eef4' },
    sunk: { a: '#3d4850', b: '#232c33', edge: '#8a2f16', detail: '#192026', accent: '#4c5c67' },
    ghost: { a: '#b4c7d3', b: '#6c8598', edge: '#8ff0e0', detail: '#4d6678', accent: '#e4eef4' },
    bad: { a: '#d9a08a', b: '#a0553b', edge: '#ff5a1f', detail: '#6e3523', accent: '#ffd9c8' },
    reveal: { a: '#7d8f9c', b: '#4a5d6b', edge: '#2d4252', detail: '#33495a', accent: '#a5b6c2' },
  };

  function hullPath(ctx, len) {
    const b = len - 0.04;
    ctx.beginPath();
    ctx.moveTo(0.08, 0.24);
    ctx.lineTo(b - 0.7, 0.15);
    ctx.quadraticCurveTo(b - 0.16, 0.18, b, 0.5);
    ctx.quadraticCurveTo(b - 0.16, 0.82, b - 0.7, 0.85);
    ctx.lineTo(0.08, 0.76);
    ctx.quadraticCurveTo(0.02, 0.5, 0.08, 0.24);
    ctx.closePath();
  }
  function capsule(ctx, len) {
    const x0 = 0.1, x1 = len - 0.08, y0 = 0.3, y1 = 0.7, r = 0.2;
    ctx.beginPath();
    ctx.moveTo(x0 + r, y0);
    ctx.lineTo(x1 - r, y0);
    ctx.arc(x1 - r, 0.5, r, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(x0 + r, y1);
    ctx.arc(x0 + r, 0.5, r, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.closePath();
  }
  function turret(ctx, x, y, p, barrel) {
    ctx.fillStyle = p.detail;
    ctx.strokeStyle = p.edge;
    ctx.lineWidth = 0.03;
    ctx.beginPath(); ctx.arc(x, y, 0.13, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = p.edge;
    ctx.lineWidth = 0.05;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + barrel, y); ctx.stroke();
  }

  function drawShip(ctx, g, s, style, alpha) {
    const c = g.c, len = s.len, p = PAL[style] || PAL.own;
    const o = org(g, s.cells[0]);
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    if (s.horiz) ctx.translate(o[0], o[1]);
    else { ctx.translate(o[0] + c, o[1]); ctx.rotate(Math.PI / 2); }
    ctx.scale(c, c);
    const sub = s.id === 3;
    // shadow
    ctx.save();
    ctx.translate(0.03, 0.07);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    if (sub) capsule(ctx, len); else hullPath(ctx, len);
    ctx.fill();
    ctx.restore();
    // body
    const gr = ctx.createLinearGradient(0, 0.15, 0, 0.85);
    gr.addColorStop(0, p.a);
    gr.addColorStop(1, p.b);
    ctx.fillStyle = gr;
    ctx.strokeStyle = p.edge;
    ctx.lineWidth = 0.05;
    if (sub) capsule(ctx, len); else hullPath(ctx, len);
    ctx.fill();
    ctx.stroke();
    // deck detail
    if (s.id === 0) {
      ctx.setLineDash([0.14, 0.12]);
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 0.03;
      ctx.beginPath(); ctx.moveTo(0.3, 0.55); ctx.lineTo(len - 0.8, 0.55); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = p.detail;
      ctx.fillRect(len * 0.58, 0.17, 0.3, 0.17);
      ctx.strokeStyle = p.edge; ctx.lineWidth = 0.025;
      ctx.strokeRect(len * 0.58, 0.17, 0.3, 0.17);
    } else if (s.id === 1) {
      turret(ctx, 0.85, 0.5, p, 0.3);
      turret(ctx, 1.4, 0.5, p, 0.3);
      turret(ctx, len - 0.95, 0.5, p, 0.28);
      ctx.fillStyle = p.accent; ctx.fillRect(2.0, 0.38, 0.28, 0.24);
      ctx.strokeStyle = p.edge; ctx.lineWidth = 0.025; ctx.strokeRect(2.0, 0.38, 0.28, 0.24);
    } else if (s.id === 2) {
      turret(ctx, 0.75, 0.5, p, 0.28);
      turret(ctx, len - 0.9, 0.5, p, 0.26);
      ctx.fillStyle = p.accent; ctx.fillRect(1.25, 0.38, 0.26, 0.24);
      ctx.strokeStyle = p.edge; ctx.lineWidth = 0.025; ctx.strokeRect(1.25, 0.38, 0.26, 0.24);
    } else if (s.id === 3) {
      ctx.fillStyle = p.accent;
      ctx.strokeStyle = p.edge; ctx.lineWidth = 0.03;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(len * 0.42, 0.36, 0.34, 0.28, 0.06) : ctx.rect(len * 0.42, 0.36, 0.34, 0.28);
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = p.edge; ctx.lineWidth = 0.035;
      ctx.beginPath(); ctx.moveTo(len * 0.42 + 0.22, 0.36); ctx.lineTo(len * 0.42 + 0.22, 0.2); ctx.lineTo(len * 0.42 + 0.34, 0.2); ctx.stroke();
    } else {
      ctx.fillStyle = p.accent; ctx.fillRect(0.55, 0.36, 0.45, 0.28);
      ctx.strokeStyle = p.edge; ctx.lineWidth = 0.025; ctx.strokeRect(0.55, 0.36, 0.45, 0.28);
      turret(ctx, 1.35, 0.5, p, 0.2);
    }
    ctx.restore();
  }

  /* ---------- marks ---------- */
  function flame(ctx, g, i, t) {
    const [cx, cy] = mid(g, i);
    const pulse = HF.reduceMotion ? 1 : 0.85 + 0.15 * Math.sin(t * 0.008 + i * 1.3);
    const r = g.c * 0.55 * pulse;
    const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, 'rgba(255,242,180,.95)');
    gr.addColorStop(0.35, 'rgba(255,120,30,.85)');
    gr.addColorStop(1, 'rgba(' + FLARE + ',0)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,232,170,.9)';
    ctx.lineWidth = Math.max(1, g.c * 0.05);
    const q = g.c * 0.26;
    ctx.beginPath();
    ctx.moveTo(cx - q, cy - q); ctx.lineTo(cx + q, cy + q);
    ctx.moveTo(cx + q, cy - q); ctx.lineTo(cx - q, cy + q);
    ctx.stroke();
  }
  function missMark(ctx, g, i) {
    const [cx, cy] = mid(g, i);
    ctx.strokeStyle = 'rgba(' + FOAM + ',.42)';
    ctx.lineWidth = Math.max(1, g.c * 0.04);
    for (const r of [0.13, 0.25]) { ctx.beginPath(); ctx.arc(cx, cy, g.c * r, 0, TAU); ctx.stroke(); }
    ctx.fillStyle = 'rgba(' + FOAM + ',.55)';
    ctx.beginPath(); ctx.arc(cx, cy, g.c * 0.04, 0, TAU); ctx.fill();
  }
  function mineIcon(ctx, g, i, state) {
    const [cx, cy] = mid(g, i);
    const r = g.c * 0.19;
    ctx.save();
    ctx.translate(cx, cy);
    if (state === 'spent') {
      ctx.strokeStyle = 'rgba(' + SIGNAL + ',.55)';
      ctx.lineWidth = Math.max(1, g.c * 0.05);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2); ctx.lineTo(Math.cos(a) * r * 2.1, Math.sin(a) * r * 2.1); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(' + SIGNAL + ',.35)';
      ctx.beginPath(); ctx.arc(0, 0, r * 1.1, 0, TAU); ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(' + SIGNAL + ',.9)';
      ctx.lineWidth = Math.max(1, g.c * 0.05);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + 0.4;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); ctx.lineTo(Math.cos(a) * r * 1.7, Math.sin(a) * r * 1.7); ctx.stroke();
      }
      ctx.fillStyle = '#16232d';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(' + SIGNAL + ',.9)';
      ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.3, r * 0.22, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function ping(ctx, g, p, t) {
    const cells = HF.area3(p.i);
    ctx.save();
    ctx.fillStyle = 'rgba(' + FOAM + ',.09)';
    for (const c of cells) { const o = org(g, c); ctx.fillRect(o[0], o[1], g.c, g.c); }
    const [cx, cy] = mid(g, p.i);
    const x = p.i % N, y = Math.floor(p.i / N);
    const x0 = Math.max(0, x - 1), x1 = Math.min(N - 1, x + 1), y0 = Math.max(0, y - 1), y1 = Math.min(N - 1, y + 1);
    const o0 = org(g, y0 * N + x0);
    ctx.setLineDash([g.c * 0.14, g.c * 0.1]);
    ctx.strokeStyle = 'rgba(' + FOAM + ',.8)';
    ctx.lineWidth = Math.max(1.2, g.c * 0.045);
    ctx.strokeRect(o0[0] + 1, o0[1] + 1, (x1 - x0 + 1) * g.c - 2, (y1 - y0 + 1) * g.c - 2);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(4,17,27,.72)';
    ctx.beginPath(); ctx.arc(cx, cy, g.c * 0.3, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(' + FOAM + ',.95)';
    ctx.stroke();
    ctx.fillStyle = 'rgb(' + FOAM + ')';
    ctx.font = '400 ' + g.c * 0.42 + 'px "Saira Stencil One", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.count), cx, cy + g.c * 0.02);
    ctx.restore();
  }
  function reticle(ctx, g, aim, t) {
    if (!aim || aim.i < 0) return;
    const col = aim.kind === 'sonar' ? FOAM : FLARE;
    const cells = aim.kind === 'cross' ? HF.crossCells(aim.i) : aim.kind === 'sonar' ? HF.area3(aim.i) : [aim.i];
    ctx.save();
    ctx.fillStyle = 'rgba(' + col + ',.17)';
    for (const c of cells) { const o = org(g, c); ctx.fillRect(o[0], o[1], g.c, g.c); }
    const o = org(g, aim.i);
    const pulse = HF.reduceMotion ? 0 : Math.sin(t * 0.008) * g.c * 0.03;
    const k = g.c * 0.3, pad = g.c * 0.04 - pulse;
    ctx.strokeStyle = 'rgba(' + col + ',1)';
    ctx.lineWidth = Math.max(2, g.c * 0.07);
    ctx.lineCap = 'square';
    const xa = o[0] + pad, xb = o[0] + g.c - pad, ya = o[1] + pad, yb = o[1] + g.c - pad;
    ctx.beginPath();
    ctx.moveTo(xa, ya + k); ctx.lineTo(xa, ya); ctx.lineTo(xa + k, ya);
    ctx.moveTo(xb - k, ya); ctx.lineTo(xb, ya); ctx.lineTo(xb, ya + k);
    ctx.moveTo(xb, yb - k); ctx.lineTo(xb, yb); ctx.lineTo(xb - k, yb);
    ctx.moveTo(xa + k, yb); ctx.lineTo(xa, yb); ctx.lineTo(xa, yb - k);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(' + col + ',.22)';
    ctx.lineWidth = 1;
    const [cx, cy] = mid(g, aim.i);
    ctx.beginPath();
    ctx.moveTo(g.ox, cy); ctx.lineTo(g.ox + g.c * N, cy);
    ctx.moveTo(cx, g.oy); ctx.lineTo(cx, g.oy + g.c * N);
    ctx.stroke();
    ctx.restore();
  }
  function lastMarks(ctx, g, cells, t) {
    if (!cells || !cells.length) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(' + FOAM + ',' + (HF.reduceMotion ? 0.8 : 0.5 + 0.4 * Math.sin(t * 0.006)) + ')';
    ctx.lineWidth = Math.max(1.5, g.c * 0.05);
    for (const c of cells) { const o = org(g, c); ctx.strokeRect(o[0] + 2, o[1] + 2, g.c - 4, g.c - 4); }
    ctx.restore();
  }

  /* ---------- one-shot effects ---------- */
  HF.fx = {
    add(list, type, i, delay, extra) {
      const ps = [];
      const n = type === 'boom' || type === 'mine' ? 14 : type === 'spark' ? 10 : 0;
      for (let k = 0; k < n; k++) ps.push({ a: Math.random() * TAU, v: 0.35 + Math.random() * 0.9, s: 0.05 + Math.random() * 0.07 });
      const dur = { splash: 950, boom: 950, mine: 1100, ping: 1300, spark: 1000, sink: 1500 }[type] || 900;
      list.push(Object.assign({ type, i, t0: performance.now() + (delay || 0), dur: HF.reduceMotion ? Math.min(dur, 400) : dur, ps }, extra || {}));
    },
  };
  function drawFx(ctx, g, list, now) {
    for (let n = list.length - 1; n >= 0; n--) {
      const f = list[n];
      const p = (now - f.t0) / f.dur;
      if (p >= 1) { list.splice(n, 1); continue; }
      if (p < 0) continue;
      const [cx, cy] = mid(g, f.i);
      ctx.save();
      if (f.type === 'splash') {
        ctx.strokeStyle = 'rgba(' + FOAM + ',1)';
        for (let k = 0; k < 3; k++) {
          const q = p - k * 0.14;
          if (q <= 0 || q >= 1) continue;
          ctx.globalAlpha = (1 - q) * 0.9;
          ctx.lineWidth = Math.max(1.5, g.c * 0.06 * (1 - q));
          ctx.beginPath(); ctx.arc(cx, cy, g.c * (0.1 + q * 0.75), 0, TAU); ctx.stroke();
        }
      } else if (f.type === 'boom' || f.type === 'mine') {
        const col = f.type === 'mine' ? SIGNAL : FLARE;
        ctx.globalAlpha = (1 - p) * 0.9;
        ctx.strokeStyle = 'rgba(' + col + ',1)';
        ctx.lineWidth = Math.max(2, g.c * 0.1 * (1 - p));
        ctx.beginPath(); ctx.arc(cx, cy, g.c * (0.2 + p * (f.type === 'mine' ? 1.5 : 1.1)), 0, TAU); ctx.stroke();
        const fl = ctx.createRadialGradient(cx, cy, 0, cx, cy, g.c * (0.9 - p * 0.4));
        fl.addColorStop(0, 'rgba(255,245,200,' + (1 - p) + ')');
        fl.addColorStop(1, 'rgba(' + col + ',0)');
        ctx.fillStyle = fl;
        ctx.beginPath(); ctx.arc(cx, cy, g.c * 0.9, 0, TAU); ctx.fill();
        for (const q of f.ps) {
          ctx.globalAlpha = 1 - p;
          ctx.fillStyle = f.type === 'mine' ? 'rgb(' + SIGNAL + ')' : 'rgb(255,' + Math.round(150 + 80 * (1 - p)) + ',60)';
          ctx.beginPath();
          ctx.arc(cx + Math.cos(q.a) * q.v * g.c * p * 1.5, cy + Math.sin(q.a) * q.v * g.c * p * 1.5, q.s * g.c * (1 - p), 0, TAU);
          ctx.fill();
        }
      } else if (f.type === 'sink') {
        ctx.globalAlpha = (1 - p) * 0.8;
        ctx.strokeStyle = 'rgba(255,200,120,1)';
        ctx.lineWidth = Math.max(2, g.c * 0.12 * (1 - p));
        ctx.beginPath(); ctx.arc(cx, cy, g.c * (0.4 + p * 2.6), 0, TAU); ctx.stroke();
      } else if (f.type === 'ping') {
        for (let k = 0; k < 2; k++) {
          const q = (p * 1.4 - k * 0.3);
          if (q <= 0 || q >= 1) continue;
          ctx.globalAlpha = (1 - q) * 0.9;
          ctx.strokeStyle = 'rgba(' + FOAM + ',1)';
          ctx.lineWidth = Math.max(2, g.c * 0.08 * (1 - q));
          ctx.beginPath(); ctx.arc(cx, cy, g.c * (0.2 + q * 2.1), 0, TAU); ctx.stroke();
        }
      } else if (f.type === 'spark') {
        for (const q of f.ps) {
          ctx.globalAlpha = 1 - p;
          ctx.fillStyle = 'rgb(' + FOAM + ')';
          ctx.beginPath();
          ctx.arc(cx + Math.cos(q.a) * q.v * g.c * 0.4, cy - p * g.c * (0.5 + q.v) + Math.sin(q.a) * q.v * g.c * 0.2, q.s * g.c, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  /* ---------- the two kinds of board ---------- */
  function begin(cv) {
    const W = HF.fit(cv);
    const ctx = cv.getContext('2d');
    ctx.setTransform(cv._dpr, 0, 0, cv._dpr, 0, 0);
    ctx.fillStyle = '#071d2b';
    ctx.fillRect(0, 0, W, W);
    return { ctx, g: geo(W) };
  }

  /* your own waters: ships, mines, incoming fire */
  HF.renderOwn = (cv, b, o, now) => {
    if (!b) return;
    const { ctx, g } = begin(cv);
    ocean(ctx, g, now);
    grid(ctx, g);
    for (const s of b.ships) if (s) drawShip(ctx, g, s, HF.sunkShip(b, s.id) ? 'sunk' : 'own');
    for (let i = 0; i < N * N; i++) if (b.mines[i]) mineIcon(ctx, g, i, b.shot[i] === 3 ? 'spent' : 'armed');
    for (let i = 0; i < N * N; i++) {
      if (b.shot[i] === 1) missMark(ctx, g, i);
      else if (b.hit[i]) flame(ctx, g, i, now);
    }
    lastMarks(ctx, g, o.last, now);
    if (o.ghost) {
      const gs = { id: o.ghost.id, len: HF.SHIPS[o.ghost.id].len, horiz: o.ghost.horiz, cells: HF.shipCells(HF.SHIPS[o.ghost.id].len, o.ghost.x, o.ghost.y, o.ghost.horiz) };
      if (o.ghost.ok) {
        for (const c of gs.cells) { const q = org(g, c); ctx.fillStyle = 'rgba(' + FOAM + ',.18)'; ctx.fillRect(q[0], q[1], g.c, g.c); }
      }
      drawShip(ctx, g, gs, o.ghost.ok ? 'ghost' : 'bad', 0.78);
    }
    if (o.fx) drawFx(ctx, g, o.fx, now);
  };

  /* enemy waters: only what you have learned */
  HF.renderTarget = (cv, v, o, now) => {
    if (!v) return;
    const { ctx, g } = begin(cv);
    ocean(ctx, g, now);
    grid(ctx, g);
    if (o.reveal) for (const s of o.reveal) drawShip(ctx, g, s, 'reveal', 0.85);
    for (const q of v.sunk) drawShip(ctx, g, { id: q.id, len: q.cells.length, horiz: q.horiz, cells: q.cells }, 'sunk');
    for (const p of v.pings) ping(ctx, g, p, now);
    for (let i = 0; i < N * N; i++) {
      const m = v.mark[i];
      if (m === 1) missMark(ctx, g, i);
      else if (m === 2 || m === 4) flame(ctx, g, i, now);
      else if (m === 3) mineIcon(ctx, g, i, 'spent');
    }
    if (o.aim) reticle(ctx, g, o.aim, now);
    lastMarks(ctx, g, o.last, now);
    if (o.fx) drawFx(ctx, g, o.fx, now);
  };

  /* slow ocean behind the whole page */
  HF.renderBackdrop = (cv, now) => {
    const w = cv.clientWidth, h = cv.clientHeight;
    const sc = 0.5;
    const W = Math.max(2, Math.round(w * sc)), H = Math.max(2, Math.round(h * sc));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const ctx = cv.getContext('2d');
    const gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#0a2d44');
    gr.addColorStop(0.55, '#06202f');
    gr.addColorStop(1, '#04111b');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
    const t = HF.reduceMotion ? 0 : now;
    for (let k = 0; k < 14; k++) {
      ctx.beginPath();
      const base = ((k + 0.6) * H) / 14;
      for (let x = 0; x <= W; x += 6) {
        const y = base + Math.sin(x * 0.03 + t * 0.0005 * (1 + k * 0.05) + k * 2.1) * 4 + Math.sin(x * 0.011 - t * 0.0003 + k) * 6;
        if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = 'rgba(' + FOAM + ',' + (0.025 + 0.01 * (k % 4)) + ')';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  };
})((globalThis.HF = globalThis.HF || {}));
