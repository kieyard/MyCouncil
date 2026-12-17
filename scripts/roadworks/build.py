#!/usr/bin/env python3
"""Build MyCouncil's static roadworks data from the DfT Street Manager open data archive.

The archive publishes every permit event in England as monthly zip files (one JSON notification per event).
This script reads the most recent months, keeps works inside the configured region, works out each work's
latest state, drops finished, cancelled and refused works, and writes compact WGS84 GeoJSON-style tiles to
public/data/roadworks/. The browser downloads only the tiles along a resident's route and matches locally,
so no resident data ever leaves their device.

Standard library only. Usage:
    python3 scripts/roadworks/build.py [--months N] [--as-of YYYY-MM-DD] [--zip PATH ...] [--keep-downloads DIR]

Environment:
    ROADWORKS_ARCHIVE_BASE  overrides archiveBaseUrl in config.json (for example the underlying S3 bucket URL).
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import shutil
import sys
import tempfile
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from math import floor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from osgb import to_wgs84  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
CONFIG = json.loads((Path(__file__).resolve().parent / 'config.json').read_text())
OUTPUT = ROOT / 'public' / 'data' / 'roadworks'
SCHEMA_VERSION = '1.0'
USER_AGENT = 'MyCouncil-roadworks-build/1.0 (+https://github.com/kieyard/MyCouncil)'
S3_NS = '{http://s3.amazonaws.com/doc/2006-03-01/}'
MONTH_KEY = re.compile(r'^permit/(\d{4})/(\d{2})\.zip$')

# Latest-event statuses that mean the works will not (or no longer) happen.
FINISHED_PERMIT_STATUSES = {'cancelled', 'refused', 'revoked', 'closed'}
FINISHED_WORK_STATUSES = {'completed', 'cancelled'}


def log(message: str) -> None:
    print(message, file=sys.stderr, flush=True)


def http(url: str, method: str = 'GET'):
    return urllib.request.urlopen(urllib.request.Request(url, method=method, headers={'User-Agent': USER_AGENT}), timeout=120)


def list_permit_months(base: str) -> list[str]:
    """Return archive keys like permit/2026/11.zip, oldest first, using the public S3 listing."""
    keys: list[str] = []
    token = None
    while True:
        params = {'list-type': '2', 'prefix': 'permit/'}
        if token:
            params['continuation-token'] = token
        with http(f'{base}/?{urllib.parse.urlencode(params)}') as response:
            tree = ET.fromstring(response.read())
        keys += [node.text for node in tree.iter(f'{S3_NS}Key') if node.text and MONTH_KEY.match(node.text)]
        if tree.findtext(f'{S3_NS}IsTruncated') != 'true':
            break
        token = tree.findtext(f'{S3_NS}NextContinuationToken')
    return sorted(keys)


def download(url: str, destination: Path) -> None:
    log(f'Downloading {url}')
    with http(url) as response, destination.open('wb') as handle:
        shutil.copyfileobj(response, handle, length=1 << 20)


# --- Geometry -------------------------------------------------------------------------------------------

NUMBER_PAIR = re.compile(r'(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)')


def parse_wkt(wkt: str | None) -> tuple[str, list[list[tuple[float, float]]]] | None:
    """Parse the WKT Street Manager uses into (kind, parts) in National Grid metres.

    kind is Point, LineString or Polygon. Multi-geometries are flattened into several parts of the base kind.
    Polygon parts keep only their outer ring, which is all that matters for proximity to a route.
    """
    if not wkt:
        return None
    head = wkt.split('(', 1)[0].strip().upper()
    kind = {'POINT': 'Point', 'MULTIPOINT': 'Point', 'LINESTRING': 'LineString', 'MULTILINESTRING': 'LineString',
            'POLYGON': 'Polygon', 'MULTIPOLYGON': 'Polygon'}.get(head)
    if not kind:
        return None
    body = wkt[len(head):].strip()
    if kind == 'Polygon':
        # Outer ring of each polygon: the first "(...)" after each "((".
        rings = re.findall(r'\(\(\s*([^()]*)\)', body)
    elif head.startswith('MULTI') and kind == 'LineString':
        rings = re.findall(r'\(([^()]*)\)', body)
    else:
        rings = [body.replace('(', ' ').replace(')', ' ')]
    parts = [[(float(x), float(y)) for x, y in NUMBER_PAIR.findall(ring)] for ring in rings]
    parts = [part for part in parts if part]
    if kind == 'Point' and parts:
        parts = [[point] for part in parts for point in part]
    return (kind, parts) if parts else None


def simplify(points: list[tuple[float, float]], tolerance: float) -> list[tuple[float, float]]:
    """Douglas-Peucker simplification in metres (iterative, so long lines cannot hit the recursion limit)."""
    if len(points) <= 2:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        start, end = stack.pop()
        (x1, y1), (x2, y2) = points[start], points[end]
        dx, dy = x2 - x1, y2 - y1
        length_sq = dx * dx + dy * dy
        worst, worst_index = -1.0, -1
        for index in range(start + 1, end):
            px, py = points[index]
            if length_sq == 0:
                dist_sq = (px - x1) ** 2 + (py - y1) ** 2
            else:
                t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / length_sq))
                dist_sq = (px - x1 - t * dx) ** 2 + (py - y1 - t * dy) ** 2
            if dist_sq > worst:
                worst, worst_index = dist_sq, index
        if worst_index >= 0 and worst > tolerance * tolerance:
            keep[worst_index] = True
            stack += [(start, worst_index), (worst_index, end)]
    return [point for point, kept in zip(points, keep) if kept]


def to_geojson(kind: str, parts: list[list[tuple[float, float]]], tolerance: float) -> dict:
    def convert(part: list[tuple[float, float]]) -> list[list[float]]:
        return [[round(lon, 5), round(lat, 5)] for lon, lat in (to_wgs84(x, y) for x, y in simplify(part, tolerance))]

    if kind == 'Point':
        points = [convert(part)[0] for part in parts]
        return {'type': 'Point', 'coordinates': points[0]} if len(points) == 1 else {'type': 'MultiPoint', 'coordinates': points}
    if kind == 'LineString':
        lines = [convert(part) for part in parts]
        return {'type': 'LineString', 'coordinates': lines[0]} if len(lines) == 1 else {'type': 'MultiLineString', 'coordinates': lines}
    rings = [convert(part) for part in parts]
    return {'type': 'Polygon', 'coordinates': [rings[0]]} if len(rings) == 1 else {'type': 'MultiPolygon', 'coordinates': [[ring] for ring in rings]}


def all_positions(geometry: dict) -> list[list[float]]:
    coordinates = geometry['coordinates']
    kind = geometry['type']
    if kind == 'Point':
        return [coordinates]
    if kind in ('MultiPoint', 'LineString'):
        return coordinates
    if kind in ('MultiLineString', 'Polygon'):
        return [position for line in coordinates for position in line]
    return [position for polygon in coordinates for ring in polygon for position in ring]


# --- Event processing -----------------------------------------------------------------------------------

def parse_time(value: str | None) -> dt.datetime | None:
    if not value:
        return None
    try:
        return dt.datetime.fromisoformat(value.replace('Z', '+00:00'))
    except ValueError:
        return None


def in_region(easting: float, northing: float) -> bool:
    lon, lat = to_wgs84(easting, northing)
    region = CONFIG['region']
    return region['west'] <= lon <= region['east'] and region['south'] <= lat <= region['north']


def read_month(path: Path, latest: dict[str, dict], stats: dict[str, int]) -> str | None:
    """Fold one month's events into `latest` (work reference -> newest event). Returns the newest event time."""
    newest = None
    with zipfile.ZipFile(path) as archive:
        for info in archive.infolist():
            if info.is_dir():
                continue
            stats['events'] += 1
            try:
                event = json.loads(archive.read(info))
                data = event['object_data']
            except (KeyError, ValueError, zipfile.BadZipFile):
                stats['unreadable'] += 1
                continue
            event_time = event.get('event_time') or ''
            if newest is None or event_time > newest:
                newest = event_time
            work = data.get('work_reference_number')
            if not work:
                continue
            key = (event_time, event.get('event_reference') or 0)
            previous = latest.get(work)
            if previous is not None:
                if key <= previous['key']:
                    continue
                if previous['inRegion']:
                    # Location rarely changes between events; reuse the region test unless it did.
                    if data.get('works_location_coordinates') == previous['data'].get('works_location_coordinates'):
                        latest[work] = {'key': key, 'type': event.get('event_type'), 'data': data, 'inRegion': True}
                        continue
            geometry = parse_wkt(data.get('works_location_coordinates'))
            inside = bool(geometry) and in_region(*geometry[1][0][0])
            if previous is None and not inside:
                continue
            latest[work] = {'key': key, 'type': event.get('event_type'), 'data': data, 'inRegion': inside}
    return newest


