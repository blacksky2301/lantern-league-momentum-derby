// Boot and game loop for Lantern League: Momentum Derby.
// Fixed-step simulation, canvas rendering, UI actions, screenshot staging
// (?shot=cover|play|goal|result&seed=n) and the __game verification hook.

import { MATCH, VIEW } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { BUTTONS, drawGame } from './render.js';
import { botInput, runSelfTests } from './selftest.js';
import {
  createMatch, snapshot, stageScene, startMatch, stepMatch,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') ?? '7', 10) || 7;
const durationParam = Number.parseInt(params.get('duration') ?? '', 10);
let durationIndex = MATCH.durations.indexOf(durationParam);
if (durationIndex < 0) durationIndex = MATCH.durations.indexOf(MATCH.defaultDuration);

const state = createMatch(seed, MATCH.durations[durationIndex]);
const shot = params.get('shot');
const staged = ['cover', 'play', 'goal', 'result'].includes(shot);
if (staged) stageScene(state, shot);

const input = createInput(canvas, VIEW);
const audio = createAudio();
window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
window.addEventListener('keydown', () => audio.unlock());

function inside(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.w
    && point.y >= rect.y && point.y <= rect.y + rect.h;
}

function beginMatch() {
  state.duration = MATCH.durations[durationIndex];
  startMatch(state);
  audio.unlock();
}

function handleUiActions(actions, simActions) {
  for (const action of actions) {
    if (action.type === 'click') {
      if (state.phase === 'cover') {
        if (inside(action, BUTTONS.play)) beginMatch();
        BUTTONS.durations.forEach((rect, i) => {
          if (inside(action, rect)) {
            durationIndex = i;
            state.duration = MATCH.durations[i];
          }
        });
      } else if (state.phase === 'result') {
        if (inside(action, BUTTONS.rematch)) beginMatch();
      } else if (!state.paused) {
        simActions.push({ type: 'pass' });
      }
    } else if (action.type === 'confirm') {
      if (state.phase === 'cover' || state.phase === 'result') beginMatch();
    } else if (action.type === 'pause') {
      if (state.phase === 'play' || state.phase === 'goal') state.paused = !state.paused;
    } else if (action.type === 'restart') {
      if (state.phase !== 'cover') beginMatch();
    } else if (action.type === 'mute') {
      audio.toggleMute();
    } else if (action.type === 'duration' && state.phase === 'cover') {
      durationIndex = action.index;
      state.duration = MATCH.durations[durationIndex];
    }
  }
}

let lastTime = performance.now();
let accumulator = 0;
let charging = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const frameSeconds = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  const polled = input.poll();
  charging = polled.charging;
  const { ui, sim } = input.takeUiActions(polled.actions);
  handleUiActions(ui, sim);

  if (staged) {
    // Screenshot staging: the scene is exact, only the crowd breathes.
    state.animTime += frameSeconds;
  } else {
    accumulator += frameSeconds;
    let firstStep = true;
    while (accumulator >= MATCH.step) {
      stepMatch(state, {
        moveX: polled.moveX,
        moveY: polled.moveY,
        sprint: polled.sprint,
        aimX: polled.aimX,
        aimY: polled.aimY,
        actions: firstStep ? sim : [],
      }, MATCH.step);
      firstStep = false;
      accumulator -= MATCH.step;
    }
  }

  for (const cue of state.fx.splice(0, state.fx.length)) audio.play(cue);
  audio.setExcitement(state.excitement);

  drawGame(ctx, state, {
    mouse: input.mouse,
    charging,
    muted: audio.muted,
    durationIndex,
  });
}
requestAnimationFrame(frame);

// Verification hook for automated playtests: read the real state, stage a
// scene, fast-forward the simulation, run the invariant self-tests.
window.__game = {
  snapshot: () => snapshot(state),
  state: () => state,
  start: () => beginMatch(),
  stage: (name) => snapshot(stageScene(state, name)),
  selfTests: () => runSelfTests(),
  fastForward: (seconds, mode = 'idle') => {
    const steps = Math.round(seconds / MATCH.step);
    for (let i = 0; i < steps; i += 1) {
      const bot = mode === 'bot' ? botInput(state) : null;
      stepMatch(state, bot ?? {
        moveX: 0, moveY: 0, sprint: false, aimX: 0, aimY: 0, actions: [],
      }, MATCH.step);
      if (state.phase === 'result') break;
    }
    state.fx.length = 0;
    return snapshot(state);
  },
};
