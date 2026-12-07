import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Circle,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import { Button } from '@react95/core';
import styled, { createGlobalStyle } from 'styled-components';
import L from 'leaflet';
import {
  loadManifest,
  searchPeaks,
  TOP_N_DEFAULT,
  TOP_N_MAX,
  TOP_N_MIN,
} from './peakSearch';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

/* React95 sets box-sizing:border-box on *; that opens gray seams between tiles. */
const LeafletFixes = createGlobalStyle`
  .leaflet-container {
    font: 11px 'MS Sans Serif', Tahoma, sans-serif;
    background: #8ca0b0;
  }
  .leaflet-container .leaflet-tile {
    box-sizing: content-box !important;
  }
  .leaflet-container img.leaflet-tile {
    max-width: none !important;
    max-height: none !important;
  }
  .leaflet-control-zoom a {
    width: 22px !important;
    height: 22px !important;
    line-height: 20px !important;
    font-size: 14px !important;
  }
  .mf-center-icon,
  .mf-handle-icon,
  .mf-rank-icon {
    background: transparent !important;
    border: none !important;
  }
`;

const Shell = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #c0c0c0;
  font-family: 'MS Sans Serif', Tahoma, sans-serif;
  font-size: 12px;
  color: #000;
`;

const Toolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding: 6px 8px;
  background: #c0c0c0;
  border-bottom: 1px solid #808080;
  box-shadow: inset 0 -1px 0 #fff;
  z-index: 1000;
`;

const ToolLabel = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
`;

const WinInput = styled.input`
  font-family: 'MS Sans Serif', Tahoma, sans-serif;
  font-size: 12px;
  padding: 2px 4px;
  border: 2px solid;
  border-color: #808080 #fff #fff #808080;
  background: #fff;
  color: #000;
  box-shadow: inset 1px 1px 0 #000;
  width: ${(p) => p.$width || '72px'};
  &:focus {
    outline: 1px dotted #000;
    outline-offset: -4px;
  }
`;

const MapStage = styled.div`
  position: relative;
  flex: 1;
  min-height: 0;
  margin: 2px 4px;
  border: 2px solid;
  border-color: #808080 #fff #fff #808080;
  background: #000;
  .leaflet-container {
    width: 100% !important;
    height: 100% !important;
  }
`;

const Results = styled.div`
  position: absolute;
  left: 8px;
  bottom: 8px;
  width: ${(p) => (p.$collapsed ? '120px' : '268px')};
  max-width: calc(100% - 16px);
  max-height: ${(p) => (p.$collapsed ? 'none' : 'min(280px, 55%)')};
  display: flex;
  flex-direction: column;
  overflow: hidden;
  z-index: 900;
  background: #c0c0c0;
  border: 2px solid;
  border-color: #fff #808080 #808080 #fff;
  box-shadow: 2px 2px 0 rgba(0, 0, 0, 0.35);
  padding: 3px;
`;

const ResultsInner = styled.div`
  background: #fff;
  border: 2px solid;
  border-color: #808080 #fff #fff #808080;
  padding: 2px 5px 3px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
`;

const ResultsList = styled.div`
  overflow-y: auto;
  overflow-x: hidden;
  min-height: 0;
  flex: 1;
`;

const ResultsTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: ${(p) => (p.$collapsed ? '0' : '2px')};
  padding-bottom: ${(p) => (p.$collapsed ? '0' : '2px')};
  border-bottom: ${(p) => (p.$collapsed ? 'none' : '1px solid #808080')};
  font-weight: bold;
`;

const TitleText = styled.span`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const TitleMeta = styled.span`
  font-weight: normal;
  white-space: nowrap;
`;

const WinChromeBtn = styled.button`
  all: unset;
  box-sizing: border-box;
  width: 16px;
  height: 14px;
  display: grid;
  place-items: center;
  font-size: 11px;
  line-height: 1;
  background: #c0c0c0;
  border: 1px solid;
  border-color: #fff #808080 #808080 #fff;
  box-shadow: inset 1px 1px 0 #dfdfdf, inset -1px -1px 0 #808080;
  cursor: pointer;
  flex: 0 0 auto;
  &:active {
    border-color: #808080 #fff #fff #808080;
  }
