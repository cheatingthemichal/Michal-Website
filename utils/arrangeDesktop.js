// Pack open windows into the desktop so they stay on screen, avoid the
// icon column when there is room, and do not cover one another.
const GAP = 10;
const MIN_W = 168;
const MIN_H = 112;
const RELAX_W = 132;
const RELAX_H = 88;

const widthOf = (region) => region.right - region.left;
const heightOf = (region) => region.bottom - region.top;

const scoreOf = (placed, items) => placed.reduce((sum, box, index) => {
  const item = items[index];
  if (!item.width || !item.height) return sum;
  return sum + Math.min(box.w / item.width, box.h / item.height);
}, 0);

const iconSafeRegions = (bounds, obstacle) => {
  if (!obstacle) return [];
  const right = {
    left: obstacle.right + GAP,
    top: bounds.top,
    right: bounds.right,
    bottom: bounds.bottom,
  };
  const below = {
    left: bounds.left,
    top: obstacle.bottom + GAP,
    right: bounds.right,
    bottom: bounds.bottom,
  };
  return [right, below].filter((region) => widthOf(region) >= RELAX_W && heightOf(region) >= RELAX_H);
};

// Natural sizes on one shelf. Returns null when a window would have to shrink
// or leave the region — the grid packer handles that case.
const packShelf = (region, items) => {
  const maxW = widthOf(region);
  const maxH = heightOf(region);
  if (maxW < MIN_W || maxH < MIN_H) return null;

  let x = 0;
  let y = 0;
  let rowH = 0;
  const placed = [];

  for (const item of items) {
    const w = item.width;
    const h = item.height;
    if (w > maxW + 0.5 || h > maxH + 0.5) return null;
    if (x > 0 && x + w > maxW + 0.5) {
      x = 0;
      y += rowH + GAP;
      rowH = 0;
    }
    if (y + h > maxH + 0.5) return null;
    placed.push({
      x: Math.round(region.left + x),
      y: Math.round(region.top + y),
      w: Math.round(w),
      h: Math.round(h),
    });
    x += w + GAP;
    rowH = Math.max(rowH, h);
  }

  return placed;
};

const packGrid = (region, items, minW, minH) => {
  const regionW = widthOf(region);
  const regionH = heightOf(region);
  const count = items.length;
  if (!count || regionW < minW || regionH < minH) return null;

  let best = null;
  for (let cols = 1; cols <= count; cols += 1) {
    const rows = Math.ceil(count / cols);
    const cellW = (regionW - GAP * (cols - 1)) / cols;
    const cellH = (regionH - GAP * (rows - 1)) / rows;
    if (cellW < minW || cellH < minH) continue;

    const stepX = Math.floor(cellW) + GAP;
    const stepY = Math.floor(cellH) + GAP;
    const placed = items.map((item, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      return {
        x: Math.round(region.left + col * stepX),
        y: Math.round(region.top + row * stepY),
        w: Math.round(Math.min(item.width, Math.floor(cellW))),
        h: Math.round(Math.min(item.height, Math.floor(cellH))),
      };
    });
    const score = scoreOf(placed, items);
    if (!best || score > best.score) best = { placed, score };
  }

  return best ? compact(best.placed, items, region) : null;
};

// Equal cells leave empty bands when a row's windows are shorter than the
// cell. Pull each row up under the one above it, and give leftover height
// back to windows that were shortened.
const compact = (placed, items, region) => {
  const groups = new Map();
  placed.forEach((box, index) => {
    const key = box.y;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(index);
  });

  const rows = [...groups.keys()].sort((a, b) => a - b).map((key) => {
    const indexes = groups.get(key).sort((a, b) => placed[a].x - placed[b].x);
    const used = Math.max(...indexes.map((index) => placed[index].h));
    const want = Math.max(...indexes.map((index) => items[index].height));
    return { indexes, used, want };
  });

  const gapSum = GAP * Math.max(rows.length - 1, 0);
  let leftover = Math.floor(heightOf(region) - gapSum - rows.reduce((sum, row) => sum + row.used, 0));
  if (leftover > 1) {
    const needy = rows.filter((row) => row.want > row.used + 1);
    const deficit = needy.reduce((sum, row) => sum + (row.want - row.used), 0);
    needy.forEach((row) => {
      const extra = deficit > 0 ? Math.floor(leftover * (row.want - row.used) / deficit) : 0;
      row.used = Math.min(row.want, row.used + extra);
    });
  }

  const next = placed.map((box) => ({ ...box }));
  let y = region.top;
  rows.forEach((row) => {
    let x = region.left;
    row.indexes.forEach((index) => {
      next[index] = {
        ...next[index],
        x: Math.round(x),
        y: Math.round(y),
        h: Math.round(Math.min(items[index].height, row.used)),
      };
      x += next[index].w + GAP;
    });
    y += row.used + GAP;
  });

  const inside = next.every((box) => (
    box.x >= region.left - 1
    && box.y >= region.top - 1
    && box.x + box.w <= region.right + 1
    && box.y + box.h <= region.bottom + 1
  ));
  return inside ? next : placed;
};

