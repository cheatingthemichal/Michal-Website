// Named peaks come from static GeoNames tiles in /peaks.
// Unnamed high points are local maxima on cached SRTM terrain tiles.

export const TOP_N_DEFAULT = 5;
export const TOP_N_MIN = 1;
export const TOP_N_MAX = 100;

/** @deprecated use TOP_N_DEFAULT — kept so older imports keep working */
export const TOP_N = TOP_N_DEFAULT;

function clampTopN(n) {
  const value = Number(n);
  if (!Number.isFinite(value)) return TOP_N_DEFAULT;
  return Math.min(TOP_N_MAX, Math.max(TOP_N_MIN, Math.round(value)));
}

const memory = new Map();
let dbPromise = null;
let manifestPromise = null;

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const request = indexedDB.open('mountain-finder', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('kv');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
  return dbPromise;
}

function asFloat32(value) {
  if (value instanceof Float32Array) return value;
  if (value instanceof ArrayBuffer) return new Float32Array(value);
  if (ArrayBuffer.isView(value)) {
    return new Float32Array(value.buffer, value.byteOffset, value.byteLength / 4);
  }
  return null;
}

async function cacheGet(key) {
  if (memory.has(key)) return memory.get(key);
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction('kv', 'readonly');
    const request = tx.objectStore('kv').get(key);
    request.onsuccess = () => {
      if (request.result !== undefined) memory.set(key, request.result);
      resolve(request.result ?? null);
    };
    request.onerror = () => resolve(null);
  });
}

async function cacheSet(key, value) {
  memory.set(key, value);
  const db = await openDb();
  if (!db) return;
  await new Promise((resolve) => {
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export function loadManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch('/peaks/manifest.json').then((res) => {
      if (!res.ok) throw new Error('Peak maps are missing from this site.');
      return res.json();
    });
  }
  return manifestPromise;
}

function tileIdsForCircle(lat, lon, radiusM, tileDeg, available) {
  const dLat = (radiusM / 6371000) * (180 / Math.PI);
  const cos = Math.cos((lat * Math.PI) / 180);
  const dLon = cos > 0.01 ? dLat / cos : 180;
  const south = lat - dLat;
  const north = lat + dLat;
  const ids = new Set();

  const consider = (west, east) => {
    const y0 = Math.floor((clamp(south, -90, 89.999999) + 90) / tileDeg);
    const y1 = Math.floor((clamp(north, -90, 89.999999) + 90) / tileDeg);
    const x0 = Math.floor((clamp(west, -180, 179.999999) + 180) / tileDeg);
    const x1 = Math.floor((clamp(east, -180, 179.999999) + 180) / tileDeg);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const id = `${y}_${x}`;
        if (available.has(id)) ids.add(id);
      }
    }
  };

  if (dLon >= 180) {
    consider(-180, 180);
  } else {
    const west = lon - dLon;
    const east = lon + dLon;
    if (west < -180) {
      consider(west + 360, 180);
      consider(-180, east);
    } else if (east > 180) {
      consider(west, 180);
      consider(-180, east - 360);
    } else {
      consider(west, east);
    }
  }
  return [...ids];
}

async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

function isAbort(error) {
  return error?.name === 'AbortError';
}

async function fetchJson(url, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

function withTimeout(signal, ms) {
  if (!ms) return { signal, cancel: () => {} };
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), ms);
  return {
    signal: controller.signal,
    cancel: () => {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    },
  };
}

async function loadNamedPeaks(lat, lon, radiusM, signal, onStatus) {
  const manifest = await loadManifest();
  const available = new Set(manifest.tiles || []);
  const ids = tileIdsForCircle(lat, lon, radiusM, manifest.tileDeg, available);
  const version = manifest.version || 1;
  let done = 0;
  const tiles = await pool(ids, 6, async (id) => {
    const key = `peaks:v${version}:${id}`;
    let rows = await cacheGet(key);
    if (!rows) {
      rows = await fetchJson(`/peaks/t/${id}.json`, signal);
      await cacheSet(key, rows);
    }
    done += 1;
    if (onStatus) onStatus(`Loading peak maps… ${done}/${ids.length}`);
    return rows;
  });

  const peaks = [];
  for (const rows of tiles) {
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const [name, plat, plon, elevation] = row;
      const distance = haversineMeters(lat, lon, plat, plon);
      if (distance > radiusM) continue;
      peaks.push({
        id: `gn_${plat}_${plon}`,
        name: name || 'Unnamed peak',
        lat: plat,
        lon: plon,
        elevation,
        distance,
        source: 'geonames',
      });
    }
  }
  peaks.sort((a, b) => b.elevation - a.elevation || a.distance - b.distance);
  return peaks;
}

