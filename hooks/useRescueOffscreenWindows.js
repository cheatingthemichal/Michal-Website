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

const offscreenAmount = (rect, bounds) => ({
  top: Math.max(0, bounds.top - rect.top),
  left: Math.max(0, bounds.left - rect.left),
  right: Math.max(0, rect.right - bounds.right),
  bottom: Math.max(0, rect.bottom - bounds.bottom),
});

// A sliver past the edge still just slides back. A large hidden part,
// on any side, recenters the window.
const needsRecenter = (rect, bounds) => {
  const hidden = offscreenAmount(rect, bounds);
  const area = rect.width * rect.height;
  if (area <= 0) return false;
  const visibleW = Math.max(0, rect.width - hidden.left - hidden.right);
  const visibleH = Math.max(0, rect.height - hidden.top - hidden.bottom);
  const hiddenRatio = 1 - (visibleW * visibleH) / area;
  const deep = hidden.top > 80 || hidden.left > 80 || hidden.right > 80 || hidden.bottom > 80;
  return deep || hiddenRatio > 0.25;
};

const recenterShift = (rect, bounds) => {
  const availW = bounds.right - bounds.left;
  const availH = bounds.bottom - bounds.top;
  const targetX = bounds.left + (availW - rect.width) / 2;
  const targetY = bounds.top + (availH - rect.height) / 2;
  return {
    dx: Math.round(targetX - rect.left),
    dy: Math.round(targetY - rect.top),
  };
};

const rescue = (modal) => {
  if (!modal || modal.dataset.rescuing === '1') return;
  const titleBar = titleBarOf(modal);
  if (!titleBar) return;

  const bounds = safeBounds();
  const rect = modal.getBoundingClientRect();
  const shift = needsRecenter(rect, bounds)
    ? recenterShift(rect, bounds)
    : titleBarIsHidden(titleBar.getBoundingClientRect(), bounds)
      ? shiftIntoView(rect, bounds)
      : { dx: 0, dy: 0 };
  if (!shift.dx && !shift.dy) return;

  markMoving(modal);
  modal.dispatchEvent(new CustomEvent('window-nudge', { detail: shift }));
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

const raise = (modal) => {
  if (!modal) return;
  const others = [...document.querySelectorAll('[data-app]')]
    .filter((el) => el !== modal);
  others.sort((a, b) => (
    Number(a.style.getPropertyValue('--stack') || 0)
    - Number(b.style.getPropertyValue('--stack') || 0)
  ));
  others.forEach((el, index) => {
    el.dataset.stack = '1';
    el.style.setProperty('--stack', String(index + 1));
  });
  modal.dataset.stack = '1';
  modal.style.setProperty('--stack', String(others.length + 1));
};

// Drop a size forced by an older arrange, without animating, then slide.
const restoreFullSize = (windows) => {
  const shrunk = windows.filter((modal) => (
    modal.dataset.arranged === '1' && modal.dataset.userSized !== '1'
  ));
  if (!shrunk.length) return false;
  shrunk.forEach((modal) => {
    modal.dataset.resizing = '1';
    modal.dataset.arranged = '';
    modal.dispatchEvent(new CustomEvent('window-nudge', { detail: { arranged: false } }));
  });
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      shrunk.forEach((modal) => {
        modal.dataset.resizing = '';
      });
      arrangeWindows();
    });
  });
  return true;
};

