"""Convert Ordnance Survey National Grid (OSGB36, EPSG:27700) eastings/northings to WGS84 longitude/latitude.

Street Manager publishes works locations in British National Grid metres. Browsers and web maps use WGS84
degrees. This follows the Ordnance Survey's published method ("A guide to coordinate systems in Great
Britain"): an inverse Transverse Mercator projection on the Airy 1830 ellipsoid, then a seven-parameter
Helmert transformation to WGS84. Accuracy is a few metres, which is ample for matching roadworks to a route.
"""
from math import atan2, cos, radians, degrees, sin, sqrt, tan

# Airy 1830 ellipsoid and National Grid projection constants.
_A, _B = 6377563.396, 6356256.909
_F0 = 0.9996012717
_LAT0, _LON0 = radians(49.0), radians(-2.0)
_N0, _E0 = -100000.0, 400000.0
_E2 = 1 - (_B * _B) / (_A * _A)
_N = (_A - _B) / (_A + _B)

# WGS84 ellipsoid.
_WA, _WB = 6378137.0, 6356752.314245
_WE2 = 1 - (_WB * _WB) / (_WA * _WA)

# Helmert parameters, OSGB36 -> WGS84 (the inverse of the OS's published WGS84 -> OSGB36 set).
_TX, _TY, _TZ = 446.448, -125.157, 542.060
_S = -20.4894e-6
_RX, _RY, _RZ = (radians(seconds / 3600) for seconds in (0.1502, 0.2470, 0.8421))


def _meridional_arc(lat: float) -> float:
    n, n2, n3 = _N, _N * _N, _N ** 3
    d, s = lat - _LAT0, lat + _LAT0
    return _B * _F0 * (
        (1 + n + 1.25 * n2 + 1.25 * n3) * d
        - (3 * n + 3 * n2 + 2.625 * n3) * sin(d) * cos(s)
        + (1.875 * n2 + 1.875 * n3) * sin(2 * d) * cos(2 * s)
        - (35 / 24) * n3 * sin(3 * d) * cos(3 * s)
    )


def _osgb36_latlon(easting: float, northing: float) -> tuple[float, float]:
    lat, m = _LAT0, 0.0
    while True:
        lat = (northing - _N0 - m) / (_A * _F0) + lat
        m = _meridional_arc(lat)
        if abs(northing - _N0 - m) < 0.00001:
            break
    sin_lat = sin(lat)
    nu = _A * _F0 / sqrt(1 - _E2 * sin_lat * sin_lat)
    rho = _A * _F0 * (1 - _E2) / (1 - _E2 * sin_lat * sin_lat) ** 1.5
    eta2 = nu / rho - 1
    t = tan(lat)
    t2, t4, t6 = t * t, t ** 4, t ** 6
    sec = 1 / cos(lat)
    vii = t / (2 * rho * nu)
    viii = t / (24 * rho * nu ** 3) * (5 + 3 * t2 + eta2 - 9 * t2 * eta2)
    ix = t / (720 * rho * nu ** 5) * (61 + 90 * t2 + 45 * t4)
    x = sec / nu
    xi = sec / (6 * nu ** 3) * (nu / rho + 2 * t2)
    xii = sec / (120 * nu ** 5) * (5 + 28 * t2 + 24 * t4)
    xiia = sec / (5040 * nu ** 7) * (61 + 662 * t2 + 1320 * t4 + 720 * t6)
    de = easting - _E0
    lat_out = lat - vii * de ** 2 + viii * de ** 4 - ix * de ** 6
    lon_out = _LON0 + x * de - xi * de ** 3 + xii * de ** 5 - xiia * de ** 7
    return lat_out, lon_out


def to_wgs84(easting: float, northing: float) -> tuple[float, float]:
    """Return (longitude, latitude) in decimal degrees for a National Grid easting and northing."""
    lat, lon = _osgb36_latlon(easting, northing)
    # Geodetic -> cartesian on Airy 1830 (height taken as 0).
    sin_lat = sin(lat)
    nu = _A / sqrt(1 - _E2 * sin_lat * sin_lat)
    x1 = nu * cos(lat) * cos(lon)
    y1 = nu * cos(lat) * sin(lon)
    z1 = (1 - _E2) * nu * sin_lat
    # Helmert transformation.
    k = 1 + _S
    x2 = _TX + k * x1 - _RZ * y1 + _RY * z1
    y2 = _TY + _RZ * x1 + k * y1 - _RX * z1
    z2 = _TZ - _RY * x1 + _RX * y1 + k * z1
    # Cartesian -> geodetic on WGS84.
    p = sqrt(x2 * x2 + y2 * y2)
    lat_w = atan2(z2, p * (1 - _WE2))
    for _ in range(10):
        sin_w = sin(lat_w)
        nu_w = _WA / sqrt(1 - _WE2 * sin_w * sin_w)
        next_lat = atan2(z2 + _WE2 * nu_w * sin_w, p)
        if abs(next_lat - lat_w) < 1e-12:
            lat_w = next_lat
            break
        lat_w = next_lat
    return degrees(atan2(y2, x2)), degrees(lat_w)


__all__ = ['to_wgs84']