def current_works(latest: dict[str, dict], as_of: dt.date) -> tuple[list[dict], dict[str, int]]:
    reasons = {'outsideRegion': 0, 'finished': 0, 'ended': 0, 'noGeometry': 0, 'kept': 0}
    works = []
    ended_cutoff = as_of - dt.timedelta(days=CONFIG['dropEndedMoreThanDaysAgo'])
    overrun_cutoff = as_of - dt.timedelta(days=CONFIG['dropInProgressEndedMoreThanDaysAgo'])
    for reference, entry in latest.items():
        data = entry['data']
        if not entry['inRegion']:
            reasons['outsideRegion'] += 1
            continue
        if data.get('permit_status') in FINISHED_PERMIT_STATUSES or data.get('work_status_ref') in FINISHED_WORK_STATUSES \
                or data.get('actual_end_date_time'):
            reasons['finished'] += 1
            continue
        in_progress = data.get('work_status_ref') == 'in_progress'
        end = parse_time(data.get('proposed_end_time') or data.get('proposed_end_date'))
        if end is not None and end.date() < (overrun_cutoff if in_progress else ended_cutoff):
            reasons['ended'] += 1
            continue
        geometry = parse_wkt(data.get('works_location_coordinates'))
        if not geometry:
            reasons['noGeometry'] += 1
            continue
        shape = to_geojson(*geometry, CONFIG['simplifyToleranceMetres'])
        positions = all_positions(shape)
        lons, lats = [p[0] for p in positions], [p[1] for p in positions]
        start = data.get('actual_start_date_time') or data.get('proposed_start_time') or data.get('proposed_start_date')
        works.append({
            'id': reference,
            'permit': data.get('permit_reference_number'),
            'street': title_case(data.get('street_name')),
            'town': title_case(data.get('town')),
            'highwayAuthority': data.get('highway_authority'),
            'promoter': data.get('promoter_organisation'),
            'activity': data.get('activity_type'),
            'category': data.get('work_category_ref'),
            'trafficManagement': data.get('current_traffic_management_type_ref') or data.get('traffic_management_type_ref'),
            'locationType': data.get('works_location_type'),
            'trafficSensitive': data.get('is_traffic_sensitive') == 'Yes',
            'status': 'in_progress' if in_progress else 'planned',
            'permitStatus': data.get('permit_status'),
            'start': start,
            'end': data.get('proposed_end_time') or data.get('proposed_end_date'),
            'updated': entry['key'][0],
            'bbox': [min(lons), min(lats), max(lons), max(lats)],
            'geometry': shape,
        })
        reasons['kept'] += 1
    works.sort(key=lambda work: work['id'])
    return works, reasons


