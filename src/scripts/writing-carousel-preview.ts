import * as THREE from 'three';

const spacing = 0.29;
const sideDepth = 0.3;
const sideRotationDegrees = 65;
const wheelPixelsPerFolder = 180;
const snapDelayMs = 160;

// Development prototype: the only real article is the first folder.
export function createCarouselPreview(
  area: HTMLElement,
  stack: HTMLElement,
  toggle: HTMLInputElement,
  groups: THREE.Group[],
  invalidate: () => void,
  setActiveFolder: (index: number | null) => void,
  signal: AbortSignal,
) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const controls = document.createElement('div');
  controls.className = 'writing-carousel-preview';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Carrusel de prueba');
  const previous = document.createElement('button');
  previous.type = 'button';
  previous.textContent = 'Anterior';
  const status = document.createElement('span');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  const next = document.createElement('button');
  next.type = 'button';
  next.textContent = 'Siguiente';
  controls.append(previous, status, next);
  area.append(controls);
  area.classList.add('writing--carousel-preview');

  let position = 0;
  let target = 0;
  let active = -1;
  let snapTimer = 0;
  let touch: { id: number; x: number; y: number; lastX: number; horizontal: boolean } | undefined;
  let suppressClick = false;
  let reading = false;
  const blocked = () =>
    reading || toggle.checked || !!document.querySelector('.reading-overlay[open]');
  const updateControls = () => {
    const index = THREE.MathUtils.clamp(Math.round(position), 0, groups.length - 1);
    if (index !== active) {
      active = index;
      status.textContent = `Carpeta ${index + 1} de ${groups.length}${index ? ' · ejemplo' : ''}`;
    }
    previous.disabled = reading || target <= 0;
    next.disabled = reading || target >= groups.length - 1;
    const settled = Number.isInteger(target) && Math.abs(position - target) < 0.01;
    const originalActive = settled && target === 0;
    toggle.disabled = !originalActive;
    stack.toggleAttribute('data-carousel-inactive', !originalActive);
    setActiveFolder(settled ? target : null);
  };
  const setTarget = (value: number) => {
    if (blocked()) return false;
    const nextTarget = THREE.MathUtils.clamp(value, 0, groups.length - 1);
    if (nextTarget === target) return false;
    target = nextTarget;
    updateControls();
    invalidate();
    return true;
  };
  const snap = () => {
    snapTimer = 0;
    target = THREE.MathUtils.clamp(Math.round(target), 0, groups.length - 1);
    updateControls();
    invalidate();
  };
  const scheduleSnap = () => {
    window.clearTimeout(snapTimer);
    snapTimer = window.setTimeout(snap, snapDelayMs);
  };
  const moveByStep = (direction: number) => {
    window.clearTimeout(snapTimer);
    setTarget(THREE.MathUtils.clamp(Math.round(target) + direction, 0, groups.length - 1));
  };
  previous.addEventListener('click', () => moveByStep(-1), { signal });
  next.addEventListener('click', () => moveByStep(1), { signal });
  controls.addEventListener(
    'keydown',
    (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        moveByStep(event.key === 'ArrowRight' ? 1 : -1);
      }
    },
    { signal },
  );
  area.addEventListener(
    'wheel',
    (event) => {
      if (blocked() || event.ctrlKey || event.metaKey || !event.cancelable) return;
      const element = event.target instanceof Element ? event.target : null;
      if (
        element?.closest('input:not(.writing__toggle), textarea, select, [contenteditable="true"]')
      )
        return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      // Let an inner scrollable region consume its own scroll before the gallery.
      for (let node = element; node && node !== area; node = node.parentElement) {
        if (!(node instanceof HTMLElement)) continue;
        const vertical = Math.abs(event.deltaY) >= Math.abs(event.deltaX);
        const style = getComputedStyle(node);
        const overflow = vertical ? style.overflowY : style.overflowX;
        const extent = vertical
          ? node.scrollHeight - node.clientHeight
          : node.scrollWidth - node.clientWidth;
        const offset = vertical ? node.scrollTop : node.scrollLeft;
        if (
          /^(auto|scroll)$/.test(overflow) &&
          extent > 1 &&
          (delta < 0 ? offset > 0 : offset < extent - 1)
        )
          return;
      }
      const unit =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? 16
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? area.clientHeight
            : 1;
      if (delta && setTarget(target + (delta * unit) / wheelPixelsPerFolder)) {
        event.preventDefault();
        scheduleSnap();
      }
    },
    { passive: false, signal },
  );
  area.addEventListener(
    'pointerdown',
    (event) => {
      if (
        event.pointerType !== 'touch' ||
        blocked() ||
        (event.target instanceof Element && event.target.closest('button, a'))
      )
        return;
      touch = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        lastX: event.clientX,
        horizontal: false,
      };
      suppressClick = false;
    },
    { signal },
  );
  area.addEventListener(
    'pointermove',
    (event) => {
      if (!touch || touch.id !== event.pointerId || blocked()) return;
      const dx = event.clientX - touch.x;
      const dy = event.clientY - touch.y;
      if (!touch.horizontal && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        touch = undefined;
        return;
      }
      if (!touch.horizontal && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy))
        touch.horizontal = true;
      if (touch.horizontal) {
        suppressClick = true;
        setTarget(target - (event.clientX - touch.lastX) / Math.max(180, area.clientWidth * 0.5));
      }
      touch.lastX = event.clientX;
    },
    { signal },
  );
  const endTouch = (event: PointerEvent) => {
    if (!touch || touch.id !== event.pointerId) return;
    if (touch.horizontal) snap();
    touch = undefined;
    if (event.type === 'pointercancel') suppressClick = false;
    else if (suppressClick) window.setTimeout(() => (suppressClick = false), 0);
  };
  area.addEventListener('pointerup', endTouch, { signal });
  area.addEventListener('pointercancel', endTouch, { signal });
  area.addEventListener(
    'click',
    (event) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true, signal },
  );
  reduced.addEventListener('change', invalidate, { signal });
  stack.addEventListener(
    'writing:select',
    (event) => {
      const selection = event as CustomEvent<{ folderId: string }>;
      if (
        reading ||
        document.querySelector('.reading-overlay[open]') ||
        selection.detail.folderId !== 'folder_00' ||
        target !== 0 ||
        position >= 0.01
      ) {
        event.preventDefault();
        return;
      }
      reading = true;
      window.clearTimeout(snapTimer);
      updateControls();
    },
    { signal },
  );
  stack.addEventListener(
    'writing:return-complete',
    () => {
      reading = false;
      updateControls();
    },
    { signal },
  );
  // A second activation can cancel selection before navigation begins.
  toggle.addEventListener(
    'change',
    () => {
      if (reading && !toggle.checked && !document.querySelector('.reading-overlay[open]'))
        stack.dispatchEvent(new Event('writing:return'));
    },
    { signal },
  );
  updateControls();
  return {
    update(dt: number) {
      position = reduced.matches ? target : THREE.MathUtils.damp(position, target, 9, dt);
      if (Math.abs(position - target) < 0.0001) position = target;
      groups.forEach((group, index) => {
        const relative = index - position;
        const distance = Math.min(Math.abs(relative), 1);
        group.position.set(relative * spacing, 0, -sideDepth * distance);
        group.rotation.y = THREE.MathUtils.degToRad(
          -sideRotationDegrees * Math.sign(relative) * distance,
        );
      });
      updateControls();
      return position !== target;
    },
    dispose() {
      window.clearTimeout(snapTimer);
      controls.remove();
      area.classList.remove('writing--carousel-preview');
      stack.removeAttribute('data-carousel-inactive');
      toggle.disabled = false;
    },
  };
}
