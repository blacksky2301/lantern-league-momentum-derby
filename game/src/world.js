// Match simulation for Lantern League: Momentum Derby.
// Deterministic: a seed plus the same inputs always replays the same match.
// Rendering and input live elsewhere; this file owns the rules — dribbling,
// passing chains, Momentum, tackling, shooting, keeping, restarts, the
// clock, half time, full time and the statistics panel.

import { AI, BALL, FORMATION, MATCH, MOMENTUM, PITCH, PLAYER } from './config.js';
import { attackedGoalX, carrierDecision, decideTargets, homeSpot, ownGoalX } from './ai.js';
import { makeRng } from './random.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function freshStats() {
  return {
    shots: 0, onTarget: 0, passesTried: 0, passesDone: 0, possessionTime: 0,
  };
}

export function createMatch(seed = 7, duration = MATCH.defaultDuration) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (const slot of FORMATION) {
      players.push({
        id: players.length,
        team,
        role: slot.role,
        number: slot.number,
        homeX: slot.homeX,
        homeY: slot.homeY,
        speed: slot.speed,
        x: PITCH.midX, y: PITCH.midY, vx: 0, vy: 0,
        faceX: team === 0 ? 1 : -1, faceY: 0,
        targetX: PITCH.midX, targetY: PITCH.midY, wantsSprint: false,
        stamina: 1, runPhase: 0, thinkAt: 0,
        tackleCd: 0, touchCd: 0, stagger: 0, diveT: 0, diveDirY: 0, celebrate: 0,
      });
    }
  }
  const state = {
    seed,
    rng: makeRng(seed),
    phase: 'cover', // cover | play | goal | result
    paused: false,
    duration,
    elapsed: 0,
    animTime: 0,
    half: 1,
    attackDir: [1, -1], // Ember attacks right first, Tide left; swapped at half time
    score: [0, 0],
    players,
    ball: {
      x: PITCH.midX, y: PITCH.midY, vx: 0, vy: 0, z: 0, vz: 0,
      owner: -1, lastTouch: 0, passTo: -1, passFrom: -1, passTeam: -1,
      shotBy: -1, lantern: false, curve: 0, saveTried: false, collectCd: 0,
      shotAge: 0, trail: [],
    },
    activeIndex: 9, // Ember's number 10 starts under the human's thumb
    switchLock: 0,
    momentum: 0,
    chain: 0,
    momentumIdle: 0,
    momentumDecayClock: 0,
    stats: [freshStats(), freshStats()],
    freeze: 0,
    pendingKickoff: -1,
    keeperHold: 0,
    keeperId: -1,
    event: null, // { title, sub, until } — the strip above the bottom bar
    excitement: 0.25,
    confetti: [],
    fx: [], // sound cues for main.js to drain: kick, pass, whistle, goal...
    stageAim: null,
  };
  resetKickoff(state, 0);
  return state;
}

export function clockMinute(state) {
  return Math.min(90, Math.floor((state.elapsed / state.duration) * 90));
}

export function possessionShare(state) {
  const total = state.stats[0].possessionTime + state.stats[1].possessionTime;
  if (total <= 0) return [50, 50];
  const ember = Math.round((state.stats[0].possessionTime / total) * 100);
  return [ember, 100 - ember];
}

function setEvent(state, title, sub = '', seconds = 1.8) {
  state.event = { title, sub, until: state.animTime + seconds };
}

export function resetKickoff(state, kickoffTeam) {
  for (const player of state.players) {
    const home = homeSpot(state, player);
    player.x = home.x;
    player.y = home.y;
    player.vx = 0;
    player.vy = 0;
    player.faceX = state.attackDir[player.team];
    player.faceY = 0;
    player.stagger = 0;
    player.diveT = 0;
    player.celebrate = 0;
  }
  const taker = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  taker.x = PITCH.midX - state.attackDir[kickoffTeam] * 14;
  taker.y = PITCH.midY;
  const ball = state.ball;
  ball.x = PITCH.midX;
  ball.y = PITCH.midY;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.owner = taker.id;
  ball.lastTouch = kickoffTeam;
  ball.passTo = -1; ball.passFrom = -1; ball.passTeam = -1;
  ball.shotBy = -1; ball.lantern = false; ball.curve = 0; ball.trail = [];
  state.chain = 0;
  state.momentum = Math.min(state.momentum, 2);
  state.activeIndex = kickoffTeam === 0
    ? taker.id
    : nearestEmberToBall(state).id;
}

function nearestEmberToBall(state, skipId = -1) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 0 || p.role === 'GK' || p.id === skipId) continue;
    const d = dist(p, state.ball);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export function startMatch(state) {
  const fresh = createMatch(state.seed, state.duration);
  Object.assign(state, fresh);
  state.phase = 'play';
  setEvent(state, 'KICK OFF', 'Ember v Tide — chain passes to charge the Lantern Strike', 2.4);
  state.fx.push('whistle');
}