def title_case(value: str | None) -> str | None:
    if not value:
        return value
    return ' '.join(word.capitalize() if word.isupper() else word for word in value.split())


# --- Output ---------------------------------------------------------------------------------------------

def tile_keys(bbox: list[float], size: float) -> list[str]:
    west, south, east, north = bbox
    return [f'{x}_{y}' for x in range(floor(west / size), floor(east / size) + 1)
            for y in range(floor(south / size), floor(north / size) + 1)]


def write_output(works: list[dict], manifest: dict) -> None:
    size = CONFIG['tileSizeDegrees']
    tiles: dict[str, list[dict]] = {}
    for work in works:
        for key in tile_keys(work['bbox'], size):
            tiles.setdefault(key, []).append(work)
    if OUTPUT.exists():
        shutil.rmtree(OUTPUT)
    (OUTPUT / 'tiles').mkdir(parents=True)
    for key, items in sorted(tiles.items()):
        (OUTPUT / 'tiles' / f'{key}.json').write_text(json.dumps({'tile': key, 'works': items}, separators=(',', ':')) + '\n')
    manifest['tileSizeDegrees'] = size
    manifest['tiles'] = {key: len(items) for key, items in sorted(tiles.items())}
    manifest['totalWorks'] = len(works)
    (OUTPUT / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--months', type=int, default=CONFIG['monthsToRead'], help='number of most recent archive months to read')
    parser.add_argument('--as-of', help='date to judge current works against (default: today, UTC)')
    parser.add_argument('--zip', action='append', default=[], help='use local permit zip files instead of downloading (oldest first)')
    parser.add_argument('--keep-downloads', help='directory to keep downloaded zips in (default: temporary, deleted after use)')
    args = parser.parse_args()

    as_of = dt.date.fromisoformat(args.as_of) if args.as_of else dt.datetime.now(dt.timezone.utc).date()
    base = os.environ.get('ROADWORKS_ARCHIVE_BASE', CONFIG['archiveBaseUrl']).rstrip('/')
    latest: dict[str, dict] = {}
    stats = {'events': 0, 'unreadable': 0}
    newest_event = None

    if args.zip:
        sources = [(Path(path).name, Path(path)) for path in args.zip]
        months = [name for name, _ in sources]
    else:
        keys = list_permit_months(base)[-args.months:]
        if not keys:
            log('No permit months found in the archive listing.')
            return 1
        months = [key.removeprefix('permit/').removesuffix('.zip') for key in keys]
        sources = [(key, None) for key in keys]

    keep_dir = Path(args.keep_downloads) if args.keep_downloads else None
    with tempfile.TemporaryDirectory() as temp:
        for name, path in sources:
            if path is None:
                path = (keep_dir or Path(temp)) / name.replace('/', '-')
                path.parent.mkdir(parents=True, exist_ok=True)
                if not path.exists():
                    download(f'{base}/{name}', path)
            log(f'Reading {name}')
            month_newest = read_month(path, latest, stats)
            if month_newest and (newest_event is None or month_newest > newest_event):
                newest_event = month_newest
            if keep_dir is None and path.parent == Path(temp):
                path.unlink()

    works, reasons = current_works(latest, as_of)
    manifest = {
        'schemaVersion': SCHEMA_VERSION,
        'generatedAt': dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace('+00:00', 'Z'),
        'asOf': as_of.isoformat(),
        'dataCompleteUntil': newest_event,
        'source': {
            'name': 'Department for Transport Street Manager open data (archived permit notifications)',
            'url': 'https://department-for-transport-streetmanager.github.io/street-manager-docs/open-data/',
            'licence': 'Open Government Licence v3.0',
            'licenceUrl': 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
            'attribution': 'Contains public sector information licensed under the Open Government Licence v3.0.',
            'months': months,
        },
        'region': CONFIG['region'],
        'coverageNote': 'Permits submitted after dataCompleteUntil, including most emergency and urgent works, are not included until the next monthly archive.',
        'stats': {**stats, **reasons},
    }
    write_output(works, manifest)
    log(f'Wrote {len(works)} works into {len(manifest["tiles"])} tiles ({json.dumps(manifest["stats"])})')
    return 0


if __name__ == '__main__':
    sys.exit(main())
