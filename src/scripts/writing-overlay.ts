import { navigate } from 'astro:transitions/client';

const mounted = new WeakSet<Element>();
let writingScroll: number | undefined;
let originArticle: string | undefined;
let closePending = false;
let restoreWriting = false;
let opener: HTMLElement | null = null;
const isIndex = (path: string) => path.replace(/\/$/, '') === '/writing';
const isArticle = (path: string) => /^\/writing\/.+/.test(path.replace(/\/$/, ''));
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function smoothArticleWheel(dialog: HTMLDialogElement) {
  const article = dialog.querySelector<HTMLElement>('.reading__article');
  if (!article) return;

  const controller = new AbortController();
  let frame = 0;
  let target = 0;
  let previousTime = 0;
  let direction = 0;

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    previousTime = 0;
  };

  const animate = (time: number) => {
    if (!dialog.isConnected || reducedMotion()) {
      stop();
      return;
    }
    const elapsed = previousTime ? Math.min(time - previousTime, 64) : 16;
    previousTime = time;
    const remaining = target - dialog.scrollTop;
    if (Math.abs(remaining) < 2) {
      dialog.scrollTo({ top: target, behavior: 'instant' });
      stop();
      return;
    }
    dialog.scrollTo({
      top: dialog.scrollTop + remaining * (1 - Math.exp(-elapsed / 100)),
      behavior: 'instant',
    });
    frame = requestAnimationFrame(animate);
  };

  article.addEventListener(
    'wheel',
    (event) => {
      // Small pixel deltas usually come from a trackpad; retain its native momentum.
      if (
        reducedMotion() ||
        !event.cancelable ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        event.deltaX !== 0 ||
        !event.deltaY ||
        (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL && Math.abs(event.deltaY) < 40)
      ) {
        stop();
        return;
      }
      for (
        let element = event.target instanceof Element ? event.target : null;
        element && element !== article;
        element = element.parentElement
      ) {
        if (
          element instanceof HTMLElement &&
          element.scrollHeight > element.clientHeight &&
          /(auto|scroll)/.test(getComputedStyle(element).overflowY)
        ) {
          stop();
          return;
        }
      }
      const delta =
        event.deltaY *
        (event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? 16
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? dialog.clientHeight
            : 1);
      const nextDirection = Math.sign(delta);
      if (!frame || direction !== nextDirection) target = dialog.scrollTop;
      direction = nextDirection;
      target = Math.max(0, Math.min(dialog.scrollHeight - dialog.clientHeight, target + delta));
      event.preventDefault();
      if (!frame) frame = requestAnimationFrame(animate);
    },
    { passive: false, signal: controller.signal },
  );

  dialog.addEventListener('keydown', stop, { signal: controller.signal });
  dialog.addEventListener('pointerdown', stop, { signal: controller.signal });
  dialog.addEventListener('touchstart', stop, { passive: true, signal: controller.signal });
  document.addEventListener(
    'astro:before-swap',
    () => {
      stop();
      controller.abort();
    },
    { once: true, signal: controller.signal },
  );
}

function mountWriting() {
  const toggle = document.querySelector<HTMLInputElement>('.writing__toggle');
  const link = document.querySelector<HTMLAnchorElement>('.writing__link');
  const stack = document.querySelector<HTMLElement>('.writing__stack');
  if (!toggle || !link || !stack) return;
  stack.classList.add('writing__stack--enhanced');
  if (isIndex(location.pathname)) toggle.checked = false;
  if (mounted.has(toggle)) return;
  mounted.add(toggle);
  let pending = false;
  toggle.addEventListener('change', async () => {
    if (!toggle.checked || pending || !isIndex(location.pathname)) return;
    const folderId = stack.dataset.folderId;
    const href = link.href;
    if (
      !folderId ||
      !stack.dispatchEvent(
        new CustomEvent('writing:select', {
          cancelable: true,
          detail: { folderId, href },
        }),
      )
    ) {
      toggle.checked = false;
      toggle.dispatchEvent(new Event('change'));
      return;
    }
    pending = true;
    opener = toggle;
    if (!reducedMotion()) {
      if (stack.classList.contains('writing__stack--model-ready')) {
        await new Promise<void>((resolve) => {
          const finish = () => {
            window.clearTimeout(timeout);
            stack.removeEventListener('writing:exit-complete', finish);
            resolve();
          };
          const timeout = window.setTimeout(finish, 1500);
          stack.addEventListener('writing:exit-complete', finish, { once: true });
        });
      }
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      const animations = stack.getAnimations({ subtree: true });
      await Promise.race([
        Promise.allSettled(animations.map((animation) => animation.finished)),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
      ]);
    }
    pending = false;
    if (
      toggle.isConnected &&
      toggle.checked &&
      isIndex(location.pathname) &&
      stack.dataset.folderId === folderId &&
      link.href === href
    ) {
      link.click();
    } else if (toggle.isConnected && toggle.checked && isIndex(location.pathname)) {
      resetWritingFolder(true);
    }
  });
}

