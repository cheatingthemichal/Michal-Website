// components/ReadMeWindow.js
import React, { useEffect, useState } from 'react';
import { Modal } from '@react95/core';
import { Notepad } from '@react95/icons';
import useWindowNudge, { arrangedBox } from '../hooks/useWindowNudge';

const ReadMeWindow = ({ onClose, position }) => {
  const [windowRef, nudge, frame] = useWindowNudge();
  const initialText = `Hi! My name is Michal Hajlasz and this is my website.
I wrote it in Next.js with the React95 component library.
Here, you can find some apps I've built.
The source code and my LinkedIn are in the Start Menu.
You can contact me at: michalhajlasz@gmail.com.`;

  const [text, setText] = useState(initialText);
  const [readOnly, setReadOnly] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches
  );

  useEffect(() => {
    const query = window.matchMedia('(max-width: 700px)');
    const apply = () => setReadOnly(query.matches);
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);

  const handleTextChange = (e) => {
    setText(e.target.value);
  };

  return (
    <Modal
      ref={windowRef}
      data-app="readme"
      data-window-title="README.txt"
      closeModal={onClose}
      style={{
        width: '350px',
        height: '190px',
        left: position.x + nudge.x,
        top: position.y + nudge.y,
        maxWidth: '90%',
        maxHeight: '80%',
        overflow: 'auto',
        ...arrangedBox(frame),
      }}
      icon={<Notepad variant="16x16_4" />}
      title="README.txt"
    >
      <textarea
        style={{ width: '100%', height: '100%', resize: 'none' }}
        value={text}
        onChange={handleTextChange}
        readOnly={readOnly}
        inputMode={readOnly ? 'none' : undefined}
        tabIndex={readOnly ? -1 : undefined}
        onPointerDown={readOnly ? (event) => event.preventDefault() : undefined}
        onTouchStart={readOnly ? (event) => event.preventDefault() : undefined}
        onFocus={readOnly ? (event) => event.currentTarget.blur() : undefined}
      />
    </Modal>
  );
};

export default ReadMeWindow;
