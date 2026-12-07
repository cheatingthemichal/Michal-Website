import { useEffect } from 'react';
import { planWindowLayout } from '../utils/arrangeDesktop';

const MARGIN = 8;

const taskbarTop = () => {
  const button = document.querySelector('[class*="WindowButton__Button"]');
  let el = button;
  while (el && el !== document.body) {
    if (getComputedStyle(el).position === 'fixed') {
      return el.getBoundingClientRect().top;
    }
    el = el.parentElement;
  }
  return window.innerHeight - 36;
};

const safeBounds = () => {
  const bottom = taskbarTop() - MARGIN;
  return {
    left: MARGIN,
    top: MARGIN,
    right: window.innerWidth - MARGIN,
    bottom: Math.max(bottom, MARGIN + 40),
  };
};

const titleBarOf = (modal) => {
  const handle = modal.querySelector('.draggable');
  return handle ? handle.parentElement : null;
};

const titleBarIsHidden = (titleRect, bounds) => (
  titleRect.top < bounds.top
  || titleRect.left < bounds.left
  || titleRect.right > bounds.right
  || titleRect.bottom > bounds.bottom
);

// Move the whole window inside the page. A window taller or wider than
// the page keeps its title bar, and the close button, on screen.
const shiftIntoView = (rect, bounds) => {
  const availableWidth = bounds.right - bounds.left;
  const availableHeight = bounds.bottom - bounds.top;
  let dx = 0;
  let dy = 0;

  if (rect.width <= availableWidth) {
    if (rect.left < bounds.left) dx = bounds.left - rect.left;
    else if (rect.right > bounds.right) dx = bounds.right - rect.right;
  } else {
    dx = bounds.right - rect.right;
  }

  if (rect.height <= availableHeight) {
    if (rect.top < bounds.top) dy = bounds.top - rect.top;
    else if (rect.bottom > bounds.bottom) dy = bounds.bottom - rect.bottom;
  } else {
    dy = bounds.top - rect.top;
  }

  return { dx: Math.round(dx), dy: Math.round(dy) };
};

const markMoving = (modal) => {
  modal.dataset.rescuing = '1';
  const clear = () => {
    modal.dataset.rescuing = '';
    modal.removeEventListener('transitionend', clear);
  };
  modal.addEventListener('transitionend', clear);
  window.setTimeout(clear, 600);
};

const rescue = (modal) => {
  if (!modal || modal.dataset.rescuing === '1') return;
  const titleBar = titleBarOf(modal);
  if (!titleBar) return;

  const bounds = safeBounds();
  if (!titleBarIsHidden(titleBar.getBoundingClientRect(), bounds)) return;

  const { dx, dy } = shiftIntoView(modal.getBoundingClientRect(), bounds);
  if (!dx && !dy) return;

  markMoving(modal);
  modal.dispatchEvent(new CustomEvent('window-nudge', { detail: { dx, dy } }));
};

const modalsByTitle = (title) => (
  [...document.querySelectorAll('[data-app]')].filter(
    (modal) => modal.getAttribute('data-window-title') === title
  )
);

const visibleWindows = () => (
  [...document.querySelectorAll('[data-app]')].filter((modal) => {
    const style = getComputedStyle(modal);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = modal.getBoundingClientRect();
    return rect.width > 8 && rect.height > 8;
  })
);

const iconObstacle = (bounds) => {
  const icons = [...document.querySelectorAll('[data-desktop-icon]')];
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;

  icons.forEach((icon) => {
    const rect = icon.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    left = Math.min(left, rect.left);
    top = Math.min(top, rect.top);
    right = Math.max(right, rect.right);
    bottom = Math.max(bottom, rect.bottom);
  });

  if (!Number.isFinite(left)) return null;
  return {
    left: Math.max(left, bounds.left),
    top: Math.max(top, bounds.top),
    right: Math.min(right, bounds.right),
    bottom: Math.min(bottom, bounds.bottom),
  };
};

const naturalSize = (modal, rect) => {
  const storedW = Number(modal.dataset.naturalWidth);
  const storedH = Number(modal.dataset.naturalHeight);
  if (modal.dataset.arranged === '1' && storedW > 8 && storedH > 8) {
    return { width: storedW, height: storedH };
  }
  const width = Math.round(rect.width);
  const height = Math.round(rect.height);
  modal.dataset.naturalWidth = String(width);
  modal.dataset.naturalHeight = String(height);
  return { width, height };
};

