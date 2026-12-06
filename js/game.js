"use strict";

/* ============================================================
   SHUTTLE ARENA — Stadium Night Live
   A neon night-stadium badminton game. Vanilla JS + Canvas.
   ============================================================ */

const canvas = document.getElementById("court");
const ctx = canvas.getContext("2d");

// roundRect polyfill (older Safari)
if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    this.beginPath();
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
    return this;
  };
}
const W = canvas.width;   // 960
const H = canvas.height;  // 540

const GROUND_Y = 468;      // court floor
const NET_X = W / 2;
const NET_TOP = 338;       // top of net
const WIN_SCORE = 11;
const CAP_SCORE = 15;

/* ---------------- Audio (procedural, no assets) ---------------- */
const Sfx = (() => {
  let ac = null;
  let muted = false;

  function ctxA() {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === "suspended") ac.resume();
    return ac;
  }

  function noise(dur) {
    const a = ctxA();
    const len = Math.max(1, (dur * a.sampleRate) | 0);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource();
    src.buffer = buf;
    return src;
  }

  function hit(power) {
    if (muted) return;
    const a = ctxA();
    const t = a.currentTime;
    const n = noise(0.06);
    const f = a.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1800 + power * 300;
    const g = a.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    n.connect(f).connect(g).connect(a.destination);
    n.start(t);
    const o = a.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(300 + power * 60, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.09);
    const og = a.createGain();
    og.gain.setValueAtTime(0.35, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(og).connect(a.destination);
    o.start(t); o.stop(t + 0.12);
  }

  function smash() {
    if (muted) return;
    const a = ctxA();
    const t = a.currentTime;
    const o = a.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(240, t);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.22);
    const g = a.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + 0.26);
    const n = noise(0.18);
    const f = a.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 900;
    const ng = a.createGain();
    ng.gain.setValueAtTime(0.4, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    n.connect(f).connect(ng).connect(a.destination);
    n.start(t);
  }

  function pointHorn() {
    if (muted) return;
    const a = ctxA();
    const t = a.currentTime;
    [392, 523.25].forEach((freq, i) => {
      const o = a.createOscillator();
      o.type = "square";
      o.frequency.value = freq;
      const g = a.createGain();
      const st = t + i * 0.16;
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.22, st + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.5);
      o.connect(g).connect(a.destination);
      o.start(st); o.stop(st + 0.55);
    });
  }

  function cheer() {
    if (muted) return;
    const a = ctxA();
    const t = a.currentTime;
    const n = noise(1.1);
    const f = a.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(700, t);
    f.frequency.linearRampToValueAtTime(1300, t + 0.5);
    f.Q.value = 0.7;
    const g = a.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    n.connect(f).connect(g).connect(a.destination);
    n.start(t);
  }

  function net() {
    if (muted) return;
    const a = ctxA();
    const t = a.currentTime;
    const o = a.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    const g = a.createGain();
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + 0.16);
  }

  function toggleMute() { muted = !muted; return muted; }

  return { hit, smash, pointHorn, cheer, net, toggleMute, ctxA };
})();

/* ---------------- Input ---------------- */
const keys = { left: false, right: false, jump: false, hit: false,
               left2: false, right2: false, jump2: false, hit2: false };

const KEYMAP = {
  KeyA: "left", KeyD: "right", KeyW: "jump", KeyS: "hit",
  ArrowLeft: "left2", ArrowRight: "right2", ArrowUp: "jump2", ArrowDown: "hit2",
};

window.addEventListener("keydown", (e) => {
  const k = KEYMAP[e.code];
  if (k) {
    keys[k] = true;
    if (G.phase === "rally" || G.phase === "serve") e.preventDefault();
  }
});
window.addEventListener("keyup", (e) => {
  const k = KEYMAP[e.code];
  if (k) { keys[k] = false; e.preventDefault(); }
});

