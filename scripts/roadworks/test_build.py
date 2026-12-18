"""Unit tests for the roadworks build. Run with: python3 -m unittest discover -s scripts/roadworks"""
import datetime as dt
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402
from osgb import to_wgs84  # noqa: E402


class CoordinateTests(unittest.TestCase):
    # Reference values from PROJ (EPSG:27700 -> EPSG:4326, Helmert transformation).
    CASES = [
        ((401160, 298770), (-1.9843113, 52.5867340)),  # Walsall town centre
        ((493410.325215416, 230392.116276964), (-0.6418398, 51.9641704)),
        ((330000, 1000000), (-3.2159730, 58.8816328)),
    ]

    def test_matches_reference_points(self):
        for (easting, northing), (lon, lat) in self.CASES:
            got_lon, got_lat = to_wgs84(easting, northing)
            self.assertAlmostEqual(got_lon, lon, places=6)
            self.assertAlmostEqual(got_lat, lat, places=6)


class WktTests(unittest.TestCase):
    def test_point(self):
        self.assertEqual(build.parse_wkt('POINT(401160 298770)'), ('Point', [[(401160.0, 298770.0)]]))

    def test_linestring(self):
        kind, parts = build.parse_wkt('LINESTRING(1 2,3.5 4,5 6)')
        self.assertEqual(kind, 'LineString')
        self.assertEqual(parts, [[(1.0, 2.0), (3.5, 4.0), (5.0, 6.0)]])

    def test_polygon_keeps_outer_ring(self):
        kind, parts = build.parse_wkt('POLYGON((0 0,10 0,10 10,0 0),(2 2,3 2,3 3,2 2))')
        self.assertEqual(kind, 'Polygon')
        self.assertEqual(parts, [[(0.0, 0.0), (10.0, 0.0), (10.0, 10.0), (0.0, 0.0)]])

    def test_multilinestring(self):
        kind, parts = build.parse_wkt('MULTILINESTRING((0 0,1 1),(2 2,3 3))')
        self.assertEqual((kind, len(parts)), ('LineString', 2))

    def test_rejects_empty_and_unknown(self):
        self.assertIsNone(build.parse_wkt(''))
        self.assertIsNone(build.parse_wkt('CIRCLE(1 2)'))


class SimplifyTests(unittest.TestCase):
    def test_drops_points_within_tolerance(self):
        line = [(0, 0), (50, 1), (100, 0), (150, 40), (200, 0)]
        self.assertEqual(build.simplify(line, 5), [(0, 0), (100, 0), (150, 40), (200, 0)])

    def test_keeps_short_lines(self):
        self.assertEqual(build.simplify([(0, 0), (1, 1)], 5), [(0, 0), (1, 1)])


def event(reference, event_type, time, **data):
    base = {
        'work_reference_number': 'W1', 'permit_reference_number': 'W1-01',
        'works_location_coordinates': 'LINESTRING(401160 298770,401260 298870)',
        'street_name': 'PARK STREET', 'town': 'WALSALL', 'highway_authority': 'WALSALL METROPOLITAN BOROUGH COUNCIL',
        'permit_status': 'granted', 'work_status_ref': 'planned', 'traffic_management_type_ref': 'road_closure',
        'proposed_start_date': '2026-12-20T00:00:00.000Z', 'proposed_end_date': '2026-12-24T00:00:00.000Z',
    }
    base.update(data)
    return {'event_reference': reference, 'event_type': event_type, 'event_time': time, 'object_reference': base['permit_reference_number'],
            'object_type': 'PERMIT', 'version': 1, 'object_data': base}


def month_zip(directory: Path, name: str, events: list[dict]) -> Path:
    path = directory / name
    with zipfile.ZipFile(path, 'w') as archive:
        for index, item in enumerate(events):
            archive.writestr(f'{index}.json', json.dumps(item))
    return path


class StateTests(unittest.TestCase):
    def run_months(self, *months, as_of='2026-12-17'):
        latest, stats = {}, {'events': 0, 'unreadable': 0}
        with tempfile.TemporaryDirectory() as temp:
            for index, events in enumerate(months):
                build.read_month(month_zip(Path(temp), f'{index}.zip', events), latest, stats)
        return build.current_works(latest, dt.date.fromisoformat(as_of))

    def test_latest_event_wins_across_months_and_zip_order(self):
        works, _ = self.run_months(
            [event(2, 'PERMIT_GRANTED', '2026-11-02T10:00:00Z'), event(1, 'PERMIT_SUBMITTED', '2026-11-01T10:00:00Z', permit_status='submitted')],
            [event(3, 'WORK_START', '2026-12-20T08:00:00Z', work_status_ref='in_progress', actual_start_date_time='2026-12-20T08:00:00Z')],
        )
        self.assertEqual(len(works), 1)
        self.assertEqual(works[0]['status'], 'in_progress')
        self.assertEqual(works[0]['start'], '2026-12-20T08:00:00Z')
        self.assertEqual(works[0]['street'], 'Park Street')
        self.assertEqual(works[0]['geometry']['type'], 'LineString')

    def test_cancelled_stopped_and_ended_works_are_dropped(self):
        works, reasons = self.run_months([
            event(1, 'PERMIT_GRANTED', '2026-11-01T00:00:00Z'),
            event(2, 'PERMIT_CANCELLED', '2026-11-03T00:00:00Z', permit_status='cancelled'),
            event(3, 'WORK_STOP', '2026-11-05T00:00:00Z', work_reference_number='W2', permit_reference_number='W2-01',
                  permit_status='closed', work_status_ref='completed', actual_end_date_time='2026-11-05T00:00:00Z'),
            event(4, 'PERMIT_GRANTED', '2026-10-01T00:00:00Z', work_reference_number='W3', permit_reference_number='W3-01',
                  proposed_end_date='2026-11-01T00:00:00.000Z'),
        ])
        self.assertEqual(works, [])
        self.assertEqual((reasons['finished'], reasons['ended']), (2, 1))

    def test_refused_permit_replaced_by_new_permit_is_kept(self):
        works, _ = self.run_months([
            event(1, 'PERMIT_REFUSED', '2026-11-01T00:00:00Z', permit_status='refused'),
            event(2, 'PERMIT_SUBMITTED', '2026-11-02T00:00:00Z', permit_reference_number='W1-02', permit_status='submitted'),
        ])
        self.assertEqual([work['permit'] for work in works], ['W1-02'])

    def test_overrunning_work_is_kept_for_a_while(self):
        overrun = [event(1, 'WORK_START', '2026-12-01T00:00:00Z', work_status_ref='in_progress', proposed_end_date='2026-12-10T00:00:00.000Z')]
        self.assertEqual(len(self.run_months(overrun, as_of='2026-12-17')[0]), 1)
        self.assertEqual(len(self.run_months(overrun, as_of='2027-01-10')[0]), 0)

    def test_works_outside_region_are_ignored(self):
        works, _ = self.run_months([event(1, 'PERMIT_GRANTED', '2026-11-01T00:00:00Z', works_location_coordinates='POINT(530000 180000)')])
        self.assertEqual(works, [])


class TileTests(unittest.TestCase):
    def test_tile_keys_cover_bbox(self):
        self.assertEqual(build.tile_keys([-2.05, 52.55, -1.95, 52.58], 0.1), ['-21_525', '-20_525'])


if __name__ == '__main__':
    unittest.main()
