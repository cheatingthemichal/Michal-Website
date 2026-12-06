// components/styles.js
import styled from 'styled-components';
import { Button } from '@react95/core';

export const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  font-size: 12px;
`;

export const ControlRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

export const Label = styled.label`
  flex: 1;
  margin-right: 10px;
`;

export const RangeContainer = styled.div`
  flex: 2;
  display: flex;
  align-items: center;
  gap: 10px;
`;

export const RadioGroup = styled.div`
  display: flex;
  gap: 10px;
`;

export const ButtonGroup = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-width: 100%;

  @media (max-width: 600px) {
    max-width: 200px;
  }
`;

export const StyledButton = styled(Button)`
  flex: 1 0 calc(16.666% - 5px);
  min-width: 60px;

  @media (max-width: 600px) {
    flex: 1 0 calc(50% - 5px);
  }
`;

export const ScrollHintRow = styled.div`
  width: 100%;
  max-width: 770px;
  margin: 0 auto 6px;
  display: flex;
  align-items: stretch;
  gap: 6px;
`;

export const ScrollHintButton = styled.button`
  flex: 0 0 auto;
  min-width: 36px;
  min-height: 36px;
  padding: 0 8px;
  font-size: 16px;
  line-height: 1;
  background: #c0c0c0;
  color: #000;
  border-top: 2px solid #fff;
  border-left: 2px solid #fff;
  border-right: 2px solid #404040;
  border-bottom: 2px solid #404040;
  cursor: pointer;

  &:active {
    border-top: 2px solid #404040;
    border-left: 2px solid #404040;
    border-right: 2px solid #fff;
    border-bottom: 2px solid #fff;
  }
`;

export const ScrollHint = styled.div`
  flex: 1;
  min-height: 36px;
  cursor: ew-resize;
  user-select: none;
  touch-action: none;
  background: #c0c0c0;
  border-top: 2px solid #808080;
  border-left: 2px solid #808080;
  border-right: 2px solid #fff;
  border-bottom: 2px solid #fff;
  background-image: repeating-linear-gradient(
    90deg,
    #c0c0c0,
    #c0c0c0 3px,
    #9a9a9a 3px,
    #9a9a9a 4px
  );
  background-position: center;
  background-size: 48px 14px;
  background-repeat: no-repeat;
`;

export const VirtualKeyboardContainer = styled.div`
  width: 100%;
  max-width: 770px;
  margin: 0 auto;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  justify-content: safe center;
  user-select: none;
  position: relative;
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-x: contain;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
    height: 0;
  }
`;

export const WhiteKeysRow = styled.div`
  display: flex;
  margin-bottom: 5px;
`;

export const WhiteKeyStyled = styled.div`
  width: 40px;
  height: 200px;
  background: white;
  border: 1px solid black;
  border-radius: 4px;
  position: relative;
  box-shadow: ${({ active }) => (active ? 'inset 0px 0px 5px #000' : 'none')};
  cursor: pointer;
  touch-action: manipulation;
  margin: 0 2px;

  @media (pointer: coarse) {
    touch-action: none;
  }

  @media (max-width: 600px) {
    width: 30px;
  }
`;

export const BlackKeyStyled = styled.div`
  width: 25px;
  height: 120px;
  background: black;
  border: 1px solid #333;
  border-radius: 4px;
  position: absolute;
  z-index: 2;
  touch-action: manipulation;
  cursor: pointer;

  @media (pointer: coarse) {
    touch-action: none;
  }
  box-shadow: ${({ active }) => (active ? 'inset 0px 0px 5px #fff' : 'none')};
  
  @media (max-width: 600px) {
    width: 20px;
  }
`;

export const OctaveContainer = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
`;

export const Instructions = styled.div`
  margin-top: 10px;
  font-size: 12px;
  color: #555;
`;