function chooseZoom(radiusM) {
  const diameterKm = (radiusM / 1000) * 2;
  let zoom = 10;
  while (zoom > 5) {
    const tileKm = 40075 / 2 ** zoom;
    if (diameterKm / tileKm <= 5.5) break;
    zoom -= 1;
  }
  return zoom;
}

function lonToTileX(lon, zoom) {
  const n = 2 ** zoom;
  let x = Math.floor(((lon + 180) / 360) * n);
  if (x < 0) x = 0;
  if (x >= n) x = n - 1;
  return x;
}

function latToTileY(lat, zoom) {
  const n = 2 ** zoom;
  const rad = clamp(lat, -85.05, 85.05) * (Math.PI / 180);
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
  return clamp(y, 0, n - 1);
}

function tilePixelToLatLon(zoom, tileX, tileY, px, py, size = 256) {
  const n = 2 ** zoom;
  const lon = ((tileX + (px + 0.5) / size) / n) * 360 - 180;
  const merc = Math.PI * (1 - (2 * (tileY + (py + 0.5) / size)) / n);
  const lat = (180 / Math.PI) * Math.atan(Math.sinh(merc));
  return [lat, lon];
}

function tilesForBounds(south, west, north, east, zoom) {
  const n = 2 ** zoom;
  const y0 = latToTileY(north, zoom);
  const y1 = latToTileY(south, zoom);
  const tiles = [];
  const addSpan = (w, e) => {
    const x0 = lonToTileX(w, zoom);
    const x1 = lonToTileX(e, zoom);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        tiles.push({ x: ((x % n) + n) % n, y });
      }
    }
  };
  if (east - west >= 360 || west < -180 || east > 180) {
    if (east - west >= 360) addSpan(-180, 179.9);
    else if (west < -180) {
      addSpan(west + 360, 180);
      addSpan(-180, Math.min(east, 180));
    } else {
      addSpan(Math.max(west, -180), 180);
      addSpan(-180, east - 360);
    }
  } else {
    addSpan(west, east);
  }
  const unique = [];
  const seen = new Set();
  for (const tile of tiles) {
    const key = `${tile.x}_${tile.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(tile);
  }
  return unique;
}

function boundsForCircle(lat, lon, radiusM) {
  const dLat = (radiusM / 6371000) * (180 / Math.PI);
  const cos = Math.cos((lat * Math.PI) / 180);
  const dLon = cos > 0.01 ? dLat / cos : 180;
  return {
    south: lat - dLat,
    north: lat + dLat,
    west: lon - dLon,
    east: lon + dLon,
  };
}

async function decodeTerrarium(blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  bitmap.close?.();
  const elev = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    elev[p] = data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768;
  }
  return { elev, size: width };
}

async function loadTerrainTile(zoom, x, y, signal) {
  const key = `terr:${zoom}/${x}/${y}`;
  const cached = asFloat32(await cacheGet(key));
  if (cached && cached.length >= 256 * 256) {
    return { elev: cached, size: 256 };
  }

  const urls = [
    `/terrain/${zoom}/${x}/${y}.png`,
    `/api/terrain/${zoom}/${x}/${y}.png`,
  ];
  let lastError;
  for (const url of urls) {
    const timed = withTimeout(signal, 12000);
    try {
      const res = await fetch(url, { signal: timed.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const decoded = await decodeTerrarium(await res.blob());
      await cacheSet(key, decoded.elev);
      timed.cancel();
      return decoded;
    } catch (error) {
      timed.cancel();
      if (isAbort(error) && signal?.aborted) throw error;
      lastError = error;
    }
  }
  throw lastError || new Error(`Terrain tile ${zoom}/${x}/${y} failed`);
}

function stitch(tiles, zoom) {
  const n = 2 ** zoom;
  const xs = [...new Set(tiles.map((tile) => tile.x))].sort((a, b) => a - b);
  let maxGap = -1;
  let gapIndex = 0;
  for (let i = 0; i < xs.length; i += 1) {
    const a = xs[i];
    const b = xs[(i + 1) % xs.length];
    const gap = i === xs.length - 1 ? b + n - a : b - a;
    if (gap > maxGap) {
      maxGap = gap;
      gapIndex = i;
    }
  }
  const start = xs[(gapIndex + 1) % xs.length];
  const shift = (x) => {
    let delta = x - start;
    if (delta < 0) delta += n;
    return delta;
  };
  const minY = Math.min(...tiles.map((tile) => tile.y));
  const maxY = Math.max(...tiles.map((tile) => tile.y));
  const maxShift = Math.max(...tiles.map((tile) => shift(tile.x)));
  const size = tiles[0].size;
  const width = (maxShift + 1) * size;
  const height = (maxY - minY + 1) * size;
  if (width * height > 6_000_000) {
    throw new Error('Terrain area is too large to scan');
  }
  const grid = new Float32Array(width * height);
  grid.fill(-Infinity);
  for (const tile of tiles) {
    const ox = shift(tile.x) * size;
    const oy = (tile.y - minY) * size;
    for (let row = 0; row < size; row += 1) {
      grid.set(tile.elev.subarray(row * size, (row + 1) * size), (oy + row) * width + ox);
    }
  }
  return { grid, width, height, size, start, minY, n };
}

function findMaxima(mosaic, zoom, minProminence, suppressMeters) {
  const { grid, width, height, size, start, minY, n } = mosaic;
  const radius = zoom >= 10 ? 8 : zoom === 9 ? 6 : zoom === 8 ? 4 : 3;
  const landRing = Math.max(radius + 4, 12);
  const candidates = [];

  const sample = (x, y) => grid[y * width + x];

  for (let y = landRing; y < height - landRing; y += 1) {
    for (let x = landRing; x < width - landRing; x += 1) {
      const h = sample(x, y);
      if (h < 15 || h > 8900) continue;
      let isPeak = false;
      let blocked = false;
      for (let dy = -1; dy <= 1 && !blocked; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const other = sample(x + dx, y + dy);
          if (other > h) {
            blocked = true;
            break;
          }
          if (other < h) isPeak = true;
        }
      }
      if (blocked || !isPeak) continue;

      let minAround = h;
      let summit = true;
      for (let dy = -radius; dy <= radius && summit; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          const other = sample(x + dx, y + dy);
          if (other > h) {
            summit = false;
            break;
          }
          if (other > -500 && other < minAround) minAround = other;
        }
      }
      if (!summit || h - minAround < minProminence) continue;

      // Reject DEM spikes in water / harbors: real summits sit in mostly-land neighborhoods.
      let land = 0;
      let sea = 0;
      for (let dy = -landRing; dy <= landRing; dy += 2) {
        for (let dx = -landRing; dx <= landRing; dx += 2) {
          const other = sample(x + dx, y + dy);
          if (!(other > -500) || other > 8900) continue;
          if (other < 2) sea += 1;
          else land += 1;
        }
      }
      const cover = land + sea;
      if (cover < 8 || sea / cover > 0.28 || land / cover < 0.55) continue;

      const tileX = (start + Math.floor(x / size)) % n;
      const tileY = minY + Math.floor(y / size);
      const [lat, lon] = tilePixelToLatLon(zoom, tileX, tileY, x % size, y % size, size);
      candidates.push({ lat, lon, elevation: Math.round(h), prominence: Math.round(h - minAround) });
    }
  }

  candidates.sort((a, b) => b.elevation - a.elevation);
  const kept = [];
  for (const peak of candidates) {
    const crowded = kept.some(
      (other) => haversineMeters(peak.lat, peak.lon, other.lat, other.lon) < suppressMeters
    );
    if (!crowded) kept.push(peak);
    if (kept.length >= 40) break;
  }
  return kept;
}

function matchDistanceMeters(zoom) {
  if (zoom >= 10) return 1800;
  if (zoom >= 9) return 2500;
  if (zoom >= 8) return 3500;
  return 5000;
}

function prominenceForZoom(zoom) {
  if (zoom >= 10) return 80;
  if (zoom >= 9) return 120;
  if (zoom >= 8) return 200;
  if (zoom >= 7) return 300;
  return 400;
}

async function terrainHighPoints(lat, lon, radiusM, named, signal, onStatus, limit) {
  // DEM scan is for filling gaps at hiking-map scales. Named gazetteer covers
  // large radii better, and stitching hundreds of tiles would freeze the tab.
  if (radiusM > 1609.344 * 120) {
    throw new Error('Terrain scan skipped for large radius');
  }

  let zoom = chooseZoom(radiusM);
  const pad = 8000;
  let tiles = [];
  while (zoom >= 5) {
    const bounds = boundsForCircle(lat, lon, radiusM + pad);
    tiles = tilesForBounds(bounds.south, bounds.west, bounds.north, bounds.east, zoom);
    if (tiles.length <= 25 && tiles.length > 0) break;
    zoom -= 1;
  }
  if (tiles.length === 0 || tiles.length > 25) {
    throw new Error('Terrain area is too large to scan');
  }

  if (onStatus) onStatus(`Reading terrain… 0/${tiles.length}`);
  let done = 0;
  const decoded = await pool(tiles, 6, async (tile) => {
    const result = await loadTerrainTile(zoom, tile.x, tile.y, signal);
    done += 1;
    if (onStatus) onStatus(`Reading terrain… ${done}/${tiles.length}`);
    return { ...tile, ...result };
  });

  const mosaic = stitch(decoded, zoom);
  const pixelM = (40075000 * Math.cos((lat * Math.PI) / 180)) / (256 * 2 ** zoom);
  const maxima = findMaxima(mosaic, zoom, prominenceForZoom(zoom), Math.max(1500, pixelM * 5));

  const matchM = matchDistanceMeters(zoom);
  const bestNamed = named.reduce(
    (best, peak) =>
      Number.isFinite(peak.elevation) && peak.elevation > best ? peak.elevation : best,
    -Infinity
  );
  const needFill = topByElevation(named, limit).length < limit;
  const extras = [];
  for (const max of maxima) {
    if (haversineMeters(lat, lon, max.lat, max.lon) > radiusM) continue;
    const namedHit = named.some(
      (peak) => haversineMeters(max.lat, max.lon, peak.lat, peak.lon) < matchM
    );
    if (namedHit) continue;
    // Named gazetteer wins for ordinary searches. Terrain may only:
    //  - fill empty/sparse areas, or
    //  - surface a summit clearly taller than every named peak in range.
    if (!needFill && !(max.elevation >= bestNamed + 40)) continue;
    extras.push({
      id: `dem_${max.lat.toFixed(4)}_${max.lon.toFixed(4)}`,
      name: 'Unnamed high point',
      lat: max.lat,
      lon: max.lon,
      elevation: max.elevation,
      prominence: max.prominence,
      distance: haversineMeters(lat, lon, max.lat, max.lon),
      source: 'terrain',
    });
  }
  return extras;
}

function topByElevation(peaks, count) {
  return peaks
    .filter((peak) => Number.isFinite(peak.elevation))
    .sort((a, b) => b.elevation - a.elevation || a.distance - b.distance)
    .slice(0, count);
}

export async function searchPeaks({ lat, lon, radiusMeters, signal, onUpdate, limit }) {
  const topN = clampTopN(limit);
  const report = (peaks, status) => {
    if (onUpdate) onUpdate(topByElevation(peaks, topN), status);
  };

  let named = [];
  report([], 'Loading peak maps…');
  named = await loadNamedPeaks(lat, lon, radiusMeters, signal, (status) => report(named, status));
  const rankedNamed = topByElevation(named, topN);

  // Gazetteer is authoritative when it already fills the leaderboard.
  // Terrain is only for sparse / unmapped areas — never to invent harbor spikes.
  if (rankedNamed.length >= topN || radiusMeters > 1609.344 * 120) {
    return {
      peaks: rankedNamed,
      note:
        rankedNamed.length >= topN
          ? ''
          : named.length
            ? 'Large radius — showing named peaks from the local gazetteer.'
            : '',
    };
  }

  report(named, 'Checking terrain for high points…');

  try {
    const extras = await terrainHighPoints(
      lat,
      lon,
      radiusMeters,
      named,
      signal,
      (status) => {
        report(named, status);
      },
      topN
    );
    const merged = topByElevation(named.concat(extras), topN);
    const added = merged.some((peak) => peak.source === 'terrain');
    return {
      peaks: merged,
      note: added ? 'Included unnamed high points from the elevation model.' : '',
    };
  } catch (error) {
    if (isAbort(error) || signal?.aborted) {
      const abortError = new Error('Aborted');
      abortError.name = 'AbortError';
      throw abortError;
    }
    return {
      peaks: rankedNamed,
      note: named.length
        ? 'Showing named peaks. Terrain tiles were unavailable.'
        : 'No named peaks here, and terrain tiles were unavailable.',
    };
  }
}