function resetWritingFolder(animate = false) {
  const stack = document.querySelector<HTMLElement>('.writing__stack');
  const toggle = stack?.querySelector<HTMLInputElement>('.writing__toggle');
  if (toggle) toggle.checked = false;
  stack?.dispatchEvent(new Event(animate ? 'writing:return' : 'writing:restore'));
}

function returnReadingToTop(dialog: HTMLDialogElement): Promise<boolean> {
  if (reducedMotion() || dialog.scrollTop <= 1 || document.hidden) return Promise.resolve(true);

  return new Promise((resolve) => {
    const start = dialog.scrollTop;
    let startedAt: number | undefined;
    let frame = 0;
    const finish = (completed: boolean) => {
      cancelAnimationFrame(frame);
      document.removeEventListener('astro:before-preparation', cancel);
      resolve(completed);
    };
    const cancel = () => finish(false);
    const step = (time: number) => {
      if (!dialog.isConnected) return finish(false);
      if (reducedMotion() || document.hidden) {
        dialog.scrollTo({ top: 0, behavior: 'instant' });
        return finish(true);
      }
      startedAt ??= time;
      const progress = Math.min((time - startedAt) / 300, 1);
      dialog.scrollTo({ top: start * (1 - progress) ** 3, behavior: 'instant' });
      if (progress < 1) frame = requestAnimationFrame(step);
      else finish(true);
    };
    document.addEventListener('astro:before-preparation', cancel, { once: true });
    frame = requestAnimationFrame(step);
  });
}

