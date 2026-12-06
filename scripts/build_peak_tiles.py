"""Build static peak tiles from the GeoNames allCountries dump.

Output: public/peaks/manifest.json and public/peaks/t/<lat>_<lon>.json
Re-run this if you want a fresher gazetteer. The zip is cached in scripts/.cache.
"""

import json
import math
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(__file__).resolve().parent / ".cache"
OUT = ROOT / "public" / "peaks"
ZIP_URL = "https://download.geonames.org/export/dump/allCountries.zip"
ZIP_NAME = "allCountries.zip"
MEMBER = "allCountries.txt"

TILE_DEG = 5
# PK peak, MT mountain, VLC volcano, HLL hill, MESA mesa, NTKS nunatak.
# Range centroids (MTS) are skipped so a label for a whole range cannot outrank a summit.
CODES = {"PK": 5, "VLC": 4, "MT": 3, "MESA": 2, "NTKS": 2, "HLL": 1}
CELL = 0.01
NEAR_DEG = 0.0022  # ~250m, different names
NAME_DEG = 0.015  # ~1.6km, same name


def name_key(name):
    n = " ".join(name.casefold().split())
    for prefix in ("mount ", "mt. ", "mt "):
        if n.startswith(prefix):
            n = n[len(prefix) :]
            break
    return n


def tile_id(lat, lon):
    if lat >= 90:
        lat = 89.999999
    if lon >= 180:
        lon = 179.999999
    if lon < -180:
        lon = -180.0
    y = int(math.floor((lat + 90.0) / TILE_DEG))
    x = int(math.floor((lon + 180.0) / TILE_DEG))
    return f"{y}_{x}"


def parse_elev(elev_s, dem_s):
    def num(raw):
        raw = raw.strip()
        if not raw:
            return None
        try:
            value = int(float(raw))
        except ValueError:
            return None
        if value < 1 or value > 8900:
            return None
        return value

    surveyed = num(elev_s)
    if surveyed is not None:
        return surveyed
    return num(dem_s)


def download():
    dest = CACHE / ZIP_NAME
    CACHE.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 50_000_000:
        print(f"using cached dump {dest} ({dest.stat().st_size / 1e6:.0f} MB)", flush=True)
        return dest

    print(f"downloading {ZIP_URL}", flush=True)
    req = urllib.request.Request(ZIP_URL, headers={"User-Agent": "MyMountainFinder/1.0"})
    tmp = dest.with_suffix(".zip.part")
    with urllib.request.urlopen(req, timeout=60) as response, open(tmp, "wb") as handle:
        total = int(response.headers.get("Content-Length") or 0)
        read = 0
        next_mark = 0
        while True:
            chunk = response.read(1024 * 256)
            if not chunk:
                break
            handle.write(chunk)
            read += len(chunk)
            if total and read >= next_mark:
                print(f"  {read / 1e6:.0f} / {total / 1e6:.0f} MB", flush=True)
                next_mark = read + total * 0.05
    tmp.replace(dest)
    print(f"downloaded {dest.stat().st_size / 1e6:.0f} MB", flush=True)
    return dest


def collect(zip_path):
    import zipfile

    counts = defaultdict(int)
    skipped = defaultdict(int)
    peaks = []
    print("reading dump…", flush=True)
    with zipfile.ZipFile(zip_path) as archive:
        info = archive.getinfo(MEMBER)
        print(f"  {MEMBER} uncompressed {info.file_size / 1e6:.0f} MB", flush=True)
        with archive.open(MEMBER, "r") as raw:
            seen_lines = 0
            for raw_line in raw:
                seen_lines += 1
                if seen_lines % 2_000_000 == 0:
                    print(f"  {seen_lines / 1e6:.0f}M lines, {len(peaks)} summits", flush=True)
                parts = raw_line.decode("utf-8", "replace").rstrip("\n").split("\t")
                if len(parts) < 17:
                    continue
                if parts[6] != "T":
                    continue
                code = parts[7]
                pref = CODES.get(code)
                if pref is None:
                    skipped[code] += 1
                    continue
                try:
                    lat = float(parts[4])
                    lon = float(parts[5])
                except ValueError:
                    continue
                if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                    continue
                elev = parse_elev(parts[15], parts[16])
                if elev is None:
                    skipped["no-elev"] += 1
                    continue
                if code == "HLL" and elev < 40:
                    skipped["low-hill"] += 1
                    continue
                name = parts[1].strip() or parts[2].strip() or "Unnamed peak"
                peaks.append((elev, pref, lat, lon, name, name_key(name)))
                counts[code] += 1
    print(f"kept before dedupe: {len(peaks)}", flush=True)
    print("  by code:", dict(counts), flush=True)
    print("  skipped:", dict(skipped), flush=True)
    return peaks


