// Team AI: where every player who is not under the human's thumb wants to
// run, and what the Tide carrier decides to do with the ball. Pure steering
// decisions over the match state — world.js owns the physics that follows.

import { AI, PITCH } from './config.js';

export function ownGoalX(state, team) {
  return state.attackDir[team] > 0 ? PITCH.left : PITCH.right;
}

export function attackedGoalX(state, team) {
  return state.attackDir[team] > 0 ? PITCH.right : PITCH.left;
}

export function homeSpot(state, player) {
  const dir = state.attackDir[player.team];
  const x = dir > 0
    ? PITCH.left + player.homeX * PITCH.width
    : PITCH.right - player.homeX * PITCH.width;
  return { x, y: PITCH.top + player.homeY * PITCH.height };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function nearestOf(state, team, point, skipId = -1) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== team || p.role === 'GK' || p.id === skipId) continue;
    const d = dist(p, point);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function formationTarget(state, player) {
  const home = homeSpot(state, player);
  const ball = state.ball;
  const ownerTeam = ball.owner >= 0 ? state.players[ball.owner].team : -1;
  // The whole block slides toward the ball, and steps up when its team has
  // it, drops goal-side when it does not: shaping a move beats chasing.
  const slideX = (ball.x - PITCH.midX) * 0.30;
  const slideY = (ball.y - PITCH.midY) * 0.18;
  const step = ownerTeam === player.team
    ? state.attackDir[player.team] * 46
    : ownerTeam === -1 ? 0 : -state.attackDir[player.team] * 34;
  return {
    x: clamp(home.x + slideX + step, PITCH.left + 18, PITCH.right - 18),
    y: clamp(home.y + slideY, PITCH.top + 16, PITCH.bottom - 16),
  };
}

function keeperTarget(state, player) {
  const ball = state.ball;
  const goalX = ownGoalX(state, player.team);
  const dir = state.attackDir[player.team];
  // Rush a loose ball that rolls into the box; otherwise guard the line,
  // shaded toward the ball's side of the mouth.
  const looseNear = ball.owner < 0
    && Math.abs(ball.x - goalX) < PITCH.boxDepth * 0.8
    && dist(player, ball) < 190;
  if (looseNear) return { x: ball.x, y: ball.y, sprint: true };
  const shade = clamp((ball.y - PITCH.midY) * 0.55, -PITCH.goalHalf - 14, PITCH.goalHalf + 14);
  const stepOut = clamp(120 - Math.abs(ball.x - goalX) * 0.12, 20, 52);
  return { x: goalX + dir * stepOut, y: PITCH.midY + shade, sprint: false };
}

function carrierTarget(state, player) {
  const goal = { x: attackedGoalX(state, player.team), y: PITCH.midY };
  const marker = nearestOf(state, 1 - player.team, player);
  let aimY = PITCH.midY + (player.y < PITCH.midY ? 70 : -70);
  if (marker && dist(marker, player) < 120) {
    // Cut away from the nearest defender instead of running into him.
    aimY = player.y + (player.y < marker.y ? -150 : 150);
  }
  return {
    x: goal.x,
    y: clamp(aimY, PITCH.top + 40, PITCH.bottom - 40),
    sprint: !marker || dist(marker, player) > 130,
  };
}

// Set targetX/targetY/sprint for every AI-driven player. The human's active
// Ember player is skipped; world.js steers him from the input instead.
export function decideTargets(state) {
  const ball = state.ball;
  const owner = ball.owner >= 0 ? state.players[ball.owner] : null;
  const chasers = [
    nearestOf(state, 0, ball, state.activeIndex),
    nearestOf(state, 1, ball),
  ];
  const containers = [
    chasers[0] ? nearestOf(state, 0, ball, chasers[0].id) : null,
    chasers[1] ? nearestOf(state, 1, ball, chasers[1].id) : null,
  ];

  for (const player of state.players) {
    if (player.id === state.activeIndex && player.team === 0) continue;
    let target;
    if (player.role === 'GK') {
      target = keeperTarget(state, player);
    } else if (owner && owner.id === player.id) {
      target = carrierTarget(state, player);
    } else if (ball.passTo === player.id) {
      // Run onto the pass, meeting it where it will be.
      target = { x: ball.x + ball.vx * 0.22, y: ball.y + ball.vy * 0.22, sprint: true };
    } else if (!owner && chasers[player.team] && chasers[player.team].id === player.id) {
      target = { x: ball.x + ball.vx * 0.18, y: ball.y + ball.vy * 0.18, sprint: true };
    } else if (owner && owner.team !== player.team
      && chasers[player.team] && chasers[player.team].id === player.id
      && dist(player, owner) < AI.pressDistance) {
      // First defender presses the carrier; the rest hold the shape.
      target = { x: owner.x, y: owner.y, sprint: dist(player, owner) > 90 };
    } else if (owner && owner.team !== player.team
      && containers[player.team] && containers[player.team].id === player.id) {
      // Second defender goalside: contain the carrier, cover the shot lane.
      target = {
        x: owner.x + (ownGoalX(state, player.team) - owner.x) * 0.34,
        y: owner.y + (PITCH.midY - owner.y) * 0.3,
        sprint: dist(player, owner) > 200,
      };
    } else if (owner && owner.team === player.team && player.role !== 'DF') {
      // Support run: get ahead of the ball and wide, offering the pass
      // that keeps a Momentum chain alive.
      const base = formationTarget(state, player);
      target = {
        x: clamp(base.x + state.attackDir[player.team] * 64, PITCH.left + 18, PITCH.right - 18),
        y: clamp(base.y + (player.homeY < 0.5 ? -36 : 36), PITCH.top + 16, PITCH.bottom - 16),
        sprint: Math.abs(base.x - player.x) > 130,
      };
    } else {
      target = formationTarget(state, player);
      target.sprint = dist(player, target) > 210;
    }
    player.targetX = target.x;
    player.targetY = target.y;
    player.wantsSprint = Boolean(target.sprint) && player.stamina > 0.12;
  }
}

// What the Tide carrier does on his think tick: shoot in range, pass when
// pressed, otherwise keep dribbling. Returns an action for world.js.
export function carrierDecision(state, player) {
  const goalX = attackedGoalX(state, player.team);
  const toGoal = Math.abs(goalX - player.x);
  const keeper = state.players.find((p) => p.team !== player.team && p.role === 'GK');
  const marker = nearestOf(state, 1 - player.team, player);
  const pressed = marker && dist(marker, player) < 88;

  if (toGoal < AI.shootRange && Math.abs(player.y - PITCH.midY) < 230) {
    if (state.rng.chance(0.62) && (!pressed || toGoal < 200)) {
      const corner = keeper && keeper.y < PITCH.midY
        ? PITCH.midY + PITCH.goalHalf - 12
        : PITCH.midY - PITCH.goalHalf + 12;
      return {
        type: 'shoot',
        aimX: goalX,
        aimY: corner + state.rng.range(-34, 34),
        charge: clamp(toGoal / AI.shootRange, 0.3, 0.85),
      };
    }
  }
  if (pressed && state.rng.chance(0.8)) {
    // Pass to the most open teammate who is not behind the play.
    let best = null;
    let bestScore = -Infinity;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate.id === player.id || mate.role === 'GK') continue;
      const forward = (mate.x - player.x) * state.attackDir[player.team];
      const openness = dist(nearestOf(state, 1 - player.team, mate) ?? mate, mate);
      const score = forward * 0.7 + openness - dist(player, mate) * 0.25;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    if (best) return { type: 'pass', aimX: best.x, aimY: best.y, toId: best.id };
  }
  return null;
}