function endMatch(state) {
  state.phase = 'result';
  state.ball.owner = -1;
  state.fx.push('whistle', 'whistle', 'whistle');
  if (state.score[0] > state.score[1]) {
    spawnConfetti(state, 160);
    state.excitement = 1;
  }
  for (const p of state.players) {
    if (state.score[p.team] > state.score[1 - p.team]) p.celebrate = 3;
  }
}

function spawnConfetti(state, count) {
  const colours = ['#ffd166', '#e63b2e', '#1f7ae0', '#f4f1de', '#2ec4b6'];
  for (let i = 0; i < count; i += 1) {
    state.confetti.push({
      x: state.rng.range(PITCH.left, PITCH.right),
      y: state.rng.range(-30, PITCH.top + 60),
      vx: state.rng.range(-36, 36),
      vy: state.rng.range(60, 190),
      size: state.rng.range(4, 9),
      spin: state.rng.range(0, Math.PI * 2),
      colour: colours[Math.floor(state.rng.next() * colours.length)],
      life: state.rng.range(2.2, 3.6),
    });
  }
}

// ---- actions ---------------------------------------------------------------

export function passBall(state, player, aimX, aimY, toId = -1) {
  const ball = state.ball;
  // First touch settles the ball: no instant ping-pong passing.
  if (ball.owner !== player.id || player.touchCd > 0) return false;
  let receiver = toId >= 0 ? state.players[toId] : null;
  if (!receiver) {
    // Pick the teammate the aim points at most, favouring forward options.
    const aimDx = aimX - player.x;
    const aimDy = aimY - player.y;
    const aimLen = Math.hypot(aimDx, aimDy) || 1;
    let bestScore = -Infinity;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate.id === player.id) continue;
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      const alignment = (dx * aimDx + dy * aimDy) / (d * aimLen);
      const forward = dx * state.attackDir[player.team];
      const score = alignment * 340 + forward * 0.35 - d * 0.32
        + (mate.role === 'GK' ? -260 : 0);
      if (score > bestScore) { bestScore = score; receiver = mate; }
    }
  }
  if (!receiver) return false;
  const travel = dist(player, receiver) / BALL.passSpeed;
  const tx = receiver.x + receiver.vx * travel * 0.85;
  const ty = receiver.y + receiver.vy * travel * 0.85;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = clamp(d / Math.max(travel, 0.18), 300, 620);
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.owner = -1;
  ball.passTo = receiver.id;
  ball.passFrom = player.id;
  ball.passTeam = player.team;
  ball.shotBy = -1;
  ball.lantern = false;
  ball.collectCd = 0.22;
  ball.lastTouch = player.team;
  state.stats[player.team].passesTried += 1;
  state.fx.push('pass');
  return true;
}

export function shootBall(state, player, aimX, aimY, charge) {
  const ball = state.ball;
  if (ball.owner !== player.id) return false;
  const goalX = attackedGoalX(state, player.team);
  const lantern = player.team === 0 && state.momentum >= MOMENTUM.max;
  let dx = aimX - ball.x;
  let dy = aimY - ball.y;
  if (Math.hypot(dx, dy) < 24) {
    dx = goalX - ball.x;
    dy = PITCH.midY - ball.y;
  }
  const d = Math.hypot(dx, dy) || 1;
  // Overcharging sprays the shot; a Lantern Strike flies true and bends.
  const spread = lantern ? 0.008 : 0.02 + charge * charge * 0.075;
  const angle = Math.atan2(dy, dx) + state.rng.range(-spread, spread);
  const speed = lantern
    ? BALL.lanternSpeed
    : BALL.shotSpeedMin + charge * (BALL.shotSpeedMax - BALL.shotSpeedMin);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = 130 + charge * 300;
  ball.z = Math.max(ball.z, 2);
  ball.owner = -1;
  ball.passTo = -1;
  ball.passTeam = -1;
  ball.shotBy = player.team;
  ball.shotAge = 0;
  ball.saveTried = false;
  ball.lantern = lantern;
  ball.curve = lantern ? (PITCH.midY - ball.y) * 0.55 : 0;
  ball.collectCd = 0.3;
  ball.lastTouch = player.team;
  state.stats[player.team].shots += 1;
  const headingToGoal = Math.sign(ball.vx) === state.attackDir[player.team];
  if (headingToGoal && Math.abs(aimY - PITCH.midY) <= PITCH.goalHalf + 16) {
    state.stats[player.team].onTarget += 1;
  }
  if (lantern) {
    state.momentum = 0;
    state.chain = 0;
    setEvent(state, 'LANTERN STRIKE!', 'Five-pass chain unleashed', 1.6);
    state.fx.push('lantern');
  }
  state.fx.push('kick');
  return true;
}

