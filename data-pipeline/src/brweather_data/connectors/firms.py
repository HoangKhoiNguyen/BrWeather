"""NASA FIRMS active fire hotspots (US10.1, T10.1-1; source checked in reports/sp02_fire_disaster_sources.md).

VIIRS 375 m near-real-time from NOAA-20 and NOAA-21 (not Suomi-NPP alone, which returned nothing for Hanoi
in SP-02). Two ways to read them:

- With FIRMS_MAP_KEY: the Area API, only the Hanoi box, 2 days.
- Without a key: the open 48-hour South-East Asia CSV files, filtered to the Hanoi box here.

Each row is a hotspot detected by a satellite (time of the overpass, confidence, fire radiative power), not a
confirmed fire, and never a cause of PM2.5. Data: NASA FIRMS / LANCE / ESDIS (CC0, credit requested).
"""
import csv
import io
from datetime import datetime, timezone

import requests

# Hanoi and about 50 km around it (SP-02): west, south, east, north
HANOI_BOX = (105.3, 20.5, 106.3, 21.5)
AREA_URL = "https://firms.modaps.eosdis.nasa.gov/api/area/csv/{key}/{source}/{w},{s},{e},{n}/{days}"
AREA_SOURCES = {"VIIRS_NOAA20_NRT": "NOAA-20", "VIIRS_NOAA21_NRT": "NOAA-21"}
OPEN_FILES = {
    "NOAA-20": "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_SouthEast_Asia_48h.csv",
    "NOAA-21": "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-21-viirs-c2/csv/J2_VIIRS_C2_SouthEast_Asia_48h.csv",
}
CONFIDENCE = {"l": "low", "n": "nominal", "h": "high", "low": "low", "nominal": "nominal", "high": "high"}


class SourceError(RuntimeError):
    """FIRMS failed; the message never contains the MAP_KEY."""


def in_box(lat: float, lon: float, box=HANOI_BOX) -> bool:
    w, s, e, n = box
    return w <= lon <= e and s <= lat <= n


def parse_csv(text: str, satellite: str, box=HANOI_BOX) -> list[dict]:
    """FIRMS VIIRS CSV -> hotspots inside the box. acq_time is HHMM in UTC ("58" = 00:58)."""
    out = []
    for row in csv.DictReader(io.StringIO(text)):
        try:
            lat, lon = float(row["latitude"]), float(row["longitude"])
            hhmm = row["acq_time"].strip().zfill(4)
            acq = datetime.strptime(f"{row['acq_date'].strip()} {hhmm}", "%Y-%m-%d %H%M").replace(tzinfo=timezone.utc)
        except (KeyError, ValueError):
            continue  # malformed line: skip it, do not stop the whole file
        if not in_box(lat, lon, box):
            continue
        frp = row.get("frp", "").strip()
        out.append({
            "satellite": satellite,
            "acq_time": acq,
            "lat": lat,
            "lon": lon,
            "confidence": CONFIDENCE.get(row.get("confidence", "").strip().lower()),
            "frp_mw": float(frp) if frp else None,
            "daynight": (row.get("daynight") or "").strip() or None,
        })
    return out


def targets(map_key: str = "", days: int = 2) -> list[tuple[str, str, str]]:
    """[(satellite, url, description without the key)] for NOAA-20 and NOAA-21."""
    if map_key:
        return [(sat, AREA_URL.format(key=map_key, source=src, w=HANOI_BOX[0], s=HANOI_BOX[1], e=HANOI_BOX[2],
                                      n=HANOI_BOX[3], days=days), f"area {src} {days}d")
                for src, sat in AREA_SOURCES.items()]
    return [(sat, url, f"open file {url.rsplit('/', 1)[-1]}") for sat, url in OPEN_FILES.items()]


def fetch_one(http: requests.Session, satellite: str, url: str, described: str, map_key: str = "") -> tuple[str, list[dict]]:
    """(raw CSV text, hotspots in the Hanoi box). Raises SourceError whose message never contains the key."""
    try:
        resp = http.get(url, timeout=60)
    except requests.RequestException as e:
        raise SourceError(f"FIRMS {described}: {type(e).__name__}") from None
    if resp.status_code != 200:
        raise SourceError(f"FIRMS {described}: HTTP {resp.status_code}")
    if not resp.text.lstrip().startswith("latitude"):
        # The Area API answers 200 with a plain-text message for an invalid key or a bad request
        snippet = resp.text[:60].strip()
        if map_key:
            snippet = snippet.replace(map_key, "***")
        raise SourceError(f"FIRMS {described}: unexpected answer {snippet!r}")
    return resp.text, parse_csv(resp.text, satellite)
