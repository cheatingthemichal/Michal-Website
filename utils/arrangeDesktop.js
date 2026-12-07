// Slide open windows off the icons without changing their size.
// On a laptop they spread across the whole desktop so the right side is used
// and they overlap only where a window would otherwise hang off the screen.
// On a phone the readme sits in the top-right and may be clipped, which
// leaves the bottom free for the other windows.
const GAP = 10;
const PEEK = 36;

const intersects = (a, b) => (
  a.x < b.x + b.w
  && a.x + a.w > b.x
  && a.y < b.y + b.h
  && a.y + a.h > b.y
);

const overlapArea = (a, b) => {
  const width = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (width <= 0 || height <= 0) return 0;
  return width * height;
};

const offscreenArea = (box, bounds) => {
  const width = Math.min(box.x + box.w, bounds.right) - Math.max(box.x, bounds.left);
  const height = Math.min(box.y + box.h, bounds.bottom) - Math.max(box.y, bounds.top);
  const visible = Math.max(0, width) * Math.max(0, height);
  return Math.max(0, box.w * box.h - visible);
};

const hitsIcons = (box, obstacle) => {
  if (!obstacle) return false;
  return intersects(box, {
    x: obstacle.left,
    y: obstacle.top,
    w: obstacle.right - obstacle.left,
    h: obstacle.bottom - obstacle.top,
  });
};

const titleStrip = (box) => ({
  x: box.x,
  y: box.y,
  w: Math.min(box.w, 220),
  h: PEEK,
});

const separationOf = (box, placed) => {
  if (!placed.length) return 0;
  return Math.min(...placed.map((other) => {
    const dx = Math.max(0, Math.max(other.x - (box.x + box.w), box.x - (other.x + other.w)));
    const dy = Math.max(0, Math.max(other.y - (box.y + box.h), box.y - (other.y + other.h)));
    return dx + dy;
  }));
};

const better = (score, best) => {
  if (!best) return true;
  for (let i = 0; i < score.length; i += 1) {
    if (score[i] !== best[i]) return score[i] < best[i];
  }
  return false;
};

const iconEdges = (bounds, obstacle) => ({
  right: obstacle ? obstacle.right + GAP : bounds.left,
  bottom: obstacle ? obstacle.bottom + GAP : bounds.top,
});

const placeBox = (item, x, y, bounds) => {
  let nx = x;
  let ny = y;
  const fitsW = item.width <= bounds.right - bounds.left + 1;
  const fitsH = item.height <= bounds.bottom - bounds.top + 1;
  if (fitsW) {
    nx = Math.min(Math.max(nx, bounds.left), bounds.right - item.width);
  }
  if (fitsH) {
    ny = Math.min(Math.max(ny, bounds.top), bounds.bottom - item.height);
  } else {
    ny = Math.min(Math.max(ny, bounds.top), Math.max(bounds.top, bounds.bottom - PEEK));
  }
  return {
    x: Math.round(nx),
    y: Math.round(ny),
    w: item.width,
    h: item.height,
  };
};

const scoreOf = (box, placed, bounds) => {
  const coveredTitles = placed.reduce((sum, other) => sum + overlapArea(box, titleStrip(other)), 0);
  const overlap = placed.reduce((sum, other) => sum + overlapArea(box, other), 0);
  return [
    offscreenArea(box, bounds),
    coveredTitles,
    overlap,
    -separationOf(box, placed),
    box.y,
    box.x,
  ];
};

const candidatesFor = (item, placed, bounds, edges) => {
  const spots = [
    { x: edges.right, y: bounds.top },
    { x: bounds.right - item.width, y: bounds.top },
    { x: edges.right, y: bounds.bottom - item.height },
    { x: bounds.right - item.width, y: bounds.bottom - item.height },
    { x: bounds.left, y: edges.bottom },
    { x: bounds.right - item.width, y: edges.bottom },
  ];
  placed.forEach((other) => {
    spots.push(
      { x: other.x + other.w + GAP, y: other.y },
      { x: other.x - item.width - GAP, y: other.y },
      { x: other.x, y: other.y + other.h + GAP },
      { x: bounds.right - item.width, y: other.y },
      { x: other.x, y: other.y + PEEK },
      { x: edges.right, y: other.y + PEEK },
    );
  });
  return spots;
};

