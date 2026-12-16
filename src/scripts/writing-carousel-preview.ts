import * as THREE from 'three';

const spacing = 0.24;
// separación entre carpetas en el carrusel
const mobileSpacingScale = 1.08;
const distantCompressionLeft = 0.16;
const distantCompressionRight = 0.12;
const outerCompression = 0.08;
const sideDepth = 0.3;
const sideRotationDegrees = 65;
const distantRotationDegrees = 8;
const hoverLift = 0.012;
const hoverTurnDegrees = 5;
const hoverDamping = 7;
const navigationDamping = 9;
const clickNavigationDamping = 4.5;
const wheelPixelsPerFolder = 180;
const snapDelayMs = 160;

export type CarouselFolder = { folderId: string; href: string; title: string };

export function createCarouselPreview(
  area: HTMLElement,
  stack: HTMLElement,
  toggle: HTMLInputElement,
  groups: THREE.Group[],
  folders: CarouselFolder[],
  initialIndex: number,
  camera: THREE.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  invalidate: () => void,
  isEntering: () => boolean,
  finishEntrance: () => void,
  setActiveFolder: (index: number | null) => void,
  signal: AbortSignal,
) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canHover = matchMedia('(hover: hover) and (pointer: fine)');
  const wideLayout = matchMedia('(min-width: 601px)');
  const controls = document.createElement('div');
  controls.className = 'writing-carousel-preview';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Carrusel de artículos');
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
  const indicators = document.createElement('div');
  indicators.className = 'writing__carousel-indicators';
  indicators.setAttribute('aria-hidden', 'true');
  const dots = groups.map(() => {
    const dot = document.createElement('span');
    indicators.append(dot);
    return dot;
  });
  stack.append(indicators);

  let position = THREE.MathUtils.clamp(initialIndex, 0, groups.length - 1);
  let entranceOffset = 0;
  let entranceRotationOffset = 0;
  const entranceTurns = groups.map(() => 0);
  let target = position;
  let movementDamping = navigationDamping;
  let active = -1;
  let snapTimer = 0;
  let touch: { id: number; x: number; y: number; lastX: number; horizontal: boolean } | undefined;
  let suppressClick = false;
  let entranceHit: number | null = null;
  let reading = false;
  let hovered: number | null = null;
  const hoverProgress = groups.map(() => 0);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const blocked = () =>
    reading || toggle.checked || !!document.querySelector('.reading-overlay[open]');
  const setHovered = (index: number | null) => {
    if (hovered === index) return;
    hovered = index;
    area.classList.toggle('writing--folder-hover', index !== null);
    invalidate();
  };
  const findFolder = (event: MouseEvent | PointerEvent) => {
    if (
      blocked() ||
      !stack.classList.contains('writing__stack--model-ready') ||
      (event.target instanceof Element &&
        event.target.closest('button, a, input, textarea, select, label, [contenteditable="true"]'))
    )
      return -1;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2,
    );
    camera.updateMatrixWorld();
    groups.forEach((group) => group.updateWorldMatrix(true, true));
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(groups, true)[0]?.object;
    if (!hit) return -1;
    return groups.findIndex((group) => {
      let object: THREE.Object3D | null = hit;
      while (object && object !== group) object = object.parent;
      return object === group;
    });
  };
  const updateControls = () => {
    const index = THREE.MathUtils.clamp(Math.round(position), 0, groups.length - 1);
    if (index !== active) {
      active = index;
      status.textContent = `${folders[index].title} · ${index + 1} de ${groups.length}`;
      dots.forEach((dot, dotIndex) => dot.toggleAttribute('data-active', dotIndex === index));
    }
    const atStart = target <= 0;
    const atEnd = target >= groups.length - 1;
    if (!reading && atStart && document.activeElement === previous) next.focus();
    if (!reading && atEnd && document.activeElement === next) previous.focus();
    previous.disabled = reading || atStart;
    next.disabled = reading || atEnd;
    const settled = Number.isInteger(target) && Math.abs(position - target) < 0.01;
    const selectable = settled && !isEntering();
    toggle.disabled = !selectable;
    stack.toggleAttribute('data-carousel-inactive', !selectable);
    if (settled) {
      const folder = folders[target];
      stack.dataset.folderId = folder.folderId;
      const link = stack.querySelector<HTMLAnchorElement>('.writing__link');
      if (link) link.href = folder.href;
      const title = stack.querySelector<HTMLElement>('h1.writing__accessible-title');
      if (title) title.textContent = folder.title;
    }
    setActiveFolder(selectable ? target : null);
  };
  const setTarget = (value: number, damping = navigationDamping) => {
    if (blocked()) return false;
    finishEntrance();
    const nextTarget = THREE.MathUtils.clamp(value, 0, groups.length - 1);
    if (nextTarget === target) return false;
    setHovered(null);
    movementDamping = damping;
    target = nextTarget;
    updateControls();
    invalidate();
    return true;
  };
  const snap = () => {
    snapTimer = 0;
    movementDamping = navigationDamping;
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
      entranceHit = null;
      if (isEntering() && !blocked()) {
        if (event.target instanceof Element && event.target.closest('.writing__stack')) return;
        entranceHit = findFolder(event);
        finishEntrance();
      }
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
      if (event.pointerType === 'mouse' && canHover.matches && !event.buttons) {
        const settled = Number.isInteger(target) && Math.abs(position - target) < 0.01;
        const index = settled && !isEntering() ? findFolder(event) : -1;
        setHovered(index >= 0 && index !== target ? index : null);
      }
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
  area.addEventListener('pointerleave', () => setHovered(null), { signal });
  area.addEventListener(
    'click',
    (event) => {
      if (
        isEntering() &&
        event.target instanceof Element &&
        event.target.closest('.writing__stack')
      ) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (suppressClick) {
        suppressClick = false;
        entranceHit = null;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const index = entranceHit ?? findFolder(event);
      entranceHit = null;
      if (index < 0 || index === Math.round(position)) return;
      window.clearTimeout(snapTimer);
      setTarget(index, clickNavigationDamping);
    },
    { capture: true, signal },
  );
  reduced.addEventListener('change', invalidate, { signal });
  canHover.addEventListener('change', () => setHovered(null), { signal });
  wideLayout.addEventListener('change', invalidate, { signal });
  stack.addEventListener(
    'writing:select',
    (event) => {
      const selection = event as CustomEvent<{ folderId: string }>;
      if (
        isEntering() ||
        reading ||
        document.querySelector('.reading-overlay[open]') ||
        selection.detail.folderId !== folders[target]?.folderId ||
        !Number.isInteger(target) ||
        Math.abs(position - target) >= 0.01
      ) {
        event.preventDefault();
        return;
      }
      reading = true;
      setHovered(null);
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
    refreshControls: updateControls,
    setEntranceTurn(index: number, angle: number) {
      entranceTurns[index] = angle;
    },
    setEntranceOffset(offset: number, rotationOffset = offset) {
      entranceOffset = offset;
      entranceRotationOffset = rotationOffset;
    },
    update(dt: number) {
      position = reduced.matches
        ? target
        : THREE.MathUtils.damp(position, target, movementDamping, dt);
      if (Math.abs(position - target) < 0.0001) position = target;
      let hoverAnimating = false;
      const layoutScale = wideLayout.matches ? 1 : mobileSpacingScale;
      groups.forEach((group, index) => {
        const relative = index - position + entranceOffset;
        const rotationRelative = index - position + entranceRotationOffset;
        const distance = Math.min(Math.abs(relative), 1);
        const rotationDistance = Math.min(Math.abs(rotationRelative), 1);
        const rotationBeyondNeighbor = Math.max(Math.abs(rotationRelative) - 1, 0);
        const rotationDistantBlend =
          rotationBeyondNeighbor ** 2 / (1 + rotationBeyondNeighbor ** 2);
        const beyondNeighbor = Math.max(Math.abs(relative) - 1, 0);
        const distantBlend = beyondNeighbor ** 2 / (1 + beyondNeighbor ** 2);
        const beyondSecond = Math.max(beyondNeighbor - 1, 0);
        const outerBlend = beyondSecond ** 2 / (1 + beyondSecond ** 2);
        const compression = relative < 0 ? distantCompressionLeft : distantCompressionRight;
        // Keep the nearest spacing while bringing distant folders closer,
        // with a continuous slope as each folder passes the adjacent slot.
        const horizontal =
          Math.sign(relative) *
          (Math.abs(relative) * spacing -
            compression * distantBlend -
            outerCompression * outerBlend);
        const hoverTarget = !blocked() && hovered === index ? 1 : 0;
        let amount = reduced.matches
          ? hoverTarget
          : THREE.MathUtils.damp(hoverProgress[index], hoverTarget, hoverDamping, dt);
        if (Math.abs(amount - hoverTarget) < 0.001) amount = hoverTarget;
        hoverProgress[index] = amount;
        hoverAnimating ||= amount !== hoverTarget;
        group.position.set(horizontal * layoutScale, hoverLift * amount, -sideDepth * distance);
        // Match the apparent angle of the right-hand folder from this camera.
        const leftPerspective =
          rotationRelative < 0
            ? 2 *
              Math.atan2(spacing * layoutScale, camera.position.z + sideDepth) *
              rotationDistance
            : 0;
        group.rotation.y =
          -THREE.MathUtils.degToRad(
            sideRotationDegrees * rotationDistance + distantRotationDegrees * rotationDistantBlend,
          ) +
          leftPerspective +
          THREE.MathUtils.degToRad(hoverTurnDegrees * amount) +
          entranceTurns[index];
      });
      updateControls();
      return position !== target || hoverAnimating;
    },
    dispose() {
      window.clearTimeout(snapTimer);
      controls.remove();
      indicators.remove();
      area.classList.remove('writing--carousel-preview');
      area.classList.remove('writing--folder-hover');
      stack.removeAttribute('data-carousel-inactive');
      toggle.disabled = false;
    },
  };
}
