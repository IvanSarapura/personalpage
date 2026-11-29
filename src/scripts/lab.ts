import { gsap } from 'gsap';
import { LAB_ENTRANCE_POSITION } from '../data/lab-motion';
type LabView = 'wheel' | 'list' | 'grid';

let dispose: (() => void) | undefined;

function mountLab() {
  dispose?.();
  dispose = undefined;

  const root = document.querySelector<HTMLElement>('[data-lab-root]');
  const stage = root?.querySelector<HTMLElement>('[data-lab-stage]');
  const controls = root?.querySelector<HTMLElement>('[data-lab-controls]');
  const status = root?.querySelector<HTMLElement>('[data-lab-status]');
  if (!root || !stage || !controls || !status) return;

  root
    .querySelectorAll('[data-initial-clone], [data-initial-preview]')
    .forEach((element) => element.remove());
  const items = Array.from(root.querySelectorAll<HTMLElement>('[data-lab-item]'));
  const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-lab-card]'));
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-lab-view]'));
  if (!items.length) return;
  const track = root.querySelector<HTMLElement>('[data-lab-items]');
  if (!track) return;
  // The additional copies are visual only: navigation and reading order remain unique.
  const copies = items.map((item) =>
    (items.length > 1 ? [-3, -2, -1, 1, 2] : []).map((cycle) => {
      const copy = item.cloneNode(true) as HTMLElement;
      copy.classList.add('lab__item--clone');
      copy.removeAttribute('data-lab-item');
      copy.removeAttribute('data-id');
      copy.setAttribute('aria-hidden', 'true');
      copy.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
      copy
        .querySelectorAll('[data-lab-card]')
        .forEach((element) => element.removeAttribute('data-lab-card'));
      copy.querySelectorAll('a').forEach((anchor) => anchor.removeAttribute('href'));
      copy
        .querySelectorAll<HTMLElement>('a, button, input, select, textarea, [tabindex]')
        .forEach((element) => {
          element.tabIndex = -1;
        });
      track.append(copy);
      return { element: copy, cycle };
    }),
  );
  const preview = document.createElement('div');
  preview.className = 'lab__preview';
  preview.setAttribute('aria-hidden', 'true');
  stage.append(preview);

  const controller = new AbortController();
  const { signal } = controller;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let view: LabView = 'wheel';
  const wheel = { position: 0 };
  const shape = { progress: view === 'wheel' ? 1 : 0 };
  let targetPosition = 0;
  let entranceActive = false;
  let pointerStart: number | null = null;
  let pointerId: number | null = null;
  let pointerMoved = false;
  let dragOrigin = 0;
  let pointerSamples: { y: number; time: number }[] = [];
  let clickReset: ReturnType<typeof setTimeout> | undefined;
  let wheelSettle: ReturnType<typeof setTimeout> | undefined;

  const mod = (value: number) => ((value % items.length) + items.length) % items.length;
  const isCarousel = () => view === 'wheel' || view === 'list';

  function updateSelected(announce = false) {
    items.forEach((item, index) => {
      item.toggleAttribute('data-active', index === current);
      copies[index].forEach(({ element }) =>
        element.toggleAttribute('data-active', index === current),
      );
    });
    const media = items[current].querySelector('.lab__media');
    preview.replaceChildren(...(media ? [media.cloneNode(true)] : []));
    if (announce && status) {
      const title = items[current].querySelector('.lab__title')?.textContent?.trim() || '';
      status.textContent = `${title}, ${current + 1} de ${items.length}`;
    }
  }

  function renderWheel() {
    if (!stage || !isCarousel()) return;
    const selected = mod(Math.round(wheel.position));
    if (!entranceActive && selected !== current) {
      current = selected;
      updateSelected();
    }
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const spacing =
      width < 680
        ? Math.max(40, Math.min(height * 0.075, 46))
        : Math.max(48, Math.min(height * 0.1, 78));
    const angleStep = (Math.PI * 2) / (items.length * (width < 680 ? 4.9 : 4.5));
    const radius = spacing / Math.sin(angleStep);
    items.forEach((item, index) => {
      const nearest = index + Math.round((wheel.position - index) / items.length) * items.length;
      const instances = [{ element: item, cycle: 0 }, ...(items.length > 1 ? copies[index] : [])];
      instances.forEach(({ element, cycle }) => {
        const distance = nearest + cycle * items.length - wheel.position;
        const angle = distance * angleStep;
        const depth = Math.cos(angle);
        gsap.set(element, {
          x: (depth - 1) * radius * shape.progress,
          y: gsap.utils.interpolate(distance * spacing, Math.sin(angle) * radius, shape.progress),
          yPercent: -50,
          rotation: angle * (180 / Math.PI) * shape.progress,
          transformOrigin: 'left center',
          opacity: depth > 0 ? 1 : 1 - shape.progress,
          zIndex: Math.round(depth * 100) + 101,
        });
      });
    });
  }

  function drawWheel(animate: boolean, offset = 0) {
    gsap.killTweensOf(wheel);
    if (animate && !reducedMotion.matches) {
      gsap.to(wheel, {
        position: targetPosition,
        duration: entranceActive ? 1.7 : 0.65,
        ease: 'power3.out',
        onUpdate: renderWheel,
        onComplete: () => (entranceActive = false),
        onInterrupt: () => (entranceActive = false),
      });
    } else {
      wheel.position = targetPosition + offset;
      renderWheel();
    }
  }

  function move(direction: number) {
    if (!isCarousel() || items.length < 2) return;
    clearTimeout(wheelSettle);
    targetPosition = Math.round(targetPosition) + direction;
    current = mod(targetPosition);
    updateSelected(true);
    drawWheel(true);
  }

  function setView(nextView: LabView, animate = true) {
    if (!root || !stage) return;
    const carouselTransition =
      isCarousel() && nextView !== 'grid' && !reducedMotion.matches && animate;
    clearTimeout(wheelSettle);
    if (entranceActive) wheel.position = targetPosition;
    gsap.killTweensOf(wheel);
    gsap.killTweensOf(shape);
    view = nextView;
    root.classList.add('is-ready');
    root.dataset.view = view;
    stage.hidden = view === 'grid';
    buttons.forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.labView === view)),
    );
    if (isCarousel()) {
      stage?.setAttribute('tabindex', '0');
      stage?.setAttribute('role', 'group');
      stage?.setAttribute(
        'aria-label',
        'Rueda de proyectos. Usa las flechas arriba y abajo para cambiar de proyecto.',
      );
    } else {
      stage?.removeAttribute('tabindex');
      stage?.removeAttribute('role');
      stage?.removeAttribute('aria-label');
    }
    if (carouselTransition) {
      root.classList.add('is-transitioning');
      gsap.to(shape, {
        progress: view === 'wheel' ? 1 : 0,
        duration: 0.65,
        ease: 'power2.inOut',
        onUpdate: renderWheel,
        onComplete: () => root.classList.remove('is-transitioning'),
      });
      renderWheel();
      return;
    }
    if (isCarousel()) {
      shape.progress = view === 'wheel' ? 1 : 0;
      drawWheel(false);
    } else gsap.set(items, { clearProps: 'transform,opacity,zIndex' });
    root.classList.remove('is-transitioning');
  }

  buttons.forEach((button) => {
    button.addEventListener(
      'click',
      () => {
        const requested = button.dataset.labView;
        if (requested === 'wheel' || requested === 'list' || requested === 'grid') {
          if (requested !== view) setView(requested);
        }
      },
      { signal },
    );
  });
  stage.addEventListener(
    'pointerdown',
    (event) => {
      if (
        !isCarousel() ||
        !event.isPrimary ||
        event.button !== 0 ||
        (event.target instanceof Element && event.target.closest('button,input,select,textarea'))
      )
        return;
      pointerStart = event.clientY;
      pointerId = event.pointerId;
      pointerMoved = false;
      pointerSamples = [{ y: event.clientY, time: performance.now() }];
      clearTimeout(wheelSettle);
      if (
        event.pointerType === 'touch' &&
        !(
          event.target instanceof Element &&
          event.target.closest('a, button, input, select, textarea')
        )
      ) {
        event.preventDefault();
      }
      if (event.pointerType === 'mouse' && event.target === stage) {
        stage.focus({ preventScroll: true });
      }
      const interruptedEntrance = entranceActive;
      gsap.killTweensOf(wheel);
      if (interruptedEntrance) {
        wheel.position = targetPosition;
        renderWheel();
      }
      dragOrigin = wheel.position;
      targetPosition = wheel.position;
    },
    { signal },
  );
  stage.addEventListener(
    'pointermove',
    (event) => {
      if (pointerStart === null || event.pointerId !== pointerId) return;
      const delta = event.clientY - pointerStart;
      if (Math.abs(delta) > 8) {
        if (!stage.hasPointerCapture(event.pointerId)) stage.setPointerCapture(event.pointerId);
        pointerMoved = true;
        stage.classList.add('is-dragging');
        const now = performance.now();
        pointerSamples.push({ y: event.clientY, time: now });
        pointerSamples = pointerSamples.filter((sample) => now - sample.time <= 120);
        wheel.position = dragOrigin - delta / 80;
        renderWheel();
      }
    },
    { signal },
  );
  function endPointer(event: PointerEvent, cancelled: boolean) {
    if (pointerStart === null || event.pointerId !== pointerId) return;
    const now = performance.now();
    const first = pointerSamples.find((sample) => now - sample.time <= 120);
    const last = pointerSamples[pointerSamples.length - 1];
    const elapsed = first && last ? last.time - first.time : 0;
    const velocity =
      first && last && elapsed >= 16 && now - last.time < 80 ? (last.y - first.y) / elapsed : 0;
    pointerStart = null;
    pointerId = null;
    stage?.classList.remove('is-dragging');
    pointerSamples = [];
    const momentum =
      !cancelled && pointerMoved && !reducedMotion.matches
        ? Math.max(-1.25, Math.min(1.25, (-velocity * 180) / 80))
        : 0;
    targetPosition = Math.round(wheel.position + momentum);
    if (pointerMoved && !cancelled) {
      current = mod(targetPosition);
      updateSelected(true);
    }
    drawWheel(true);
    if (cancelled) pointerMoved = false;
    else if (pointerMoved)
      clickReset = setTimeout(() => {
        pointerMoved = false;
      }, 0);
  }
  stage.addEventListener('pointerup', (event) => endPointer(event, false), { signal });
  stage.addEventListener('pointercancel', (event) => endPointer(event, true), { signal });
  stage.addEventListener(
    'lostpointercapture',
    (event) => {
      // Touch capture starts on the touched child and transfers to the stage during a drag.
      if (event.target === stage) endPointer(event, true);
    },
    { signal },
  );
  stage.addEventListener(
    'click',
    (event) => {
      if (pointerMoved && event.detail !== 0) {
        event.preventDefault();
        event.stopPropagation();
        pointerMoved = false;
      }
    },
    { capture: true, signal },
  );
  stage.addEventListener(
    'wheel',
    (event) => {
      if (!isCarousel() || event.ctrlKey || event.metaKey) return;
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      event.preventDefault();
      const delta = horizontal ? event.deltaX : event.deltaY;
      const pixels =
        delta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1);
      if (!pixels || items.length < 2) return;
      targetPosition += Math.max(-3, Math.min(3, pixels / 120));
      drawWheel(true);
      clearTimeout(wheelSettle);
      wheelSettle = setTimeout(() => {
        targetPosition = Math.round(targetPosition);
        current = mod(targetPosition);
        updateSelected(true);
        drawWheel(true);
      }, 180);
    },
    { passive: false, signal },
  );

  stage.addEventListener(
    'keydown',
    (event) => {
      if (event.target !== stage || !isCarousel()) return;
      if (['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(event.key)) {
        event.preventDefault();
        move(event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1);
      }
    },
    { signal },
  );
  stage.addEventListener(
    'focusin',
    (event) => {
      if (!isCarousel() || !(event.target instanceof Element)) return;
      const item = event.target.closest<HTMLElement>('[data-lab-item]');
      const index = item ? items.indexOf(item) : -1;
      if (index >= 0 && index !== current) {
        let delta = index - current;
        if (delta > items.length / 2) delta -= items.length;
        if (delta < -items.length / 2) delta += items.length;
        targetPosition += delta;
        current = index;
        updateSelected();
        drawWheel(false);
      }
    },
    { signal },
  );

  const resize = new ResizeObserver(() => {
    renderWheel();
  });
  resize.observe(stage);
  reducedMotion.addEventListener(
    'change',
    () => {
      setView(view, false);
    },
    { signal },
  );

  updateSelected();
  entranceActive = !reducedMotion.matches && items.length > 1;
  targetPosition = entranceActive ? LAB_ENTRANCE_POSITION : 0;
  setView(view, false);
  targetPosition = 0;
  if (entranceActive) {
    drawWheel(true);
  }
  buttons.forEach((button) => (button.disabled = false));

  dispose = () => {
    controller.abort();
    clearTimeout(clickReset);
    clearTimeout(wheelSettle);
    resize.disconnect();
    gsap.killTweensOf(wheel);
    gsap.killTweensOf(shape);
    gsap.killTweensOf([...items, ...cards]);
    gsap.set([...items, ...cards], { clearProps: 'all' });
    copies.flat().forEach(({ element }) => element.remove());
    preview.remove();
  };
}

// Astro client navigation reuses the document; release the outgoing instance before the swap.
// https://docs.astro.build/en/guides/view-transitions/
document.addEventListener('astro:before-swap', () => {
  dispose?.();
  dispose = undefined;
});
document.addEventListener('astro:page-load', mountLab);