// Touch buttons
document.querySelectorAll(".tc-btn").forEach((btn) => {
  const k = btn.dataset.key;
  const on = (e) => { e.preventDefault(); keys[k] = true; btn.classList.add("held"); Sfx.ctxA(); };
  const off = (e) => { e.preventDefault(); keys[k] = false; btn.classList.remove("held"); };
  btn.addEventListener("pointerdown", on);
  btn.addEventListener("pointerup", off);
  btn.addEventListener("pointercancel", off);
  btn.addEventListener("pointerleave", off);
});

document.getElementById("muteBtn").addEventListener("click", (e) => {
  e.currentTarget.textContent = Sfx.toggleMute() ? "🔇" : "🔊";
});

/* ---------------- Entities ---------------- */
class Player {
  constructor(side, color, glow) {
    this.side = side;            // -1 left, +1 right
    this.color = color;
    this.glow = glow;
    this.w = 30;
    this.h = 84;
    this.reset();
  }
  reset() {
    this.x = this.side < 0 ? W * 0.25 : W * 0.75;
    this.y = GROUND_Y;           // feet
    this.vy = 0;
    this.dir = -this.side;       // face the net
    this.swing = 0;              // swing animation timer
    this.runPhase = 0;
    this.cooldown = 0;
    this.lastHit = false;        // can't hit twice before shuttle crosses net
  }
  get headY() { return this.y - this.h; }
  racketPoint() {
    const rx = this.x + this.dir * 26;
    const ry = this.y - this.h * 0.72;
    return { rx, ry };
  }
  update(moveLeft, moveRight, jump, inControl) {
    if (inControl) {
      if (moveLeft) { this.x -= 5.4; this.dir = -1; this.runPhase += 0.35; }
      if (moveRight) { this.x += 5.4; this.dir = 1; this.runPhase += 0.35; }
      if (jump && this.y >= GROUND_Y) this.vy = -13.6;
    }
    this.vy += 0.62;
    this.y += this.vy;
    if (this.y > GROUND_Y) { this.y = GROUND_Y; this.vy = 0; }
    // clamp to own half
    const minX = this.side < 0 ? 26 : NET_X + 34;
    const maxX = this.side < 0 ? NET_X - 34 : W - 26;
    this.x = Math.max(minX, Math.min(maxX, this.x));
    if (this.swing > 0) this.swing--;
    if (this.cooldown > 0) this.cooldown--;
  }
}

class Shuttle {
  constructor() { this.reset(); }
  reset() {
    this.x = 0; this.y = 0;
    this.vx = 0; this.vy = 0;
    this.active = false;
    this.held = false;           // held by server
    this.lastHitter = 0;         // -1 / +1
    this.crossed = true;
    this.trail = [];
    this.spin = 0;
  }
  launch(vx, vy) {
    this.vx = vx; this.vy = vy;
    this.active = true;
    this.held = false;
  }
  update() {
    if (!this.active || this.held) return;
    this.vy += 0.145;            // light gravity
    this.vx *= 0.983;             // shuttlecock air drag
    this.vy *= 0.994;
    const prevX = this.x;
    this.x += this.vx;
    this.y += this.vy;
    this.spin += Math.abs(this.vx) * 0.03;

    // net crossing check
    if ((prevX - NET_X) * (this.x - NET_X) < 0) {
      if (this.y > NET_TOP) { Sfx.net(); return "net"; }
      this.crossed = true;
    }
    // out of side bounds
    if (this.x < -10 || this.x > W + 10) return "out";
    // floor
    if (this.y >= GROUND_Y - 4) return "floor";

    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 14) this.trail.shift();
    return null;
  }
}

/* ---------------- Game state ---------------- */
const G = {
  mode: null,            // "1p-easy" | "1p-medium" | "1p-hard" | "2p"
  phase: "menu",         // menu | serve | rally | point | end
  p1: null, p2: null, shuttle: null,
  scoreL: 0, scoreR: 0,
  server: -1,            // who serves
  pointTimer: 0,
  serveTimer: 0,
  rallyCount: 0,
  longestRally: 0,
  particles: [],
  shake: 0,
  flash: 0,
  announceTimer: 0,
  smashFx: null,
};

