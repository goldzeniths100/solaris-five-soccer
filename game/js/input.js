// Unified Keyboard (WASD/Arrows + X/C/Space/Shift/E) and Mouse (aim + click-pass + hold-shoot) input controller.

import { CANVAS_HEIGHT, CANVAS_WIDTH } from './config.js';

export function createInputController(canvas) {
  const keys = new Set();
  const state = {
    mouseX: CANVAS_WIDTH * 0.5,
    mouseY: CANVAS_HEIGHT * 0.5,
    mouseActive: false,
    mouseDownLeft: false,
    mouseHoldTime: 0,
    spaceDown: false,
    spaceHoldTime: 0,
    passQueued: false,
    throughQueued: false,
    pressSwitchQueued: false,
    shotReleasedPower: 0,
    pauseQueued: false,
    demoQueued: false,
    muteQueued: false,
  };

  const PREVENT_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  ]);

  function updateMouseCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    // Account for object-fit: contain letterboxing
    const scale = Math.min(rect.width / CANVAS_WIDTH, rect.height / CANVAS_HEIGHT);
    const drawW = CANVAS_WIDTH * scale;
    const drawH = CANVAS_HEIGHT * scale;
    const offsetX = rect.left + (rect.width - drawW) * 0.5;
    const offsetY = rect.top + (rect.height - drawH) * 0.5;

    state.mouseX = Math.max(0, Math.min(CANVAS_WIDTH, (evt.clientX - offsetX) / scale));
    state.mouseY = Math.max(0, Math.min(CANVAS_HEIGHT, (evt.clientY - offsetY) / scale));
    state.mouseActive = true;
  }

  window.addEventListener('keydown', (evt) => {
    if (PREVENT_KEYS.has(evt.code)) evt.preventDefault();
    if (evt.repeat) return;

    keys.add(evt.code);
    if (evt.code === 'KeyX') state.passQueued = true;
    if (evt.code === 'KeyC') state.throughQueued = true;
    if (evt.code === 'KeyE') state.pressSwitchQueued = true;
    if (evt.code === 'KeyP' || evt.code === 'Escape') state.pauseQueued = true;
    if (evt.code === 'KeyA' && evt.ctrlKey === false && evt.altKey === false) {
      // KeyA is left movement; demo toggle is KeyT or HUD button
    }
    if (evt.code === 'KeyT') state.demoQueued = true;
    if (evt.code === 'KeyM') state.muteQueued = true;
    if (evt.code === 'Space') {
      state.spaceDown = true;
      state.spaceHoldTime = 0;
    }
  });

  window.addEventListener('keyup', (evt) => {
    keys.delete(evt.code);
    if (evt.code === 'Space' && state.spaceDown) {
      state.spaceDown = false;
      state.shotReleasedPower = Math.max(0.22, Math.min(1, state.spaceHoldTime / 0.65));
      state.spaceHoldTime = 0;
    }
  });

  canvas.addEventListener('mousemove', updateMouseCoords);

  canvas.addEventListener('mousedown', (evt) => {
    updateMouseCoords(evt);
    if (evt.button === 0) {
      state.mouseDownLeft = true;
      state.mouseHoldTime = 0;
    } else if (evt.button === 2) {
      state.throughQueued = true;
    }
  });

  window.addEventListener('mouseup', (evt) => {
    if (evt.button === 0 && state.mouseDownLeft) {
      state.mouseDownLeft = false;
      if (state.mouseHoldTime < 0.19) {
        state.passQueued = true;
      } else {
        state.shotReleasedPower = Math.max(0.25, Math.min(1, (state.mouseHoldTime - 0.12) / 0.62));
      }
      state.mouseHoldTime = 0;
    }
  });

  canvas.addEventListener('contextmenu', (evt) => evt.preventDefault());

  function sample(dt) {
    if (state.spaceDown) state.spaceHoldTime = Math.min(1.0, state.spaceHoldTime + dt);
    if (state.mouseDownLeft) state.mouseHoldTime = Math.min(1.0, state.mouseHoldTime + dt);

    let moveX = 0;
    let moveY = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveY -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveY += 1;

    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }

    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const callPress = keys.has('KeyE');

    let shotCharge = 0;
    if (state.spaceDown) {
      shotCharge = Math.min(1, state.spaceHoldTime / 0.65);
    } else if (state.mouseDownLeft && state.mouseHoldTime >= 0.14) {
      shotCharge = Math.min(1, (state.mouseHoldTime - 0.12) / 0.62);
    }

    const frame = {
      moveX,
      moveY,
      sprint,
      callPress,
      mouseX: state.mouseX,
      mouseY: state.mouseY,
      mouseActive: state.mouseActive,
      shotCharge,
      passPressed: state.passQueued,
      throughPressed: state.throughQueued,
      pressSwitchPressed: state.pressSwitchQueued,
      shotReleasedPower: state.shotReleasedPower,
      pausePressed: state.pauseQueued,
      demoPressed: state.demoQueued,
      mutePressed: state.muteQueued,
    };

    state.passQueued = false;
    state.throughQueued = false;
    state.pressSwitchQueued = false;
    state.shotReleasedPower = 0;
    state.pauseQueued = false;
    state.demoQueued = false;
    state.muteQueued = false;

    return frame;
  }

  return { sample };
}
