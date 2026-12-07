// pages/index.js
import Head from 'next/head';
import { useState, useRef, useEffect, useContext } from 'react';
import { TaskBar, List, ModalContext } from '@react95/core';
import {
  Notepad,
  Msacm3210,
  Inetcpl1313,
  Awfxcg321304,
  Cachevu100,
  Mmsys120,
} from '@react95/icons';
import ReadMeWindow from '../components/ReadMeWindow';
import MusicWindow from '../components/MusicWindow/MusicWindow';
import Synth from '../components/SynthWindow/Synth.js';
import Map from '../components/Map.js';
import styled from 'styled-components';
import getOpenModals from '../utils/getOpenModals'; // Import the helper function
import useWindowSize from '../hooks/useWindowSize'; // Ensure you have this hook
import getModalPosition from '../utils/getModalPosition'; // Ensure you have this utility
import useRescueOffscreenWindows from '../hooks/useRescueOffscreenWindows';

const IconContainer = styled.button`
  all: unset;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  margin: 20px;
  width: max-content;
  max-width: calc(100vw - 40px);

  * {
    cursor: pointer;
  }
`;

const Container = styled.div`
  position: relative;
  height: 100vh;
  width: 100vw;
  overflow: hidden;

  @media (max-width: 700px) {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100dvh;
  }
`;

const Canvas = styled.canvas`
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: ${({ $inFront }) => ($inFront ? 2 : 0)};
  pointer-events: none;
`;

const Content = styled.div`
  position: relative;
  z-index: 1;
`;

const Home = () => {
  useEffect(() => {
    // Redirect to the Vercel site
    if (window.location.hostname === 'cheatingthemichal.github.io') {
      window.location.href = 'https://michalh.vercel.app/';
    }
  }, []);

  const [showReadMe, setShowReadMe] = useState(false);
  const [showMusic, setShowMusic] = useState(false);
  const [showSynth, setShowSynth] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [visualizerInFront, setVisualizerInFront] = useState(false);
  const canvasRef = useRef(null);
  const { width, height } = useWindowSize(); // Use the custom hook
  const { windows, setActiveWindow } = useContext(ModalContext);
  useRescueOffscreenWindows();

  const openApp = (title, show) => {
    show();
    const match = Object.entries(windows).find(([, win]) => win.title === title);
    if (match) setActiveWindow(match[0]);
  };

  // Determine which modals are open and their order
  const openModals = getOpenModals({
    showReadMe,
    showMusic,
    showSynth,
    showMap,
  });

  // Function to render each modal with its index and total
  const renderModal = (modalType) => {
    const position = getModalPosition(modalType, width, height); // Calculate position based on modal type
  
    switch (modalType) {
      case 'ReadMe':
        return (
          <ReadMeWindow
            key={modalType}
            onClose={() => setShowReadMe(false)}
            position={position}
          />
        );
      case 'Music':
        return (
          <MusicWindow
            key={modalType}
            onClose={() => setShowMusic(false)}
            canvasRef={canvasRef}
            isOpen={showMusic}
            position={position}
            visualizerInFront={visualizerInFront}
            onVisualizerLayerChange={setVisualizerInFront}
          />
        );
      case 'Synth':
        return (
          <Synth
            key={modalType}
            onClose={() => setShowSynth(false)}
            position={position}
          />
        );
      case 'Map':
        return (
          <Map
            key={modalType}
            onClose={() => setShowMap(false)}
            position={position}
          />
        );
      default:
        return null;
    }
  };

  // Initialize canvas. Keep the bitmap in CSS pixels, matching Visualizer.start.
  // Scaling by devicePixelRatio here shifts the oscilloscope center off a phone
  // after the browser chrome shows or hides. Laptops are unchanged: a wide
  // window still uses innerWidth and innerHeight.
  useEffect(() => {
    const canvas = canvasRef.current;
    const mobileQuery = window.matchMedia('(max-width: 700px)');

    const resizeCanvas = () => {
      const viewport = mobileQuery.matches && window.visualViewport
        ? window.visualViewport
        : { width: window.innerWidth, height: window.innerHeight };
      const cssWidth = Math.round(viewport.width);
      const cssHeight = Math.round(viewport.height);
      canvas.width = cssWidth;
      canvas.height = cssHeight;
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${cssHeight}px`;
    };

    const pinMobilePage = () => {
      if (!mobileQuery.matches) return;
      if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
      resizeCanvas();
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    mobileQuery.addEventListener('change', resizeCanvas);
    window.visualViewport?.addEventListener('resize', pinMobilePage);
    window.visualViewport?.addEventListener('scroll', pinMobilePage);
    return () => {
      window.removeEventListener('resize', resizeCanvas);
      mobileQuery.removeEventListener('change', resizeCanvas);
      window.visualViewport?.removeEventListener('resize', pinMobilePage);
      window.visualViewport?.removeEventListener('scroll', pinMobilePage);
    };
  }, []);

  return (
    <Container>
      <Head>
        <title>Michal Hajlasz - Personal Website</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="description" content="My name is Michal Hajlasz and this is my website." />
        <meta name="keywords" content="Michał Hajłasz, Michal Hajlasz, software developer, portfolio, projects, React, Next.js" />
        <meta name="author" content="Michal Hajlasz" />
        <meta property="og:title" content="Michal Hajlasz, Michał Hajłasz - Portfolio" />
        <meta property="og:description" content="Check out Michal Hajlasz's projects and work in software development, music visualizers, and more!" />
        <meta property="og:url" content="https://michalh.vercel.app/" />
        <link rel="icon" href="/eye.png" />
      </Head>

      <Canvas ref={canvasRef} $inFront={visualizerInFront} />

      <Content>
        <IconContainer data-desktop-icon="README.txt" onClick={() => openApp('README.txt', () => setShowReadMe(true))}>
          <Notepad variant="32x32_4" />
          <div>README.txt</div>
        </IconContainer>

        <IconContainer data-desktop-icon="MyMusicVisualizer.exe" onClick={() => openApp('MyMusicVisualizer.exe', () => setShowMusic(true))}>
          <Msacm3210 variant="32x32_4" />
          <div>MyMusicVisualizer.exe</div>
        </IconContainer>

        <IconContainer data-desktop-icon="MySynthesizer.exe" onClick={() => openApp('MySynthesizer.exe', () => setShowSynth(true))}>
          <Mmsys120 variant="32x32_4" />
          <div>MySynthesizer.exe</div>
        </IconContainer>

        <IconContainer data-desktop-icon="MyMountainFinder.exe" onClick={() => openApp('MyMountainFinder.exe', () => setShowMap(true))}>
          <Inetcpl1313 variant="48x48_4" />
          <div>MyMountainFinder.exe</div>
        </IconContainer>

        {openModals.map((modalType) => (
          <div key={modalType}>{renderModal(modalType)}</div>
        ))}
      </Content>

      <TaskBar
        list={
          <List>
            <List.Item
              icon={<Awfxcg321304 variant="32x32_4" />}
              onClick={() =>
                window
                  .open(
                    'https://www.linkedin.com/in/micha%C5%82-haj%C5%82asz-9ba5a8224/',
                    '_blank'
                  )
                  ?.focus()
              }
            >
              LinkedIn
            </List.Item>
            <List.Item
              icon={<Cachevu100 variant="32x32_4" />}
              onClick={() =>
                window
                  .open(
                    'https://github.com/cheatingthemichal/nextjs-project/',
                    '_blank'
                  )
                  ?.focus()
              }
            >
              Source Code
            </List.Item>
          </List>
        }
      />
    </Container>
  );
};

export default Home;