const arrangeWindows = () => {
  if (document.querySelector('[data-app][data-resizing="1"]')) return;
  if (document.querySelector('[data-app][data-rescuing="1"]')) return;

  const bounds = safeBounds();
  const windows = visibleWindows();
  if (!windows.length) return;
  if (restoreFullSize(windows)) return;

  const measured = windows.map((modal) => {
    const rect = modal.getBoundingClientRect();
    return {
      modal,
      rect,
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  });

  const placed = planWindowLayout(
    measured.map(({ modal, width, height }) => ({
      width,
      height,
      id: modal.getAttribute('data-app'),
    })),
    bounds,
    iconObstacle(bounds),
    { mobile: window.innerWidth <= 700 },
  );

  // The lowest window is in front, so each title bar above it can be clicked.
  const order = placed
    .map((box, index) => ({ index, y: box.y, x: box.x }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  order.forEach((entry, stack) => {
    const modal = measured[entry.index].modal;
    modal.dataset.stack = '1';
    modal.style.setProperty('--stack', String(stack + 1));
  });

  const moves = measured.map((item, index) => {
    const target = placed[index];
    const rawDx = Math.round(target.x - item.rect.left);
    const rawDy = Math.round(target.y - item.rect.top);
    return {
      modal: item.modal,
      dx: Math.abs(rawDx) < 2 ? 0 : rawDx,
      dy: Math.abs(rawDy) < 2 ? 0 : rawDy,
    };
  }).filter((item) => item.dx || item.dy);

  if (!moves.length) return;

  moves.forEach((item) => markMoving(item.modal));
  window.requestAnimationFrame(() => {
    moves.forEach((item) => {
      item.modal.dispatchEvent(new CustomEvent('window-nudge', {
        detail: { dx: item.dx, dy: item.dy },
      }));
    });
  });
};

const MIN_W = 180;
const MIN_H = 80;
const resizeEnabled = () => window.innerWidth > 700;

const edgeAt = (modal, x, y) => {
  const rect = modal.getBoundingClientRect();
  const fromLeft = x - rect.left;
  const fromRight = rect.right - x;
  const fromTop = y - rect.top;
  const fromBottom = rect.bottom - y;
  if (fromLeft < -1 || fromRight < -1 || fromTop < -1 || fromBottom < -1) return null;
  const left = fromLeft <= 8 || (fromLeft <= 16 && (fromTop <= 16 || fromBottom <= 16));
  const right = fromRight <= 8 || (fromRight <= 16 && (fromTop <= 16 || fromBottom <= 16));
  const top = fromTop <= 5;
  const bottom = fromBottom <= 12 || (fromBottom <= 16 && (fromLeft <= 16 || fromRight <= 16));
  if (!left && !right && !top && !bottom) return null;
  return { left, right, top, bottom };
};

const cursorFor = (edge) => {
  if ((edge.left && edge.top) || (edge.right && edge.bottom)) return 'nwse-resize';
  if ((edge.right && edge.top) || (edge.left && edge.bottom)) return 'nesw-resize';
  if (edge.left || edge.right) return 'ew-resize';
  return 'ns-resize';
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
    if (label) return { kind: 'title', title: label.textContent.trim() };
    // The Start button has no window title. It rearranges, and its own
    // click handler still opens the menu.
    const text = taskButton.textContent.replace(/\s+/g, ' ').trim();
    if (text === 'Start') return { kind: 'desktop' };
    return { kind: 'none' };
  }

  if (insideBottomBar(target)) return { kind: 'none' };

  const icon = target.closest('[data-desktop-icon]');
  if (icon) return { kind: 'title', title: icon.getAttribute('data-desktop-icon') };

  if (target.closest('a, input, textarea, select, button')) return { kind: 'none' };

  return { kind: 'desktop' };
};

const useRescueOffscreenWindows = () => {
  useEffect(() => {
    let drag = null;

    const stopDragMouse = (event) => {
      event.stopPropagation();
      event.preventDefault();
    };

    const endDrag = () => {
      if (!drag) return;
      drag.modal.dataset.resizing = '';
      document.body.removeAttribute('data-window-resize');
      document.removeEventListener('mousedown', stopDragMouse, true);
      drag = null;
    };

    const onPointerMove = (event) => {
      if (!drag) {
        if (!resizeEnabled()) {
          if (document.body.dataset.windowResize) {
            document.body.removeAttribute('data-window-resize');
          }
          return;
        }
        const modal = event.target instanceof Element
          ? event.target.closest('[data-app]')
          : null;
        if (!modal || event.target.closest('button, a, input, textarea, select')) {
          if (document.body.dataset.windowResize) {
            document.body.removeAttribute('data-window-resize');
          }
          return;
        }
        const edge = edgeAt(modal, event.clientX, event.clientY);
        if (edge) {
          document.body.dataset.windowResize = '1';
          document.body.style.setProperty('--window-resize', cursorFor(edge));
        } else if (document.body.dataset.windowResize) {
          document.body.removeAttribute('data-window-resize');
        }
        return;
      }

      const { edge, startX, startY, origW, origH, sentDx, sentDy } = drag;
      let dx = 0;
      let dy = 0;
      let width = origW;
      let height = origH;
      if (edge.right) width = origW + (event.clientX - startX);
      if (edge.bottom) height = origH + (event.clientY - startY);
      if (edge.left) {
        dx = event.clientX - startX;
        width = origW - dx;
      }
      if (edge.top) {
        dy = event.clientY - startY;
        height = origH - dy;
      }
      if (width < MIN_W) {
        if (edge.left) dx -= MIN_W - width;
        width = MIN_W;
      }
      if (height < MIN_H) {
        if (edge.top) dy -= MIN_H - height;
        height = MIN_H;
      }
      width = Math.round(width);
      height = Math.round(height);
      dx = Math.round(dx);
      dy = Math.round(dy);
      drag.modal.dispatchEvent(new CustomEvent('window-nudge', {
        detail: {
          dx: dx - sentDx,
          dy: dy - sentDy,
          width,
          height,
          userSized: true,
        },
      }));
      drag.sentDx = dx;
      drag.sentDy = dy;
    };

    const onPointerUp = () => endDrag();

    const onPointerDown = (event) => {
      if (event.button !== 0) return;
      const modal = event.target instanceof Element
        ? event.target.closest('[data-app]')
        : null;
      const onControl = event.target instanceof Element
        && event.target.closest('button, a, input, textarea, select');
      if (modal && !onControl && resizeEnabled()) {
        const edge = edgeAt(modal, event.clientX, event.clientY);
        if (edge) {
          event.preventDefault();
          event.stopPropagation();
          const rect = modal.getBoundingClientRect();
          modal.dataset.resizing = '1';
          document.body.dataset.windowResize = '1';
          document.body.style.setProperty('--window-resize', cursorFor(edge));
          document.addEventListener('mousedown', stopDragMouse, true);
          raise(modal);
          drag = {
            modal,
            edge,
            startX: event.clientX,
            startY: event.clientY,
            origW: Math.round(rect.width),
            origH: Math.round(rect.height),
            sentDx: 0,
            sentDy: 0,
          };
          return;
        }
      }

      const action = resolveAction(event.target);
      if (action.kind === 'none') return;
      if (action.kind === 'desktop') {
        arrangeWindows();
        return;
      }
      if (action.kind === 'one') {
        raise(action.el);
        rescue(action.el);
        return;
      }
      if (action.kind === 'title') {
        modalsByTitle(action.title).forEach((item) => {
          raise(item);
          rescue(item);
        });
      }
    };

    const onClick = (event) => {
      const action = resolveAction(event.target);
      if (action.kind !== 'title') return;
      window.requestAnimationFrame(() => {
        modalsByTitle(action.title).forEach(raise);
      });
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', onPointerUp);
    document.addEventListener('click', onClick);
    return () => {
      endDrag();
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointercancel', onPointerUp);
      document.removeEventListener('click', onClick);
    };
  }, []);
};

export default useRescueOffscreenWindows;