export function tackle(state, player) {
  const ball = state.ball;
  if (player.tackleCd > 0 || player.stagger > 0) return false;
  player.tackleCd = PLAYER.tackleCooldown;
  const owner = ball.owner >= 0 ? state.players[ball.owner] : null;
  if (!owner || owner.team === player.team) {
    // Poke a loose ball away, or lunge at air and pay for it.
    if (!owner && dist(player, ball) < PLAYER.tackleRange) {
      const dx = ball.x - player.x;
      const dy = ball.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      ball.vx = (dx / d) * 380;
      ball.vy = (dy / d) * 380;
      ball.lastTouch = player.team;
      state.fx.push('tackle');
      return true;
    }
    player.stagger = 0.45;
    return false;
  }
  const gap = dist(player, owner);
  // Lunge toward the carrier either way; reach decides the outcome.
  const dx = owner.x - player.x;
  const dy = owner.y - player.y;
  const d = gap || 1;
  player.vx += (dx / d) * 260;
  player.vy += (dy / d) * 260;
  if (gap > PLAYER.tackleRange + 16) {
    player.stagger = 0.5;
    return false;
  }
  const carrierSpeed = Math.hypot(owner.vx, owner.vy);
  const chance = clamp(0.6 - carrierSpeed / 900 + (player.stamina - 0.5) * 0.18, 0.3, 0.85);
  if (state.rng.chance(chance)) {
    ball.owner = player.id;
    ball.lastTouch = player.team;
    ball.passTo = -1;
    ball.passTeam = -1;
    owner.stagger = 0.55;
    if (owner.team === 0) state.chain = 0;
    if (player.team === 0) {
      state.activeIndex = player.id;
      setEvent(state, 'WON IT BACK', 'Pressing pays off', 1.2);
    }
    state.fx.push('tackle');
    return true;
  }
  player.stagger = 0.7;
  state.fx.push('whiff');
  return false;
}

export function switchActive(state) {
  const sorted = state.players
    .filter((p) => p.team === 0 && p.role !== 'GK')
    .sort((a, b) => dist(a, state.ball) - dist(b, state.ball));
  const next = sorted.find((p) => p.id !== state.activeIndex) ?? sorted[0];
  if (next) {
    state.activeIndex = next.id;
    state.switchLock = 1.6;
  }
}

// ---- possession ------------------------------------------------------------

function takeControl(state, player) {
  const ball = state.ball;
  const wasPass = ball.passTeam >= 0;
  if (wasPass && ball.passTeam === player.team && ball.passFrom !== player.id) {
    state.stats[player.team].passesDone += 1;
    if (player.team === 0) {
      state.chain += 1;
      state.momentum = Math.min(MOMENTUM.max, state.momentum + 1);
      state.momentumIdle = 0;
      if (state.momentum >= MOMENTUM.max) {
        setEvent(state, 'MOMENTUM FULL', 'Next shot is a Lantern Strike', 1.8);
        state.fx.push('momentumFull');
      } else {
        state.fx.push('chain');
      }
    }
  } else if (wasPass && ball.passTeam !== player.team) {
    if (ball.passTeam === 0) state.chain = 0;
    if (player.team === 0) setEvent(state, 'INTERCEPTED', 'Ember read the pass', 1.2);
    state.fx.push('intercept');
  }
  ball.owner = player.id;
  player.touchCd = 0.38;
  ball.lastTouch = player.team;
  ball.passTo = -1;
  ball.passFrom = -1;
  ball.passTeam = -1;
  ball.shotBy = -1;
  ball.lantern = false;
  ball.curve = 0;
  ball.vx = player.vx;
  ball.vy = player.vy;
  ball.z = 0;
  ball.vz = 0;
  if (player.team === 0 && player.role !== 'GK') state.activeIndex = player.id;
  if (player.role === 'GK') {
    state.keeperHold = 1.5;
    state.keeperId = player.id;
  }
}

function keeperDistribution(state, keeper) {
  const mates = state.players.filter(
    (p) => p.team === keeper.team && (p.role === 'MF' || p.role === 'DF'),
  );
  const target = mates[Math.floor(state.rng.next() * mates.length)];
  if (target) passBall(state, keeper, target.x, target.y, target.id);
  state.keeperId = -1;
}

function goalScored(state, scoringTeam) {
  state.score[scoringTeam] += 1;
  state.phase = 'goal';
  state.freeze = MATCH.goalCelebration;
  state.pendingKickoff = 1 - scoringTeam;
  state.excitement = 1;
  state.ball.owner = -1;
  state.ball.shotBy = -1;
  state.chain = 0;
  const scorerName = scoringTeam === 0 ? 'Ember' : 'Tide';
  setEvent(
    state,
    state.ball.lantern ? 'GOAL! LANTERN STRIKE' : 'GOAL!',
    state.ball.lantern
      ? `Five passes, one unstoppable strike — Ember ${state.score[0]}-${state.score[1]} Tide`
      : `${scorerName} score — Ember ${state.score[0]}-${state.score[1]} Tide`,
    MATCH.goalCelebration,
  );
  spawnConfetti(state, 130);
  for (const p of state.players) {
    if (p.team === scoringTeam) p.celebrate = MATCH.goalCelebration;
  }
  state.fx.push('goal', 'whistle');
}