`;

const PeakRow = styled.button`
  all: unset;
  display: grid;
  grid-template-columns: 18px 1fr auto;
  gap: 5px;
  align-items: center;
  width: 100%;
  box-sizing: border-box;
  padding: 1px 2px;
  cursor: pointer;
  line-height: 1.15;
  &:hover,
  &:focus {
    background: #000080;
    color: #fff;
  }
  &:hover small,
  &:focus small {
    color: #c0c0c0;
  }
`;

const Rank = styled.span`
  width: 16px;
  height: 16px;
  display: grid;
  place-items: center;
  font-weight: bold;
  font-size: 10px;
  border: 1px solid #000;
  background: ${(p) => p.$color};
  color: #000;
`;

const StatusBar = styled.div`
  display: flex;
  gap: 4px;
  padding: 3px 4px 4px;
  background: #c0c0c0;
  z-index: 1000;
`;

const StatusPane = styled.div`
  flex: ${(p) => p.$flex || '0 0 auto'};
  min-width: ${(p) => p.$min || '0'};
  padding: 2px 6px;
  border: 1px solid;
  border-color: #808080 #fff #fff #808080;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const rankPalette = ['#FFD700', '#C0C0C0', '#CD7F32', '#7BA3D4', '#8FBC8F', '#DDA0DD', '#F4A460'];

function rankColor(index) {
  return rankPalette[index % rankPalette.length];
}

function clampTopN(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return TOP_N_DEFAULT;
  return Math.min(TOP_N_MAX, Math.max(TOP_N_MIN, Math.round(n)));
}

function metersFromMiles(miles) {
  return miles * 1609.344;
}

function milesFromMeters(meters) {
  return meters / 1609.344;
}

function haversineMeters(a, b) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function clampRadiusMiles(miles) {
  if (!Number.isFinite(miles)) return 10;
  return Math.min(2000, Math.max(0.5, miles));
}

function handleLatLng(center, radiusM) {
  const cos = Math.cos((center[0] * Math.PI) / 180);
  const dLon = cos > 0.05 ? radiusM / (111320 * cos) : 0;
  return [center[0], center[1] + dLon];
}

function sampleExploreRadiusMiles() {
  // Weighted toward regional/wide views, not hiking-map close-ups.
  const roll = Math.random();
  if (roll < 0.3) return 60 + Math.random() * 90; // 60–150
  if (roll < 0.65) return 120 + Math.random() * 180; // 120–300
  if (roll < 0.9) return 250 + Math.random() * 350; // 250–600
  return 500 + Math.random() * 700; // 500–1200
}

/** Pick a real place from the worldwide peak gazetteer (~1100 tiles). */
async function pickExploreSpot() {
  const manifest = await loadManifest();
  const tiles = manifest.tiles || [];
  if (!tiles.length) throw new Error('No peak tiles available.');

  const tileId = tiles[Math.floor(Math.random() * tiles.length)];
  const rows = await fetch(`/peaks/t/${tileId}.json`).then((res) => {
    if (!res.ok) throw new Error(`Peak tile ${tileId} failed`);
    return res.json();
  });
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('Empty peak tile');
  }

  // Often land near a notable summit; sometimes anywhere in the tile.
  const nearNotable = Math.random() < 0.7;
  const poolSize = nearNotable ? Math.min(50, rows.length) : rows.length;
  const [name, lat, lon] = rows[Math.floor(Math.random() * poolSize)];

  // Nudge off the exact summit so the circle isn't always peak-centered.
  const jitterKm = 5 + Math.random() * 40;
  const bearing = Math.random() * Math.PI * 2;
  const dLat = (jitterKm / 111.32) * Math.cos(bearing);
  const dLon =
    (jitterKm / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)))) *
    Math.sin(bearing);

  return {
    name: name || 'somewhere mountainous',
    lat: lat + dLat,
    lon: ((lon + dLon + 540) % 360) - 180,
    radiusMiles: Number(clampRadiusMiles(sampleExploreRadiusMiles()).toFixed(1)),
  };
}

