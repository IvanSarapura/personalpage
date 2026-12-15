import * as THREE from 'three';
import { motion, type FolderInstance } from './writing-folder-instance';

type SmoothMotion = { value: number; velocity: number };

// A critically damped spring preserves velocity when the pointer changes direction.
function settleMotion(state: SmoothMotion, target: number, frequency: number, dt: number) {
  const offset = state.value - target;
  const rate = state.velocity + frequency * offset;
  const decay = Math.exp(-frequency * dt);
  state.value = target + (offset + rate * dt) * decay;
  state.velocity = (state.velocity - frequency * rate * dt) * decay;
  if (state.value < 0 || state.value > 1) {
    state.value = THREE.MathUtils.clamp(state.value, 0, 1);
    state.velocity = 0;
  }
  if (Math.abs(state.value - target) < 0.0001 && Math.abs(state.velocity) < 0.001) {
    state.value = target;
    state.velocity = 0;
  }
  return state.value !== target || state.velocity !== 0;
}

// Solve the CSS cubic-bezier's x coordinate before evaluating y.
function bezier(progress: number, x1: number, y1: number, x2: number, y2: number) {
  if (progress <= 0 || progress >= 1) return THREE.MathUtils.clamp(progress, 0, 1);
  const coordinate = (t: number, a: number, b: number) =>
    3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2;
    if (coordinate(mid, x1, x2) < progress) low = mid;
    else high = mid;
  }
  return coordinate((low + high) / 2, y1, y2);
}