function restartBall(state, team, x, y, label, sub) {
  const ball = state.ball;
  ball.x = clamp(x, PITCH.left + 10, PITCH.right - 10);
  ball.y = clamp(y, PITCH.top + 10, PITCH.bottom - 10);
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.shotBy = -1; ball.passTo = -1; ball.passTeam = -1; ball.lantern = false;
  let taker = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== team) continue;
    if (label === 'GOAL KICK' ? p.role !== 'GK' : p.role === 'GK') continue;
    const d = dist(p, ball);
    if (d < bestD) { bestD = d; taker = p; }
  }
  if (taker) {
    taker.x = ball.x - state.attackDir[team] * 16;
    taker.y = ball.y;
    taker.vx = 0; taker.vy = 0;
    ball.owner = taker.id;
    if (team === 0 && taker.role !== 'GK') state.activeIndex = taker.id;
    if (taker.role === 'GK') { state.keeperHold = 0.7; state.keeperId = taker.id; }
  }
  ball.lastTouch = team;
  state.chain = 0;
  state.freeze = 0.7; // a breath while the restart is set
  setEvent(state, label, sub, 1.5);
  state.fx.push('whistleSoft');
}

function checkBounds(state) {
  const ball = state.ball;
  const inMouth = Math.abs(ball.y - PITCH.midY) <= PITCH.goalHalf;
  if (ball.x < PITCH.left - BALL.radius || ball.x > PITCH.right + BALL.radius) {
    const crossedLeft = ball.x < PITCH.left;
    const defendingTeam = state.attackDir[0] > 0
      ? (crossedLeft ? 0 : 1)
      : (crossedLeft ? 1 : 0);
    if (inMouth && ball.z < 64) {
      goalScored(state, 1 - defendingTeam);
      return;
    }
    const goalX = crossedLeft ? PITCH.left : PITCH.right;
    if (ball.lastTouch === defendingTeam) {
      // Defender put it behind: corner to the attackers.
      const cornerY = ball.y < PITCH.midY ? PITCH.top + 12 : PITCH.bottom - 12;
      restartBall(state, 1 - defendingTeam, goalX, cornerY, 'CORNER', 'Defender touched it last');
    } else {
      restartBall(
        state, defendingTeam,
        goalX + state.attackDir[defendingTeam] * PITCH.sixDepth,
        PITCH.midY, 'GOAL KICK', 'Wide of the post',
      );
    }
    return;
  }
  if (ball.y < PITCH.top - BALL.radius || ball.y > PITCH.bottom + BALL.radius) {
    const team = 1 - ball.lastTouch;
    restartBall(
      state, team, ball.x,
      ball.y < PITCH.midY ? PITCH.top + 12 : PITCH.bottom - 12,
      'THROW-IN', team === 0 ? 'Ember ball' : 'Tide ball',
    );
  }
}

function postCollision(state) {
  const ball = state.ball;
  for (const goalX of [PITCH.left, PITCH.right]) {
    for (const postY of [PITCH.midY - PITCH.goalHalf, PITCH.midY + PITCH.goalHalf]) {
      const dx = ball.x - goalX;
      const dy = ball.y - postY;
      const d = Math.hypot(dx, dy);
      const minD = BALL.radius + BALL.postRadius;
      if (d > 0 && d < minD && ball.z < 60) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = goalX + nx * minD;
        ball.y = postY + ny * minD;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 1.82 * dot * nx;
          ball.vy -= 1.82 * dot * ny;
          state.fx.push('post');
          setEvent(state, 'OFF THE POST!', 'So close', 1.4);
        }
      }
    }
  }
}

function keeperSaveCheck(state) {
  const ball = state.ball;
  if (ball.shotBy < 0 || ball.saveTried || ball.shotAge < AI.keeperReaction) return;
  const keeper = state.players.find(
    (p) => p.team !== ball.shotBy && p.role === 'GK',
  );
  if (!keeper) return;
  const gap = dist(keeper, ball);
  if (gap > AI.keeperReach || ball.z > 74) return;
  ball.saveTried = true;
  keeper.diveT = 0.65;
  keeper.diveDirY = Math.sign(ball.y - keeper.y) || 1;
  const speed = Math.hypot(ball.vx, ball.vy);
  let chance = clamp(1.38 - speed / 1050, 0.3, 0.9);
  if (ball.lantern) chance = gap < 30 ? 0.32 : 0.12;
  if (state.rng.chance(chance)) {
    // Parried wide, away from the mouth.
    const away = ball.y < PITCH.midY ? -1 : 1;
    ball.vx = -ball.vx * 0.34;
    ball.vy = away * state.rng.range(240, 380);
    ball.shotBy = -1;
    ball.lantern = false;
    ball.curve = 0;
    ball.lastTouch = keeper.team;
    ball.collectCd = 0.35;
    setEvent(state, 'SAVED!', keeper.team === 0 ? 'Ember keeper keeps it out' : 'Tide keeper denies Ember', 1.5);
    state.fx.push('save');
    state.excitement = Math.min(1, state.excitement + 0.35);
  }
}

