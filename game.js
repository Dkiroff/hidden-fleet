/* Hidden Fleet: screens, turns, sound, and the three ways to play. */
(function (HF) {
  'use strict';
  const N = HF.N;
  const $ = (s) => document.querySelector(s);
  const screens = { menu: $('#s-menu'), online: $('#s-online'), setup: $('#s-setup'), battle: $('#s-battle') };
  let screen = 'menu', M = null, S = null, level = 'admiral', muted = false, roomCode = '';
  const ui = { kind: 'single', aim: -1 };
  const fxT = [], fxO = [];
  try { level = localStorage.getItem('hf-level') || level; muted = localStorage.getItem('hf-muted') === '1'; } catch (e) { /* storage may be blocked */ }
  HF.reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- small helpers ---------- */
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const mkBtn = (label, cls, fn) => { const b = el('button', 'btn ' + (cls || ''), label); b.type = 'button'; b.addEventListener('click', fn); return b; };
  let toastT = 0;
  function toast(msg, ms) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), ms || 2300);
  }
  function openVeil(build) {
    const v = $('#veil');
    v.innerHTML = '';
    const card = el('div', 'card');
    build(card);
    v.appendChild(card);
    v.hidden = false;
  }
  function closeVeil() { const v = $('#veil'); v.hidden = true; v.innerHTML = ''; }
  function passScreen(title, text, label, cb) {
    openVeil((c) => {
      c.appendChild(el('h2', '', title));
      c.appendChild(el('p', '', text));
      c.appendChild(mkBtn(label, 'primary big', () => { closeVeil(); cb(); }));
    });
  }
  function show(name) {
    screen = name;
    for (const k in screens) screens[k].hidden = k !== name;
    $('#bHome').hidden = name === 'menu';
    $('#spacerL').hidden = name !== 'menu';
    window.scrollTo(0, 0);
  }

  /* ---------- sound ---------- */
  let AC = null;
  function ac() {
    if (muted) return null;
    try {
      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume().catch(() => {});
      return AC;
    } catch (e) { return null; }
  }
  function tone(f0, f1, dur, type, vol, delay) {
    const a = ac(); if (!a) return;
    try {
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (delay || 0);
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(vol || 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(a.destination);
      o.start(t); o.stop(t + dur + 0.03);
    } catch (e) { /* ignore */ }
  }
  function noise(dur, vol, freq, delay) {
    const a = ac(); if (!a) return;
    try {
      const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq || 800; g.gain.value = vol || 0.3;
      s.connect(f); f.connect(g); g.connect(a.destination);
      s.start(a.currentTime + (delay || 0));
    } catch (e) { /* ignore */ }
  }
  const sfx = {
    click() { tone(520, 700, 0.06, 'square', 0.04); },
    fire() { tone(170, 50, 0.25, 'sawtooth', 0.1); noise(0.2, 0.18, 1200); },
    hit() { noise(0.5, 0.35, 500); tone(90, 40, 0.4, 'sine', 0.18); },
    miss() { noise(0.3, 0.12, 2500); },
    sonar() { tone(900, 900, 0.5, 'sine', 0.1); tone(900, 900, 0.5, 'sine', 0.06, 0.2); },
    mine() { noise(0.6, 0.4, 700); tone(120, 30, 0.5, 'square', 0.08); },
    sunk() { noise(0.9, 0.45, 400); tone(70, 25, 0.8, 'sawtooth', 0.12); },
    repair() { tone(500, 900, 0.25, 'triangle', 0.09); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.26, 'triangle', 0.1, i * 0.14)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.98, 0.3, 'triangle', 0.1, i * 0.18)); },
  };
  const buzz = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ } };
  function syncSoundBtn() {
    const b = $('#bSound');
    b.textContent = muted ? 'Sound off' : 'Sound on';
    b.setAttribute('aria-pressed', String(!muted));
  }
  $('#bSound').addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem('hf-muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
    syncSoundBtn();
    sfx.click();
  });
  syncSoundBtn();

  /* ---------- menu ---------- */
  document.querySelectorAll('[data-level]').forEach((b) => {
    const paint = () => document.querySelectorAll('[data-level]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.level === level)));
    paint();
    b.addEventListener('click', () => {
      level = b.dataset.level;
      try { localStorage.setItem('hf-level', level); } catch (e) { /* ignore */ }
      paint();
      sfx.click();
    });
  });
  $('#mCpu').addEventListener('click', () => { sfx.click(); startMatch('cpu'); });
  $('#mPass').addEventListener('click', () => { sfx.click(); startMatch('pp'); });
  $('#mOnline').addEventListener('click', () => { sfx.click(); openOnline(); });

  function goMenu() {
    HF.net.leave();
    M = null; S = null;
    closeVeil();
    fxT.length = 0; fxO.length = 0;
    show('menu');
  }
  $('#bHome').addEventListener('click', () => {
    if (M && !M.over && (screen === 'battle' || screen === 'setup')) {
      openVeil((c) => {
        c.appendChild(el('h2', '', 'Leave this game?'));
        c.appendChild(el('p', '', 'The battle will be lost.'));
        c.appendChild(mkBtn('Keep playing', 'primary big', closeVeil));
        c.appendChild(mkBtn('Leave', 'big', goMenu));
      });
    } else goMenu();
  });

  /* ---------- match ---------- */
  function newMatch(mode) {
    M = {
      mode, level,
      boards: [HF.newBoard(), mode === 'online' ? null : HF.newBoard()],
      views: [HF.newView(), HF.newView()],
      st: HF.newState(), viewer: 0, busy: false, pending: null, last: null, log: [],
      turns: 0, aiTurn: 0, ready: [false, false], again: [false, false], started: false, reveal: null, over: false,
      names: mode === 'cpu' ? ['You', 'Computer'] : mode === 'pp' ? ['Player 1', 'Player 2'] : ['You', 'Opponent'],
    };
    ui.kind = 'single'; ui.aim = -1;
    fxT.length = 0; fxO.length = 0;
  }
  function startMatch(mode) { newMatch(mode); startSetup(0); }

  /* ---------- setup ---------- */
  function startSetup(p) {
    S = { p, board: M.boards[p], sel: 0, horiz: true, tool: 'ships', ghost: null, down: false, locked: false, hover: -1 };
    HF.clearBoard(S.board);
    show('setup');
    refreshSetup();
  }
  function nextUnplaced() {
    const s = HF.SHIPS.find((q) => !S.board.ships[q.id]);
    return s ? s.id : null;
  }
  function refreshSetup() {
    if (!S) return;
    const b = S.board;
    $('#suTitle').textContent = M.mode === 'pp' ? M.names[S.p] + ': deploy your fleet' : 'Deploy your fleet';
    let hint;
    if (S.locked) hint = 'Fleet locked in. Waiting for your opponent to finish…';
    else if (S.tool === 'ships') hint = S.sel == null
      ? 'All ships placed. Touch a ship to move it, or switch to Mines.'
      : 'Touch the water, drag, then release to place the ' + HF.SHIPS[S.sel].name.toLowerCase() + '. Touch a placed ship to pick it up.';
    else hint = 'Hide 2 mines on open water. An enemy shot that lands on a mine costs them their next turn.';
    $('#suHint').textContent = hint;
    const dock = $('#dock');
    dock.innerHTML = '';
    for (const sh of HF.SHIPS) {
      const chip = el('button', 'chip' + (S.sel === sh.id ? ' sel' : '') + (b.ships[sh.id] ? ' placed' : ''));
      chip.type = 'button';
      chip.disabled = S.locked;
      chip.appendChild(el('span', '', sh.name));
      const sp = el('span', 'sp');
      for (let k = 0; k < sh.len; k++) sp.appendChild(el('i'));
      chip.appendChild(sp);
      chip.addEventListener('click', () => {
        sfx.click();
        if (b.ships[sh.id]) { const s = HF.lift(b, sh.id); S.horiz = s.horiz; }
        S.sel = sh.id; S.tool = 'ships'; S.ghost = null;
        refreshSetup();
      });
      dock.appendChild(chip);
    }
    const mines = HF.mineCount(b);
    $('#tShips').setAttribute('aria-pressed', String(S.tool === 'ships'));
    $('#tMines').setAttribute('aria-pressed', String(S.tool === 'mines'));
    $('#mCount').textContent = mines + '/' + HF.MINES;
    for (const id of ['#tShips', '#tMines', '#bRotate', '#bShuffle', '#bClear']) $(id).disabled = S.locked;
    $('#bReady').disabled = S.locked || !(HF.allPlaced(b) && mines === HF.MINES);
    $('#bReady').textContent = S.locked ? 'Waiting…' : M.mode === 'pp' && S.p === 0 ? 'Done, pass to Player 2' : 'Ready for battle';
  }
  $('#tShips').addEventListener('click', () => { S.tool = 'ships'; S.ghost = null; sfx.click(); refreshSetup(); });
  $('#tMines').addEventListener('click', () => { S.tool = 'mines'; S.ghost = null; sfx.click(); refreshSetup(); });
  $('#bRotate').addEventListener('click', () => {
    sfx.click();
    if (S.sel == null) { toast('Pick a ship first, then rotate.'); return; }
    S.horiz = !S.horiz;
    if (S.hover >= 0) S.ghost = ghostAt(S.hover);
  });
  $('#bShuffle').addEventListener('click', () => { sfx.click(); HF.randomize(S.board); S.sel = null; S.tool = 'ships'; S.ghost = null; refreshSetup(); });
  $('#bClear').addEventListener('click', () => { sfx.click(); HF.clearBoard(S.board); S.sel = 0; S.tool = 'ships'; S.ghost = null; refreshSetup(); });
  $('#bReady').addEventListener('click', () => { sfx.click(); setupDone(); });

  function ghostAt(i) {
    if (i < 0 || S.sel == null) return null;
    const len = HF.SHIPS[S.sel].len;
    let x = i % N, y = (i / N) | 0;
    if (S.horiz) x = Math.min(x, N - len); else y = Math.min(y, N - len);
    return { id: S.sel, x, y, horiz: S.horiz, ok: HF.canPlace(S.board, S.sel, x, y, S.horiz) };
  }
  function cellFrom(cv, e) {
    const r = cv.getBoundingClientRect();
    return HF.cellAt(HF.geo(r.width), e.clientX - r.left, e.clientY - r.top);
  }
  const cSetup = $('#cSetup');
  cSetup.addEventListener('pointerdown', (e) => {
    if (!S || S.locked) return;
    e.preventDefault();
    try { cSetup.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const i = cellFrom(cSetup, e);
    S.down = true; S.hover = i; S.downCell = i;
    if (S.tool === 'ships') {
      if (S.sel == null && i >= 0 && S.board.owner[i] >= 0) {
        const s = HF.lift(S.board, S.board.owner[i]);
        S.sel = s.id; S.horiz = s.horiz;
        refreshSetup();
      }
      S.ghost = ghostAt(i);
    }
  });
  cSetup.addEventListener('pointermove', (e) => {
    if (!S || S.locked || S.tool !== 'ships') return;
    if (!S.down && e.pointerType !== 'mouse') return;
    S.hover = cellFrom(cSetup, e);
    S.ghost = ghostAt(S.hover);
  });
  cSetup.addEventListener('pointerleave', (e) => { if (S && !S.down && e.pointerType === 'mouse') S.ghost = null; });
  cSetup.addEventListener('pointercancel', () => { if (S) { S.down = false; S.ghost = null; } });
  cSetup.addEventListener('pointerup', (e) => {
    if (!S || S.locked || !S.down) return;
    S.down = false;
    const i = cellFrom(cSetup, e);
    if (S.tool === 'ships') {
      const g = ghostAt(i);
      if (!g) { S.ghost = null; return; }
      if (!g.ok) { S.ghost = g; toast('That spot is blocked. Ships cannot overlap.'); setTimeout(() => { if (S) S.ghost = null; }, 700); return; }
      HF.place(S.board, g.id, g.x, g.y, g.horiz);
      sfx.click(); buzz(12);
      S.sel = nextUnplaced();
      S.ghost = null;
      if (S.sel == null) S.tool = 'mines';
      refreshSetup();
    } else if (i >= 0 && i === S.downCell) {
      const b = S.board;
      if (b.owner[i] >= 0) { toast('Mines go on open water.'); return; }
      if (b.mines[i]) b.mines[i] = false;
      else if (HF.mineCount(b) < HF.MINES) b.mines[i] = true;
      else { toast('Only ' + HF.MINES + ' mines. Touch one to remove it.'); return; }
      sfx.click();
      refreshSetup();
    }
  });

  function setupDone() {
    if (M.mode === 'cpu') {
      HF.randomize(M.boards[1]);
      startBattle(0);
    } else if (M.mode === 'pp') {
      if (S.p === 0) passScreen('Pass the device to ' + M.names[1], 'Look away while ' + M.names[1] + ' hides their fleet.', M.names[1] + ' is ready', () => startSetup(1));
      else passScreen('Pass the device to ' + M.names[0], M.names[0] + ' fires first.', M.names[0] + ' is ready', () => startBattle(0));
    } else {
      M.ready[0] = true; S.locked = true;
      HF.net.send({ t: 'rdy' });
      refreshSetup();
      maybeStartOnline();
    }
  }

  /* ---------- battle ---------- */
  function startBattle(first) {
    M.st = HF.newState();
    M.st.turn = first;
    M.viewer = M.mode === 'pp' ? first : 0;
    M.busy = false; M.over = false; M.started = true; M.last = null; M.reveal = null; M.pending = null;
    M.log = [];
    ui.kind = 'single'; ui.aim = -1;
    fxT.length = 0; fxO.length = 0;
    const who = M.names[first];
    addLog(who + (who === 'You' ? ' go first.' : ' goes first.'), 'info');
    show('battle');
    refresh();
    if (M.mode === 'cpu' && first === 1) aiSchedule();
  }
  const myTurn = () => !!M && M.st.winner < 0 && M.st.turn === M.viewer;
  const canAim = () => screen === 'battle' && myTurn() && !M.busy && !M.over;

  function addLog(t, c) {
    M.log.unshift({ t, c: c || '' });
    if (M.log.length > 12) M.log.pop();
    renderLog();
  }
  function renderLog() {
    const ol = $('#log');
    ol.innerHTML = '';
    for (const l of M.log) ol.appendChild(el('li', l.c, l.t));
  }
  function pipRow(host, ships, kind) {
    host.innerHTML = '';
    for (const s of ships) {
      const sp = el('span', 'sp ' + s.cls);
      sp.title = s.name;
      for (let k = 0; k < s.len; k++) sp.appendChild(el('i', s.hits && s.hits[k] ? 'hit' : ''));
      host.appendChild(sp);
    }
  }
  function aimLabel() {
    if (ui.aim < 0) return '';
    return HF.label(ui.aim);
  }
  function refresh() {
    if (!M || screen !== 'battle') return;
    const v = M.viewer, st = M.st, me = M.boards[v], vw = M.views[v];
    const mine = myTurn();
    const turn = $('#turn');
    if (M.over || st.winner >= 0) { turn.className = 'turn'; turn.textContent = 'Battle over'; }
    else if (mine) { turn.className = 'turn mine'; turn.textContent = M.mode === 'pp' ? M.names[v] + ': your shot' : 'Your shot'; }
    else { turn.className = 'turn theirs' + (M.mode === 'pp' ? '' : ' wait'); turn.textContent = M.mode === 'pp' ? 'Turn over' : M.mode === 'cpu' ? 'Computer is firing' : 'Opponent is firing'; }
    $('#tgtTitle').textContent = M.mode === 'pp' ? M.names[1 - v] + "'s waters" : 'Enemy waters';
    // fleets
    const left = HF.shipsLeft(vw).map((s) => s.id);
    pipRow($('#pEnemy'), HF.SHIPS.map((s) => ({ name: s.name, len: s.len, cls: left.includes(s.id) ? 'unk' : 'sunk' })));
    pipRow($('#pMine'), me.ships.filter(Boolean).map((s) => ({ name: HF.SHIPS[s.id].name, len: s.len, cls: HF.sunkShip(me, s.id) ? 'sunk' : '', hits: s.cells.map((c) => me.hit[c]) })));
    // controls
    const can = canAim();
    const handoff = M.mode === 'pp' && !mine && st.winner < 0 && !M.over;
    const finished = M.over || st.winner >= 0;
    $('#bFire').hidden = handoff || finished;
    $('#bEnd').hidden = !(handoff || (finished && M.over));
    $('#bEnd').textContent = M.over ? 'Game over: next steps' : 'Pass to ' + M.names[st.turn];
    const validAim = ui.aim >= 0 && (ui.kind === 'single' ? vw.mark[ui.aim] === 0 : ui.kind === 'cross' ? HF.crossCells(ui.aim).some((c) => vw.mark[c] === 0) : true);
    const fire = $('#bFire');
    fire.disabled = !(can && validAim);
    const lbl = aimLabel();
    fire.textContent = !can ? (M.busy ? 'Waiting…' : 'Hold fire') : !validAim ? 'Choose a square' : ui.kind === 'single' ? 'Fire at ' + lbl : ui.kind === 'cross' ? 'Cross strike at ' + lbl : 'Ping sonar at ' + lbl;
    $('#aimInfo').textContent = ui.kind === 'cross' ? 'Cross strike armed' : ui.kind === 'sonar' ? 'Sonar armed' : '';
    $('#nSonar').textContent = me.powers.sonar;
    $('#nCross').textContent = me.powers.cross;
    $('#nRepair').textContent = me.powers.repair;
    $('#pSonar').disabled = !can || me.powers.sonar <= 0;
    $('#pCross').disabled = !can || me.powers.cross <= 0;
    $('#pRepair').disabled = !can || me.powers.repair <= 0;
    $('#pSonar').setAttribute('aria-pressed', String(ui.kind === 'sonar'));
    $('#pCross').setAttribute('aria-pressed', String(ui.kind === 'cross'));
    renderLog();
  }

  /* aiming on the enemy grid */
  const cT = $('#cTarget');
  let aiming = false;
  function aimAt(e, first) {
    const i = cellFrom(cT, e);
    if (i < 0) return;
    const vw = M.views[M.viewer];
    if (ui.kind === 'single' && vw.mark[i] !== 0) { if (first) toast(HF.label(i) + ' is already charted.'); return; }
    if (ui.aim !== i) { ui.aim = i; refresh(); }
  }
  cT.addEventListener('pointerdown', (e) => {
    if (!M || !canAim()) return;
    e.preventDefault();
    try { cT.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    aiming = true;
    aimAt(e, true);
  });
  cT.addEventListener('pointermove', (e) => { if (aiming && M && canAim()) aimAt(e, false); });
  cT.addEventListener('pointerup', () => { aiming = false; });
  cT.addEventListener('pointercancel', () => { aiming = false; });

  function arm(kind) {
    if (!canAim()) return;
    ui.kind = ui.kind === kind ? 'single' : kind;
    sfx.click();
    refresh();
  }
  $('#pSonar').addEventListener('click', () => arm('sonar'));
  $('#pCross').addEventListener('click', () => arm('cross'));
  $('#pRepair').addEventListener('click', () => {
    if (!canAim()) return;
    const me = M.boards[M.viewer];
    if (me.powers.repair <= 0) return;
    const i = HF.repair(me);
    if (i < 0) { toast('No damage to repair yet.'); return; }
    perform(M.viewer, { k: 'repair', i });
  });
  $('#bFire').addEventListener('click', () => {
    if (!canAim() || ui.aim < 0) return;
    const vw = M.views[M.viewer], i = ui.aim;
    let a;
    if (ui.kind === 'single') a = { k: 'fire', kind: 'single', cells: [i] };
    else if (ui.kind === 'cross') a = { k: 'fire', kind: 'cross', i, cells: HF.crossCells(i).filter((c) => vw.mark[c] === 0) };
    else a = { k: 'sonar', i };
    if (a.k === 'fire' && !a.cells.length) return;
    if (a.k === 'fire') sfx.fire(); else sfx.sonar();
    perform(M.viewer, a);
  });
  $('#bEnd').addEventListener('click', () => {
    sfx.click();
    if (M.over) { gameOverCard(); return; }
    const next = M.st.turn;
    passScreen('Pass the device to ' + M.names[next], 'Hand it over. ' + M.names[next] + ' will see what just happened.', M.names[next] + ' is ready', () => {
      M.viewer = next; ui.aim = -1; ui.kind = 'single';
      fxT.length = 0; fxO.length = 0;
      refresh();
      if (M.last) spawnFx(M.last.actor, M.last.a, M.last.r);
    });
  });

  /* ---------- actions ---------- */
  function perform(actor, a) {
    const own = M.boards[actor];
    if (own) {
      if (a.k === 'sonar') own.powers.sonar--;
      else if (a.k === 'repair') own.powers.repair--;
      else if (a.k === 'fire' && a.kind === 'cross') own.powers.cross--;
    }
    M.turns++;
    if (M.mode === 'online') {
      if (a.k === 'repair') { HF.net.send({ t: 'act', a }); resolve(0, a, {}); }
      else { M.busy = true; M.pending = a; HF.net.send({ t: 'act', a }); refresh(); }
      return;
    }
    if (a.k === 'repair') { HF.applyReply(M.views[1 - actor], a, {}); resolve(actor, a, {}); return; }
    const r = HF.defend(M.boards[1 - actor], a);
    HF.applyReply(M.views[actor], a, r);
    resolve(actor, a, r);
  }
  function onOppAct(a) {
    if (!M || M.mode !== 'online' || !M.started || M.over || M.st.turn !== 1 || !a || typeof a !== 'object') return;
    if (a.k === 'repair') { HF.applyReply(M.views[0], a, {}); resolve(1, a, {}); return; }
    if (a.k !== 'fire' && a.k !== 'sonar') return;
    const r = HF.defend(M.boards[0], a);
    HF.net.send({ t: 'rep', r });
    resolve(1, a, r);
  }
  function onOppRep(r) {
    if (!M || M.mode !== 'online' || !M.pending || !r) return;
    const a = M.pending;
    M.pending = null;
    HF.applyReply(M.views[0], a, r);
    resolve(0, a, r);
  }

  function describe(actor, a, r) {
    const who = M.names[actor], you = who === 'You';
    if (a.k === 'repair') return { t: who + ' repaired hull damage.', c: 'info' };
    if (a.k === 'sonar') return { t: who + ' pinged sonar at ' + HF.label(a.i) + '.', c: 'info' };
    const res = r.results || [];
    if (a.kind === 'cross') {
      const hits = res.filter((q) => q.r === 'hit').length;
      const sunk = res.filter((q) => q.sunk).map((q) => HF.SHIPS[q.sunk.id].name.toLowerCase());
      let t = who + ' cross-struck ' + HF.label(a.i) + ': ' + hits + (hits === 1 ? ' hit' : ' hits');
      if (sunk.length) t += ', sank the ' + sunk.join(' and the ');
      if (r.mine) t += ', mine! ' + who + (you ? ' lose' : ' loses') + ' a turn';
      return { t: t + '.', c: r.mine ? 'mine' : hits ? 'hit' : '' };
    }
    const q = res[0];
    if (!q) return { t: who + ' fired.', c: '' };
    const lbl = HF.label(q.i);
    if (q.r === 'miss') return { t: who + ' fired at ' + lbl + ': miss.', c: '' };
    if (q.r === 'mine') return { t: who + ' fired at ' + lbl + ': mine! ' + who + (you ? ' lose' : ' loses') + ' a turn.', c: 'mine' };
    if (q.sunk) return { t: who + ' fired at ' + lbl + ': hit and sank the ' + HF.SHIPS[q.sunk.id].name.toLowerCase() + '!', c: 'hit' };
    return { t: who + ' fired at ' + lbl + ': hit!', c: 'hit' };
  }

  function spawnFx(actor, a, r) {
    const toTarget = actor === M.viewer;
    const list = toTarget ? fxT : fxO;
    if (a.k === 'fire') {
      let d = 0;
      for (const q of r.results || []) {
        if (q.r === 'miss') HF.fx.add(list, 'splash', q.i, d);
        else if (q.r === 'mine') HF.fx.add(list, 'mine', q.i, d);
        else if (q.r === 'hit') {
          HF.fx.add(list, 'boom', q.i, d);
          if (q.sunk) {
            q.sunk.cells.forEach((c, k) => HF.fx.add(list, 'boom', c, d + 180 + k * 90));
            HF.fx.add(list, 'sink', q.sunk.cells[(q.sunk.cells.length / 2) | 0], d + 180);
          }
        }
        d += 110;
      }
    } else if (a.k === 'sonar') HF.fx.add(list, 'ping', a.i, 0);
    else if (a.k === 'repair' && toTarget) HF.fx.add(fxO, 'spark', a.i, 0);
  }

  function resolve(actor, a, r) {
    const info = HF.advance(M.st, actor, a, r);
    const d = describe(actor, a, r);
    addLog(d.t, d.c);
    let cells = [];
    if (a.k === 'fire') cells = (r.results || []).map((q) => q.i);
    else if (a.k === 'sonar') cells = HF.area3(a.i);
    M.last = { actor, a, r, cells };
    spawnFx(actor, a, r);
    // sound and feel
    const res = r.results || [];
    if (a.k === 'fire') {
      if (res.some((q) => q.sunk)) sfx.sunk();
      else if (r.mine) sfx.mine();
      else if (r.anyHit) sfx.hit();
      else sfx.miss();
      if (actor !== M.viewer && r.anyHit) buzz(70);
    } else if (a.k === 'sonar') {
      if (actor === M.viewer) { toast('Sonar: ' + (r.count | 0) + ' unhit ship cell' + (r.count === 1 ? '' : 's') + ' in that area.', 3400); } else sfx.sonar();
    } else if (a.k === 'repair') sfx.repair();
    if (info.skipped >= 0) addLog(M.names[info.skipped] + (M.names[info.skipped] === 'You' ? ' lost' : ' lost') + ' a turn to a mine.', 'mine');
    M.busy = false;
    if (actor === M.viewer) { ui.aim = -1; ui.kind = 'single'; }
    if (M.st.winner >= 0) { refresh(); setTimeout(endGame, 1300); return; }
    if (info.again && actor === M.viewer) toast('Hit! Fire again.', 1500);
    if (M.mode === 'cpu' && M.st.turn === 1) { aiSchedule(); return; }
    if (M.mode === 'online' && M.st.turn === 0 && actor === 1) ui.aim = -1;
    refresh();
  }

  function aiSchedule() {
    M.busy = true;
    refresh();
    setTimeout(aiAct, (HF.reduceMotion ? 500 : 1000) + Math.random() * 500);
  }
  function aiAct() {
    if (!M || M.mode !== 'cpu' || M.st.turn !== 1 || M.st.winner >= 0 || M.over) return;
    const a = HF.aiChoose(M.views[1], M.boards[1], M.level, M.aiTurn++);
    perform(1, a);
  }

  /* ---------- the end ---------- */
  function revealList(board) {
    return board.ships.filter((s) => s && !HF.sunkShip(board, s.id)).map((s) => ({ id: s.id, len: s.len, horiz: s.horiz, cells: s.cells }));
  }
  function endGame() {
    if (!M || M.over) return;
    M.over = true;
    if (M.mode === 'online') HF.net.send({ t: 'fleet', f: M.boards[0].ships.map((s) => (s ? [s.id, s.x, s.y, s.horiz ? 1 : 0] : null)) });
    else M.reveal = revealList(M.boards[1 - M.viewer]);
    const w = M.st.winner;
    const won = M.mode === 'pp' ? true : w === 0;
    if (M.mode !== 'pp') (won ? sfx.win : sfx.lose)(); else sfx.win();
    refresh();
    gameOverCard(won);
  }
  function gameOverCard() {
    const w = M.st.winner;
    const v = M.mode === 'pp' ? M.views[w] : M.views[0];
    const won = M.mode === 'pp' || w === 0;
    openVeil((c) => {
      const h = el('h2', M.mode === 'pp' ? 'win' : won ? 'win' : 'lose', M.mode === 'pp' ? M.names[w] + ' wins' : won ? 'Victory' : 'Defeated');
      c.appendChild(h);
      c.appendChild(el('p', '', M.mode === 'pp' ? 'The enemy fleet is on the seabed.' : won ? 'Every enemy ship is sunk.' : 'Your fleet is on the seabed.'));
      const st = el('div', 'stats');
      const acc = v.shots ? Math.round((v.hits / v.shots) * 100) : 0;
      for (const [n, l] of [[v.shots, 'Shots'], [v.hits, 'Hits'], [acc + '%', 'Accuracy']]) {
        const s = el('div', 'stat');
        s.appendChild(el('b', '', String(n)));
        s.appendChild(el('span', '', l));
        st.appendChild(s);
      }
      c.appendChild(st);
      c.appendChild(mkBtn(M.mode === 'online' ? (M.again[0] ? 'Waiting for opponent…' : 'Rematch') : 'Play again', 'primary big', () => rematch()));
      c.appendChild(mkBtn('See the board', 'big', closeVeil));
      c.appendChild(mkBtn('Main menu', 'big ghost', goMenu));
    });
  }
  function rematch() {
    if (M.mode === 'online') {
      if (M.again[0]) return;
      M.again[0] = true;
      HF.net.send({ t: 'again' });
      toast('Rematch requested. Waiting for your opponent…');
      closeVeil();
      maybeRematch();
    } else startMatch(M.mode);
  }
  function maybeRematch() {
    if (M && M.again[0] && M.again[1]) { closeVeil(); newMatch('online'); startSetup(0); }
  }

  /* ---------- online ---------- */
  const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const genCode = () => Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

  function lobby(state) {
    $('#onChoose').hidden = state !== 'choose';
    $('#onWait').hidden = state !== 'wait';
  }
  function openOnline() {
    show('online');
    lobby('choose');
    const note = $('#onNote');
    if (!HF.net.available()) {
      note.textContent = 'Online play needs this page to run on the web (inside Claude, or from the game server). It is not available here. Try pass and play, or play the computer.';
      $('#onCreate').disabled = true; $('#onJoin').disabled = true;
    } else {
      note.textContent = HF.net.kind() === 'room'
        ? 'One of you creates a room. The other opens this same page signed in to Claude and joins with the four-letter code.'
        : 'One of you creates a room. The other joins with the four-letter code, or opens the invite link.';
      $('#onCreate').disabled = false; $('#onJoin').disabled = false;
    }
  }
  async function joinRoom(code) {
    $('#onCreate').disabled = true; $('#onJoin').disabled = true;
    $('#onNote').textContent = 'Connecting…';
    try {
      await HF.net.join(code, { onOpp: onOppJoined, onMsg: onNetMsg, onLeave: onOppLeft });
    } catch (e) {
      $('#onCreate').disabled = false; $('#onJoin').disabled = false;
      $('#onNote').textContent = e.message === 'full' ? 'That room already has two players. Check the code or make a new room.'
        : HF.net.kind() === 'room' ? 'Live play is not available in this view. Open the shared page while signed in to Claude, or use pass and play.'
        : 'Could not reach the game server. Check your connection and try again.';
      return;
    }
    roomCode = code.toUpperCase();
    $('#onShow').textContent = roomCode;
    $('#onStatus').textContent = 'Waiting for your opponent…';
    lobby('wait');
  }
  $('#onCreate').addEventListener('click', () => { sfx.click(); joinRoom(genCode()); });
  $('#onForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = $('#onCode').value.trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) { toast('Enter the four-letter code.'); return; }
    sfx.click();
    joinRoom(code);
  });
  $('#onCancel').addEventListener('click', () => { HF.net.leave(); openOnline(); });
  $('#onCopy').addEventListener('click', async () => {
    const text = HF.net.kind() === 'ws'
      ? 'Join my Hidden Fleet game: ' + location.origin + location.pathname + '?room=' + roomCode
      : 'Join my Hidden Fleet game. Open the page and use the room code ' + roomCode + '.';
    try { await navigator.clipboard.writeText(text); toast('Invite copied.'); } catch (e) { toast('Share the code ' + roomCode + ' with your opponent.'); }
  });

  function onOppJoined() {
    closeVeil();
    const wasPlaying = M && M.mode === 'online' && M.started;
    newMatch('online');
    startSetup(0);
    toast(wasPlaying ? 'Opponent reconnected. New game.' : 'Opponent connected. Deploy your fleet.');
  }
  function onOppLeft(socketDown) {
    if (M && M.mode === 'online' && !M.over && (screen === 'setup' || screen === 'battle')) {
      openVeil((c) => {
        c.appendChild(el('h2', '', socketDown ? 'Connection lost' : 'Opponent left'));
        c.appendChild(el('p', '', 'The game cannot continue.'));
        c.appendChild(mkBtn('Main menu', 'primary big', goMenu));
      });
    } else if (screen === 'online') {
      $('#onStatus').textContent = socketDown ? 'Connection lost. Cancel and try again.' : 'Waiting for your opponent…';
    }
  }
  function onNetMsg(m) {
    if (!m || typeof m !== 'object' || !M || M.mode !== 'online') return;
    if (m.t === 'rdy') { M.ready[1] = true; maybeStartOnline(); }
    else if (m.t === 'go') { if (M.ready[0] && !M.started) startBattle(m.hf ? 1 : 0); }
    else if (m.t === 'act') onOppAct(m.a);
    else if (m.t === 'rep') onOppRep(m.r);
    else if (m.t === 'again') { M.again[1] = true; maybeRematch(); }
    else if (m.t === 'fleet' && Array.isArray(m.f)) {
      const tmp = HF.newBoard();
      for (const s of m.f.slice(0, 5)) {
        if (Array.isArray(s) && HF.SHIPS[s[0]] && HF.canPlace(tmp, s[0], s[1], s[2], !!s[3])) HF.place(tmp, s[0], s[1], s[2], !!s[3]);
      }
      const sunkIds = M.views[0].sunk.map((q) => q.id);
      M.reveal = tmp.ships.filter((s) => s && !sunkIds.includes(s.id)).map((s) => ({ id: s.id, len: s.len, horiz: s.horiz, cells: s.cells }));
    }
  }
  function maybeStartOnline() {
    if (!M || M.started || !M.ready[0] || !M.ready[1]) return;
    if (HF.net.isHost()) {
      const hostFirst = Math.random() < 0.5;
      HF.net.send({ t: 'go', hf: hostFirst });
      startBattle(hostFirst ? 0 : 1);
    }
  }

  /* ---------- frame loop ---------- */
  const bg = $('#bg');
  function frame(now) {
    window.requestAnimationFrame(frame);
    if (document.hidden) return;
    HF.renderBackdrop(bg, now);
    if (screen === 'setup' && S) {
      HF.renderOwn(cSetup, S.board, { ghost: S.tool === 'ships' ? S.ghost : null }, now);
    } else if (screen === 'battle' && M) {
      const v = M.viewer, aim = canAim() && ui.aim >= 0 ? { kind: ui.kind, i: ui.aim } : null;
      HF.renderTarget(cT, M.views[v], { aim, fx: fxT, last: M.last && M.last.actor === v ? M.last.cells : null, reveal: M.reveal }, now);
      HF.renderOwn($('#cOwn'), M.boards[v], { fx: fxO, last: M.last && M.last.actor !== v ? M.last.cells : null }, now);
    }
  }
  window.requestAnimationFrame(frame);

  /* test hook and invite links */
  HF.dbg = { M: () => M, S: () => S, ui, perform, resolve, show };
  const params = new URLSearchParams(location.search);
  const inv = (params.get('room') || '').toUpperCase();
  if (/^[A-Z0-9]{4}$/.test(inv) && HF.net.kind() === 'ws') { openOnline(); joinRoom(inv); }
})((globalThis.HF = globalThis.HF || {}));
