// components/MusicWindow/MusicWindow.js
import React, { useRef, useState, useEffect } from 'react';
import { Modal } from '@react95/core';
import { Computer, Folder, Mplayer15 } from '@react95/icons';
import ControlElements from './ControlElements';
import useMusicVisualizer from './useMusicVisualizer';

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
  const [isPlaying, setIsPlaying] = useState(false);
  const visualizerWasInFront = useRef(false);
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

  const handleOpenSongModal = () => {
    // Canvas sits above all React95 windows when "in front"; tuck it back
    // so Choose a Song can stack normally with other apps, then restore later.
    visualizerWasInFront.current = !!visualizerInFront;
    if (visualizerInFront) onVisualizerLayerChange?.(false);
    setShowSongModal(true);
  };

  const handleCloseSongModal = () => {
    setShowSongModal(false);
    if (visualizerWasInFront.current) {
      onVisualizerLayerChange?.(true);
      visualizerWasInFront.current = false;
    }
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
    return () => {
      if (visualizerWasInFront.current) {
        onVisualizerLayerChange?.(true);
        visualizerWasInFront.current = false;
      }
    };
  }, [onVisualizerLayerChange]);

  return (
    <>
      <Modal
        closeModal={() => {
          stopVisualizer();
          onClose();
        }}
        style={{
          width: '400px',
          height: 'auto',
          left: position.x,
          top: position.y,
          maxWidth: '90%',
          maxHeight: '80%',
          overflow: 'auto',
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

      {showSongModal && (
        <Modal
          closeModal={handleCloseSongModal}
          hasWindowButton={false}
          style={{
            width: '300px',
            height: 'auto',
            left: Math.max(position.x + 40, 24),
            top: Math.max(position.y + 48, 48),
            maxWidth: '90%',
            maxHeight: '80%',
            overflow: 'auto',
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
        </Modal>
      )}
    </>
  );
};

export default MusicWindow;
