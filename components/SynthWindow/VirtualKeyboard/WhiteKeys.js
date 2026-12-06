// components/WhiteKeys.js
import React from 'react';
import { WhiteKeysRow, WhiteKeyStyled } from '../styles';

const WhiteKeys = React.memo(({
  keys,
  handleKeyDown,
  handleKeyUp,
  handleKeyEnter,
  handleKeyLeave,
  activeOscillators,
}) => {
  return (
    <WhiteKeysRow>
      {keys.map((key) => (
        <WhiteKeyStyled
          key={key.note}
          data-note={key.note} // Assign unique identifier
          onPointerDown={(e) => {
            // Stop the browser from capturing the pointer for a drag/selection,
            // which freezes the cursor until the button is released.
            e.preventDefault();
            e.stopPropagation();
            handleKeyDown(key);
          }}
          onPointerUp={(e) => {
            e.preventDefault();
            handleKeyUp(key);
          }}
          onPointerEnter={(e) => {
            handleKeyEnter(key);
          }}
          onPointerLeave={(e) => {
            handleKeyLeave(key);
          }}
          active={activeOscillators[`virtual-${key.note}`] !== undefined}
          role="button"
          aria-label={`White key ${key.note}`}
          tabIndex="-1"
        />
      ))}
    </WhiteKeysRow>
  );
});

export default WhiteKeys;