// Freeze the current pixel size for one frame so height: auto can ease
// into the tidied size. The nudge itself is applied on the next frame,
// which is the same motion as sliding a window back on screen.
const lockCurrentBox = (modal, rect) => {
  modal.style.transition = 'none';
  modal.style.width = `${Math.round(rect.width)}px`;
  modal.style.height = `${Math.round(rect.height)}px`;
  modal.style.maxWidth = 'none';
  modal.style.maxHeight = 'none';
};

const arrangeWindows = () => {
  if (document.querySelector('[data-app][data-rescuing="1"]')) return;

  const bounds = safeBounds();
  const windows = visibleWindows();
  if (!windows.length) return;

  const keepSynthSize = window.innerWidth > 700;
  const measured = windows.map((modal) => {
    const rect = modal.getBoundingClientRect();
    const size = naturalSize(modal, rect);
    return {
      modal,
      rect,
      ...size,
      lockSize: keepSynthSize && modal.getAttribute('data-app') === 'synth',
    };
  });

  const placed = planWindowLayout(
    measured.map(({ width, height, lockSize }) => ({ width, height, lockSize })),
    bounds,
    iconObstacle(bounds),
  );

  const moves = measured.map((item, index) => {
    const target = placed[index];
    const rawDx = Math.round(target.x - item.rect.left);
    const rawDy = Math.round(target.y - item.rect.top);
    const dx = Math.abs(rawDx) < 2 ? 0 : rawDx;
    const dy = Math.abs(rawDy) < 2 ? 0 : rawDy;
    const sizeChanged = Math.abs(target.w - item.rect.width) > 2
      || Math.abs(target.h - item.rect.height) > 2;
    const wasArranged = item.modal.dataset.arranged === '1';
    return {
      ...item, target, dx, dy, sizeChanged, wasArranged,
    };
  }).filter((item) => item.dx || item.dy || item.sizeChanged);

  if (!moves.length) return;

  moves.forEach((item) => {
    markMoving(item.modal);
    if (!item.sizeChanged) return;
    item.modal.dataset.arranged = '1';
    lockCurrentBox(item.modal, item.rect);
  });

  // Paint the current pixel box with the slide transition turned back on.
  // The tidied position and size are applied on the next frame, so width and
  // height ease the same way left and top already do.
  window.getComputedStyle(document.body).width;
  moves.forEach((item) => {
    if (item.sizeChanged) item.modal.style.transition = '';
  });

  window.requestAnimationFrame(() => {
    moves.forEach((item) => {
      const detail = { dx: item.dx, dy: item.dy };
      if (item.sizeChanged || item.wasArranged) {
        detail.width = item.target.w;
        detail.height = item.target.h;
        detail.arranged = true;
      }
      item.modal.dispatchEvent(new CustomEvent('window-nudge', { detail }));
    });
  });
};

const insideBottomBar = (target) => {
  let el = target;
  // Stop before the page itself. On a phone the body is position:fixed and
  // pinned to the bottom, so walking up to it made every tap look like the taskbar.
  while (el && el !== document.body && el !== document.documentElement) {
    const style = getComputedStyle(el);
    if (style.position === 'fixed' && style.bottom === '0px') {
      const height = el.getBoundingClientRect().height;
      if (height > 0 && height < 72) return true;
    }
    el = el.parentElement;
  }
  return false;
};

const resolveAction = (target) => {
  if (!(target instanceof Element)) return { kind: 'none' };

  const direct = target.closest('[data-app]');
  if (direct) return { kind: 'one', el: direct };

  const taskButton = target.closest('[class*="WindowButton__Button"]');
  if (taskButton) {
    const label = taskButton.querySelector('[class*="TaskBar__Truncate"]');
    if (!label) return { kind: 'none' };
    return { kind: 'title', title: label.textContent.trim() };
  }

  if (insideBottomBar(target)) return { kind: 'none' };

  const icon = target.closest('[data-desktop-icon]');
  if (icon) return { kind: 'title', title: icon.getAttribute('data-desktop-icon') };

  if (target.closest('a, input, textarea, select, button')) return { kind: 'none' };

  return { kind: 'desktop' };
};

const useRescueOffscreenWindows = () => {
  useEffect(() => {
    const onPointerDown = (event) => {
      if (event.button !== 0) return;
      const action = resolveAction(event.target);
      if (action.kind === 'none') return;
      if (action.kind === 'desktop') {
        arrangeWindows();
        return;
      }
      if (action.kind === 'one') {
        rescue(action.el);
        return;
      }
      if (action.kind === 'title') {
        modalsByTitle(action.title).forEach(rescue);
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);
};

export default useRescueOffscreenWindows;