function freeBallControl(state) {
  const ball = state.ball;
  if (ball.owner >= 0 || ball.collectCd > 0 || ball.z > 46) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  let nearest = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.stagger > 0.25) continue;
    const reach = ball.passTo === p.id ? BALL.controlRadius + 16 : BALL.controlRadius;
    const d = dist(p, ball);
    if (d < reach && d < bestD) { bestD = d; nearest = p; }
  }
  if (!nearest) return;
  if (speed > 640 && nearest.role !== 'GK') {
    // A driven shot cannons off a defender instead of being trapped.
    if (ball.shotBy >= 0 && nearest.team !== ball.shotBy) {
      ball.vx = -ball.vx * 0.3 + state.rng.range(-90, 90);
      ball.vy = -ball.vy * 0.3 + state.rng.range(-160, 160);
      ball.shotBy = -1;
      ball.lantern = false;
      ball.lastTouch = nearest.team;
      ball.collectCd = 0.3;
      setEvent(state, 'BLOCKED!', 'A defender throws himself in the way', 1.3);
      state.fx.push('block');
    }
    return;
  }
  takeControl(state, nearest);
}

// ---- movement --------------------------------------------------------------

function movePlayer(state, player, dt, input) {
  player.tackleCd = Math.max(0, player.tackleCd - dt);
  player.touchCd = Math.max(0, player.touchCd - dt);
  player.stagger = Math.max(0, player.stagger - dt);
  player.diveT = Math.max(0, player.diveT - dt);
  player.celebrate = Math.max(0, player.celebrate - dt);

  const isActive = player.id === state.activeIndex && player.team === 0
    && state.phase === 'play' && state.freeze <= 0;
  let wantX = 0;
  let wantY = 0;
  let sprint = false;
  if (isActive && input) {
    const len = Math.hypot(input.moveX, input.moveY);
    if (len > 0.01) {
      wantX = input.moveX / Math.max(len, 1);
      wantY = input.moveY / Math.max(len, 1);
    }
    sprint = Boolean(input.sprint) && len > 0.01;
  } else {
    const dx = player.targetX - player.x;
    const dy = player.targetY - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 8) {
      const ease = clamp(d / 70, 0.25, 1);
      wantX = (dx / d) * ease;
      wantY = (dy / d) * ease;
    }
    sprint = player.wantsSprint;
  }

  const carrying = state.ball.owner === player.id;
  let topSpeed = player.speed * (carrying ? PLAYER.carrierDrag : 1);
  if (sprint && player.stamina > 0.02) {
    topSpeed *= PLAYER.sprintBoost;
    player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
  } else {
    player.stamina = Math.min(1, player.stamina + PLAYER.staminaRegen * dt);
  }
  if (player.stagger > 0) topSpeed *= 0.32;
  if (player.diveT > 0) topSpeed *= 0.2;

  const blend = clamp((PLAYER.accel * dt) / Math.max(topSpeed, 1), 0, 1);
  player.vx += (wantX * topSpeed - player.vx) * blend;
  player.vy += (wantY * topSpeed - player.vy) * blend;
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  const margin = player.role === 'GK' ? 26 : 8;
  player.x = clamp(player.x, PITCH.left - margin, PITCH.right + margin);
  player.y = clamp(player.y, PITCH.top - 6, PITCH.bottom + 6);

  const speed = Math.hypot(player.vx, player.vy);
  if (speed > 24) {
    player.faceX = player.vx / speed;
    player.faceY = player.vy / speed;
  } else if (player.role === 'GK') {
    player.faceX = state.attackDir[player.team];
    player.faceY = clamp((state.ball.y - player.y) / 160, -0.7, 0.7);
    const fl = Math.hypot(player.faceX, player.faceY) || 1;
    player.faceX /= fl;
    player.faceY /= fl;
  }
  player.runPhase += speed * dt * 0.055;
}

function separatePlayers(state) {
  for (let i = 0; i < state.players.length; i += 1) {
    for (let j = i + 1; j < state.players.length; j += 1) {
      const a = state.players[i];
      const b = state.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = PLAYER.radius * 2 - 3;
      if (d > 0.01 && d < minD) {
        const push = ((minD - d) / d) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }
}

function updateBall(state, dt) {
  const ball = state.ball;
  ball.collectCd = Math.max(0, ball.collectCd - dt);
  if (ball.shotBy >= 0) ball.shotAge += dt;

  if (ball.owner >= 0) {
    const owner = state.players[ball.owner];
    ball.x = owner.x + owner.faceX * BALL.dribbleAhead;
    ball.y = owner.y + owner.faceY * BALL.dribbleAhead;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.z = Math.max(0, ball.z - 260 * dt);
    ball.trail = [];
    if (state.phase === 'play' && state.freeze <= 0) checkBounds(state);
    return;
  }

  if (ball.curve !== 0) {
    ball.vy += ball.curve * dt;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (state.phase === 'goal') {
    // The net catches the ball: it dies inside the goal mouth.
    ball.x = clamp(ball.x, PITCH.left - PITCH.goalDepth + 8, PITCH.right + PITCH.goalDepth - 8);
    ball.vx *= Math.pow(0.01, dt);
    ball.vy *= Math.pow(0.01, dt);
  }
  const keep = Math.pow(BALL.friction, dt);
  ball.vx *= keep;
  ball.vy *= keep;
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= 920 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 150 ? -ball.vz * 0.42 : 0;
    }
  }
  if (ball.lantern || ball.shotBy >= 0) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (ball.trail.length > 22) ball.trail.shift();
  } else if (ball.trail.length) {
    ball.trail.shift();
  }

  if (state.phase !== 'play' || state.freeze > 0) return;
  postCollision(state);
  keeperSaveCheck(state);
  freeBallControl(state);
  if (ball.owner < 0) checkBounds(state);
}