// Owns one folder's interaction and animation state. Rendering and viewport
// measurements remain owned by the surrounding scene.
export function createFolderController(
  instance: Pick<FolderInstance, 'sheets' | 'mixer' | 'action' | 'clip'>,
  stack: HTMLElement,
  toggle: HTMLInputElement,
  paperHit: HTMLElement | null,
  signal: AbortSignal,
  invalidate: () => void,
  supportsReading = true,
) {
  const { sheets, mixer, action, clip } = instance;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  let hovering = false;
  let previewing = false;
  let focused = false;
  let enabled = true;
  let returning = false;
  // Mounting under a stationary pointer must not start the hover preview.
  let pointerPaused = true;
  let pointerX: number | undefined;
  let pointerY: number | undefined;
  const opening = { value: 0, velocity: 0 };
  let selectedDrop = 0;
  let selectedSide = 0;
  const preview = { value: 0, velocity: 0 };
  let selectionStart: number | undefined;
  let returnStart: number | undefined;
  let returnDrop = 0;
  let returnSide = 0;
  let returnPreview = 0;
  let returningSheets = false;
  let startDrop = 0;
  let startSide = 0;
  let exitNotified = false;
  let worldPerPixel = 0.001;
  let viewportHeight = window.innerHeight;
  let exitOffsetX = 0;
  const exitRotation = new THREE.Quaternion();
  const rotationAxis = new THREE.Vector3(0, 0, 1);
  const update = (time: number, dt: number) => {
    const checked = enabled && toggle.checked;
    // Keep the cover and spine at their current pose until all sheets return.
    const holdCover = returning && returningSheets && !checked && !reduced.matches;
    const target = checked
      ? motion.selectedOpen
      : previewing
        ? motion.previewOpen
        : hovering || focused
          ? motion.hoverOpen
          : 0;
    const hoverTarget = hovering || focused || checked ? 1 : 0;
    const previewTarget = previewing || checked ? 1 : 0;
    const frequency = 8 / (motion.hoverDuration / 1000);
    const updateMotion = (state: SmoothMotion, next: number, speed = 1) => {
      if (reduced.matches) {
        state.value = next;
        state.velocity = 0;
        return false;
      }
      return settleMotion(state, next, frequency * speed, dt);
    };
    let active = holdCover ? false : updateMotion(opening, target);
    if (!holdCover) active = updateMotion(preview, previewTarget) || active;
    let returnEase = 0;
    if (checked) {
      selectionStart ??= time;
      const elapsed = reduced.matches
        ? 1
        : Math.min((time - selectionStart) / motion.exitDuration, 1);
      const sideElapsed = reduced.matches
        ? 1
        : Math.min((time - selectionStart) / motion.exitSideDuration, 1);
      selectedDrop = THREE.MathUtils.lerp(startDrop, 1, bezier(elapsed, 0.42, 0, 1, 1));
      selectedSide = THREE.MathUtils.lerp(startSide, 1, bezier(sideElapsed, 0.25, 0.1, 0.25, 1));
    } else if (returning && !reduced.matches) {
      selectionStart = undefined;
      exitNotified = false;
      returnStart ??= time;
      const elapsed = Math.min((time - returnStart) / motion.exitDuration, 1);
      returnEase = bezier(elapsed, 0, 0, 0.58, 1);
      const sideElapsed = THREE.MathUtils.clamp(
        (time - returnStart - (motion.exitDuration - motion.exitSideDuration)) /
          motion.exitSideDuration,
        0,
        1,
      );
      selectedDrop = THREE.MathUtils.lerp(returnDrop, 0, returnEase);
      selectedSide = THREE.MathUtils.lerp(returnSide, 0, bezier(sideElapsed, 0.75, 0, 0.75, 0.9));
      if (holdCover) {
        preview.value = THREE.MathUtils.lerp(returnPreview, 0, returnEase);
        preview.velocity = 0;
        if (elapsed === 1) returningSheets = false;
      }
      startDrop = selectedDrop;
      startSide = selectedSide;
    } else {
      selectionStart = undefined;
      exitNotified = false;
      selectedDrop = reduced.matches ? 0 : THREE.MathUtils.damp(selectedDrop, 0, frequency, dt);
      selectedSide = reduced.matches ? 0 : THREE.MathUtils.damp(selectedSide, 0, frequency, dt);
      if (selectedDrop < 0.0001) selectedDrop = 0;
      if (selectedSide < 0.0001) selectedSide = 0;
      startDrop = selectedDrop;
      startSide = selectedSide;
    }
    const previewProgress = preview.value;
    action.time = opening.value * clip.duration;
    mixer.update(0);
    active =
      active ||
      holdCover ||
      (returning &&
        returnStart !== undefined &&
        time - returnStart < motion.exitDuration &&
        (returnDrop > 0.0001 || returnSide > 0.0001)) ||
      (checked
        ? selectedDrop < 0.9999 || selectedSide < 0.9999
        : selectedDrop > 0.0001 || selectedSide > 0.0001);
    for (const sheet of sheets) {
      if (holdCover) {
        sheet.progress.value = THREE.MathUtils.lerp(sheet.returnProgress, 0, returnEase);
        sheet.progress.velocity = 0;
      } else {
        active = updateMotion(sheet.progress, hoverTarget, sheet.config.speed) || active;
      }
      const front = sheet.config.name === 'Document_01';
      const hoverOffset =
        (sheet.config.hover * sheet.progress.value + sheet.config.preview * previewProgress) *
        worldPerPixel;
      const xOffset = front
        ? THREE.MathUtils.lerp(hoverOffset, exitOffsetX, selectedSide)
        : hoverOffset;
      sheet.node.position.set(
        sheet.position.x + xOffset + (front ? 4 * worldPerPixel : 0),
        sheet.position.y +
          (front ? (12 * previewProgress - viewportHeight * selectedDrop) * worldPerPixel : 0),
        sheet.position.z,
      );
      if (front) {
        const angle = THREE.MathUtils.lerp(previewProgress, 3, selectedDrop);
        exitRotation.setFromAxisAngle(rotationAxis, -THREE.MathUtils.degToRad(angle));
        sheet.node.quaternion.copy(sheet.rotation).multiply(exitRotation);
      }
    }
    if (returning && !active) {
      returning = false;
      if (enabled) stack.dispatchEvent(new Event('writing:return-complete'));
    }
    if (checked && selectedDrop === 1 && !exitNotified) {
      exitNotified = true;
      stack.dispatchEvent(new Event('writing:exit-complete'));
    }
    return active;
  };
  stack.addEventListener(
    'pointerenter',
    (event) => {
      if (!enabled) return;
      if (!pointerPaused || pointerX === undefined || pointerY === undefined) {
        pointerX = event.clientX;
        pointerY = event.clientY;
      }
      hovering = hover.matches && !pointerPaused;
      invalidate();
    },
    { signal: signal },
  );
  stack.addEventListener(
    'pointerleave',
    () => {
      hovering = false;
      previewing = false;
      invalidate();
    },
    { signal: signal },
  );
  paperHit?.addEventListener(
    'pointerenter',
    () => {
      if (!enabled) return;
      previewing = hover.matches && !pointerPaused;
      invalidate();
    },
    { signal: signal },
  );
  paperHit?.addEventListener(
    'pointerleave',
    () => {
      previewing = false;
      invalidate();
    },
    { signal: signal },
  );
  toggle.addEventListener(
    'focus',
    () => {
      if (!enabled) return;
      focused = !returning && !toggle.hasAttribute('data-restoring-focus');
      invalidate();
    },
    { signal: signal },
  );
  toggle.addEventListener(
    'blur',
    () => {
      focused = false;
      invalidate();
    },
    { signal: signal },
  );
  toggle.addEventListener(
    'change',
    () => {
      if (toggle.checked) {
        returning = false;
        returningSheets = false;
      }
      invalidate();
    },
    { signal: signal },
  );
  const clearInteraction = () => {
    pointerPaused = true;
    hovering = false;
    previewing = false;
    focused = false;
  };
  if (supportsReading)
    stack.addEventListener(
      'writing:return',
      () => {
        if (!enabled) return;
        if (reduced.matches) {
          stack.dispatchEvent(new Event('writing:restore'));
          return;
        }
        clearInteraction();
        returning = true;
        returnStart = undefined;
        returnDrop = selectedDrop;
        returnSide = selectedSide;
        returnPreview = preview.value;
        for (const sheet of sheets) sheet.returnProgress = sheet.progress.value;
        returningSheets =
          returnDrop > 0.0001 ||
          returnSide > 0.0001 ||
          returnPreview > 0.0001 ||
          sheets.some((sheet) => sheet.returnProgress > 0.0001);
        opening.velocity = 0;
        selectionStart = undefined;
        startDrop = selectedDrop;
        startSide = selectedSide;
        invalidate();
      },
      { signal: signal },
    );
  if (supportsReading)
    stack.addEventListener(
      'writing:restore',
      () => {
        if (!enabled) return;
        clearInteraction();
        returning = false;
        returningSheets = false;
        opening.value = 0;
        opening.velocity = 0;
        preview.value = 0;
        preview.velocity = 0;
        selectedDrop = 0;
        selectedSide = 0;
        startDrop = 0;
        startSide = 0;
        selectionStart = undefined;
        returnStart = undefined;
        exitNotified = false;
        for (const sheet of sheets) {
          sheet.progress.value = 0;
          sheet.progress.velocity = 0;
        }
        if (enabled) stack.dispatchEvent(new Event('writing:return-complete'));
        invalidate();
      },
      { signal: signal },
    );
  window.addEventListener(
    'pointermove',
    (event) => {
      const moved =
        pointerX === undefined || pointerY === undefined
          ? event.isTrusted || !!event.movementX || !!event.movementY
          : event.clientX !== pointerX || event.clientY !== pointerY;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!enabled || returning || !pointerPaused || !moved) return;
      pointerPaused = false;
      hovering = hover.matches && stack.matches(':hover');
      previewing = hovering && !!paperHit?.matches(':hover');
      invalidate();
    },
    { passive: true, signal: signal },
  );
  reduced.addEventListener('change', invalidate, { signal: signal });
  document.addEventListener('visibilitychange', invalidate, { signal: signal });
  return {
    update,
    setEnabled(value: boolean) {
      if (enabled === value) return;
      enabled = value;
      if (!enabled) clearInteraction();
      invalidate();
    },
    setViewport(nextWorldPerPixel: number, nextViewportHeight: number, nextExitOffsetX: number) {
      worldPerPixel = nextWorldPerPixel;
      viewportHeight = nextViewportHeight;
      exitOffsetX = nextExitOffsetX;
    },
  };
}
