// Keyboard and mouse, translated into the plain input struct world.js
// consumes. Held keys steer, taps become actions, holding shoot charges it.

export function createInput(canvas, view) {
  const held = new Set();
  const queue = [];
  const mouse = { x: view.width * 0.72, y: view.height / 2, down: false };
  let chargeStart = -1;
  let chargeButton = null;

  const MOVE_KEYS = {
    KeyW: [0, -1], ArrowUp: [0, -1],
    KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0],
    KeyD: [1, 0], ArrowRight: [1, 0],
  };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * view.width,
      y: ((event.clientY - rect.top) / rect.height) * view.height,
    };
  }

  function beginCharge(button) {
    if (chargeStart < 0) {
      chargeStart = performance.now();
      chargeButton = button;
    }
  }

  function releaseCharge(button) {
    if (chargeStart >= 0 && chargeButton === button) {
      const heldMs = performance.now() - chargeStart;
      queue.push({ type: 'shoot', charge: Math.min(1, 0.25 + heldMs / 650) });
      chargeStart = -1;
      chargeButton = null;
    }
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'KeyJ') queue.push({ type: 'pass' });
    if (event.code === 'KeyK') beginCharge('KeyK');
    if (event.code === 'Space') beginCharge('Space');
    if (event.code === 'Tab' || event.code === 'KeyL') queue.push({ type: 'switch' });
    if (event.code === 'KeyP' || event.code === 'Escape') queue.push({ type: 'pause' });
    if (event.code === 'KeyR') queue.push({ type: 'restart' });
    if (event.code === 'KeyM') queue.push({ type: 'mute' });
    if (event.code === 'Enter') queue.push({ type: 'confirm' });
    if (event.code === 'Digit1') queue.push({ type: 'duration', index: 0 });
    if (event.code === 'Digit2') queue.push({ type: 'duration', index: 1 });
    if (event.code === 'Digit3') queue.push({ type: 'duration', index: 2 });
  });

  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (event.code === 'KeyK') releaseCharge('KeyK');
    if (event.code === 'Space') releaseCharge('Space');
  });

  window.addEventListener('blur', () => {
    held.clear();
    chargeStart = -1;
    chargeButton = null;
  });

  canvas.addEventListener('mousemove', (event) => {
    const point = toLogical(event);
    mouse.x = point.x;
    mouse.y = point.y;
  });

  canvas.addEventListener('mousedown', (event) => {
    const point = toLogical(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.down = true;
    if (event.button === 0) queue.push({ type: 'click', x: point.x, y: point.y });
    if (event.button === 2) beginCharge('mouse-right');
  });

  window.addEventListener('mouseup', (event) => {
    mouse.down = false;
    if (event.button === 2) releaseCharge('mouse-right');
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    mouse,
    // One frame of input for the simulation; drains the action queue.
    poll() {
      let moveX = 0;
      let moveY = 0;
      for (const code of held) {
        const vector = MOVE_KEYS[code];
        if (vector) {
          moveX += vector[0];
          moveY += vector[1];
        }
      }
      const actions = queue.splice(0, queue.length);
      return {
        moveX,
        moveY,
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        aimX: mouse.x,
        aimY: mouse.y,
        charging: chargeStart >= 0
          ? Math.min(1, 0.25 + (performance.now() - chargeStart) / 650)
          : 0,
        actions,
      };
    },
    // UI actions (pause, restart, clicks) are read by main.js from the same
    // queue, so a click on PLAY and a pass never fight over one event.
    takeUiActions(actions) {
      const ui = actions.filter((a) => a.type !== 'pass' && a.type !== 'shoot' && a.type !== 'switch');
      const sim = actions.filter((a) => a.type === 'pass' || a.type === 'shoot' || a.type === 'switch');
      return { ui, sim };
    },
  };
}
