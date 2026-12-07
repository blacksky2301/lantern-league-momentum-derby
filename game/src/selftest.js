// Invariant self-tests over the pure simulation, plus the reference bot
// input the QA routes drive the match with. Runs in the browser hook and
// in Node alike — no DOM anywhere in this file.

import { MATCH, PITCH } from './config.js';
import {
  createMatch, passBall, shootBall, snapshot, stageScene, startMatch, stepMatch,
} from './world.js';

const IDLE = { moveX: 0, moveY: 0, sprint: false, aimX: 0, aimY: 0, actions: [] };

// A competent Ember: chase when defending, dribble into space, pass when
// pressed to keep the chain alive, shoot in range (at once when the
// Lantern Strike is lit).
export function botInput(state) {
  const ball = state.ball;
  const active = state.players[state.activeIndex];
  const owner = ball.owner >= 0 ? state.players[ball.owner] : null;
  const goalX = state.attackDir[0] > 0 ? PITCH.right : PITCH.left;
  const input = {
    moveX: 0, moveY: 0, sprint: false,
    aimX: goalX, aimY: PITCH.midY, actions: [],
  };
  if (state.phase !== 'play' || state.freeze > 0) return input;

  if (!owner || owner.team !== 0) {
    const target = owner ?? ball;
    input.moveX = Math.sign(target.x - active.x);
    input.moveY = Math.sign(target.y - active.y);
    input.sprint = Math.hypot(target.x - active.x, target.y - active.y) > 150;
    if (owner && Math.hypot(owner.x - active.x, owner.y - active.y) < 52) {
      input.actions.push({ type: 'pass' }); // pass button tackles when defending
    }
    return input;
  }

  const toGoal = Math.abs(goalX - owner.x);
  const nearestTide = Math.min(...state.players
    .filter((p) => p.team === 1 && p.role !== 'GK')
    .map((p) => Math.hypot(p.x - owner.x, p.y - owner.y)));
  input.moveX = state.attackDir[0];
  input.moveY = Math.sign(PITCH.midY - owner.y) * (Math.abs(owner.y - PITCH.midY) > 90 ? 1 : 0);
  input.sprint = nearestTide > 150 && toGoal > 260;

  const keeper = state.players.find((p) => p.team === 1 && p.role === 'GK');
  input.aimY = keeper.y < PITCH.midY ? PITCH.midY + 42 : PITCH.midY - 42;
  if (state.momentum >= 5 && toGoal < 520) {
    input.actions.push({ type: 'shoot', charge: 0.85 });
  } else if (toGoal < 218 && Math.abs(owner.y - PITCH.midY) < 200) {
    input.actions.push({ type: 'shoot', charge: 0.72 });
  } else if (nearestTide < 110 || (state.momentum < 5 && nearestTide < 170 && toGoal > 300)) {
    // Pass toward the most advanced teammate to keep the chain growing.
    const mates = state.players.filter((p) => p.team === 0 && p.id !== owner.id && p.role !== 'GK');
    mates.sort((a, b) => (b.x - a.x) * state.attackDir[0]);
    input.aimX = mates[0].x;
    input.aimY = mates[0].y;
    input.actions.push({ type: 'pass' });
  }
  return input;
}

function runSeconds(state, seconds, inputFor) {
  const steps = Math.round(seconds / MATCH.step);
  for (let i = 0; i < steps; i += 1) {
    stepMatch(state, inputFor(state), MATCH.step);
    if (state.phase === 'result') break;
  }
}

