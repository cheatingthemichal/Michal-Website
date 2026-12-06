// Offline smoke test for the local peak gazetteer (no browser / DEM).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const peaksRoot = path.join(root, 'public', 'peaks');
const manifest = JSON.parse(fs.readFileSync(path.join(peaksRoot, 'manifest.json'), 'utf8'));
const available = new Set(manifest.tiles);
const tileDeg = manifest.tileDeg;

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function tileIds(lat, lon, radiusM) {
  const dLat = (radiusM / 6371000) * (180 / Math.PI);
  const cos = Math.cos((lat * Math.PI) / 180);
  const dLon = cos > 0.01 ? dLat / cos : 180;
  const south = lat - dLat;
  const north = lat + dLat;
  const west = lon - dLon;
  const east = lon + dLon;
  const y0 = Math.floor((Math.max(south, -90) + 90) / tileDeg);
  const y1 = Math.floor((Math.min(north, 89.999) + 90) / tileDeg);
  const x0 = Math.floor((Math.max(west, -180) + 180) / tileDeg);
  const x1 = Math.floor((Math.min(east, 179.999) + 180) / tileDeg);
  const ids = [];
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const id = `${y}_${x}`;
      if (available.has(id)) ids.push(id);
    }
  }
  return ids;
}

function topPeaks(lat, lon, radiusMiles) {
  const radiusM = radiusMiles * 1609.344;
  const peaks = [];
  for (const id of tileIds(lat, lon, radiusM)) {
    const rows = JSON.parse(fs.readFileSync(path.join(peaksRoot, 't', `${id}.json`), 'utf8'));
    for (const [name, plat, plon, elev] of rows) {
      const distance = haversine(lat, lon, plat, plon);
      if (distance <= radiusM) peaks.push({ name, elev, distance });
    }
  }
  peaks.sort((a, b) => b.elev - a.elev || a.distance - b.distance);
  return peaks.slice(0, 5);
}

const cases = [
  { label: 'Tatras', lat: 49.18, lon: 20.09, miles: 30, expect: /gerlach|rysy|lomnick/i },
  { label: 'Everest', lat: 27.99, lon: 86.93, miles: 40, expect: /everest/i },
  { label: 'Washington', lat: 44.27, lon: -71.3, miles: 25, expect: /washington/i },
  { label: 'Ben Nevis', lat: 56.8, lon: -5.0, miles: 20, expect: /nevis/i },
];

let failed = 0;
for (const test of cases) {
  const top = topPeaks(test.lat, test.lon, test.miles);
  const hit = top.some((peak) => test.expect.test(peak.name));
  console.log(
    `${hit ? 'OK' : 'FAIL'} ${test.label}:`,
    top.map((peak) => `${peak.name} ${peak.elev}m`).join(' | ') || '(none)'
  );
  if (!hit) failed += 1;
}

if (failed) {
  console.error(`\n${failed} case(s) failed`);
  process.exit(1);
}
console.log(`\nAll ${cases.length} gazetteer cases passed (${manifest.count} peaks, ${manifest.tiles.length} tiles)`);
