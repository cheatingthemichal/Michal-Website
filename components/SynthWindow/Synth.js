import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Modal, Button } from '@react95/core';
import { Mmsys120 } from '@react95/icons';
import styled from 'styled-components';
import Controls from './Controls';
import VirtualKeyboard from './VirtualKeyboard';
import { Instructions, Container } from './styles';
import { useSharedAudioContext } from '../../context/AudioContextProvider';
import { FaArrowDown, FaArrowUp } from 'react-icons/fa'; 
import useIsMobile from '../../hooks/useIsMobile';
import useWindowNudge, { arrangedBox } from '../../hooks/useWindowNudge';
import { createLowPassFilter, createHighPassFilter, createBandPassFilter } from './SubComponents/filters';

const ButtonContainer = styled.div`
  display: flex;
  gap: 10px;
  margin-top: 10px;
  align-self: center;
  justify-content: center;
`;

const ToggleButton = styled(Button)`
  align-self: center;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 5px 10px;
`;

const KEYS = [
  { note: 'C4', frequency: 261.63, type: 'white', keyCode: '90' }, // Z
  { note: 'C#4', frequency: 277.18, type: 'black', keyCode: '83' }, // S
  { note: 'D4', frequency: 293.66, type: 'white', keyCode: '88' }, // X
  { note: 'D#4', frequency: 311.13, type: 'black', keyCode: '68' }, // D
  { note: 'E4', frequency: 329.63, type: 'white', keyCode: '67' }, // C
  { note: 'F4', frequency: 349.23, type: 'white', keyCode: '86' }, // V
  { note: 'F#4', frequency: 369.99, type: 'black', keyCode: '71' }, // G
  { note: 'G4', frequency: 391.99, type: 'white', keyCode: '66' }, // B
  { note: 'G#4', frequency: 415.3, type: 'black', keyCode: '72' }, // H
  { note: 'A4', frequency: 440, type: 'white', keyCode: '78' }, // N
  { note: 'A#4', frequency: 466.16, type: 'black', keyCode: '74' }, // J
  { note: 'B4', frequency: 493.88, type: 'white', keyCode: '77' }, // M
  { note: 'C5', frequency: 523.25, type: 'white', keyCode: '81' }, // Q
  { note: 'C#5', frequency: 554.37, type: 'black', keyCode: '50' }, // 2
  { note: 'D5', frequency: 587.33, type: 'white', keyCode: '87' }, // W
  { note: 'D#5', frequency: 622.25, type: 'black', keyCode: '51' }, // 3
  { note: 'E5', frequency: 659.26, type: 'white', keyCode: '69' }, // E
  { note: 'F5', frequency: 698.46, type: 'white', keyCode: '82' }, // R
  { note: 'F#5', frequency: 739.99, type: 'black', keyCode: '53' }, // 5
  { note: 'G5', frequency: 783.99, type: 'white', keyCode: '84' }, // T
  { note: 'G#5', frequency: 830.61, type: 'black', keyCode: '54' }, // 6
  { note: 'A5', frequency: 880, type: 'white', keyCode: '89' }, // Y
  { note: 'A#5', frequency: 932.33, type: 'black', keyCode: '55' }, // 7
  { note: 'B5', frequency: 987.77, type: 'white', keyCode: '85' }, // U
  { note: 'C6', frequency: 1046.5, type: 'white', keyCode: '73' }, // I
];

const CODE_TO_KEY = {
  KeyZ: '90', KeyS: '83', KeyX: '88', KeyD: '68', KeyC: '67', KeyV: '86',
  KeyG: '71', KeyB: '66', KeyH: '72', KeyN: '78', KeyJ: '74', KeyM: '77',
  KeyQ: '81', Digit2: '50', KeyW: '87', Digit3: '51', KeyE: '69', KeyR: '82',
  Digit5: '53', KeyT: '84', Digit6: '54', KeyY: '89', Digit7: '55', KeyU: '85',
  KeyI: '73',
};

const MAX_VOICES = 8;
const MAX_PARTIALS = 16;
const ATTACK = 0.04;
const RELEASE = 0.08;
const EMPTY_ACTIVE_OSCILLATORS = {};

const identityCurve = new Float32Array(256);
for (let i = 0; i < identityCurve.length; i++) {
  identityCurve[i] = (i / (identityCurve.length - 1)) * 2 - 1;
}

const pulseCurveCache = new Map();
const getPulseCurve = (width) => {
  const clamped = Math.min(0.9, Math.max(0.1, width));
  const key = Math.round(clamped * 200);
  let curve = pulseCurveCache.get(key);
  if (!curve) {
    curve = new Float32Array(256);
    const split = 256 * clamped;
    for (let i = 0; i < curve.length; i++) {
      curve[i] = i < split ? -1 : 1;
    }
    pulseCurveCache.set(key, curve);
  }
  return curve;
};

