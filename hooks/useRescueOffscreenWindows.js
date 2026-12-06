import { useEffect } from 'react';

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

const rescue = (modal) => {
  if (!modal || modal.dataset.rescuing === '1') return;
  const titleBar = titleBarOf(modal);
  if (!titleBar) return;

  const bounds = safeBounds();
  if (!titleBarIsHidden(titleBar.getBoundingClientRect(), bounds)) return;

  const { dx, dy } = shiftIntoView(modal.getBoundingClientRect(), bounds);
  if (!dx && !dy) return;

  modal.dataset.rescuing = '1';
  const clear = () => {
    modal.dataset.rescuing = '';
    modal.removeEventListener('transitionend', clear);
  };
  modal.addEventListener('transitionend', clear);
  window.setTimeout(clear, 600);
  modal.dispatchEvent(new CustomEvent('window-nudge', { detail: { dx, dy } }));
};

const modalsByTitle = (title) => (
  [...document.querySelectorAll('[data-app]')].filter(
    (modal) => modal.getAttribute('data-window-title') === title
  )
);

const insideBottomBar = (target) => {
  let el = target;
  while (el && el !== document.body) {
    const style = getComputedStyle(el);
    if (style.position === 'fixed' && style.bottom === '0px') return true;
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

  return { kind: 'none' };
};

const useRescueOffscreenWindows = () => {
  useEffect(() => {
    const onPointerDown = (event) => {
      const action = resolveAction(event.target);
      if (action.kind === 'none') return;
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
