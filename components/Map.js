// components/Map.js
import React from 'react';
import { Modal } from '@react95/core';
import { Inetcpl1313 } from '@react95/icons';
import dynamic from 'next/dynamic';
import useWindowNudge, { arrangedBox } from '../hooks/useWindowNudge';

// Load MountainFinder client-side only (it uses Leaflet)
const MountainFinder = dynamic(
  () => import('./MountainFinder/MountainFinder'),
  { ssr: false }
);

const Map = ({ onClose, position }) => {
  const [windowRef, nudge, frame] = useWindowNudge();

  return (
    <Modal
      ref={windowRef}
      data-app="map"
      data-window-title="MyMountainFinder.exe"
      closeModal={onClose}
      style={{
        width: '750px',
        height: '600px',
        left: position.x + nudge.x,
        top: position.y + nudge.y,
        maxWidth: '95%',
        maxHeight: '95%',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        ...arrangedBox(frame),
      }}
      icon={<Inetcpl1313 variant="48x48_4" />}
      title="MyMountainFinder.exe"
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          flex: frame ? '1 1 auto' : undefined,
          height: frame ? '100%' : '520px',
          minHeight: 0,
          display: frame ? 'flex' : 'block',
          overflow: 'hidden',
          background: '#c0c0c0',
        }}
      >
        <MountainFinder />
      </div>
    </Modal>
  );
};

export default Map;