const chooseSpot = (item, placed, bounds, obstacle) => {
  const edges = iconEdges(bounds, obstacle);
  let best = null;
  let bestScore = null;

  candidatesFor(item, placed, bounds, edges).forEach((spot) => {
    let box = placeBox(item, spot.x, spot.y, bounds);
    if (hitsIcons(box, obstacle)) {
      box = { ...box, x: Math.round(edges.right) };
      if (hitsIcons(box, obstacle)) return;
    }
    const score = scoreOf(box, placed, bounds);
    if (better(score, bestScore)) {
      best = box;
      bestScore = score;
    }
  });

  if (best) return best;
  return {
    x: Math.round(edges.right),
    y: Math.round(bounds.top),
    w: item.width,
    h: item.height,
  };
};

const placeInOrder = (items, bounds, obstacle) => {
  const order = items
    .map((item, index) => ({ ...item, index }))
    .sort((a, b) => (b.width * b.height) - (a.width * a.height));
  const placed = new Array(items.length);
  const boxes = [];
  order.forEach((item) => {
    const box = chooseSpot(item, boxes, bounds, obstacle);
    placed[item.index] = box;
    boxes.push(box);
  });
  return placed;
};

// Top-right, and only on a phone the right edge may hang off so the other
// windows can use the bottom. The left edge stays clear of the icons.
const placeMobileReadme = (item, bounds, edges) => {
  const room = bounds.right - edges.right;
  const x = item.width <= room
    ? bounds.right - item.width
    : edges.right;
  return {
    x: Math.round(x),
    y: Math.round(bounds.top),
    w: item.width,
    h: item.height,
  };
};

// How far the synth climbs over the music window, and how much of the
// synth (title plus the top of the keys) stays visible above the map.
const SYNTH_OVER_MUSIC = 44;
const SYNTH_REVEAL = 148;

// Pack from the top. The synth covers a little of the music window, and
// the map starts lower so the keyboard is not hidden behind the map title.
const stackTops = (items, top, bottom) => {
  if (!items.length) return [];
  const maxTitle = bottom - PEEK;
  const ys = [];
  items.forEach((item, index) => {
    let here = top;
    if (index > 0) {
      const prev = items[index - 1];
      const prevY = ys[index - 1];
      if (prev.id === 'music' && item.id === 'synth') {
        here = prevY + prev.height - SYNTH_OVER_MUSIC;
      } else if (prev.id === 'synth') {
        here = prevY + SYNTH_REVEAL;
      } else {
        const packed = prevY + prev.height + GAP;
        here = packed <= maxTitle ? packed : prevY + PEEK;
      }
      here = Math.max(here, prevY + PEEK);
    }
    if (here > maxTitle) here = maxTitle;
    ys.push(Math.round(here));
  });
  return ys;
};

const placeMobile = (items, bounds, obstacle) => {
  const edges = iconEdges(bounds, obstacle);
  const placed = new Array(items.length);
  const readmeIndex = items.findIndex((item) => item.id === 'readme');
  let below = edges.bottom;

  if (readmeIndex >= 0) {
    const box = placeMobileReadme(items[readmeIndex], bounds, edges);
    placed[readmeIndex] = box;
    below = Math.max(below, box.y + box.h + GAP);
  }

  const rest = items
    .map((item, index) => ({ ...item, index }))
    .filter((item) => item.index !== readmeIndex);
  const rank = { music: 0, synth: 1, map: 2 };
  rest.sort((a, b) => (rank[a.id] ?? 9) - (rank[b.id] ?? 9));
  const top = Math.min(below, bounds.bottom - PEEK);
  stackTops(rest, top, bounds.bottom).forEach((y, index) => {
    const item = rest[index];
    const x = y + 1 >= edges.bottom ? bounds.left : edges.right;
    placed[item.index] = {
      x: Math.round(x),
      y,
      w: item.width,
      h: item.height,
    };
  });
  return placed;
};

export const planWindowLayout = (items, bounds, obstacle, options = {}) => {
  if (!items.length) return [];
  if (options.mobile) return placeMobile(items, bounds, obstacle);
  return placeInOrder(items, bounds, obstacle);
};

export default planWindowLayout;