const stack = (region, items) => {
  const regionW = Math.max(widthOf(region), 80);
  const regionH = Math.max(heightOf(region), 72);
  const slotH = Math.max(
    72,
    Math.floor((regionH - GAP * (items.length - 1)) / items.length),
  );
  return items.map((item, index) => ({
    x: Math.round(region.left),
    y: Math.round(region.top + index * (slotH + GAP)),
    w: Math.round(Math.min(item.width, regionW)),
    h: Math.round(Math.min(item.height, slotH)),
  }));
};

const shrinkHeightsToFit = (region, items) => {
  const maxH = heightOf(region);
  const floors = items.map((item) => (
    item.lockSize ? Math.min(item.height, 240) : Math.min(item.height, RELAX_H)
  ));
  const gapSum = GAP * Math.max(items.length - 1, 0);
  const floorSum = floors.reduce((sum, height) => sum + height, 0) + gapSum;
  if (floorSum > maxH + 0.5) return null;

  const naturalSum = items.reduce((sum, item) => sum + item.height, 0) + gapSum;
  if (naturalSum <= maxH + 0.5) return items;

  const extra = naturalSum - floorSum;
  const room = maxH - floorSum;
  return items.map((item, index) => {
    const floor = floors[index];
    const share = extra > 0 ? (item.height - floor) / extra : 0;
    return { ...item, height: Math.round(floor + room * share) };
  });
};

const leftoverRegions = (region, placed) => {
  const rightEdge = Math.max(...placed.map((box) => box.x + box.w));
  const bottomEdge = Math.max(...placed.map((box) => box.y + box.h));
  const right = {
    left: rightEdge + GAP,
    top: region.top,
    right: region.right,
    bottom: region.bottom,
  };
  const below = {
    left: region.left,
    top: bottomEdge + GAP,
    right: region.right,
    bottom: region.bottom,
  };
  return [right, below].filter((spot) => widthOf(spot) >= RELAX_W && heightOf(spot) >= RELAX_H);
};

// Keep lockSize windows (the synth on a laptop) at their real width so the
// keyboard does not collapse into the scrolling phone layout. Other windows
// use whatever space is left.
const layoutLocked = (region, items) => {
  const lockedIdx = [];
  const flexIdx = [];
  items.forEach((item, index) => (item.lockSize ? lockedIdx : flexIdx).push(index));
  if (!lockedIdx.length) return null;
  if (lockedIdx.some((index) => items[index].width > widthOf(region) + 0.5)) return null;

  const locked = lockedIdx.map((index) => items[index]);
  let placedLocked = packShelf(region, locked);
  if (!placedLocked) {
    const shrunk = shrinkHeightsToFit(region, locked);
    if (!shrunk) return null;
    placedLocked = packShelf(region, shrunk);
    if (!placedLocked) return null;
  }

  const placed = new Array(items.length);
  lockedIdx.forEach((index, slot) => {
    placed[index] = placedLocked[slot];
  });
  if (!flexIdx.length) return placed;

  const flex = flexIdx.map((index) => items[index]);
  let best = null;
  leftoverRegions(region, placedLocked).forEach((spot) => {
    const packed = packShelf(spot, flex)
      || packGrid(spot, flex, MIN_W, MIN_H)
      || packGrid(spot, flex, RELAX_W, RELAX_H);
    if (!packed) return;
    const score = scoreOf(packed, flex);
    if (!best || score > best.score) best = { packed, score };
  });
  if (!best) return null;

  flexIdx.forEach((index, slot) => {
    placed[index] = best.packed[slot];
  });
  return placed;
};

const packFlexible = (region, items) => (
  packGrid(region, items, MIN_W, MIN_H)
  || packGrid(region, items, RELAX_W, RELAX_H)
);

export const planWindowLayout = (items, bounds, obstacle) => {
  if (!items.length) return [];

  const regions = [...iconSafeRegions(bounds, obstacle), bounds];

  for (const region of regions) {
    const shelf = packShelf(region, items);
    if (shelf) return shelf;
  }

  for (const region of regions) {
    const locked = layoutLocked(region, items);
    if (locked) return locked;
  }

  for (const region of regions) {
    const packed = packFlexible(region, items);
    if (packed) return packed;
  }

  return stack(bounds, items);
};

export default planWindowLayout;