function updateConfetti(state, dt) {
  for (const piece of state.confetti) {
    piece.x += piece.vx * dt + Math.sin(state.animTime * 3 + piece.spin) * 22 * dt;
    piece.y += piece.vy * dt;
    piece.spin += dt * 4;
    piece.life -= dt;
  }
  state.confetti = state.confetti.filter((p) => p.life > 0 && p.y < 740);
}

// ---- the step --------------------------------------------------------------

const IDLE_INPUT = { moveX: 0, moveY: 0, sprint: false, aimX: 0, aimY: 0, actions: [] };

export function stepMatch(state, input = IDLE_INPUT, dt = MATCH.step) {
  state.animTime += dt;
  state.excitement += (0.25 - state.excitement) * Math.min(1, dt * 0.35);
  updateConfetti(state, dt);
  if (state.paused) return;

  if (state.phase === 'cover' || state.phase === 'result') {
    decideTargets(state);
    for (const p of state.players) movePlayer(state, p, dt, null);
    separatePlayers(state);
    updateBall(state, dt);
    return;
  }

  if (state.freeze > 0) {
    state.freeze -= dt;
    decideTargets(state);
    for (const p of state.players) movePlayer(state, p, dt, null);
    separatePlayers(state);
    updateBall(state, dt);
    if (state.freeze <= 0 && state.pendingKickoff >= 0) {
      resetKickoff(state, state.pendingKickoff);
      state.pendingKickoff = -1;
      state.phase = 'play';
      state.fx.push('whistle');
    }
    return;
  }

  state.elapsed += dt;
  if (state.elapsed >= state.duration) {
    state.elapsed = state.duration;
    endMatch(state);
    return;
  }
  if (state.half === 1 && state.elapsed >= state.duration / 2) {
    state.half = 2;
    state.attackDir = [-1, 1];
    resetKickoff(state, 1);
    state.freeze = MATCH.restartFreeze + 0.7;
    state.pendingKickoff = -1;
    setEvent(state, 'HALF TIME', `Ember ${state.score[0]}-${state.score[1]} Tide — teams swap ends`, 2.2);
    state.fx.push('whistle', 'whistle');
    return;
  }

  const ball = state.ball;
  const owner = ball.owner >= 0 ? state.players[ball.owner] : null;
  if (owner) state.stats[owner.team].possessionTime += dt;

  // Momentum fades while Ember chase the game; the chain breaks at once.
  if (owner && owner.team === 0) {
    state.momentumIdle = 0;
    state.momentumDecayClock = 0;
  } else if (state.momentum > 0) {
    state.momentumIdle += dt;
    if (state.momentumIdle > MOMENTUM.decayAfter) {
      state.momentumDecayClock += dt;
      if (state.momentumDecayClock >= MOMENTUM.decayEvery) {
        state.momentumDecayClock = 0;
        state.momentum -= 1;
      }
    }
  }

  // The human controls the carrier, else the Ember player nearest the ball
  // (with hysteresis so control does not flicker between two defenders).
  state.switchLock = Math.max(0, state.switchLock - dt);
  if (owner && owner.team === 0 && owner.role !== 'GK') {
    state.activeIndex = owner.id;
  } else if (state.switchLock <= 0) {
    const nearest = nearestEmberToBall(state);
    const current = state.players[state.activeIndex];
    if (nearest && current && nearest.id !== current.id
      && (current.role === 'GK' || dist(nearest, ball) < dist(current, ball) - 46)) {
      state.activeIndex = nearest.id;
    }
  }

  const active = state.players[state.activeIndex];
  for (const action of input.actions ?? []) {
    if (action.type === 'pass') {
      if (owner && owner.team === 0) passBall(state, owner, input.aimX, input.aimY);
      else tackle(state, active);
    } else if (action.type === 'shoot') {
      if (owner && owner.team === 0) {
        shootBall(state, owner, input.aimX, input.aimY, clamp(action.charge ?? 0.6, 0, 1));
      } else {
        tackle(state, active);
      }
    } else if (action.type === 'tackle') {
      tackle(state, active);
    } else if (action.type === 'switch') {
      switchActive(state);
    }
  }

  // AI decisions on staggered think ticks: Tide carrier choices, pressing
  // tackles from both sides, and the keeper releasing the ball.
  for (const player of state.players) {
    player.thinkAt -= dt;
    if (player.thinkAt > 0) continue;
    player.thinkAt = AI.thinkEvery * state.rng.range(0.75, 1.3);
    const currentOwner = ball.owner >= 0 ? state.players[ball.owner] : null;
    if (currentOwner && currentOwner.id === player.id && player.team === 1) {
      const decision = carrierDecision(state, player);
      if (decision?.type === 'pass') passBall(state, player, decision.aimX, decision.aimY, decision.toId);
      else if (decision?.type === 'shoot') shootBall(state, player, decision.aimX, decision.aimY, decision.charge);
    } else if (currentOwner && currentOwner.team !== player.team
      && player.role !== 'GK' && player.id !== state.activeIndex
      && dist(player, currentOwner) < PLAYER.tackleRange + 8) {
      const appetite = player.team === 1 ? 0.5 : 0.55;
      if (state.rng.chance(appetite)) tackle(state, player);
    }
  }
  if (state.keeperId >= 0 && ball.owner === state.keeperId) {
    state.keeperHold -= dt;
    if (state.keeperHold <= 0) keeperDistribution(state, state.players[state.keeperId]);
  }

  decideTargets(state);
  for (const player of state.players) movePlayer(state, player, dt, input);
  separatePlayers(state);
  updateBall(state, dt);
}