const DIFF = {
  easy:   { speed: 3.7, err: 46, miss: 0.24, jumpiness: 0.4 },
  medium: { speed: 4.7, err: 22, miss: 0.11, jumpiness: 0.75 },
  hard:   { speed: 5.6, err: 8,  miss: 0.03, jumpiness: 1.0 },
};

/* crowd (precomputed twinkle dots) */
const crowd = [];
for (let i = 0; i < 260; i++) {
  const tier = i < 150 ? 0 : 1;
  crowd.push({
    x: Math.random() * W,
    y: tier === 0 ? 60 + Math.random() * 90 : 170 + Math.random() * 80,
    phase: Math.random() * Math.PI * 2,
    speed: 0.03 + Math.random() * 0.08,
    tier,
  });
}

/* ---------------- DOM refs ---------------- */
const el = {
  scoreL: document.getElementById("scoreL"),
  scoreR: document.getElementById("scoreR"),
  nameL: document.getElementById("nameL"),
  nameR: document.getElementById("nameR"),
  serveL: document.getElementById("serveL"),
  serveR: document.getElementById("serveR"),
  announce: document.getElementById("announce"),
  menu: document.getElementById("menu"),
  matchEnd: document.getElementById("matchEnd"),
  endTitle: document.getElementById("endTitle"),
  endScore: document.getElementById("endScore"),
  endEmoji: document.getElementById("endEmoji"),
};

function announce(text, color) {
  el.announce.textContent = text;
  el.announce.style.color = color || "#fff";
  el.announce.classList.remove("show");
  void el.announce.offsetWidth; // restart animation
  el.announce.classList.add("show");
}

function syncScoreboard() {
  el.scoreL.textContent = G.scoreL;
  el.scoreR.textContent = G.scoreR;
  el.serveL.classList.toggle("on", G.server === -1);
  el.serveR.classList.toggle("on", G.server === 1);
}

function popScore(side) {
  const node = side === -1 ? el.scoreL : el.scoreR;
  node.classList.add("pop");
  setTimeout(() => node.classList.remove("pop"), 190);
}

/* ---------------- Match flow ---------------- */
function startMatch(mode) {
  G.mode = mode;
  const isTwoP = mode === "2p";
  G.p1 = new Player(-1, "#a3e635", "rgba(163,230,53,0.55)");
  G.p2 = new Player(1, "#22d3ee", "rgba(34,211,238,0.55)");
  G.scoreL = 0; G.scoreR = 0;
  G.longestRally = 0;
  G.server = Math.random() < 0.5 ? -1 : 1;
  G.shuttle = new Shuttle();
  el.nameL.textContent = "SHAHIN";
  el.nameR.textContent = isTwoP ? "PLAYER 2" : "RIVAL";
  el.menu.classList.add("hidden");
  el.matchEnd.classList.add("hidden");
  document.body.classList.add("playing");
  document.getElementById("tcP2").hidden = mode !== "2p";
  setupServe();
  syncScoreboard();
  announce("FIRST TO 11 — LET'S PLAY!", "#a3e635");
  G.flash = 0.7;
}

function setupServe() {
  G.phase = "serve";
  G.rallyCount = 0;
  const s = G.shuttle;
  s.reset();
  s.held = true;
  s.lastHitter = G.server;
  s.crossed = false;
  G.serveTimer = 0;
}

function doServe(player) {
  const s = G.shuttle;
  s.launch(-player.side * 6.4, -11.6);
  s.lastHitter = player.side;
  s.crossed = false;
  player.swing = 12;
  Sfx.hit(3);
  G.phase = "rally";
}

