import { ThemeProvider, GlobalStyle } from '@react95/core';
import { createGlobalStyle } from 'styled-components';
import { AudioContextProvider } from '../context/AudioContextProvider';
import 'leaflet/dist/leaflet.css';

const AppChrome = createGlobalStyle`
  [class*="TitleBar__OptionsBox"] > li:first-child {
    display: none !important;
  }

  [data-app] {
    transition: left 0.35s ease, top 0.35s ease, width 0.35s ease, height 0.35s ease;
  }

  /* Lower on the page means in front, so a title bar peeking out stays clickable. */
  [data-app][data-stack="1"] {
    z-index: var(--stack);
  }

  [data-app][data-resizing="1"] {
    transition: none !important;
  }

  body[data-window-resize],
  body[data-window-resize] * {
    cursor: var(--window-resize) !important;
  }

  @media (max-width: 700px) {
    html, body {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      overscroll-behavior: none;
      -webkit-text-size-adjust: 100%;
      text-size-adjust: 100%;
    }

    /* 16px stops the phone from zooming the page when this field is focused. */
    [data-app="readme"] textarea {
      font-size: 16px;
    }

    div:has(> button [class*="TaskBar__Truncate"]) {
      overflow-x: auto;
      overflow-y: hidden;
      flex-wrap: nowrap;
      min-width: 0;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: thin;
    }

    div:has(> button [class*="TaskBar__Truncate"]) > [class*="WindowButton__Button"] {
      flex: 0 0 auto !important;
      width: auto !important;
      max-width: 150px;
    }
  }
`;

export default function App({ Component, pageProps }) {
  return (
    <ThemeProvider>
      <GlobalStyle />
      <AppChrome />
      <AudioContextProvider>
        <Component {...pageProps} />
      </AudioContextProvider>
    </ThemeProvider>
  );
}