function mountContents(dialog: HTMLDialogElement, details: HTMLDetailsElement) {
  const label = details?.querySelector<HTMLElement>('.reading__current-section');
  const labelText = label?.querySelector<HTMLElement>('.reading__section-text');
  const labelCopy = label?.querySelector<HTMLElement>('.reading__section-copy');
  const summary = details?.querySelector<HTMLElement>('summary');
  const panel = details?.querySelector<HTMLElement>('nav');
  if (!details || !label || !labelText || !labelCopy || !summary || !panel) return;
  const links = [...details.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')];
  const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
  const controller = new AbortController();
  let frame = 0;
  let panelAnimation: Animation | undefined;
  const offset = details.classList.contains('reading__desktop-toc') ? '-0.375rem' : '0.375rem';
  const closePanel = (animate: boolean) => {
    panelAnimation?.cancel();
    delete details.dataset.closing;
    panel.inert = false;
    if (!details.open) return;
    if (!animate || reducedMotion()) {
      details.open = false;
      return;
    }
    details.dataset.closing = '';
    panel.inert = true;
    const closing = panel.animate(
      [
        { opacity: 1, transform: 'translateY(0) scaleY(1)' },
        { opacity: 0, transform: `translateY(${offset}) scaleY(0.96)` },
      ],
      { duration: 180, easing: 'ease-in' },
    );
    panelAnimation = closing;
    void closing.finished.then(
      () => {
        if (panelAnimation !== closing) return;
        details.open = false;
        delete details.dataset.closing;
        panel.inert = false;
        panelAnimation = undefined;
      },
      () => {},
    );
  };

  summary.addEventListener(
    'click',
    (event) => {
      if (reducedMotion()) return;
      event.preventDefault();
      if (details.open && !details.hasAttribute('data-closing')) {
        closePanel(true);
        return;
      }
      panelAnimation?.cancel();
      delete details.dataset.closing;
      panel.inert = false;
      details.open = true;
      panelAnimation = panel.animate(
        [
          { opacity: 0, transform: `translateY(${offset}) scaleY(0.96)` },
          { opacity: 1, transform: 'translateY(0) scaleY(1)' },
        ],
        { duration: 200, easing: 'ease-out' },
      );
    },
    { signal: controller.signal },
  );
  const measureLabel = () => {
    const overflow = Math.max(0, labelText.offsetWidth - label.clientWidth);
    label.classList.toggle('is-overflowing', overflow > 1);
    label.style.setProperty('--reading-loop-distance', `calc(${labelText.offsetWidth}px + 2rem)`);
  };
  const labelObserver = new ResizeObserver(measureLabel);
  labelObserver.observe(label);
  labelObserver.observe(labelText);

  const update = () => {
    frame = 0;
    const threshold = dialog.getBoundingClientRect().top + Math.min(dialog.clientHeight * 0.5, 300);
    let active = 0;
    sections.forEach((section, index) => {
      if (section && section.getBoundingClientRect().top <= threshold) active = index;
    });
    const text = links[active]?.textContent?.trim() ?? '';
    if (labelText.textContent !== text) {
      labelText.textContent = text;
      labelCopy.textContent = text;
      measureLabel();
    }
    links.forEach((link, index) => {
      if (index === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };

  dialog.addEventListener(
    'scroll',
    () => {
      if (!frame) frame = requestAnimationFrame(update);
    },
    { passive: true, signal: controller.signal },
  );
  details.addEventListener(
    'click',
    (event) => {
      if (event.target instanceof Element && event.target.closest('a')) closePanel(false);
    },
    { signal: controller.signal },
  );
  details.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && details.open) {
        event.preventDefault();
        event.stopPropagation();
        closePanel(true);
        summary.focus();
      }
    },
    { signal: controller.signal },
  );
  document.addEventListener(
    'astro:before-swap',
    () => {
      cancelAnimationFrame(frame);
      panelAnimation?.cancel();
      labelObserver.disconnect();
      controller.abort();
    },
    { once: true, signal: controller.signal },
  );
  update();
  measureLabel();
}

async function closeArticle() {
  if (closePending) return;
  closePending = true;
  const dialog = document.querySelector<HTMLDialogElement>('.reading-overlay--enhanced');
  dialog?.classList.add('reading-overlay--controls-closing');
  if (dialog && !(await returnReadingToTop(dialog))) {
    dialog.classList.remove('reading-overlay--controls-closing');
    closePending = false;
    return;
  }
  // Only traverse when the article is known to be the entry immediately after Writing.
  // Fragment or article-to-article entries may sit between them; replace in that case.
  if (originArticle === location.pathname && !location.hash) {
    history.back();
  } else {
    void navigate('/writing/', { history: 'replace' }).finally(() => {
      closePending = false;
    });
  }
}

function mountArticle() {
  const dialog = document.querySelector<HTMLDialogElement>('.reading-overlay');
  if (!dialog || mounted.has(dialog)) return;
  const background = document.querySelector<HTMLElement>('.reading-background');
  if (typeof dialog.showModal !== 'function') {
    if (background) background.hidden = true;
    return;
  }
  mounted.add(dialog);
  const header = document.querySelector<HTMLElement>('.site-header');
  if (header) dialog.prepend(header);
  dialog.removeAttribute('open');
  try {
    dialog.showModal();
  } catch {
    dialog.setAttribute('open', '');
    if (header) document.body.prepend(header);
    if (background) background.hidden = true;
    return;
  }
  dialog.classList.add('reading-overlay--enhanced');
  dialog
    .querySelectorAll<HTMLDetailsElement>('.reading__mobile-toc, .reading__desktop-toc')
    .forEach((details) => mountContents(dialog, details));
  if (header) {
    const controller = new AbortController();
    let previousScroll = dialog.scrollTop;
    let directionStart = previousScroll;
    let direction = 0;
    dialog.addEventListener(
      'scroll',
      () => {
        const current = Math.max(0, dialog.scrollTop);
        const nextDirection = Math.sign(current - previousScroll);
        if (nextDirection && nextDirection !== direction) {
          direction = nextDirection;
          directionStart = previousScroll;
        }
        if (current <= 20) header.classList.remove('reading-header--hidden');
        else if (Math.abs(current - directionStart) >= 12) {
          header.classList.toggle('reading-header--hidden', direction > 0);
          directionStart = current;
        }
        previousScroll = current;
      },
      { passive: true, signal: controller.signal },
    );
    header.addEventListener('focusin', () => header.classList.remove('reading-header--hidden'), {
      signal: controller.signal,
    });
    document.addEventListener('astro:before-swap', () => controller.abort(), {
      once: true,
      signal: controller.signal,
    });
  }
  smoothArticleWheel(dialog);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    void closeArticle();
  });
  dialog.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest<HTMLAnchorElement>('.reading__back, .reading__mobile-back');
    if (
      !link ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    void closeArticle();
  });
  if (!location.hash)
    dialog.querySelector<HTMLElement>('#reading-title')?.focus({ preventScroll: true });
  else
    requestAnimationFrame(() =>
      document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView(),
    );
}

