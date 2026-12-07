// components/MusicWindow/MusicWindow.js
import React, { useRef, useState, useEffect, useContext } from 'react';
import { createPortal } from 'react-dom';
import { Modal, ModalContext } from '@react95/core';
import { Computer, Folder, Mplayer15 } from '@react95/icons';
import ControlElements from './ControlElements';
import useMusicVisualizer from './useMusicVisualizer';
import useWindowNudge, { arrangedBox } from '../../hooks/useWindowNudge';

// Above the visualizer canvas (z-index 2) and the other windows.
const SONG_FRONT_Z = 3;

const MusicWindow = ({
  onClose,
  canvasRef,
  isOpen,
  position,
  visualizerInFront,
  onVisualizerLayerChange,
}) => {
  const [fileName, setFileName] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [showSongModal, setShowSongModal] = useState(false);
  const [songInFront, setSongInFront] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const songModalRef = useRef(null);
  const { windows, setActiveWindow } = useContext(ModalContext);
  const [windowRef, nudge, frame] = useWindowNudge();
  const [songRef, songNudge, songFrame] = useWindowNudge(showSongModal);
  const {
    handleFileChange,
    handleSongSelect,
    stopVisualizer,
    audioRef,
    ...controlHandlers
  } = useMusicVisualizer(canvasRef);

  const preloadedSongs = [
    { name: 'Amor', url: '/Amor.mp3' },
    { name: 'Bills Like Jean Spirit', url: '/Bills Like Jean Spirit.mp3' },
    { name: 'Scary Monsters And Nice Sprites', url: '/Scary Monsters And Nice Sprites.mp3' },
    { name: 'Toxicity', url: '/Toxicity.mp3' },
    { name: "I'll Be Lucky Someday", url: "/Ill Be Lucky Someday.mp3" },
    { name: 'SC-9', url: '/SC-9.mp3' },
  ];

  const focusMusicWindow = () => {
    const match = Object.entries(windows).find(([, win]) => win.title === 'MyMusicVisualizer.exe');
    if (match) setActiveWindow(match[0]);
  };

  const handleOpenSongModal = () => {
    // Leave the visualizer layer and the music window where they are.
    // The song list is portaled above the canvas, then drops back on the next click elsewhere.
    setSongInFront(true);
    setShowSongModal(true);
  };

  const handleCloseSongModal = () => {
    const wasInFront = songInFront;
    setShowSongModal(false);
    setSongInFront(false);
    if (wasInFront) focusMusicWindow();
  };

  const handleSongSelectAndPlay = (name, url) => {
    handleSongSelect(url);
    setFileName(name);
    handleCloseSongModal();
    setIsPlaying(true);
  };

  const updateFileName = (event) => {
    const files = event.target.files;
    if (files.length > 0) {
      setFileName(files[0].name.replace(/\.mp3$/, ''));
      setIsPlaying(true);
    }
    handleFileChange(event);
  };

  useEffect(() => {
    let interval;
    if (isOpen && audioRef.current) {
      interval = setInterval(() => {
        if (audioRef.current) {
          setCurrentTime(audioRef.current.currentTime);
        }
      }, 1000);
    }
    return () => {
      if (interval) {
        clearInterval(interval);
      }
      if (!isOpen) {
        stopVisualizer();
      }
    };
  }, [isOpen, stopVisualizer, audioRef]);

  useEffect(() => {
    if (!showSongModal) return undefined;

    const onPointerDown = (event) => {
      const root = songModalRef.current;
      if (root && root.contains(event.target)) {
        setSongInFront(true);
        return;
      }
      setSongInFront(false);
    };

    document.addEventListener('mousedown', onPointerDown, true);
    return () => document.removeEventListener('mousedown', onPointerDown, true);
  }, [showSongModal]);

  return (
    <>
      <Modal
        ref={windowRef}
        data-app="music"
        data-window-title="MyMusicVisualizer.exe"
        closeModal={() => {
          stopVisualizer();
          onClose();
        }}
        style={{
          width: '400px',
          height: 'auto',
          left: position.x + nudge.x,
          top: position.y + nudge.y,
          maxWidth: '90%',
          maxHeight: '80%',
          overflow: 'auto',
          // Keep this window above later siblings while Choose a Song is the top window.
          // React95 otherwise clears its z-index as soon as the song window becomes active.
          zIndex: showSongModal && songInFront ? 30 : undefined,
          ...arrangedBox(frame),
        }}
        icon={<Computer variant="16x16_4" />}
        title="MyMusicVisualizer.exe"
      >
        <ControlElements
          fileName={fileName}
          onFileChange={updateFileName}
          handleOpenAlert={handleOpenSongModal}
          currentTime={currentTime}
          duration={audioRef.current ? audioRef.current.duration : 0}
          isPlaying={isPlaying}
          setIsPlaying={setIsPlaying}
          visualizerInFront={visualizerInFront}
          onVisualizerLayerChange={onVisualizerLayerChange}
          {...controlHandlers}
        />
        <audio
          id="audio"
          ref={audioRef}
          controls
          style={{ display: 'none' }}
        />
      </Modal>

      {showSongModal && createPortal(
        <Modal
          ref={(node) => {
            songModalRef.current = node;
            songRef.current = node;
          }}
          data-app="song"
          data-window-title="Choose a Song"
          closeModal={handleCloseSongModal}
          hasWindowButton={false}
          style={{
            width: '300px',
            height: 'auto',
            left: Math.max(position.x + 40, 24) + songNudge.x,
            top: Math.max(position.y + 48, 48) + songNudge.y,
            maxWidth: '90%',
            maxHeight: '80%',
            overflow: 'auto',
            zIndex: songInFront ? SONG_FRONT_Z : 0,
            ...arrangedBox(songFrame),
          }}
          icon={<Folder variant="16x16_4" />}
          title="Choose a Song"
          menu={[]}
        >
          <div style={{ padding: '10px' }}>
            {preloadedSongs.map((song) => (
              <div
                key={song.url}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  margin: '5px 0',
                }}
                onClick={() => handleSongSelectAndPlay(song.name, song.url)}
              >
                <Mplayer15 variant="32x32_4" style={{ marginRight: 8 }} />
                {song.name}
              </div>
            ))}
          </div>
        </Modal>,
        document.body
      )}
    </>
  );
};

export default MusicWindow;