function MapInvalidator() {
  const map = useMap();
  useEffect(() => {
    const fix = () => map.invalidateSize();
    fix();
    const t1 = setTimeout(fix, 100);
    const t2 = setTimeout(fix, 450);
    window.addEventListener('resize', fix);
    const observer = new ResizeObserver(fix);
    observer.observe(map.getContainer());
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', fix);
      observer.disconnect();
    };
  }, [map]);
  return null;
}

/**
 * Drag always pans (Leaflet default).
 * Short click places/moves the search center.
 * Dragging near the circle rim (or the □ handle) resizes radius.
 * Shift+click-drag draws a fresh circle.
 */
function MapInteractions({
  center,
  radiusMiles,
  onPlaceCenter,
  onRadiusMiles,
  radiusDragRef,
}) {
  const map = useMap();
  const gesture = useRef(null);

  useMapEvents({
    mousedown(event) {
      if (!event?.latlng || event.originalEvent?.button !== 0) return;
      const point = event.containerPoint;
      const latlng = [event.latlng.lat, event.latlng.lng];
      const shift = !!event.originalEvent?.shiftKey;

      if (center && !shift) {
        const dist = haversineMeters(center, latlng);
        const rim = metersFromMiles(radiusMiles);
        if (Math.abs(dist - rim) < Math.max(rim * 0.08, 280)) {
          radiusDragRef.current = true;
          gesture.current = { mode: 'radius' };
          map.dragging.disable();
          return;
        }
      }

      if (shift) {
        gesture.current = { mode: 'draw', origin: latlng, point };
        map.dragging.disable();
        onPlaceCenter(latlng);
        return;
      }

      // Let Leaflet pan freely; decide place-vs-pan on mouseup.
      gesture.current = { mode: 'pending', origin: latlng, point };
    },
    mousemove(event) {
      if (!event?.latlng || !gesture.current) return;

      if (gesture.current.mode === 'radius' && center) {
        const meters = haversineMeters(center, [event.latlng.lat, event.latlng.lng]);
        onRadiusMiles(clampRadiusMiles(milesFromMeters(meters)));
        return;
      }

      if (gesture.current.mode === 'draw') {
        const meters = haversineMeters(gesture.current.origin, [
          event.latlng.lat,
          event.latlng.lng,
        ]);
        onRadiusMiles(clampRadiusMiles(milesFromMeters(Math.max(meters, 800))));
      }
    },
    mouseup(event) {
      const g = gesture.current;
      gesture.current = null;
      if (!g) return;

      if (g.mode === 'radius' || g.mode === 'draw') {
        map.dragging.enable();
        radiusDragRef.current = false;
        return;
      }

      if (g.mode === 'pending' && event?.containerPoint) {
        const dx = event.containerPoint.x - g.point.x;
        const dy = event.containerPoint.y - g.point.y;
        // Tiny movement = click to place. Anything larger was a pan.
        if (dx * dx + dy * dy < 25 && event.latlng) {
          onPlaceCenter([event.latlng.lat, event.latlng.lng]);
        }
      }
      radiusDragRef.current = false;
    },
  });

  return null;
}

const BASEMAPS = {
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
  },
  terrain: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Map &copy; Esri',
  },
};