// Astro documents loader wrapping for asynchronous preparation and after-swap for scroll restoration.
// https://docs.astro.build/en/guides/view-transitions/#astrobefore-preparation
// https://docs.astro.build/en/guides/view-transitions/#astroafter-swap
document.addEventListener('astro:before-preparation', (event) => {
  const from = event.from.pathname;
  const to = event.to.pathname;
  if (isIndex(from) && isArticle(to)) {
    writingScroll = window.scrollY;
    originArticle = to;
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : opener;
    event.signal.addEventListener(
      'abort',
      () => {
        if (isIndex(location.pathname)) resetWritingFolder(true);
      },
      { once: true },
    );
  }
  if (isArticle(from) && isArticle(to) && from !== to) originArticle = undefined;
  if (isArticle(from) && isIndex(to)) {
    restoreWriting = true;
    const dialog = document.querySelector<HTMLDialogElement>('.reading-overlay--enhanced');
    if (dialog && !reducedMotion()) {
      const originalLoader = event.loader;
      event.loader = async () => {
        dialog.classList.add('reading-overlay--closing');
        const reset = () => {
          dialog.classList.remove('reading-overlay--closing');
          dialog.classList.remove('reading-overlay--controls-closing');
          closePending = false;
          restoreWriting = false;
        };
        event.signal.addEventListener('abort', reset, { once: true });
        try {
          const animations = dialog
            .querySelector<HTMLElement>('.reading')
            ?.getAnimations()
            .map((animation) => animation.finished);
          await Promise.all([originalLoader(), Promise.allSettled(animations ?? [])]);
        } catch (error) {
          reset();
          throw error;
        }
      };
    }
  } else if (!isArticle(to) && !isIndex(to)) {
    originArticle = undefined;
    writingScroll = undefined;
    opener = null;
  }
});

document.addEventListener('astro:before-swap', () => {
  document.querySelector('.site-header')?.classList.remove('reading-header--hidden');
});

document.addEventListener('astro:after-swap', () => {
  mountArticle();
  if (restoreWriting && isIndex(location.pathname)) {
    // Return the persisted model from its current pose as the article closes.
    resetWritingFolder(true);
  }
  if ((isIndex(location.pathname) || isArticle(location.pathname)) && writingScroll !== undefined) {
    window.scrollTo({ top: writingScroll, behavior: 'instant' });
  }
});

window.addEventListener('pageshow', (event) => {
  if (event.persisted && isIndex(location.pathname)) resetWritingFolder();
});

document.addEventListener('astro:page-load', () => {
  closePending = false;
  mountWriting();
  mountArticle();
  if (restoreWriting && isIndex(location.pathname)) {
    restoreWriting = false;
    const target = opener?.isConnected
      ? opener
      : document.querySelector<HTMLElement>('.writing__toggle');
    if (target) {
      // Restoring keyboard focus should not replay the folder's focus preview.
      target.setAttribute('data-restoring-focus', '');
      target.focus({ preventScroll: true });
      target.removeAttribute('data-restoring-focus');
    }
  }
});
