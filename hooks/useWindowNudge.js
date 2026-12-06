import { useEffect, useRef, useState } from 'react';

// Extra left/top applied on top of a window's normal position.
// A document-level listener asks an off-screen window to slide back
// by dispatching "window-nudge" on its root element.
const useWindowNudge = (active = true) => {
  const ref = useRef(null);
  const [nudge, setNudge] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!active) {
      setNudge((prev) => (prev.x === 0 && prev.y === 0 ? prev : { x: 0, y: 0 }));
      return undefined;
    }

    const el = ref.current;
    if (!el) return undefined;

    const onNudge = (event) => {
      const dx = event.detail?.dx || 0;
      const dy = event.detail?.dy || 0;
      if (!dx && !dy) return;
      setNudge((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
    };

    el.addEventListener('window-nudge', onNudge);
    return () => el.removeEventListener('window-nudge', onNudge);
  }, [active]);

  return [ref, nudge];
};

export default useWindowNudge;