function hitShuttle(player, shuttle) {
  const dir = -player.side;   // toward opponent
  const { rx, ry } = player.racketPoint();
  const dx = shuttle.x - rx;
  const dy = shuttle.y - ry;
  if (dx * dx + dy * dy > 60 * 60) return false;
  if (player.cooldown > 0) return false;
  if (shuttle.lastHitter === player.side && !shuttle.crossed) return false;

  const airborne = player.y < GROUND_Y - 8;
  const aboveHead = shuttle.y < player.headY;

  let vx, vy, isSmash = false;
  if (aboveHead && airborne) {
    // SMASH!
    vx = dir * (15 + Math.random() * 3.5);
    vy = 1.2 + Math.random() * 1.6;
    isSmash = true;
    G.shake = 14;
    Sfx.smash();
    G.smashFx = { x: shuttle.x, y: shuttle.y, t: 0 };
  } else if (aboveHead) {
    // high clear
    vx = dir * (5.6 + Math.random() * 1.6);
    vy = -12.6 - Math.random() * 1.2;
    Sfx.hit(4);
  } else {
    // drive
    vx = dir * (9.6 + Math.random() * 2.2);
    vy = -6.2 - Math.random() * 1.4;
    Sfx.hit(6);
  }

  shuttle.vx = vx;
  shuttle.vy = vy;
  shuttle.lastHitter = player.side;
  shuttle.crossed = false;
  shuttle.trail = [];
  player.swing = 14;
  player.cooldown = 18;
  G.rallyCount++;

  // spark particles at contact
  for (let i = 0; i < (isSmash ? 26 : 10); i++) {
    G.particles.push({
      x: shuttle.x, y: shuttle.y,
      vx: (Math.random() - 0.5) * (isSmash ? 9 : 4),
      vy: (Math.random() - 0.5) * (isSmash ? 9 : 4),
      life: 1,
      decay: 0.03 + Math.random() * 0.04,
      color: isSmash ? "#ffb300" : player.color,
    });
  }
  return true;
}

function endRally(winner, reason) {
  // reason: "floor" | "net" | "out"
  if (winner === -1) { G.scoreL++; popScore(-1); }
  else { G.scoreR++; popScore(1); }
  G.longestRally = Math.max(G.longestRally, G.rallyCount);
  G.server = winner;
  G.phase = "point";
  G.pointTimer = 110;
  G.flash = 1;
  G.shake = 8;
  syncScoreboard();
  Sfx.pointHorn();
  setTimeout(() => Sfx.cheer(), 150);

  const wName = winner === -1 ? el.nameL.textContent : el.nameR.textContent;
  if (reason === "net") announce("NET! POINT — " + wName, "#ffb300");
  else if (reason === "out") announce("OUT! POINT — " + wName, "#ff7b7b");
  else announce("POINT — " + wName, winner === -1 ? "#a3e635" : "#22d3ee");

  // confetti
  for (let i = 0; i < 60; i++) {
    G.particles.push({
      x: winner === -1 ? W * 0.25 : W * 0.75,
      y: GROUND_Y - 140,
      vx: (Math.random() - 0.5) * 12,
      vy: -Math.random() * 9 - 2,
      life: 1,
      decay: 0.012,
      color: ["#a3e635", "#22d3ee", "#ffb300", "#ff7b7b"][i % 4],
    });
  }

  checkGamePoint();
}

function checkGamePoint() {
  const { scoreL, scoreR } = G;
  if (scoreL >= 10 && scoreR >= 10 && scoreL === scoreR) {
    setTimeout(() => announce("DEUCE!", "#ffb300"), 700);
    return;
  }
  const leader = scoreL > scoreR ? -1 : 1;
  const lead = Math.abs(scoreL - scoreR);
  if ((Math.max(scoreL, scoreR) >= WIN_SCORE - 1) && lead >= 1) {
    const name = leader === -1 ? el.nameL.textContent : el.nameR.textContent;
    setTimeout(() => announce("GAME POINT — " + name, "#ffb300"), 700);
  }
}

function checkMatchEnd() {
  const { scoreL, scoreR } = G;
  const aWon = (scoreL >= WIN_SCORE || scoreL >= CAP_SCORE) && scoreL - scoreR >= 2;
  const bWon = (scoreR >= WIN_SCORE || scoreR >= CAP_SCORE) && scoreR - scoreL >= 2;
  const capA = scoreL >= CAP_SCORE;
  const capB = scoreR >= CAP_SCORE;
  if (aWon || capA) return finishMatch(-1);
  if (bWon || capB) return finishMatch(1);
  return false;
}