export function runSelfTests() {
  const results = [];
  const check = (name, pass, detail = '') => results.push({ name, pass: Boolean(pass), detail });

  // 1. Completed passes charge Momentum one pip at a time.
  {
    const state = createMatch(11, 120);
    startMatch(state);
    let guard = 0;
    while (state.momentum < 3 && guard < 40) {
      guard += 1;
      const owner = state.ball.owner >= 0 ? state.players[state.ball.owner] : null;
      if (owner && owner.team === 0) {
        const mate = state.players.find(
          (p) => p.team === 0 && p.id !== owner.id && p.role === 'MF',
        );
        passBall(state, owner, mate.x, mate.y, mate.id);
      }
      runSeconds(state, 0.4, () => IDLE);
    }
    check('pass chain charges Momentum', state.momentum >= 3, `momentum=${state.momentum} chain=${state.chain}`);
  }

  // 2. A Lantern Strike leaves the boot faster than a full-charge shot.
  {
    const normal = createMatch(5, 120);
    startMatch(normal);
    const normalOwner = normal.players[normal.ball.owner];
    shootBall(normal, normalOwner, PITCH.right, PITCH.midY, 1);
    const normalSpeed = Math.hypot(normal.ball.vx, normal.ball.vy);

    const lit = createMatch(5, 120);
    startMatch(lit);
    lit.momentum = 5;
    const litOwner = lit.players[lit.ball.owner];
    shootBall(lit, litOwner, PITCH.right, PITCH.midY, 0.6);
    const litSpeed = Math.hypot(lit.ball.vx, lit.ball.vy);
    check('Lantern Strike outruns a charged shot', litSpeed > normalSpeed,
      `lantern=${Math.round(litSpeed)} charged=${Math.round(normalSpeed)}`);
    check('Lantern Strike spends the meter', lit.momentum === 0 && lit.ball.lantern);
  }

  // 3. A shot past the keeper crosses the line and moves the score.
  {
    const state = createMatch(9, 120);
    startMatch(state);
    const striker = state.players.find((p) => p.team === 0 && p.role === 'FW');
    striker.x = PITCH.right - 190;
    striker.y = PITCH.midY + 30;
    striker.faceX = 1;
    striker.faceY = 0;
    state.ball.owner = striker.id;
    state.ball.x = striker.x + 20;
    state.ball.y = striker.y;
    const keeper = state.players.find((p) => p.team === 1 && p.role === 'GK');
    keeper.y = PITCH.midY - 120; // beaten at the near post already
    shootBall(state, striker, PITCH.right, PITCH.midY + 44, 0.8);
    runSeconds(state, 1.6, () => IDLE);
    check('goal registers on the scoreboard', state.score[0] === 1,
      `score=${state.score.join('-')} phase=${state.phase}`);
  }

  // 4. Standing still loses: the match ends and Tide outscore an idle Ember.
  {
    const state = createMatch(7, 60);
    startMatch(state);
    runSeconds(state, 115, () => IDLE); // goal celebrations pause the clock
    check('idle match reaches full time', state.phase === 'result', `phase=${state.phase}`);
    check('idle Ember do not win', state.score[1] >= state.score[0],
      `score=${state.score.join('-')}`);
  }

  // 5. The reference bot can score and the numbers stay consistent.
  {
    const state = createMatch(7, 120);
    startMatch(state);
    runSeconds(state, 190, botInput); // celebrations and restarts pause the clock
    const snap = snapshot(state);
    check('bot match reaches full time', state.phase === 'result', `phase=${state.phase}`);
    check('possession shares sum to 100', snap.possession[0] + snap.possession[1] === 100,
      snap.possession.join('/'));
    check('positions stay finite', snap.playersFinite);
    check('shots cover goals', state.stats[0].shots >= state.score[0]
      && state.stats[1].shots >= state.score[1],
    `shots=${state.stats[0].shots}-${state.stats[1].shots} score=${state.score.join('-')}`);
    check('completed passes never exceed attempted',
      state.stats.every((s) => s.passesDone <= s.passesTried));
  }

  // 6. Restart wipes the score, clock and meter.
  {
    const state = createMatch(3, 120);
    stageScene(state, 'result');
    startMatch(state);
    const snap = snapshot(state);
    check('restart resets the match',
      snap.score[0] === 0 && snap.score[1] === 0 && snap.minute === 0 && snap.momentum === 0,
      JSON.stringify(snap.score));
  }

  // 7. Staged scenes tell one consistent story.
  {
    const state = createMatch(7, 120);
    const play = snapshot(stageScene(state, 'play'));
    const goal = snapshot(stageScene(state, 'goal'));
    const result = snapshot(stageScene(state, 'result'));
    check('screenshot story is consistent',
      play.score.join('-') === '1-1' && play.minute === 34 && play.momentum === 4
      && goal.score.join('-') === '2-1' && goal.minute === 78
      && result.score.join('-') === '2-1' && result.minute === 90,
      `${play.score} ${play.minute}' -> ${goal.score} ${goal.minute}' -> ${result.score} FT`);
  }

  return results;
}
