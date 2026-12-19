/* Hidden Fleet: rules engine. Pure functions, no DOM. Runs in the browser and in Node tests. */
(function (HF) {
  'use strict';
  const N = 10;
  HF.N = N;
  HF.SHIPS = [
    { id: 0, name: 'Carrier', len: 5 },
    { id: 1, name: 'Battleship', len: 4 },
    { id: 2, name: 'Cruiser', len: 3 },
    { id: 3, name: 'Submarine', len: 3 },
    { id: 4, name: 'Patrol boat', len: 2 },
  ];
  HF.MINES = 2;
  HF.POWERS = { sonar: 2, cross: 1, repair: 1 };
  HF.label = (i) => 'ABCDEFGHIJ'[i % N] + (Math.floor(i / N) + 1);
  const inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  HF.inb = inb;
  const validCell = (i) => Number.isInteger(i) && i >= 0 && i < N * N;

  HF.crossCells = (i) => {
    const x = i % N, y = (i / N) | 0, r = [i];
    if (x > 0) r.push(i - 1);
    if (x < N - 1) r.push(i + 1);
    if (y > 0) r.push(i - N);
    if (y < N - 1) r.push(i + N);
    return r;
  };
  HF.area3 = (i) => {
    const x = i % N, y = (i / N) | 0, r = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if (inb(x + dx, y + dy)) r.push((y + dy) * N + x + dx);
    return r;
  };

  /* ---------- board (the secret side) ---------- */
  HF.newBoard = () => ({
    ships: [null, null, null, null, null],
    owner: Array(N * N).fill(-1),
    mines: Array(N * N).fill(false),
    shot: Array(N * N).fill(0), // 0 none, 1 miss, 2 hit, 3 mine
    hit: Array(N * N).fill(false),
    powers: Object.assign({}, HF.POWERS),
  });
  HF.shipCells = (len, x, y, h) => {
    const c = [];
    for (let k = 0; k < len; k++) c.push(h ? y * N + x + k : (y + k) * N + x);
    return c;
  };
  function reindex(b) {
    b.owner.fill(-1);
    for (const s of b.ships) if (s) for (const c of s.cells) b.owner[c] = s.id;
  }
  HF.canPlace = (b, id, x, y, h) => {
    const len = HF.SHIPS[id].len;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) return false;
    if (h ? x + len > N || y >= N : y + len > N || x >= N) return false;
    for (const c of HF.shipCells(len, x, y, h)) {
      const o = b.owner[c];
      if (o !== -1 && o !== id) return false;
    }
    return true;
  };
  HF.place = (b, id, x, y, h) => {
    const len = HF.SHIPS[id].len;
    const cells = HF.shipCells(len, x, y, h);
    b.ships[id] = { id, len, x, y, horiz: h, cells };
    for (const c of cells) b.mines[c] = false;
    reindex(b);
  };
  HF.lift = (b, id) => {
    const s = b.ships[id];
    b.ships[id] = null;
    reindex(b);
    return s;
  };
  HF.clearBoard = (b) => {
    b.ships = [null, null, null, null, null];
    b.mines.fill(false);
    reindex(b);
  };
  HF.mineCount = (b) => b.mines.filter(Boolean).length;
  HF.allPlaced = (b) => b.ships.every(Boolean);
  HF.randomize = (b, rng) => {
    rng = rng || Math.random;
    do {
      HF.clearBoard(b);
      for (const sh of HF.SHIPS) {
        for (let tries = 0; tries < 400; tries++) {
          const h = rng() < 0.5;
          const x = Math.floor(rng() * (h ? N - sh.len + 1 : N));
          const y = Math.floor(rng() * (h ? N : N - sh.len + 1));
          if (HF.canPlace(b, sh.id, x, y, h)) { HF.place(b, sh.id, x, y, h); break; }
        }
      }
    } while (!HF.allPlaced(b));
    let m = 0;
    while (m < HF.MINES) {
      const i = Math.floor(rng() * N * N);
      if (b.owner[i] === -1 && !b.mines[i]) { b.mines[i] = true; m++; }
    }
  };
  HF.sunkShip = (b, id) => b.ships[id].cells.every((c) => b.hit[c]);
  HF.damaged = (b) => {
    const out = [];
    for (const s of b.ships) if (s && !HF.sunkShip(b, s.id)) for (const c of s.cells) if (b.hit[c]) out.push(c);
    return out;
  };
  HF.repair = (b, rng) => {
    rng = rng || Math.random;
    const d = HF.damaged(b);
    if (!d.length) return -1;
    const i = d[Math.floor(rng() * d.length)];
    b.hit[i] = false;
    b.shot[i] = 0;
    return i;
  };
  HF.fleetAlive = (b) => b.ships.filter((s) => s && !HF.sunkShip(b, s.id)).length;

  /* The defender answers an attack. Mutates the defender's board and returns the reply. */
  HF.defend = (b, a) => {
    if (a && a.k === 'fire') {
      const cells = (Array.isArray(a.cells) ? a.cells : []).filter(validCell).slice(0, 5);
      const results = [];
      let anyHit = false, mine = false;
      for (const i of cells) {
        if (b.shot[i]) continue;
        const o = b.owner[i];
        if (o >= 0) {
          b.shot[i] = 2;
          b.hit[i] = true;
          anyHit = true;
          const s = b.ships[o];
          const sunk = s.cells.every((c) => b.hit[c]);
          results.push({ i, r: 'hit', sunk: sunk ? { id: s.id, cells: s.cells.slice(), horiz: s.horiz } : null });
        } else if (b.mines[i]) {
          b.shot[i] = 3;
          mine = true;
          results.push({ i, r: 'mine' });
        } else {
          b.shot[i] = 1;
          results.push({ i, r: 'miss' });
        }
      }
      const lost = b.ships.every((s) => !s || s.cells.every((c) => b.hit[c]));
      return { results, anyHit, mine, lost };
    }
    if (a && a.k === 'sonar') {
      let count = 0;
      if (validCell(a.i)) for (const c of HF.area3(a.i)) if (b.owner[c] >= 0 && !b.hit[c]) count++;
      return { count };
    }
    return {};
  };

  /* ---------- view (what a player knows about the other board) ---------- */
  HF.newView = () => ({
    mark: Array(N * N).fill(0), // 0 unknown, 1 miss, 2 hit, 3 mine, 4 sunk ship
    sunk: [], // {id, cells, horiz}
    pings: [], // {i, count}
    shots: 0,
    hits: 0,
  });
  HF.applyReply = (v, a, r) => {
    if (a.k === 'fire') {
      for (const q of r.results || []) {
        v.shots++;
        if (q.r === 'hit') {
          v.hits++;
          v.mark[q.i] = 2;
          if (q.sunk) {
            v.sunk.push(q.sunk);
            for (const c of q.sunk.cells) v.mark[c] = 4;
          }
        } else if (q.r === 'mine') v.mark[q.i] = 3;
        else v.mark[q.i] = 1;
      }
    } else if (a.k === 'sonar') {
      v.pings.push({ i: a.i, count: r.count | 0 });
    } else if (a.k === 'repair') {
      if (validCell(a.i) && v.mark[a.i] === 2) v.mark[a.i] = 0;
    }
  };
  HF.shipsLeft = (v) => HF.SHIPS.filter((s) => !v.sunk.some((q) => q.id === s.id));

  /* ---------- turn order. Both sides run this with the same inputs. ---------- */
  HF.newState = () => ({ turn: 0, skip: [false, false], winner: -1 });
  HF.advance = (st, actor, a, r) => {
    const info = { again: false, skipped: -1, mine: false };
    if (a.k === 'fire') {
      if (r.lost) { st.winner = actor; return info; }
      if (r.mine) { st.skip[actor] = true; info.mine = true; }
      if (r.anyHit && !r.mine) { st.turn = actor; info.again = true; return info; }
    }
    let next = 1 - actor;
    if (st.skip[next]) {
      st.skip[next] = false;
      info.skipped = next;
      if (st.skip[actor]) st.skip[actor] = false; // both lost a turn: next player goes
      else next = actor;
    }
    st.turn = next;
    return info;
  };
})((globalThis.HF = globalThis.HF || {}));
if (typeof module !== 'undefined') module.exports = globalThis.HF;