export function snapshot(state) {
  const owner = state.ball.owner >= 0 ? state.players[state.ball.owner] : null;
  return {
    phase: state.phase,
    paused: state.paused,
    half: state.half,
    minute: clockMinute(state),
    elapsed: Math.round(state.elapsed * 10) / 10,
    duration: state.duration,
    score: [...state.score],
    momentum: state.momentum,
    chain: state.chain,
    activeIndex: state.activeIndex,
    ownerTeam: owner ? owner.team : -1,
    ownerId: state.ball.owner,
    ball: {
      x: Math.round(state.ball.x), y: Math.round(state.ball.y),
      z: Math.round(state.ball.z), lantern: state.ball.lantern,
    },
    possession: possessionShare(state),
    stats: state.stats.map((s) => ({
      shots: s.shots, onTarget: s.onTarget,
      passesTried: s.passesTried, passesDone: s.passesDone,
    })),
    playersFinite: state.players.every(
      (p) => Number.isFinite(p.x) && Number.isFinite(p.y),
    ),
    event: state.event && state.animTime < state.event.until ? state.event.title : null,
  };
}

// ---- deterministic screenshot staging --------------------------------------
// Each scene is a real match state the renderer draws as-is; the numbers
// tell one story across the four shots: 0-0, 1-1 at 34', the Lantern
// Strike winner for 2-1 at 78', full time 2-1.

function place(state, team, slot, x, y, faceX = 1, faceY = 0) {
  const p = state.players[team * 6 + slot];
  p.x = x; p.y = y; p.vx = 0; p.vy = 0;
  const len = Math.hypot(faceX, faceY) || 1;
  p.faceX = faceX / len;
  p.faceY = faceY / len;
  p.targetX = x; p.targetY = y;
  return p;
}

function stagedStats(state, ember, tide, possession) {
  Object.assign(state.stats[0], ember, { possessionTime: possession[0] });
  Object.assign(state.stats[1], tide, { possessionTime: possession[1] });
}

