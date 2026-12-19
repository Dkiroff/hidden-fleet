/* Hidden Fleet: the link between two devices.
   Two transports carry the same small messages:
   - "room": inside Claude, over the page's live room (messages ride in presence with acknowledgements)
   - "ws": on a normal web host, over a WebSocket served by server.js
   The game code only calls HF.net.join / send / isHost and listens for onOpp, onMsg, onLeave. */
(function (HF) {
  'use strict';
  const T = {
    sid: Math.random().toString(36).slice(2, 9),
    mode: null, h: {},
    // room transport
    room: null, nr: null, unsub: null, seq: 0, out: [], got: 0, oppSid: null, oppPeer: null, myPeer: null,
    // ws transport
    ws: null, hostFlag: false, ping: null, wsUp: false,
  };
  HF.net = T;

  const inClaude = () => !!(globalThis.claude && typeof globalThis.claude.use === 'function');
  T.available = () => inClaude() || (typeof WebSocket !== 'undefined' && /^https?:$/.test(location.protocol));
  T.kind = () => (inClaude() ? 'room' : 'ws');

  /* ---------- room transport ---------- */
  T.open = async () => {
    if (T.room) return T.room;
    if (!inClaude()) return null;
    const timeout = new Promise((r) => setTimeout(() => r(null), 9000));
    let ns = null;
    try { ns = await Promise.race([globalThis.claude.use('room'), timeout]); } catch (e) { ns = null; }
    T.room = ns || null;
    return T.room;
  };
  T.publish = () => {
    if (!T.nr) return;
    try {
      const p = T.nr.presence({ hf: { v: 1, sid: T.sid, s: T.seq, a: T.got, m: T.out } });
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* ignore */ }
  };
  T.onPeers = (ch) => {
    const mine = ch.peers.find((p) => p.isMe && p.sameTab);
    if (mine) T.myPeer = mine.peer;
    const others = ch.peers
      .filter((p) => !p.isMe && p.presence && p.presence.hf && p.presence.hf.v === 1)
      .sort((a, b) => (a.peer < b.peer ? -1 : 1));
    const o = others[0];
    if (!o) {
      if (T.oppSid) {
        T.oppSid = null; T.oppPeer = null; T.got = 0; T.out = [];
        if (T.h.onLeave) T.h.onLeave();
      }
      return;
    }
    const hf = o.presence.hf;
    T.oppPeer = o.peer;
    if (hf.sid !== T.oppSid) {
      T.oppSid = hf.sid; T.got = 0; T.out = [];
      if (T.h.onOpp) T.h.onOpp();
      T.publish();
    }
    if (typeof hf.a === 'number') T.out = T.out.filter((e) => e[0] > hf.a);
    let moved = false;
    const list = Array.isArray(hf.m) ? hf.m : [];
    for (const e of list) {
      if (!Array.isArray(e) || typeof e[0] !== 'number') continue;
      if (e[0] > T.got) {
        T.got = e[0];
        moved = true;
        try { if (T.h.onMsg) T.h.onMsg(e[1]); } catch (err) { console.error(err); }
      }
    }
    if (moved) T.publish();
  };

  /* ---------- websocket transport ---------- */
  function joinWs(code) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws;
      try {
        ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
      } catch (e) { reject(new Error('no-room')); return; }
      T.ws = ws;
      const fail = (m) => { if (!settled) { settled = true; reject(new Error(m)); } };
      const timer = setTimeout(() => fail('timeout'), 10000);
      ws.onopen = () => {
        T.wsUp = true;
        ws.send(JSON.stringify({ t: 'join', room: code.toLowerCase(), sid: T.sid }));
      };
      ws.onerror = () => fail('no-room');
      ws.onclose = () => {
        T.wsUp = false;
        clearInterval(T.ping);
        if (!settled) fail('no-room');
        else if (T.ws === ws) { T.oppSid = null; if (T.h.onLeave) T.h.onLeave(true); }
      };
      ws.onmessage = (ev) => {
        let m;
        try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.t === 'joined') {
          T.hostFlag = !!m.host;
          settled = true; clearTimeout(timer);
          T.ping = setInterval(() => { try { ws.send('{"t":"ping"}'); } catch (e) { /* ignore */ } }, 20000);
          resolve();
        } else if (m.t === 'full') { fail('full'); try { ws.close(); } catch (e) { /* ignore */ } }
        else if (m.t === 'peer') { T.oppSid = m.sid; if (T.h.onOpp) T.h.onOpp(); }
        else if (m.t === 'left') { T.oppSid = null; if (T.h.onLeave) T.h.onLeave(); }
        else if (m.t === 'm') { try { if (T.h.onMsg) T.h.onMsg(m.m); } catch (err) { console.error(err); } }
      };
    });
  }

  /* ---------- shared surface ---------- */
  T.send = (msg) => {
    if (T.mode === 'ws') {
      try { if (T.ws && T.ws.readyState === 1) T.ws.send(JSON.stringify({ t: 'm', m: msg })); } catch (e) { /* ignore */ }
      return;
    }
    T.seq++;
    T.out.push([T.seq, msg]);
    if (T.out.length > 14) T.out.shift();
    T.publish();
  };
  T.isHost = () => (T.mode === 'ws' ? T.hostFlag : !!(T.myPeer && T.oppPeer && T.myPeer < T.oppPeer));
  T.connected = () => (T.mode === 'ws' ? T.wsUp : !!T.nr);

  T.leave = () => {
    clearInterval(T.ping);
    try { if (T.unsub) T.unsub(); } catch (e) { /* ignore */ }
    try { if (T.nr) T.nr.leave(); } catch (e) { /* ignore */ }
    const ws = T.ws;
    T.ws = null;
    try { if (ws) ws.close(); } catch (e) { /* ignore */ }
    T.nr = null; T.unsub = null; T.out = []; T.got = 0; T.seq = 0;
    T.oppSid = null; T.oppPeer = null; T.wsUp = false;
  };

  T.join = async (code, handlers) => {
    T.leave();
    T.h = handlers || {};
    if (inClaude()) {
      T.mode = 'room';
      const room = await T.open();
      if (!room) throw new Error('no-room');
      const nr = await room.join('hf-' + String(code).toLowerCase());
      T.nr = nr;
      T.unsub = nr.onPeers((ch) => T.onPeers(ch));
      T.publish();
      return;
    }
    T.mode = 'ws';
    await joinWs(String(code));
  };
})((globalThis.HF = globalThis.HF || {}));