function finishMatch(winner) {
  G.phase = "end";
  document.body.classList.remove("playing");
  const name = winner === -1 ? el.nameL.textContent : el.nameR.textContent;
  const youWon = G.mode !== "2p" && winner === -1;
  el.endTitle.textContent = youWon ? "VICTORY! 🏆" : (G.mode === "2p" ? name + " WINS!" : "DEFEAT");
  el.endTitle.style.color = winner === -1 ? "#a3e635" : "#22d3ee";
  el.endScore.textContent = `${G.scoreL} – ${G.scoreR}  ·  longest rally ${G.longestRally}`;
  el.endEmoji.textContent = youWon ? "🏆" : "🏸";
  el.matchEnd.classList.remove("hidden");
  announce("MATCH!", "#ffb300");
  Sfx.pointHorn();
  setTimeout(() => Sfx.cheer(), 200);
  return true;
}

/* ---------------- AI ---------------- */
function predictLanding(s) {
  let x = s.x, y = s.y, vx = s.vx, vy = s.vy;
  for (let i = 0; i < 400; i++) {
    vy += 0.145; vx *= 0.983; vy *= 0.994;
    x += vx; y += vy;
    if (y >= GROUND_Y - 4) return x;
    if ((vx > 0 && x > NET_X && y > NET_TOP) || (vx < 0 && x < NET_X && y > NET_TOP)) {
      // heading into net low
      return x;
    }
  }
  return x;
}

function aiControl() {
  const ai = G.p2;
  const s = G.shuttle;
  const d = DIFF[G.mode.split("-")[1]] || DIFF.medium;
  const incoming = s.active && (s.vx > 0 || s.x > NET_X) && s.lastHitter !== 1;

  if (G.phase === "serve" && G.server === 1) {
    G.serveTimer++;
    if (G.serveTimer > 45) doServe(ai);
    ai.dir = -1;
    return;
  }
  if (G.phase === "serve" && G.server === -1) { ai.dir = -1; return; }

  if (!s.active) return { left: false, right: false, jump: false, hit: false };

  const landing = predictLanding(s);
  const target = Math.min(W - 40, Math.max(NET_X + 50, landing + (Math.random() - 0.5) * d.err));
  const atNet = Math.abs(s.x - ai.x) < 120 && s.x > NET_X - 60;

  const left = ai.x > target + 6;
  const right = ai.x < target - 6;
  const high = s.y < ai.headY + 20;
  const jump = high && atNet && Math.random() < d.jumpiness && ai.y >= GROUND_Y;

  let wantsHit = false;
  if (s.lastHitter !== 1 || s.crossed) {
    const { rx, ry } = ai.racketPoint();
    const dx = s.x - rx, dy = s.y - ry;
    const inReach = dx * dx + dy * dy < 55 * 55;
    if (inReach && ai.cooldown === 0) {
      wantsHit = Math.random() > d.miss;
      if (!wantsHit) ai.cooldown = 10; // mistimed
    }
  }
  return { left, right, jump, hit: wantsHit };
}

/* ---------------- Update loop ---------------- */
let prevJump1 = false, prevJump2 = false, prevAiJump = false;

