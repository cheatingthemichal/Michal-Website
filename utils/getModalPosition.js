// utils/getModalPosition.js
const getModalPosition = (modalType, width, height) => {
  const modalWidth = 300;
  const modalHeight = 200;

  // The synth window is 750px (or 95vw), not the 300px used below.
  // Center that real width; the old "width - 600" offset shoved it off-center.
  if (modalType === 'Synth' && width > 0) {
    const synthWidth = Math.min(750, width * 0.95);
    return {
      x: Math.max(Math.round((width - synthWidth) / 2), 0),
      y: width < 700 ? 12 : 70,
    };
  }

  const positions = {
    ReadMe: {
      // The other desktop windows open on the left and center. Keep this
      // file in the open area on the right. Phones use the centered layout below.
      x: Math.max(width - 350 - 24, 24),
      y: 48,
    },
    Music: {
      x: 50,
      y: 100,
    },
    Synth: {
      x: width - modalWidth - 300,
      y: 70,
    },
    Map: {
      x: 50,
      y: Math.max(height - 620, 40),
    },
  };

  // Phone: center each window on its real width so the close button stays
  // on screen, and keep the title bars stepped instead of stacked.
  if (width < 700) {
    const mobileLayouts = {
      ReadMe: { width: 350, maxRatio: 0.9, y: 48 },
      Music: { width: 400, maxRatio: 0.9, y: 84 },
      Map: { width: 750, maxRatio: 0.95, y: 120 },
    };
    const layout = mobileLayouts[modalType];
    if (layout) {
      const usedWidth = Math.min(layout.width, width * layout.maxRatio);
      return {
        x: Math.max(Math.round((width - usedWidth) / 2), 0),
        y: layout.y,
      };
    }
  }

  return positions[modalType] || {
    x: Math.max((width - modalWidth) / 2, 10),
    y: Math.max((height - modalHeight) / 2, 10),
  };
};

export default getModalPosition;
