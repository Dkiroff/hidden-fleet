/* Hidden Fleet: computer captain. Sees only what a real player sees (its view of the enemy). */
(function (HF) {
  'use strict';
  const N = HF.N;

  function density(v) {
    const d = Array(N * N).fill(0);
    const ok = (i) => v.mark[i] === 0 || v.mark[i] === 2;
    for (const sh of HF.shipsLeft(v)) {
      for (const h of [true, false]) {
        for (let y = 0; y < (h ? N : N - sh.len + 1); y++) {
          for (let x = 0; x < (h ? N - sh.len + 1 : N); x++) {
            const cells = HF.shipCells(sh.len, x, y, h);
            if (!cells.every(ok)) continue;
            const k = cells.reduce((n, c) => n + (v.mark[c] === 2 ? 1 : 0), 0);
            const w = k ? Math.pow(12, k) : 1;
            for (const c of cells) if (v.mark[c] === 0) d[c] += w;
          }
        }
      }
    }
    return d;
  }

  function pickMax(scores, rng, eligible) {
    let best = -1, list = [];
    for (let i = 0; i < scores.length; i++) {
      if (!eligible(i)) continue;
      const s = scores[i];
      if (s > best + 1e-9) { best = s; list = [i]; }
      else if (Math.abs(s - best) <= 1e-9) list.push(i);
    }
    return list.length ? list[Math.floor(rng() * list.length)] : -1;
  }

  /* level: 'rookie' or 'admiral' */
  HF.aiChoose = (v, me, level, turnNo, rng) => {
    rng = rng || Math.random;
    const unknown = (i) => v.mark[i] === 0;
    const openHits = [];
    for (let i = 0; i < N * N; i++) if (v.mark[i] === 2) openHits.push(i);

    // Repair when it has real damage to undo.
    if (me.powers.repair > 0) {
      const dmg = HF.damaged(me).length;
      if (dmg >= 2 && rng() < 0.3) {
        const i = HF.repair(me, rng);
        if (i >= 0) return { k: 'repair', i };
      }
    }

    if (level === 'rookie') {
      let pool = [];
      for (const h of openHits) for (const c of HF.crossCells(h)) if (c !== h && unknown(c)) pool.push(c);
      if (!pool.length) {
        for (let i = 0; i < N * N; i++) if (unknown(i)) pool.push(i);
      }
      const i = pool[Math.floor(rng() * pool.length)];
      return { k: 'fire', kind: 'single', cells: [i] };
    }

    const d = density(v);
    // One cross strike while hunting, aimed at the densest plus-shaped patch.
    if (me.powers.cross > 0 && !openHits.length && turnNo >= 3 && rng() < 0.4) {
      const sums = d.map((_, i) => HF.crossCells(i).reduce((s, c) => s + (unknown(c) ? d[c] : 0), 0));
      const i = pickMax(sums, rng, () => true);
      const cells = HF.crossCells(i).filter(unknown);
      if (cells.length >= 4) return { k: 'fire', kind: 'cross', i, cells };
    }
    const noisy = d.map((x) => x * (0.9 + rng() * 0.2));
    const i = pickMax(noisy, rng, unknown);
    return { k: 'fire', kind: 'single', cells: [i] };
  };
})((globalThis.HF = globalThis.HF || {}));
