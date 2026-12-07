// components/VirtualKeyboard.js
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  VirtualKeyboardContainer,
  OctaveContainer,
  ScrollHintRow,
  ScrollHintButton,
  ScrollHint,
} from '../styles';
import WhiteKeys from './WhiteKeys';
import BlackKeys from './BlackKeys';

const VirtualKeyboard = ({
  keys,
  handleVirtualKeyDown,
  handleVirtualKeyUp,
  activeOscillators,
  isTwoRows,
}) => {
  const firstOctave = keys.filter((key) => key.note.endsWith('4'));
  const secondOctave = keys.filter(
    (key) => key.note.endsWith('5') || key.note === 'C6'
  );

  const isPointerDownRef = useRef(false);
  const activeKeysRef = useRef(new Set());
  const keyboardRef = useRef(null);
  const scrollDragRef = useRef(null);
  const [canScroll, setCanScroll] = useState(false);

  useEffect(() => {
    const el = keyboardRef.current;
    if (!el) return undefined;

    const check = () => {
      setCanScroll(el.scrollWidth > el.clientWidth + 8);
    };

    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    window.addEventListener('resize', check);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', check);
    };
  }, [isTwoRows, keys]);

  const scrollKeys = useCallback((direction) => {
    const el = keyboardRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction * Math.max(el.clientWidth * 0.72, 90),
      behavior: 'smooth',
    });
  }, []);

  const handleHintPointerDown = (event) => {
    const el = keyboardRef.current;
    if (!el) return;
    scrollDragRef.current = {
      x: event.clientX,
      scroll: el.scrollLeft,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleHintPointerMove = (event) => {
    const drag = scrollDragRef.current;
    const el = keyboardRef.current;
    if (!drag || !el) return;
    el.scrollLeft = drag.scroll - (event.clientX - drag.x);
  };

  const handleHintPointerUp = (event) => {
    scrollDragRef.current = null;
    if (event?.currentTarget?.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  useEffect(() => {
    const handleGlobalPointerUp = () => {
      if (!isPointerDownRef.current) return;
      isPointerDownRef.current = false;

      activeKeysRef.current.forEach((note) => {
        handleVirtualKeyUp({ note });
      });

      activeKeysRef.current = new Set();
    };

    window.addEventListener('pointerup', handleGlobalPointerUp);
    window.addEventListener('pointercancel', handleGlobalPointerUp);

    return () => {
      window.removeEventListener('pointerup', handleGlobalPointerUp);
      window.removeEventListener('pointercancel', handleGlobalPointerUp);
    };
  }, [handleVirtualKeyUp]);

  const handlePointerDown = useCallback(
    (key) => {
      handleVirtualKeyDown(key);
      isPointerDownRef.current = true;
      activeKeysRef.current.add(key.note);
    },
    [handleVirtualKeyDown]
  );

  const handlePointerUp = useCallback(
    (key) => {
      handleVirtualKeyUp(key);
      activeKeysRef.current.delete(key.note);
    },
    [handleVirtualKeyUp]
  );

  const handlePointerEnter = useCallback(
    (key) => {
      if (isPointerDownRef.current && !activeKeysRef.current.has(key.note)) {
        handleVirtualKeyDown(key);
        activeKeysRef.current.add(key.note);
      }
    },
    [handleVirtualKeyDown]
  );

  const handlePointerLeave = useCallback(
    (key) => {
      if (isPointerDownRef.current && activeKeysRef.current.has(key.note)) {
        handleVirtualKeyUp(key);
        activeKeysRef.current.delete(key.note);
      }
    },
    [handleVirtualKeyUp]
  );

  // Fast slides can skip pointerenter, so check which key is under the pointer.
  // Throttled to one layout read per frame so it doesn't stall the cursor.
  const pointerMoveFrameRef = useRef(0);
  const pendingPointerRef = useRef(null);

  const handlePointerMove = useCallback(
    (event) => {
      if (!isPointerDownRef.current) return;
      // Mouse glissando uses pointerenter/leave. Hitting layout on every
      // mouse move is what makes the cursor stick until the button comes up.
      if (event.pointerType === 'mouse') return;
      pendingPointerRef.current = { x: event.clientX, y: event.clientY };
      if (pointerMoveFrameRef.current) return;
      pointerMoveFrameRef.current = requestAnimationFrame(() => {
        pointerMoveFrameRef.current = 0;
        const point = pendingPointerRef.current;
        if (!point || !isPointerDownRef.current) return;

        const notesUnderPointer = document
          .elementsFromPoint(point.x, point.y)
          .filter((el) => el.dataset && el.dataset.note)
          .map((el) => el.dataset.note);

        notesUnderPointer.forEach((note) => {
          if (!activeKeysRef.current.has(note)) {
            const key = keys.find((k) => k.note === note);
            if (key) {
              handleVirtualKeyDown(key);
              activeKeysRef.current.add(note);
            }
          }
        });

        activeKeysRef.current.forEach((note) => {
          if (!notesUnderPointer.includes(note)) {
            const key = keys.find((k) => k.note === note);
            if (key) {
              handleVirtualKeyUp(key);
              activeKeysRef.current.delete(note);
            }
          }
        });
      });
    },
    [handleVirtualKeyDown, handleVirtualKeyUp, keys]
  );

  useEffect(() => {
    return () => {
      if (pointerMoveFrameRef.current) {
        cancelAnimationFrame(pointerMoveFrameRef.current);
      }
    };
  }, []);

  return (
    <>
      {canScroll && (
        <ScrollHintRow>
          <ScrollHintButton
            type="button"
            onClick={() => scrollKeys(-1)}
            aria-label="Scroll keyboard left"
          >
            ◄
          </ScrollHintButton>
          <ScrollHint
            role="scrollbar"
            aria-label="Scroll keyboard"
            aria-orientation="horizontal"
            onPointerDown={handleHintPointerDown}
            onPointerMove={handleHintPointerMove}
            onPointerUp={handleHintPointerUp}
            onPointerCancel={handleHintPointerUp}
          />
          <ScrollHintButton
            type="button"
            onClick={() => scrollKeys(1)}
            aria-label="Scroll keyboard right"
          >
            ►
          </ScrollHintButton>
        </ScrollHintRow>
      )}
      <VirtualKeyboardContainer
        ref={keyboardRef}
        onPointerMove={handlePointerMove}
        style={{ flexDirection: isTwoRows ? 'column' : 'row' }}
      >
        <OctaveContainer>
          <WhiteKeys
            keys={firstOctave.filter((key) => key.type === 'white')}
            handleKeyDown={handlePointerDown}
            handleKeyUp={handlePointerUp}
            handleKeyEnter={handlePointerEnter}
            handleKeyLeave={handlePointerLeave}
            activeOscillators={activeOscillators}
          />
          <BlackKeys
            keys={firstOctave.filter((key) => key.type === 'black')}
            handleKeyDown={handlePointerDown}
            handleKeyUp={handlePointerUp}
            handleKeyEnter={handlePointerEnter}
            handleKeyLeave={handlePointerLeave}
            activeOscillators={activeOscillators}
          />
        </OctaveContainer>
        <OctaveContainer>
          <WhiteKeys
            keys={secondOctave.filter((key) => key.type === 'white')}
            handleKeyDown={handlePointerDown}
            handleKeyUp={handlePointerUp}
            handleKeyEnter={handlePointerEnter}
            handleKeyLeave={handlePointerLeave}
            activeOscillators={activeOscillators}
          />
          <BlackKeys
            keys={secondOctave.filter((key) => key.type === 'black')}
            handleKeyDown={handlePointerDown}
            handleKeyUp={handlePointerUp}
            handleKeyEnter={handlePointerEnter}
            handleKeyLeave={handlePointerLeave}
            activeOscillators={activeOscillators}
          />
        </OctaveContainer>
      </VirtualKeyboardContainer>
    </>
  );
};

export default React.memo(VirtualKeyboard);