function update() {
  if (G.phase === "menu" || G.phase === "end") { decayFx(); return; }

  const p1 = G.p1, p2 = G.p2, s = G.shuttle;
  const playing = G.phase === "rally" || G.phase === "serve";

  // AI decision — computed ONCE per frame
  const aiCmd = G.mode === "2p" ? null : aiControl();

  // P1 (jump triggers on key press, not hold)
  const jump1 = keys.jump && !prevJump1;
  prevJump1 = keys.jump;
  p1.update(keys.left, keys.right, jump1, playing);

  // P2 / AI
  if (G.mode === "2p") {
    const jump2 = keys.jump2 && !prevJump2;
    prevJump2 = keys.jump2;
    p2.update(keys.left2, keys.right2, jump2, true);
  } else if (aiCmd) {
    const aiJump = aiCmd.jump && !prevAiJump;
    prevAiJump = aiCmd.jump;
    p2.update(aiCmd.left, aiCmd.right, aiJump, true);
  }

  // Serving
  if (G.phase === "serve") {
    const server = G.server === -1 ? p1 : p2;
    s.x = server.racketPoint().rx;
    s.y = server.racketPoint().ry - 26;
    if (G.server === -1) {
      G.serveTimer++;
      if (G.serveTimer > 40 && keys.hit) { doServe(p1); }
    }
  }

  // Rally
  if (G.phase === "rally" || G.phase === "point") {
    const ev = s.update();
    if (G.phase === "rally" && ev) {
      resolveEvent(ev);
    }
    if (G.phase === "rally") {
      if (G.mode === "2p") {
        if (keys.hit2 || keys.jump2) hitShuttle(p2, s);
        if (keys.hit || keys.jump) hitShuttle(p1, s);
      } else {
        if (aiCmd && aiCmd.hit) hitShuttle(p2, s);
        if (keys.hit || keys.jump) hitShuttle(p1, s);
      }
    }
  }

  if (G.phase === "point") {
    G.pointTimer--;
    if (G.pointTimer === 0) {
      if (checkMatchEnd()) return;
      setupServe();
    }
  }

  decayFx();
}

function resolveEvent(ev) {
  const s = G.shuttle;
  const hitter = s.lastHitter;
  s.active = false;
  if (ev === "net" || ev === "out") {
    endRally(-hitter, ev);   // opponent gets the point
  } else {
    // floor: which side did it land on?
    const landingSide = s.x < NET_X ? -1 : 1;
    if (landingSide === hitter) endRally(-hitter, "floor");  // own-court fault
    else endRally(hitter, "floor");
  }
}

function decayFx() {
  if (G.shake > 0) G.shake *= 0.86;
  if (G.flash > 0) G.flash *= 0.9;
  if (G.smashFx) { G.smashFx.t++; if (G.smashFx.t > 20) G.smashFx = null; }
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i];
    p.x += p.vx; p.y += p.vy;
    p.vy += 0.12;
    p.life -= p.decay;
    if (p.life <= 0) G.particles.splice(i, 1);
  }
}