const asMono = (node) => {
  node.channelCount = 1;
  node.channelCountMode = 'explicit';
  return node;
};

// High-pass strips a DC offset, and a silent biquad/compressor then falls into
// denormal floats. That pegs the audio thread, and the next note or slider
// call waits on it — which is the multi-second cursor freeze.
const createNoiseFloor = (ctx) => {
  const length = Math.max(1, Math.floor(ctx.sampleRate));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const gain = asMono(ctx.createGain());
  gain.gain.value = 1e-5;
  source.connect(gain);
  source.start();
  return { source, gain };
};

const placeSynthWindow = () => {
  if (typeof window === 'undefined') return { x: 0, y: 40 };
  const viewport = window.innerWidth;
  const synthWidth = Math.min(750, viewport * 0.95);
  return {
    x: Math.max(Math.round((viewport - synthWidth) / 2), 0),
    y: viewport < 700 ? 12 : 40,
  };
};

const Synth = ({ onClose }) => {
  const isMobile = useIsMobile();
  const [windowOffset, setWindowOffset] = useState(placeSynthWindow);
  const [windowRef, nudge, frame] = useWindowNudge();
  const [silentAudio, setSilentAudio] = useState(null);

  useEffect(() => {
    const place = () => setWindowOffset(placeSynthWindow());
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, []);

  const [waveform, setWaveform] = useState('sine');
  const [pulseWidth, setPulseWidth] = useState(0.5);
  const [additiveMode, setAdditiveMode] = useState('off');
  const [numPartials, setNumPartials] = useState(8);
  const [distPartials, setDistPartials] = useState(50);
  const [amMode, setAmMode] = useState('off');
  const [amFrequency, setAmFrequency] = useState(250);
  const [fmMode, setFmMode] = useState('off');
  const [fmFrequency, setFmFrequency] = useState(250);
  const [lfoMode, setLfoMode] = useState('off');
  const [lfoFrequency, setLfoFrequency] = useState(5);
  const [showKeyboard, setShowKeyboard] = useState(true);
  const [isTwoRows, setIsTwoRows] = useState(false);
  const [distortedFmIntensity, setDistortedFmIntensity] = useState(0);
  const [volume, setVolume] = useState(1);
  const [octaveShift, setOctaveShift] = useState(0);

  const [lpFrequency, setLpFrequency] = useState(1000);
  const [hpFrequency, setHpFrequency] = useState(500);
  const [bpFrequency, setBpFrequency] = useState(1000);
  const [bpQ, setBpQ] = useState(1);

  const [focusedSlider, setFocusedSlider] = useState(null);
  const [filtersEnabled, setFiltersEnabled] = useState(true);

  // Keep track of currently pressed keys to prevent multiple voices for same key
  const keysDownRef = useRef(new Set());
  const poolRef = useRef([]);
  const modulatorsRef = useRef({});
  const triggerNoteRef = useRef(() => {});
  const releaseNoteRef = useRef(() => {});
  const arrowKeyRef = useRef(() => {});
  const focusedSliderRef = useRef(null);
  const noiseRef = useRef(null);
  const audioContextRef = useRef(null);
  const appliedParamsRef = useRef({});
  const paramFrameRef = useRef(0);
  const applyAudioParamsRef = useRef(() => {});

  const compressorRef = useRef(null);
  const masterGainRef = useRef(null);
  const notesBusRef = useRef(null);
  const wetGainRef = useRef(null);
  const dryGainRef = useRef(null);

  const lowPassRef = useRef(null);
  const highPassRef = useRef(null);
  const bandPassRef = useRef(null);

  const audioContext = useSharedAudioContext();
  audioContextRef.current = audioContext;

  const parametersRef = useRef({
    waveform,
    pulseWidth,
    additiveMode,
    numPartials,
    distPartials,
    amMode,
    amFrequency,
    fmMode,
    fmFrequency,
    lfoMode,
    lfoFrequency,
    distortedFmIntensity,
    octaveShift,
    volume,
    lpFrequency,
    hpFrequency,
    bpFrequency,
    bpQ
  });

  const keyboardFrequencyMapRef = useRef({});

  useEffect(() => {
    if (isMobile && audioContext) {
      if (audioContext.state === 'suspended') {
        audioContext.resume();
      }
      const silentAudioElement = new Audio('/silence.mp3');
      silentAudioElement.loop = true;
      silentAudioElement.volume = 0;
      silentAudioElement.play().catch((e) => {
        console.log('Error playing silent audio:', e);
      });

      setSilentAudio(silentAudioElement);

      return () => {
        silentAudioElement.pause();
        silentAudioElement.remove();
        setSilentAudio(null);
      };
    }
  }, [isMobile, audioContext]);

  // Initialize audio chain once
  useEffect(() => {
    if (audioContext && !masterGainRef.current) {
      const masterGain = asMono(audioContext.createGain());
      masterGain.gain.setValueAtTime(volume, audioContext.currentTime);

      const compressor = audioContext.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-50, audioContext.currentTime);

      const lowPass = asMono(createLowPassFilter(audioContext, lpFrequency));
      const highPass = asMono(createHighPassFilter(audioContext, hpFrequency));
      const bandPass = asMono(createBandPassFilter(audioContext, bpFrequency, bpQ));

      const notesBus = asMono(audioContext.createGain());
      notesBus.gain.setValueAtTime(1, audioContext.currentTime);
      const wetGain = asMono(audioContext.createGain());
      const dryGain = asMono(audioContext.createGain());
      wetGain.gain.value = 1;
      dryGain.gain.value = 0;

      const noise = createNoiseFloor(audioContext);
      noise.gain.connect(notesBus);
      noise.gain.connect(highPass);
      noise.gain.connect(bandPass);
      noise.gain.connect(compressor);
      noiseRef.current = noise;

      // Wet and dry stay connected. Toggling filters only moves gains, so the
      // click never disconnects the graph while a note is sounding.
      notesBus.connect(lowPass);
      lowPass.connect(highPass);
      highPass.connect(bandPass);
      bandPass.connect(wetGain);
      wetGain.connect(compressor);
      notesBus.connect(dryGain);
      dryGain.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(audioContext.destination);

      notesBusRef.current = notesBus;
      lowPassRef.current = lowPass;
      highPassRef.current = highPass;
      bandPassRef.current = bandPass;
      wetGainRef.current = wetGain;
      dryGainRef.current = dryGain;
      compressorRef.current = compressor;
      masterGainRef.current = masterGain;

      // Carriers are created once and reused. Building oscillators, filters,
      // and connections inside keydown is what blocked the main thread.
      const pool = [];
      for (let i = 0; i < MAX_VOICES; i++) {
        const osc = audioContext.createOscillator();
        osc.type = 'sine';
        const clean = audioContext.createGain();
        const pulseGain = audioContext.createGain();
        const shaper = audioContext.createWaveShaper();
        const env = audioContext.createGain();
        clean.gain.value = 1;
        pulseGain.gain.value = 0;
        env.gain.value = 0;
        osc.connect(clean);
        clean.connect(env);
        pulseGain.connect(env);
        env.connect(notesBus);
        pool.push({
          osc,
          clean,
          pulseGain,
          shaper,
          env,
          partials: [],
          pulseWired: false,
          pulseKey: null,
          routedWave: 'sine',
          started: false,
          inUse: false,
          releasing: false,
          keyId: null,
          startedAt: 0,
          frequency: 440,
          releaseTimer: 0,
          amGain: null,
          fmGain: null,
          distortedGain: null,
          lfoGain: null,
        });
      }
      poolRef.current = pool;

      const handleKeyDown = (event) => {
        const target = event.target;
        const tag = target && target.tagName;
        const inputType = target && target.type;
        if (
          tag === 'TEXTAREA' ||
          (tag === 'INPUT' && inputType !== 'range' && inputType !== 'radio' && inputType !== 'checkbox')
        ) {
          return;
        }

        const isArrow = event.key === 'ArrowUp' || event.key === 'ArrowDown';
        if (isArrow && focusedSliderRef.current) {
          event.preventDefault();
          const increment = event.key === 'ArrowUp' ? 1 : -1;
          arrowKeyRef.current(focusedSliderRef.current, increment);
          return;
        }

        const keyCode = CODE_TO_KEY[event.code] || String(event.keyCode || '');
        const frequency = keyboardFrequencyMapRef.current[keyCode];
        if (!frequency) return;

        // Mark the key handled, including auto-repeat. If the browser treats
        // the repeat as an unhandled key, it stops delivering mouse moves
        // until the key is released.
        event.preventDefault();
        if (event.repeat || keysDownRef.current.has(event.code || keyCode)) return;

        const noteId = event.code || keyCode;
        keysDownRef.current.add(noteId);
        triggerNoteRef.current(noteId, frequency, parametersRef.current);
      };

      const handleKeyUp = (event) => {
        const keyCode = CODE_TO_KEY[event.code] || String(event.keyCode || '');
        if (!keyboardFrequencyMapRef.current[keyCode]) return;
        const noteId = event.code || keyCode;
        if (!keysDownRef.current.has(noteId)) return;
        keysDownRef.current.delete(noteId);
        releaseNoteRef.current(noteId);
      };

      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);

      return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
      };
    }
  }, [audioContext]);

  parametersRef.current = {
    waveform,
    pulseWidth,
    additiveMode,
    numPartials,
    distPartials,
    amMode,
    amFrequency,
    fmMode,
    fmFrequency,
    lfoMode,
    lfoFrequency,
    distortedFmIntensity,
    octaveShift,
    volume,
    lpFrequency,
    hpFrequency,
    bpFrequency,
    bpQ
  };

  // One audio-param update per frame. Doing this on every slider event piles
  // up calls that each wait on the audio thread.
  useEffect(() => {
    if (!audioContext) return undefined;
    if (paramFrameRef.current) return undefined;
    paramFrameRef.current = requestAnimationFrame(() => {
      paramFrameRef.current = 0;
      applyAudioParamsRef.current();
    });
    return undefined;
  }, [
    amMode,
    amFrequency,
    fmMode,
    fmFrequency,
    lfoMode,
    lfoFrequency,
    distortedFmIntensity,
    volume,
    lpFrequency,
    hpFrequency,
    bpFrequency,
    bpQ,
    additiveMode,
    numPartials,
    distPartials,
    waveform,
    pulseWidth,
    audioContext,
  ]);

  useEffect(() => {
    return () => {
      if (paramFrameRef.current) cancelAnimationFrame(paramFrameRef.current);
    };
  }, []);

  useEffect(() => {
    const ctx = audioContextRef.current;
    if (!ctx || !wetGainRef.current || !dryGainRef.current) return;
    const now = ctx.currentTime;
    wetGainRef.current.gain.setTargetAtTime(filtersEnabled ? 1 : 0, now, 0.015);
    dryGainRef.current.gain.setTargetAtTime(filtersEnabled ? 0 : 1, now, 0.015);
  }, [filtersEnabled, audioContext]);

  const shiftedKeys = useMemo(() => {
    const factor = Math.pow(2, octaveShift);
    return KEYS.map((key) => ({
      ...key,
      frequency: key.frequency * factor,
    }));
  }, [octaveShift]);

  const keyboardFrequencyMap = useMemo(() => {
    return shiftedKeys.reduce((acc, key) => {
      acc[key.keyCode] = key.frequency;
      return acc;
    }, {});
  }, [shiftedKeys]);

  useEffect(() => {
    keyboardFrequencyMapRef.current = keyboardFrequencyMap;
  }, [keyboardFrequencyMap]);

  const handleArrowKeyForSlider = (sliderName, increment) => {
    switch (sliderName) {
      case 'numPartials':
        setNumPartials((prev) => Math.max(1, Math.min(MAX_PARTIALS, prev + increment)));
        break;
      case 'distPartials':
        setDistPartials((prev) => Math.max(0, prev + increment));
        break;
      case 'amFrequency':
        setAmFrequency((prev) => Math.max(0, prev + increment));
        break;
      case 'fmFrequency':
        setFmFrequency((prev) => Math.max(0, prev + increment));
        break;
      case 'lfoFrequency':
        setLfoFrequency((prev) => Math.max(0, prev + increment));
        break;
      case 'distortedFmIntensity':
        setDistortedFmIntensity((prev) => Math.max(0, prev + increment));
        break;
      case 'volume':
        setVolume((prev) => Math.min(1, Math.max(0, prev + increment * 0.01)));
        break;
      case 'lpFrequency':
        setLpFrequency((prev) => Math.max(20, Math.min(20000, prev + increment * 10)));
        break;
      case 'hpFrequency':
        setHpFrequency((prev) => Math.max(20, Math.min(20000, prev + increment * 10)));
        break;
      case 'bpFrequency':
        setBpFrequency((prev) => Math.max(20, Math.min(20000, prev + increment * 10)));
        break;
      case 'bpQ':
        setBpQ((prev) => Math.max(0.1, Math.min(100, prev + increment * 0.1)));
        break;
      default:
        break;
    }
  };

  const partialCount = (params) => (
    params.additiveMode === 'on'
      ? Math.min(MAX_PARTIALS, Math.max(1, params.numPartials | 0))
      : 1
  );

  const voiceLimit = (params) => {
    const count = partialCount(params);
    if (count <= 1) return MAX_VOICES;
    return Math.max(2, Math.min(MAX_VOICES, Math.floor(32 / count)));
  };

  const setDepth = (node, value, now) => {
    if (!node) return;
    node.gain.cancelScheduledValues(now);
    node.gain.setValueAtTime(value, now);
  };

  const fadeDepth = (node, now) => {
    if (!node) return;
    node.gain.cancelScheduledValues(now);
    const current = node.gain.value;
    node.gain.setValueAtTime(Number.isFinite(current) ? current : 0, now);
    node.gain.linearRampToValueAtTime(0, now + RELEASE);
  };

  const applyCarrier = (voice, params) => {
    const pulse = params.waveform === 'pulse';
    if (pulse) {
      if (voice.osc.type !== 'sawtooth') voice.osc.type = 'sawtooth';
      if (!voice.pulseWired) {
        voice.shaper.curve = getPulseCurve(params.pulseWidth);
        voice.pulseKey = params.pulseWidth;
        voice.osc.connect(voice.shaper);
        voice.shaper.connect(voice.pulseGain);
        voice.pulseWired = true;
      } else if (voice.pulseKey !== params.pulseWidth) {
        voice.shaper.curve = getPulseCurve(params.pulseWidth);
        voice.pulseKey = params.pulseWidth;
      }
      voice.clean.gain.value = 0;
      voice.pulseGain.gain.value = 1;
      voice.routedWave = 'pulse';
      return;
    }
    if (voice.routedWave !== params.waveform) {
      voice.osc.type = params.waveform;
      voice.clean.gain.value = 1;
      voice.pulseGain.gain.value = 0;
      voice.routedWave = params.waveform;
    }
  };

  const ensurePartials = (voice, count) => {
    const ctx = audioContextRef.current;
    if (!ctx) return;
    const needed = Math.min(MAX_PARTIALS - 1, Math.max(0, count - 1));
    while (voice.partials.length < needed) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const shaper = ctx.createWaveShaper();
      shaper.curve = identityCurve;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(shaper);
      shaper.connect(gain);
      gain.connect(voice.env);
      osc.start();
      voice.partials.push({ osc, shaper, gain, wave: null, pulseKey: null });
    }
  };

  const dropPartials = (voice) => {
    voice.partials.forEach((partial) => {
      try { partial.osc.stop(); } catch (e) {}
      try { partial.gain.disconnect(); } catch (e) {}
    });
    voice.partials = [];
  };

  const syncPartials = (voice, params, frequency, now, glide) => {
    const count = partialCount(params);
    if (count > 1) ensurePartials(voice, count);
    voice.partials.forEach((partial, index) => {
      const enabled = index < count - 1;
      if (!enabled) {
        partial.gain.gain.setValueAtTime(0, now);
        return;
      }
      const freq = frequency + (index + 1) * params.distPartials;
      if (glide) partial.osc.frequency.setTargetAtTime(freq, now, 0.02);
      else partial.osc.frequency.setValueAtTime(freq, now);
      const pulse = params.waveform === 'pulse';
      const type = pulse ? 'sawtooth' : params.waveform;
      if (partial.osc.type !== type) partial.osc.type = type;
      if (partial.wave !== params.waveform || (pulse && partial.pulseKey !== params.pulseWidth)) {
        partial.shaper.curve = pulse ? getPulseCurve(params.pulseWidth) : identityCurve;
        partial.wave = params.waveform;
        partial.pulseKey = pulse ? params.pulseWidth : null;
      }
      partial.gain.gain.setValueAtTime(1, now);
    });
  };

  const ensureModulators = (params) => {
    const ctx = audioContextRef.current;
    if (!ctx || !poolRef.current.length) return;
    const mods = modulatorsRef.current;
    const ensureOsc = (key, frequency) => {
      if (mods[key]) return mods[key];
      const osc = ctx.createOscillator();
      osc.frequency.value = frequency;
      osc.start();
      mods[key] = osc;
      return osc;
    };

    if (params.amMode === 'on') {
      const osc = ensureOsc('am', params.amFrequency);
      poolRef.current.forEach((voice) => {
        if (voice.amGain) return;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(voice.env.gain);
        voice.amGain = gain;
      });
    }

    if (params.fmMode === 'on') {
      const fm = ensureOsc('fm', params.fmFrequency);
      const distorted = ensureOsc('distorted', params.fmFrequency);
      poolRef.current.forEach((voice) => {
        if (!voice.fmGain) {
          const gain = ctx.createGain();
          gain.gain.value = 0;
          fm.connect(gain);
          gain.connect(voice.osc.frequency);
          voice.fmGain = gain;
        }
        if (!voice.distortedGain) {
          const gain = ctx.createGain();
          gain.gain.value = 0;
          distorted.connect(gain);
          gain.connect(voice.osc.frequency);
          gain.connect(ctx.destination);
          voice.distortedGain = gain;
        }
      });
    }

    if (params.lfoMode === 'on') {
      const osc = ensureOsc('lfo', params.lfoFrequency);
      poolRef.current.forEach((voice) => {
        if (voice.lfoGain) return;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(voice.env.gain);
        voice.lfoGain = gain;
      });
    }
  };

  const acquireVoice = (params) => {
    const candidates = poolRef.current.slice(0, voiceLimit(params));
    if (!candidates.length) return null;
    const free = candidates.find((voice) => !voice.inUse);
    if (free) return free;
    const releasing = candidates.filter((voice) => voice.releasing);
    const stealFrom = releasing.length ? releasing : candidates;
    return stealFrom.reduce((oldest, voice) => (
      voice.startedAt < oldest.startedAt ? voice : oldest
    ));
  };

  const releaseVoice = (voice) => {
    const ctx = audioContextRef.current;
    if (!ctx || !voice.inUse || voice.releasing) return;
    const now = ctx.currentTime;
    voice.releasing = true;
    const env = voice.env.gain;
    env.cancelScheduledValues(now);
    const current = env.value;
    env.setValueAtTime(current > 0 ? current : 0, now);
    env.linearRampToValueAtTime(0, now + RELEASE);
    fadeDepth(voice.amGain, now);
    fadeDepth(voice.fmGain, now);
    fadeDepth(voice.distortedGain, now);
    fadeDepth(voice.lfoGain, now);
    if (voice.releaseTimer) clearTimeout(voice.releaseTimer);
    voice.releaseTimer = window.setTimeout(() => {
      voice.releaseTimer = 0;
      voice.releasing = false;
      voice.inUse = false;
      voice.keyId = null;
    }, RELEASE * 1000 + 30);
  };

  const triggerNote = (id, frequency) => {
    const ctx = audioContextRef.current;
    if (!ctx || !notesBusRef.current || !poolRef.current.length) return;
    if (ctx.state === 'suspended') ctx.resume();

    const params = parametersRef.current;
    const voice = acquireVoice(params);
    if (!voice) return;
    if (voice.releaseTimer) {
      clearTimeout(voice.releaseTimer);
      voice.releaseTimer = 0;
    }

    const now = ctx.currentTime;
    voice.inUse = true;
    voice.releasing = false;
    voice.keyId = id;
    voice.startedAt = now;
    voice.frequency = frequency;

    if (!voice.started) {
      try { voice.osc.start(); } catch (e) {}
      voice.started = true;
    }

    ensureModulators(params);
    applyCarrier(voice, params);
    voice.osc.frequency.cancelScheduledValues(now);
    voice.osc.frequency.setValueAtTime(frequency, now);

    const env = voice.env.gain;
    env.cancelScheduledValues(now);
    env.setValueAtTime(0, now);
    syncPartials(voice, params, frequency, now, false);

    setDepth(voice.amGain, params.amMode === 'on' ? 0.5 : 0, now);
    setDepth(voice.fmGain, params.fmMode === 'on' ? 100 : 0, now);
    setDepth(voice.distortedGain, params.fmMode === 'on' ? 100 * params.distortedFmIntensity : 0, now);
    setDepth(voice.lfoGain, params.lfoMode === 'on' ? 0.5 : 0, now);

    env.linearRampToValueAtTime(Math.max(0, params.volume), now + ATTACK);
  };

  const releaseNote = (id) => {
    const voice = poolRef.current.find((entry) => entry.keyId === id && entry.inUse && !entry.releasing);
    if (voice) releaseVoice(voice);
  };

  const applyAudioParams = () => {
    const ctx = audioContextRef.current;
    if (!ctx || !masterGainRef.current) return;
    const params = parametersRef.current;
    const prev = appliedParamsRef.current;
    const now = ctx.currentTime;
    const glide = (param, value) => {
      if (!param) return;
      param.setTargetAtTime(value, now, 0.02);
    };

    if (prev.volume !== params.volume) glide(masterGainRef.current.gain, params.volume);
    if (prev.lpFrequency !== params.lpFrequency && lowPassRef.current) {
      glide(lowPassRef.current.frequency, params.lpFrequency);
    }
    if (prev.hpFrequency !== params.hpFrequency && highPassRef.current) {
      glide(highPassRef.current.frequency, params.hpFrequency);
    }
    if (bandPassRef.current && (prev.bpFrequency !== params.bpFrequency || prev.bpQ !== params.bpQ)) {
      if (prev.bpFrequency !== params.bpFrequency) glide(bandPassRef.current.frequency, params.bpFrequency);
      if (prev.bpQ !== params.bpQ) glide(bandPassRef.current.Q, params.bpQ);
    }

    const modsChanged = prev.amMode !== params.amMode
      || prev.amFrequency !== params.amFrequency
      || prev.fmMode !== params.fmMode
      || prev.fmFrequency !== params.fmFrequency
      || prev.lfoMode !== params.lfoMode
      || prev.lfoFrequency !== params.lfoFrequency
      || prev.distortedFmIntensity !== params.distortedFmIntensity;

    const toneChanged = prev.waveform !== params.waveform
      || prev.pulseWidth !== params.pulseWidth
      || prev.additiveMode !== params.additiveMode
      || prev.numPartials !== params.numPartials
      || prev.distPartials !== params.distPartials;

    if (prev.additiveMode === 'on' && params.additiveMode !== 'on') {
      poolRef.current.forEach(dropPartials);
    }

    if (toneChanged && params.additiveMode === 'on') {
      const limit = voiceLimit(params);
      poolRef.current.forEach((voice, index) => {
        if (index >= limit && voice.inUse && !voice.releasing) releaseVoice(voice);
      });
    }

    if (modsChanged) {
      ensureModulators(params);
      const mods = modulatorsRef.current;
      if (mods.am && prev.amFrequency !== params.amFrequency) glide(mods.am.frequency, params.amFrequency);
      if (mods.fm && prev.fmFrequency !== params.fmFrequency) glide(mods.fm.frequency, params.fmFrequency);
      if (mods.distorted && prev.fmFrequency !== params.fmFrequency) glide(mods.distorted.frequency, params.fmFrequency);
      if (mods.lfo && prev.lfoFrequency !== params.lfoFrequency) glide(mods.lfo.frequency, params.lfoFrequency);
    }

    if (modsChanged || toneChanged) {
      poolRef.current.forEach((voice) => {
        if (!voice.inUse || voice.releasing) return;
        if (toneChanged) {
          applyCarrier(voice, params);
          syncPartials(voice, params, voice.frequency, now, true);
        }
        if (modsChanged) {
          setDepth(voice.amGain, params.amMode === 'on' ? 0.5 : 0, now);
          setDepth(voice.fmGain, params.fmMode === 'on' ? 100 : 0, now);
          setDepth(voice.distortedGain, params.fmMode === 'on' ? 100 * params.distortedFmIntensity : 0, now);
          setDepth(voice.lfoGain, params.lfoMode === 'on' ? 0.5 : 0, now);
        }
      });
    }

    appliedParamsRef.current = { ...params };
  };

  applyAudioParamsRef.current = applyAudioParams;

  const handleVirtualKeyDown = useCallback((key) => {
    const ctx = audioContextRef.current;
    if (ctx && ctx.state === 'suspended') ctx.resume();
    const virtualKey = `virtual-${key.note}`;
    if (keysDownRef.current.has(virtualKey)) return;
    keysDownRef.current.add(virtualKey);
    triggerNoteRef.current(virtualKey, key.frequency);
  }, []);

  const handleVirtualKeyUp = useCallback((key) => {
    const virtualKey = `virtual-${key.note}`;
    if (!keysDownRef.current.has(virtualKey)) return;
    keysDownRef.current.delete(virtualKey);
    releaseNoteRef.current(virtualKey);
  }, []);

  const handleOctaveDown = () => {
    setOctaveShift((prev) => Math.max(prev - 1, -1));
  };

  const handleOctaveUp = () => {
    setOctaveShift((prev) => Math.min(prev + 1, 1));
  };

  const handleSliderFocus = (sliderName) => {
    focusedSliderRef.current = sliderName;
    setFocusedSlider(sliderName);
  };

  const handleSliderBlur = () => {
    focusedSliderRef.current = null;
    setFocusedSlider(null);
  };

  const handleChangeSliderValue = (sliderName, newValue) => {
    switch (sliderName) {
      case 'numPartials':
        setNumPartials(Math.max(1, Math.min(MAX_PARTIALS, newValue)));
        break;
      case 'distPartials':
        setDistPartials(newValue);
        break;
      case 'amFrequency':
        setAmFrequency(newValue);
        break;
      case 'fmFrequency':
        setFmFrequency(newValue);
        break;
      case 'lfoFrequency':
        setLfoFrequency(newValue);
        break;
      case 'distortedFmIntensity':
        setDistortedFmIntensity(newValue);
        break;
      case 'volume':
        setVolume(newValue);
        break;
      case 'lpFrequency':
        setLpFrequency(newValue);
        break;
      case 'hpFrequency':
        setHpFrequency(newValue);
        break;
      case 'bpFrequency':
        setBpFrequency(newValue);
        break;
      case 'bpQ':
        setBpQ(newValue);
        break;
      default:
        break;
    }
  };

  useEffect(() => {
    return () => {
      poolRef.current.forEach((voice) => {
        if (voice.releaseTimer) clearTimeout(voice.releaseTimer);
        try { voice.osc.stop(); } catch (e) {}
        voice.partials.forEach((partial) => {
          try { partial.osc.stop(); } catch (e) {}
        });
        try { voice.distortedGain && voice.distortedGain.disconnect(); } catch (e) {}
      });
      poolRef.current = [];
      const mods = modulatorsRef.current;
      ['am', 'fm', 'distorted', 'lfo'].forEach((key) => {
        if (!mods[key]) return;
        try { mods[key].stop(); } catch (e) {}
        try { mods[key].disconnect(); } catch (e) {}
      });
      modulatorsRef.current = {};
      if (noiseRef.current) {
        try { noiseRef.current.source.stop(); } catch (e) {}
        try { noiseRef.current.gain.disconnect(); } catch (e) {}
      }
      [notesBusRef, lowPassRef, highPassRef, bandPassRef, wetGainRef, dryGainRef, compressorRef, masterGainRef].forEach((nodeRef) => {
        if (!nodeRef.current) return;
        try { nodeRef.current.disconnect(); } catch (e) {}
      });
    };
  }, []);

  triggerNoteRef.current = triggerNote;
  releaseNoteRef.current = releaseNote;
  arrowKeyRef.current = handleArrowKeyForSlider;

  return (
    <Modal
      ref={windowRef}
      data-app="synth"
      data-window-title="MySynthesizer.exe"
      closeModal={onClose}
      style={{
        width: '750px',
        height: 'auto',
        left: windowOffset.x + nudge.x,
        top: windowOffset.y + nudge.y,
        maxWidth: '95%',
        maxHeight: '95%',
        overflow: 'auto',
        ...arrangedBox(frame),
      }}
      icon={<Mmsys120 variant="32x32_4" />}
      title="MySynthesizer.exe"
    >
      <Container>
        {showKeyboard && (
          <VirtualKeyboard
            keys={shiftedKeys}
            handleVirtualKeyDown={handleVirtualKeyDown}
            handleVirtualKeyUp={handleVirtualKeyUp}
            activeOscillators={EMPTY_ACTIVE_OSCILLATORS} 
            isTwoRows={isTwoRows}
          />
        )}

        <ButtonContainer>
          <ToggleButton
            onClick={handleOctaveDown}
            disabled={octaveShift <= -1}
            title="Shift down by one octave"
            aria-label="Shift down by one octave"
          >
            <FaArrowDown style={{ marginRight: '5px' }} />
            Octave Down
          </ToggleButton>

          <ToggleButton onClick={() => setShowKeyboard(!showKeyboard)}>
            {showKeyboard ? 'Hide Virtual Keyboard' : 'Show Virtual Keyboard'}
          </ToggleButton>

          {showKeyboard && (
            <ToggleButton onClick={() => setIsTwoRows(!isTwoRows)}>
              {isTwoRows ? 'Make One Row' : 'Make Two Rows'}
            </ToggleButton>
          )}

          <ToggleButton
            onClick={handleOctaveUp}
            disabled={octaveShift >= 1}
            title="Shift up by one octave"
            aria-label="Shift up by one octave"
          >
            <FaArrowUp style={{ marginRight: '5px' }} />
            Octave Up
          </ToggleButton>

          <ToggleButton onClick={() => setFiltersEnabled(!filtersEnabled)}>
            {filtersEnabled ? 'Turn Filters Off' : 'Turn Filters On'}
          </ToggleButton>
        </ButtonContainer>

        <Controls
          waveform={waveform}
          setWaveform={setWaveform}
          pulseWidth={pulseWidth}
          setPulseWidth={setPulseWidth}
          additiveMode={additiveMode}
          setAdditiveMode={setAdditiveMode}
          numPartials={numPartials}
          setNumPartials={setNumPartials}
          distPartials={distPartials}
          setDistPartials={setDistPartials}
          amMode={amMode}
          setAmMode={setAmMode}
          amFrequency={amFrequency}
          setAmFrequency={setAmFrequency}
          fmMode={fmMode}
          setFmMode={setFmMode}
          fmFrequency={fmFrequency}
          setFmFrequency={setFmFrequency}
          lfoMode={lfoMode}
          setLfoMode={setLfoMode}
          lfoFrequency={lfoFrequency}
          setLfoFrequency={setLfoFrequency}
          distortedFmIntensity={distortedFmIntensity}
          setDistortedFmIntensity={setDistortedFmIntensity}
          volume={volume}
          setVolume={setVolume}
          lpFrequency={lpFrequency}
          setLpFrequency={setLpFrequency}
          hpFrequency={hpFrequency}
          setHpFrequency={setHpFrequency}
          bpFrequency={bpFrequency}
          setBpFrequency={setBpFrequency}
          bpQ={bpQ}
          setBpQ={setBpQ}
          onSliderFocus={handleSliderFocus}
          onSliderBlur={handleSliderBlur}
          onChangeSliderValue={handleChangeSliderValue}
        />

        <Instructions>
          Press keys (Z, S, X, D, C, V, G, B, H, N, J, M, Q, 2, W, 3, E, R, 5, T, 6, Y, 7, U, I) to play notes.
          <br />
          Click and hold on a slider to focus it. While focused, use Up/Down arrow keys to change its value.
        </Instructions>
      </Container>
    </Modal>
  );
};

export default Synth;