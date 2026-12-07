import { useEffect, useRef, useState } from 'react';

// Extra left/top applied on top of a window's normal position.
// A document-level listener asks a window to slide — back on screen, or
// into a tidied desktop layout — by dispatching "window-nudge".
const useWindowNudge = (active = true) => {
  const ref = useRef(null);
  const [nudge, setNudge] = useState({ x: 0, y: 0 });
  const [frame, setFrame] = useState(null);

  useEffect(() => {
    if (!active) {
      setNudge((prev) => (prev.x === 0 && prev.y === 0 ? prev : { x: 0, y: 0 }));
      setFrame((prev) => (prev ? null : prev));
      return undefined;
    }

    const el = ref.current;
    if (!el) return undefined;

    const rememberNatural = () => {
      if (el.dataset.arranged === '1' || el.dataset.rescuing === '1') return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) return;
      el.dataset.naturalWidth = String(Math.round(rect.width));
      el.dataset.naturalHeight = String(Math.round(rect.height));
    };

    rememberNatural();
    const observer = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(rememberNatural);
    observer?.observe(el);

    const onNudge = (event) => {
      const detail = event.detail || {};
      const dx = detail.dx || 0;
      const dy = detail.dy || 0;
      if (dx || dy) {
        setNudge((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
      }
      if (detail.userSized && detail.width && detail.height) {
        el.dataset.userSized = '1';
        el.dataset.arranged = '';
        setFrame({
          width: Math.round(detail.width),
          height: Math.round(detail.height),
        });
      } else if (detail.arranged === true) {
        el.dataset.arranged = '1';
        setFrame({
          width: Math.round(detail.width),
          height: Math.round(detail.height),
        });
      } else if (detail.arranged === false) {
        el.dataset.arranged = '';
        el.dataset.userSized = '';
        setFrame(null);
      }
    };

    el.addEventListener('window-nudge', onNudge);
    return () => {
      observer?.disconnect();
      el.removeEventListener('window-nudge', onNudge);
    };
  }, [active]);

  return [ref, nudge, frame];
};

// Pixel size applied on top of a window's normal width and height.
export const arrangedBox = (frame) => (
  frame
    ? {
      width: `${frame.width}px`,
      height: `${frame.height}px`,
      maxWidth: `${frame.width}px`,
      maxHeight: `${frame.height}px`,
      minWidth: 0,
      minHeight: 0,
    }
    : null
);

export default useWindowNudge;