/* ---------------- Rendering ---------------- */
function render() {
  ctx.save();
  if (G.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  }

  drawStadium();
  drawCourt();
  drawNet();
  if (G.p1) { drawPlayer(G.p1); drawPlayer(G.p2); }
  drawShuttle();
  drawParticles();
  if (G.smashFx) drawSmashFx();
  drawServeHint();

  ctx.restore();

  if (G.flash > 0.02) {
    ctx.fillStyle = `rgba(255,255,255,${G.flash * 0.18})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawStadium() {
  // night sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, "#04060b");
  sky.addColorStop(0.55, "#07120c");
  sky.addColorStop(1, "#0a1a10");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // crowd tiers
  ctx.save();
  ctx.fillStyle = "rgba(10,16,12,0.9)";
  ctx.fillRect(0, 40, W, 220);
  const t = performance.now() * 0.001;
  for (const c of crowd) {
    const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * c.speed * 60 + c.phase));
    const big = G.flash > 0.3 && Math.random() < 0.02;
    ctx.fillStyle = big
      ? "rgba(255,255,255,0.9)"
      : `rgba(255,240,180,${0.06 + tw * 0.16})`;
    ctx.fillRect(c.x, c.y, big ? 3 : 2, big ? 3 : 2);
  }
  ctx.restore();

  // floodlight cones
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const cone = (x0, w0, x1, w1, alpha) => {
    const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    g.addColorStop(0, `rgba(220,255,200,${alpha})`);
    g.addColorStop(1, "rgba(220,255,200,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + w0, 0);
    ctx.lineTo(x1 + w1, GROUND_Y);
    ctx.lineTo(x1 - w1, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  };
  cone(60, 46, W * 0.38, 240, 0.10);
  cone(W - 60, -46, W * 0.62, -240, 0.10);
  // light fixtures
  ctx.fillStyle = "rgba(240,255,220,0.95)";
  [[60, 0], [W - 60, 0]].forEach(([x]) => {
    ctx.beginPath();
    ctx.arc(x, 8, 9, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawCourt() {
  // floor band
  const floor = ctx.createLinearGradient(0, GROUND_Y - 6, 0, H);
  floor.addColorStop(0, "#123a1e");
  floor.addColorStop(0.25, "#0b2413");
  floor.addColorStop(1, "#050d08");
  ctx.fillStyle = floor;
  ctx.fillRect(0, GROUND_Y - 4, W, H - GROUND_Y + 4);

  // glowing baseline
  ctx.save();
  ctx.shadowColor = "rgba(163,230,53,0.9)";
  ctx.shadowBlur = 14;
  ctx.strokeStyle = "rgba(190,242,100,0.85)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(W, GROUND_Y);
  ctx.stroke();

  // service lines
  ctx.lineWidth = 1.6;
  ctx.shadowBlur = 8;
  ctx.strokeStyle = "rgba(190,242,100,0.45)";
  [-140, -60, 60, 140].forEach((off) => {
    ctx.beginPath();
    ctx.moveTo(NET_X + off, GROUND_Y);
    ctx.lineTo(NET_X + off * 0.82, GROUND_Y + 42);
    ctx.stroke();
  });
  ctx.restore();
}

function drawNet() {
  const top = NET_TOP;
  // posts
  ctx.fillStyle = "#0d130d";
  ctx.fillRect(NET_X - 5, top, 10, GROUND_Y - top);
  ctx.fillStyle = "rgba(220,230,220,0.25)";
  ctx.fillRect(NET_X - 5, top, 3, GROUND_Y - top);

  // mesh
  ctx.save();
  ctx.strokeStyle = "rgba(230,240,230,0.20)";
  ctx.lineWidth = 1;
  for (let y = top + 8; y < GROUND_Y; y += 11) {
    ctx.beginPath();
    ctx.moveTo(NET_X - 4, y);
    ctx.lineTo(NET_X + 4, y);
    ctx.stroke();
  }
  // white tape
  ctx.shadowColor = "rgba(255,255,255,0.5)";
  ctx.shadowBlur = 8;
  ctx.fillStyle = "rgba(245,250,245,0.9)";
  ctx.fillRect(NET_X - 4, top, 8, 7);
  ctx.restore();
}

function drawPlayer(p) {
  if (!p) return;
  const { x, y, h } = p;
  ctx.save();

  // shadow
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  const air = (GROUND_Y - y) / 13.6;
  const sw = 26 * (1 - Math.min(air * 0.4, 0.6));
  ctx.beginPath();
  ctx.ellipse(x, GROUND_Y + 3, sw, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // glow aura
  ctx.shadowColor = p.glow;
  ctx.shadowBlur = 22;

  // legs (run animation)
  const legSwing = Math.sin(p.runPhase) * 9;
  ctx.strokeStyle = "#0e1a12";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 3, y - 30);
  ctx.lineTo(x - 8 - legSwing, y - 2);
  ctx.moveTo(x + 3, y - 30);
  ctx.lineTo(x + 8 + legSwing, y - 2);
  ctx.stroke();

  // shorts
  ctx.fillStyle = "#152018";
  ctx.fillRect(x - 10, y - 38, 20, 12);

  // torso jersey
  const grad = ctx.createLinearGradient(x - 12, 0, x + 12, 0);
  grad.addColorStop(0, p.color);
  grad.addColorStop(1, p.side < 0 ? "#65a30d" : "#0891b2");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x - 12, y - h + 6, 24, 34, 6);
  ctx.fill();

  // head
  ctx.fillStyle = "#e8c39a";
  ctx.beginPath();
  ctx.arc(x, y - h - 2, 8.5, 0, Math.PI * 2);
  ctx.fill();
  // headband
  ctx.fillStyle = p.color;
  ctx.fillRect(x - 8.5, y - h - 8, 17, 4);

  // arm + racket
  const { rx, ry } = p.racketPoint();
  const swingP = p.swing > 0 ? (14 - p.swing) / 14 : 0;
  const ang = p.dir === 1 ? swingP * 1.6 : Math.PI - swingP * 1.6;
  const rLen = 34;
  const ax = x + p.dir * 8;
  const ay = y - h * 0.68;
  ctx.strokeStyle = "#e8c39a";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(rx, ry);
  ctx.stroke();

  // racket
  ctx.strokeStyle = "#dfe8df";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.lineTo(rx + Math.cos(ang) * rLen, ry + Math.sin(ang) * rLen);
  ctx.stroke();
  const hx = rx + Math.cos(ang) * rLen;
  const hy = ry + Math.sin(ang) * rLen;
  ctx.beginPath();
  ctx.ellipse(hx, hy, 14, 19, ang, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(230,240,230,0.8)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = "rgba(230,240,230,0.18)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(hx, hy, 9, 13, ang, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawShuttle() {
  const s = G.shuttle;
  if (!s || (!s.active && !s.held)) return;

  // trail
  ctx.save();
  for (let i = 0; i < s.trail.length; i++) {
    const t = s.trail[i];
    const a = (i / s.trail.length) * 0.35;
    ctx.fillStyle = `rgba(255,250,220,${a})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // shuttle body: cork + feather cone
  const ang = s.active ? Math.atan2(s.vy, s.vx) : -0.5;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(ang);
  ctx.shadowColor = "rgba(255,250,220,0.8)";
  ctx.shadowBlur = 12;
  // feathers (cone behind)
  ctx.fillStyle = "rgba(245,248,242,0.92)";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-20, -7);
  ctx.lineTo(-16, 0);
  ctx.lineTo(-20, 7);
  ctx.closePath();
  ctx.fill();
  // spine
  ctx.strokeStyle = "rgba(200,210,200,0.7)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-19, -6); ctx.lineTo(0, 0);
  ctx.moveTo(-19, 6); ctx.lineTo(0, 0);
  ctx.stroke();
  // cork
  ctx.fillStyle = "#fff4e0";
  ctx.beginPath();
  ctx.arc(2, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(180,120,60,0.6)";
  ctx.stroke();
  ctx.restore();
}

function drawParticles() {
  ctx.save();
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(p.life, 0);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  ctx.restore();
}

function drawSmashFx() {
  const f = G.smashFx;
  ctx.save();
  ctx.globalAlpha = 1 - f.t / 20;
  ctx.strokeStyle = "#ffb300";
  ctx.lineWidth = 3;
  ctx.shadowColor = "#ffb300";
  ctx.shadowBlur = 16;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + f.t * 0.15;
    const r0 = 12 + f.t * 1.6;
    const r1 = 30 + f.t * 2.4;
    ctx.beginPath();
    ctx.moveTo(f.x + Math.cos(a) * r0, f.y + Math.sin(a) * r0);
    ctx.lineTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawServeHint() {
  if (G.phase !== "serve" || G.server !== -1) return;
  G.serveTimer = G.serveTimer || 0;
  if (G.serveTimer < 40) return;
  ctx.save();
  ctx.font = "700 15px 'Hind Siliguri', sans-serif";
  ctx.fillStyle = "rgba(190,242,100,0.85)";
  ctx.textAlign = "center";
  ctx.fillText("PRESS S / HIT TO SERVE", W * 0.25, GROUND_Y - 150);
  ctx.restore();
}

/* ---------------- Main loop ---------------- */
let lastT = 0, acc = 0;
function loop(ts) {
  if (!lastT) lastT = ts;
  const elapsed = Math.min(ts - lastT, 100);
  lastT = ts;
  acc += elapsed;
  const STEP = 1000 / 60;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    update();
    acc -= STEP;
    steps++;
  }
  if (steps === 5) acc = 0; // avoid spiral after long pause
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/* ---------------- Menu wiring ---------------- */
document.querySelectorAll(".mbtn[data-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    Sfx.ctxA();
    startMatch(btn.dataset.mode);
  });
});
document.getElementById("rematchBtn").addEventListener("click", () => startMatch(G.mode));
document.getElementById("menuBtn").addEventListener("click", () => {
  G.phase = "menu";
  document.body.classList.remove("playing");
  el.matchEnd.classList.add("hidden");
  el.menu.classList.remove("hidden");
});