export function stageScene(state, name) {
  const fresh = createMatch(state.seed, state.duration);
  Object.assign(state, fresh);
  state.rng = makeRng(state.seed + 99);

  if (name === 'cover') {
    // Live-match cover: 67', 1-1, five passes chained and the Lantern
    // Strike charged — Ember's number 10 about to bury it, exactly the
    // moment the goal shot pays off at 78'. No menu panel over the pitch.
    state.phase = 'cover';
    state.half = 2;
    state.attackDir = [-1, 1];
    state.score = [1, 1];
    state.elapsed = (state.duration * 67.5) / 90;
    state.momentum = 5;
    state.chain = 5;
    state.excitement = 0.85;
    stagedStats(state,
      { shots: 6, onTarget: 4, passesTried: 44, passesDone: 36 },
      { shots: 5, onTarget: 3, passesTried: 38, passesDone: 30 },
      [58, 49]);
    place(state, 0, 0, 1138, 362, -1, 0);
    place(state, 0, 1, 905, 215, -1, 0.2);
    place(state, 0, 2, 925, 512, -1, -0.2);
    place(state, 0, 3, 655, 255, -1, 0.3);
    const carrier = place(state, 0, 4, 402, 492, -1, -0.45);
    const striker = place(state, 0, 5, 252, 408, -1, -0.1);
    const keeper = place(state, 1, 0, 150, 386, 1, 0.15);
    keeper.diveT = 0;
    place(state, 1, 1, 300, 292, 1, 0.3);
    place(state, 1, 2, 330, 545, 1, -0.2);
    place(state, 1, 3, 545, 460, 1, 0.4);
    place(state, 1, 4, 585, 205, 1, -0.3);
    place(state, 1, 5, 760, 368, 1, 0);
    state.ball.owner = carrier.id;
    state.ball.lastTouch = 0;
    state.ball.lantern = true;
    state.ball.x = carrier.x + carrier.faceX * BALL.dribbleAhead;
    state.ball.y = carrier.y + carrier.faceY * BALL.dribbleAhead;
    state.activeIndex = carrier.id;
    state.stageAim = { x: striker.x, y: striker.y };
    return state;
  }

  if (name === 'play') {
    state.phase = 'play';
    state.score = [1, 1];
    state.elapsed = (state.duration * 34) / 90;
    state.momentum = 4;
    state.chain = 4;
    stagedStats(state,
      { shots: 4, onTarget: 2, passesTried: 29, passesDone: 24 },
      { shots: 3, onTarget: 2, passesTried: 24, passesDone: 19 },
      [35, 32]);
    place(state, 0, 0, 142, 362, 1, 0);
    place(state, 0, 1, 332, 208, 1, 0.2);
    place(state, 0, 2, 352, 512, 1, -0.2);
    place(state, 0, 3, 588, 232, 1, 0.3);
    const carrier = place(state, 0, 4, 742, 448, 1, -0.55);
    const striker = place(state, 0, 5, 948, 302, 1, 0.1);
    place(state, 1, 0, 1140, 352, -1, 0);
    place(state, 1, 1, 988, 438, -1, -0.3);
    place(state, 1, 2, 962, 212, -1, 0.2);
    place(state, 1, 3, 826, 524, -1, -0.4);
    place(state, 1, 4, 696, 176, -1, 0.5);
    place(state, 1, 5, 516, 362, -1, 0);
    state.ball.owner = carrier.id;
    state.ball.lastTouch = 0;
    state.ball.x = carrier.x + carrier.faceX * BALL.dribbleAhead;
    state.ball.y = carrier.y + carrier.faceY * BALL.dribbleAhead;
    state.activeIndex = carrier.id;
    state.stageAim = { x: striker.x, y: striker.y };
    setEvent(state, 'MOMENTUM 4/5', 'One more pass charges the Lantern Strike', 999);
    return state;
  }

  if (name === 'goal') {
    state.phase = 'goal';
    state.half = 2;
    state.attackDir = [-1, 1];
    state.score = [2, 1];
    state.elapsed = (state.duration * 78) / 90;
    state.freeze = 2.2;
    state.pendingKickoff = 1;
    state.excitement = 1;
    stagedStats(state,
      { shots: 7, onTarget: 5, passesTried: 46, passesDone: 38 },
      { shots: 6, onTarget: 3, passesTried: 40, passesDone: 32 },
      [62, 53]);
    place(state, 0, 0, 1138, 360, -1, 0);
    place(state, 0, 1, 880, 230, -1, 0);
    place(state, 0, 2, 905, 505, -1, 0);
    place(state, 0, 3, 560, 250, -1, 0.2);
    const maker = place(state, 0, 4, 348, 528, -1, -0.4);
    const scorer = place(state, 0, 5, 212, 452, -0.6, -0.8);
    maker.celebrate = 2.2;
    scorer.celebrate = 2.2;
    const keeper = place(state, 1, 0, 156, 402, 1, -0.4);
    keeper.diveT = 0.6;
    keeper.diveDirY = -1;
    place(state, 1, 1, 292, 300, 1, 0.3);
    place(state, 1, 2, 318, 452, 1, -0.2);
    place(state, 1, 3, 520, 470, 1, 0);
    place(state, 1, 4, 640, 220, 1, 0);
    place(state, 1, 5, 760, 372, 1, 0);
    const ball = state.ball;
    ball.owner = -1;
    ball.x = PITCH.left - 20;
    ball.y = PITCH.midY - 26;
    ball.z = 20;
    ball.lantern = true;
    ball.lastTouch = 0;
    ball.trail = [];
    for (let i = 0; i <= 16; i += 1) {
      const t = i / 16;
      ball.trail.push({
        x: 318 + (ball.x - 318) * t,
        y: 472 + (ball.y - 472) * t - Math.sin(t * Math.PI) * 46,
        z: Math.sin(t * Math.PI) * 34,
      });
    }
    setEvent(state, 'GOAL! LANTERN STRIKE', 'Five passes, one unstoppable strike — Ember 2-1 Tide', 999);
    spawnConfetti(state, 130);
    for (const piece of state.confetti) piece.y += state.rng.range(0, 260);
    return state;
  }

  if (name === 'result') {
    state.phase = 'result';
    state.half = 2;
    state.attackDir = [-1, 1];
    state.score = [2, 1];
    state.elapsed = state.duration;
    state.excitement = 0.9;
    stagedStats(state,
      { shots: 8, onTarget: 5, passesTried: 50, passesDone: 41 },
      { shots: 6, onTarget: 3, passesTried: 42, passesDone: 33 },
      [65, 55]);
    const emberSpots = [[1138, 360], [900, 240], [920, 490], [700, 300], [660, 450], [540, 360]];
    const tideSpots = [[142, 360], [360, 235], [380, 495], [560, 250], [600, 480], [720, 360]];
    emberSpots.forEach(([x, y], slot) => {
      const p = place(state, 0, slot, x, y, -1, 0);
      p.celebrate = 3;
    });
    tideSpots.forEach(([x, y], slot) => place(state, 1, slot, x, y, 1, 0));
    state.ball.owner = -1;
    state.ball.x = PITCH.midX;
    state.ball.y = PITCH.midY + 90;
    state.event = null;
    spawnConfetti(state, 90);
    for (const piece of state.confetti) piece.y += state.rng.range(0, 200);
    return state;
  }

  return state;
}