const MountainFinder = () => {
  const [map, setMap] = useState(null);
  const [basemap, setBasemap] = useState('satellite');
  const [center, setCenter] = useState(null);
  const [radiusMiles, setRadiusMiles] = useState(25);
  const [radiusText, setRadiusText] = useState('25');
  const [topN, setTopN] = useState(TOP_N_DEFAULT);
  const [topNText, setTopNText] = useState(String(TOP_N_DEFAULT));
  const [results, setResults] = useState([]);
  const [resultsHidden, setResultsHidden] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const abortRef = useRef(null);
  const radiusDragRef = useRef(false);
  const exploringRef = useRef(false);
  const radiusTypingRef = useRef(false);
  const topNTypingRef = useRef(false);

  const commitRadiusMiles = (miles) => {
    const next = clampRadiusMiles(miles);
    setRadiusMiles(next);
    if (!radiusTypingRef.current) {
      setRadiusText(String(Number(next.toFixed(1))));
    }
  };

  const commitTopN = (value) => {
    const next = clampTopN(value);
    setTopN(next);
    if (!topNTypingRef.current) {
      setTopNText(String(next));
    }
  };

  // Keep text fields in sync when radius changes from map drag / Explore.
  useEffect(() => {
    if (radiusTypingRef.current) return;
    setRadiusText(String(Number(radiusMiles.toFixed(1))));
  }, [radiusMiles]);

  useEffect(() => {
    if (topNTypingRef.current) return;
    setTopNText(String(topN));
  }, [topN]);

  const centerIcon = useMemo(
    () =>
      L.divIcon({
        className: 'mf-center-icon',
        html: `<div style="width:12px;height:12px;background:#000080;border:2px solid #fff;box-shadow:1px 1px 0 #000;"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      }),
    []
  );

  const handleIcon = useMemo(
    () =>
      L.divIcon({
        className: 'mf-handle-icon',
        html: `<div title="Drag to set radius" style="width:11px;height:11px;background:#c0c0c0;border:1px solid #000;box-shadow:inset 1px 1px 0 #fff, inset -1px -1px 0 #808080;cursor:ew-resize;"></div>`,
        iconSize: [11, 11],
        iconAnchor: [5, 5],
      }),
    []
  );

  const rankIconFor = useMemo(() => {
    const cache = new Map();
    return (index) => {
      if (cache.has(index)) return cache.get(index);
      const color = rankColor(index);
      const icon = L.divIcon({
        className: 'mf-rank-icon',
        html: `<div style="width:20px;height:20px;background:${color};border:1px solid #000;display:grid;place-items:center;font:bold 11px 'MS Sans Serif',Tahoma,sans-serif;color:#000;box-shadow:1px 1px 0 rgba(0,0,0,.45);">${index + 1}</div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });
      cache.set(index, icon);
      return icon;
    };
  }, []);

  const radiusMeters = center ? metersFromMiles(radiusMiles) : 0;
  const handlePos = center ? handleLatLng(center, radiusMeters) : null;

  const clearSearch = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setCenter(null);
    setResults([]);
    setResultsHidden(false);
    setError('');
    setNote('');
    setStatus('');
    setLoading(false);
  };

  const fitCircleInView = (lat, lon, miles) => {
    if (!map) return;
    map.invalidateSize();
    // Pad the geographic bounds so the rim isn't flush with the window edge.
    const padFactor = miles >= 400 ? 1.35 : miles >= 150 ? 1.25 : 1.18;
    const bounds = L.latLng(lat, lon).toBounds(
      metersFromMiles(miles) * padFactor
    );
    const screenPad = miles >= 400 ? 56 : miles >= 150 ? 44 : 36;
    map.fitBounds(bounds, {
      padding: [screenPad, screenPad],
      // Cap how close we get; never force a close-up on big circles.
      maxZoom: miles >= 500 ? 5 : miles >= 250 ? 6 : miles >= 120 ? 8 : 10,
      animate: true,
    });
  };

  const exploreRandom = async () => {
    if (exploringRef.current) return;
    exploringRef.current = true;
    setError('');
    setNote('');
    setStatus('Picking a random region…');
    try {
      const spot = await pickExploreSpot();
      setCenter([spot.lat, spot.lon]);
      radiusTypingRef.current = false;
      commitRadiusMiles(spot.radiusMiles);
      setStatus(`Near ${spot.name} · ${spot.radiusMiles} mi`);
      fitCircleInView(spot.lat, spot.lon, spot.radiusMiles);
    } catch (exploreError) {
      setError(exploreError?.message || 'Explore failed.');
      setStatus('Explore failed');
    } finally {
      exploringRef.current = false;
    }
  };

  const runSearch = async () => {
    if (!center) {
      setError('Click the map to place a center first.');
      return;
    }
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError('');
    setNote('');
    setResults([]);
    setResultsHidden(false);
    setStatus('Reading peak maps…');

    try {
      fitCircleInView(center[0], center[1], radiusMiles);
      const outcome = await searchPeaks({
        lat: center[0],
        lon: center[1],
        radiusMeters,
        limit: topN,
        signal: controller.signal,
        onUpdate: (peaks, nextStatus) => {
          if (controller.signal.aborted) return;
          setResults(peaks);
          setStatus(nextStatus);
        },
      });
      if (controller.signal.aborted) return;
      setResults(outcome.peaks);
      setNote(outcome.note || '');
      setStatus(outcome.peaks.length ? `Found ${outcome.peaks.length}` : 'No peaks in range');
      if (outcome.peaks.length === 0) setError('No peaks in this circle.');
    } catch (searchError) {
      if (controller.signal.aborted || searchError?.name === 'AbortError') return;
      setError(searchError?.message || 'Search failed.');
      setStatus('Failed');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  };

  const ranked = results
    .slice()
    .sort((a, b) => b.elevation - a.elevation || a.distance - b.distance)
    .slice(0, topN);

  const statusHint = !center
    ? 'Click to place center · drag map to pan · Shift-drag to draw radius'
    : 'Click to move center · drag map to pan · drag rim/□ to resize';

  return (
    <Shell>
      <LeafletFixes />
      <Toolbar>
        <ToolLabel>
          Radius
          <WinInput
            $width="56px"
            type="text"
            inputMode="decimal"
            value={radiusText}
            onFocus={() => {
              radiusTypingRef.current = true;
            }}
            onChange={(event) => {
              const raw = event.target.value;
              if (raw !== '' && !/^\d*\.?\d*$/.test(raw)) return;
              setRadiusText(raw);
              if (raw === '' || raw === '.') return;
              const parsed = Number(raw);
              if (Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 2000) {
                setRadiusMiles(parsed);
              }
            }}
            onBlur={() => {
              radiusTypingRef.current = false;
              const next = clampRadiusMiles(Number(radiusText));
              setRadiusMiles(next);
              setRadiusText(String(Number(next.toFixed(1))));
            }}
          />
          mi
        </ToolLabel>
        <ToolLabel>
          Top
          <WinInput
            $width="40px"
            type="text"
            inputMode="numeric"
            value={topNText}
            onFocus={() => {
              topNTypingRef.current = true;
            }}
            onChange={(event) => {
              const raw = event.target.value;
              if (raw !== '' && !/^\d*$/.test(raw)) return;
              setTopNText(raw);
              if (raw === '') return;
              const parsed = Number(raw);
              if (Number.isFinite(parsed) && parsed >= TOP_N_MIN && parsed <= TOP_N_MAX) {
                setTopN(parsed);
              }
            }}
            onBlur={() => {
              topNTypingRef.current = false;
              const next = clampTopN(topNText);
              setTopN(next);
              setTopNText(String(next));
            }}
          />
        </ToolLabel>
        <Button onClick={runSearch} disabled={loading || !center}>
          {loading ? 'Searching…' : 'Search'}
        </Button>
        <Button onClick={exploreRandom} disabled={loading}>
          Explore
        </Button>
        <Button
          onClick={() => setBasemap((current) => (current === 'satellite' ? 'terrain' : 'satellite'))}
        >
          {basemap === 'satellite' ? 'Terrain' : 'Satellite'}
        </Button>
        <Button onClick={clearSearch} disabled={!center && !loading && ranked.length === 0}>
          {loading ? 'Cancel' : 'Clear'}
        </Button>
        {center && (
          <span style={{ color: '#000' }}>
            {center[0].toFixed(3)}, {center[1].toFixed(3)}
          </span>
        )}
      </Toolbar>

      <MapStage>
        <MapContainer
          center={[30, 10]}
          zoom={2}
          style={{ height: '100%', width: '100%' }}
          ref={setMap}
          zoomControl={false}
          attributionControl
        >
          <MapInvalidator />
          <ZoomControl position="bottomright" />
          <MapInteractions
            center={center}
            radiusMiles={radiusMiles}
            onPlaceCenter={(next) => {
              setCenter(next);
              setError('');
              // Keep peak list/markers until the next Find.
            }}
            onRadiusMiles={(miles) => {
              radiusTypingRef.current = false;
              commitRadiusMiles(miles);
            }}
            radiusDragRef={radiusDragRef}
          />
          <TileLayer
            key={basemap}
            attribution={BASEMAPS[basemap].attribution}
            url={BASEMAPS[basemap].url}
          />
          {basemap === 'satellite' && (
            <TileLayer
              attribution=""
              url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
              pane="overlayPane"
            />
          )}
          {center && (
            <Circle
              center={center}
              radius={radiusMeters}
              pathOptions={{
                color: '#000080',
                weight: 2,
                fillColor: '#000080',
                fillOpacity: 0.08,
              }}
            />
          )}
          {center && <Marker position={center} icon={centerIcon} />}
          {center && handlePos && (
            <Marker
              position={handlePos}
              icon={handleIcon}
              draggable
              eventHandlers={{
                drag: (event) => {
                  radiusDragRef.current = true;
                  radiusTypingRef.current = false;
                  const { lat, lng } = event.target.getLatLng();
                  commitRadiusMiles(
                    milesFromMeters(haversineMeters(center, [lat, lng]))
                  );
                },
                dragend: () => {
                  radiusDragRef.current = false;
                },
              }}
            />
          )}
          {ranked.map((peak, index) => (
            <Marker key={peak.id} position={[peak.lat, peak.lon]} icon={rankIconFor(index)}>
              <Popup>
                <strong>
                  #{index + 1} {peak.name}
                </strong>
                <br />
                {Math.round(peak.elevation)} m ({Math.round(peak.elevation * 3.28084)} ft)
                {center
                  ? ` · ${milesFromMeters(haversineMeters(center, [peak.lat, peak.lon])).toFixed(1)} mi`
                  : ''}
              </Popup>
            </Marker>
          ))}
        </MapContainer>

        {ranked.length > 0 && (
          <Results $collapsed={resultsHidden}>
            <ResultsInner>
              <ResultsTitle $collapsed={resultsHidden}>
                <TitleText>Top {ranked.length}</TitleText>
                {!resultsHidden && (
                  <TitleMeta>{radiusMiles.toFixed(1)} mi</TitleMeta>
                )}
                <WinChromeBtn
                  type="button"
                  title={resultsHidden ? 'Show results' : 'Hide results'}
                  aria-label={resultsHidden ? 'Show results' : 'Hide results'}
                  onClick={() => setResultsHidden((value) => !value)}
                >
                  {resultsHidden ? '□' : '–'}
                </WinChromeBtn>
              </ResultsTitle>
              {!resultsHidden && (
                <ResultsList>
                  {ranked.map((peak, index) => (
                    <PeakRow
                      key={peak.id}
                      type="button"
                      onClick={() => {
                        if (map) {
                          map.flyTo(
                            [peak.lat, peak.lon],
                            Math.max(map.getZoom() || 10, 12),
                            { duration: 0.7 }
                          );
                        }
                      }}
                    >
                      <Rank $color={rankColor(index)}>{index + 1}</Rank>
                      <div>
                        <div>{peak.name}</div>
                        <small style={{ color: '#444' }}>
                          {Math.round(peak.elevation)} m
                          {center
                            ? ` · ${milesFromMeters(
                                haversineMeters(center, [peak.lat, peak.lon])
                              ).toFixed(1)} mi`
                            : ''}
                          {peak.source === 'terrain' ? ' · terrain' : ''}
                        </small>
                      </div>
                      <div style={{ fontWeight: 'bold', fontSize: 11 }}>
                        {Math.round(peak.elevation * 3.28084)} ft
                      </div>
                    </PeakRow>
                  ))}
                </ResultsList>
              )}
            </ResultsInner>
          </Results>
        )}
      </MapStage>

      <StatusBar>
        <StatusPane $flex="1 1 auto" $min="120px">
          {error || note || status || statusHint}
        </StatusPane>
        <StatusPane>
          {center ? `${radiusMiles.toFixed(1)} mi` : 'no center'}
        </StatusPane>
      </StatusBar>
    </Shell>
  );
};

export default MountainFinder;