def dedupe(peaks):
    peaks.sort(key=lambda item: (item[0], item[1]), reverse=True)
    grid = defaultdict(list)
    kept = []
    dropped = 0
    span = 2
    for elev, pref, lat, lon, name, key in peaks:
        cy = int(math.floor(lat / CELL))
        cx = int(math.floor(lon / CELL))
        duplicate = False
        for dy in range(-span, span + 1):
            for dx in range(-span, span + 1):
                for plat, plon, pkey in grid[(cy + dy, cx + dx)]:
                    dlat = abs(plat - lat)
                    dlon = abs(plon - lon)
                    if dlat <= NEAR_DEG and dlon <= NEAR_DEG:
                        duplicate = True
                        break
                    if key and key == pkey and dlat <= NAME_DEG and dlon <= NAME_DEG:
                        duplicate = True
                        break
                if duplicate:
                    break
            if duplicate:
                break
        if duplicate:
            dropped += 1
            continue
        grid[(cy, cx)].append((lat, lon, key))
        kept.append((elev, lat, lon, name))
    print(f"deduped {dropped}, remaining {len(kept)}", flush=True)
    return kept


def write_tiles(peaks):
    groups = defaultdict(list)
    for elev, lat, lon, name in peaks:
        groups[tile_id(lat, lon)].append([name, round(lat, 5), round(lon, 5), elev])

    tile_dir = OUT / "t"
    if tile_dir.exists():
        for old in tile_dir.glob("*.json"):
            old.unlink()
    tile_dir.mkdir(parents=True, exist_ok=True)

    total_bytes = 0
    for tid, rows in groups.items():
        rows.sort(key=lambda row: row[3], reverse=True)
        payload = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        (tile_dir / f"{tid}.json").write_bytes(payload)
        total_bytes += len(payload)

    manifest = {
        "version": 1,
        "tileDeg": TILE_DEG,
        "count": len(peaks),
        "attribution": "Peak names and elevations from GeoNames, licensed CC-BY 4.0",
        "tiles": sorted(groups),
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {len(groups)} tiles, {total_bytes / 1e6:.1f} MB, {len(peaks)} peaks", flush=True)
    return groups


def sanity(groups):
    expect = [
        ("Everest", 27.99, 86.93, 8500),
        ("Denali", 63.07, -151.01, 5500),
        ("Mont Blanc", 45.83, 6.86, 4500),
        ("Rysy", 49.18, 20.09, 2400),
    ]
    failed = False
    for label, lat, lon, minimum in expect:
        tid = tile_id(lat, lon)
        rows = groups.get(tid, [])
        best = None
        for name, plat, plon, elev in rows:
            if abs(plat - lat) < 0.3 and abs(plon - lon) < 0.3 and elev >= minimum:
                if best is None or elev > best[3]:
                    best = (name, plat, plon, elev)
        if best is None:
            print(f"SANITY FAIL {label}: nothing >= {minimum}m near {lat},{lon} in tile {tid}", flush=True)
            failed = True
        else:
            print(f"  {label}: {best[0]} {best[3]}m", flush=True)
    if failed:
        sys.exit(1)


def main():
    zip_path = download()
    peaks = dedupe(collect(zip_path))
    if len(peaks) < 50000:
        print("too few peaks survived filtering", flush=True)
        sys.exit(1)
    groups = write_tiles(peaks)
    sanity(groups)


if __name__ == "__main__":
    main()
