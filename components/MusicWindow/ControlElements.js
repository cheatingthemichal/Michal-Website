// src/components/MusicWindow/ControlElements.js
import React, { useRef, useEffect, useCallback, useState } from 'react';
import { RadioButton, Button, Range } from '@react95/core';
import { Mspaint, Time, Sndrec3210 } from '@react95/icons';
import styled from 'styled-components';
import useIsMobile from '../../hooks/useIsMobile'; // Adjust the path as necessary

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 4px; /* Reduced padding */
  font-size: 12px;
`;

const TopRow = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  margin-top: -5px; /* Adjusted to remove top whitespace */
`;

const ButtonColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
`;

const NowPlayingAndSeekRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex-grow: 1;
`;

const ControlColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex-grow: 1;
`;

const ControlRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Label = styled.label`
  cursor: pointer;
  margin: 0;
`;

const InlineControls = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between; /* Changed from center to space-between */
  gap: 20px; /* Adjusted gap to accommodate the new slider */
  width: 100%;
`;

const ButtonGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const ButtonLabel = styled.span`
  display: block;
  text-align: center;
  white-space: pre-line;
`;

const CustomButton = styled(Button)`
  text-align: center;
  display: inline-block;
  margin: 1;
  width: 90px;
  height: 40px;
  padding: 0; 
  line-height: normal;
  white-space: pre-line;
`;

const PlayPauseButton = styled.div`
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  margin-right: 8px;
`;

const PlayIcon = styled.div`
  width: 0;
  height: 0;
  border-left: 12px solid black;
  border-top: 6px solid transparent;
  border-bottom: 6px solid transparent;
`;

const PauseIcon = styled.div`
  width: 12px;
  height: 12px;
  background-color: black;
`;

const ControlElements = ({
  fileName,
  onFileChange,
  handleOpenAlert,
  handleMemoryChange,
  visualizerInFront,
  onVisualizerLayerChange,
  handleTauChange,
  handleNormChange,
  handleFFTSizeChange,
  handlePlay,
  handlePause,
  handleSeek,
  handleSpeedChange,
  handleColorChange,
  handleVolumeChange, // Volume handler
  currentTime,
  duration,
  isPlaying,
  setIsPlaying
}) => {
  const fileInputRef = useRef(null);
  const [seekValue, setSeekValue] = useState(0);
  const [speedValue, setSpeedValue] = useState(1);
  const [volumeValue, setVolumeValue] = useState(0.5); // Volume state
  const isMobile = useIsMobile(768); // Using the custom hook with 768px breakpoint

  const handleChooseFileClick = () => {
    fileInputRef.current.click();
  };

  const togglePlayPause = () => {
    if (isPlaying) {
      handlePause();
    } else {
      handlePlay();
    }
    setIsPlaying(!isPlaying);
  };

  useEffect(() => {
    // Map currentTime to a percentage
    // (Assuming duration is not zero)
    if (duration > 0) {
      setSeekValue((currentTime / duration) * 100);
    }
  }, [currentTime, duration]);

  const handleSeekChange = (e) => {
    const value = parseInt(e.target.value, 10);
    setSeekValue(value);
    handleSeek(value);
  };

  const handleSpeedSliderChange = (e) => {
    const value = parseFloat(e.target.value);
    setSpeedValue(value);
    handleSpeedChange(value);
  };

  // Handler for volume slider
  const handleVolumeSliderChange = (e) => {
    const value = parseFloat(e.target.value);
    setVolumeValue(value);
    handleVolumeChange(value);
  };

  return (
    <Container>
      <TopRow>
        <ButtonColumn>
          <CustomButton onClick={handleOpenAlert}>
            <ButtonLabel>Choose</ButtonLabel>
            <ButtonLabel>Song</ButtonLabel>
          </CustomButton>
          <CustomButton onClick={handleChooseFileClick}>
            <ButtonLabel>Choose{"\n"}Local File</ButtonLabel>
          </CustomButton>
          <input
            type="file"
            id="input"
            accept="audio/*"
            ref={fileInputRef}
            style={{ display: 'none' }}
            onChange={onFileChange}
          />
        </ButtonColumn>
        <NowPlayingAndSeekRow>
          <div>{fileName && <p>Now Playing: {fileName}</p>}</div>
          <ControlRow>
            <PlayPauseButton onClick={togglePlayPause}>
              {isPlaying ? <PauseIcon /> : <PlayIcon />}
            </PlayPauseButton>
            <Range
              id="seek"
              min={0}
              max={100}
              value={seekValue}
              onChange={handleSeekChange}
            />
          </ControlRow>
          <ControlRow>
          {!isMobile && (
            <>
              <Time variant="16x16_4" />
                <Range
                  id="speed"
                  min={0.1}
                  max={2}
                  step={0.1}
                  value={speedValue}
                  onChange={handleSpeedSliderChange}
                />
              </>
            )}
            <Mspaint variant="16x16_4" />
            <Range
              id="color"
              min={0}
              max={1}
              step={0.1}
              defaultValue={1}
              onChange={(e) => {
                const value = parseFloat(e.target.value);
                handleColorChange(value);
              }}
            />
          </ControlRow>
        </NowPlayingAndSeekRow>
      </TopRow>

      <ControlColumn style={{ marginBottom: '-10px' }}> {/* Adjusted to remove bottom whitespace */}
        <ControlRow>
          {!isMobile && (
            <>
              <Sndrec3210 variant="16x16_4" />
              <Range
                id="volume"
                min={0}
                max={1}
                step={0.1}
                value={volumeValue}
                onChange={handleVolumeSliderChange}
                style={{ width: '100px' }} // Adjust width as needed
              />
            </>
          )}
          <Label>H </Label>
          <Range
            id="norm"
            min={10}
            max={300}
            defaultValue={90}
            onChange={(e) => {
              const value = parseInt(e.target.value, 10);
              handleNormChange(value);
            }}
          />
        </ControlRow>

        <ControlRow>
          <Label>N </Label>
          <Range
            id="fft"
            min={0}
            max={8}
            defaultValue={6}
            style={{ flex: 1 }}
            onChange={(e) => {
              const value = [32, 64, 128, 256, 512, 1024, 2048, 4096, 8192][e.target.value];
              handleFFTSizeChange(value);
            }}
          />
          <Label>&Tau; </Label>
          <Range
            id="tau"
            min={1}
            max={10}
            defaultValue={5}
            style={{ flex: 1 }}
            onChange={(e) => {
              const value = parseInt(e.target.value, 10);
              handleTauChange(value);
            }}
          />
        </ControlRow>

        <InlineControls>
          <ButtonGroup>
            <RadioButton
              id="off"
              name="memory"
              value="off"
              defaultChecked
              onChange={(e) => handleMemoryChange(e.target.value)}
            />
            <Label htmlFor="off">clean</Label>
            <RadioButton
              id="on"
              name="memory"
              value="on"
              onChange={(e) => handleMemoryChange(e.target.value)}
            />
            <Label htmlFor="on">memory</Label>
          </ButtonGroup>
          <ButtonGroup>
            <RadioButton
              id="viz-back"
              name="vizLayer"
              value="back"
              checked={!visualizerInFront}
              onChange={() => onVisualizerLayerChange(false)}
            />
            <Label htmlFor="viz-back">back</Label>
            <RadioButton
              id="viz-front"
              name="vizLayer"
              value="front"
              checked={!!visualizerInFront}
              onChange={() => onVisualizerLayerChange(true)}
            />
            <Label htmlFor="viz-front">front</Label>
          </ButtonGroup>
        </InlineControls>
      </ControlColumn>
    </Container>
  );
};

export default ControlElements;
