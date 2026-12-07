"""Mapbox Directions API v5 client (SP-03 / T9.1-1 / #124).

Free tier: 100,000 requests/month, 300 req/min. Supports driving, driving-traffic, walking, cycling.
Attribution ("Directions powered by Mapbox") and traffic safety notice are required by Mapbox ToS.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

import requests

from brweather_data.config import load_mapbox_token

DIRECTIONS_URL = "https://api.mapbox.com/directions/v5/mapbox"
ALLOWED_PROFILES = frozenset({"driving", "driving-traffic", "walking", "cycling"})
ATTRIBUTION = "Directions powered by Mapbox"
SAFETY_NOTICE = (
    "Thông tin tuyến chỉ mang tính tham khảo; luôn tuân thủ biển báo, "
    "luật giao thông và điều kiện thực tế."
)
_TOKEN_PARAM_RE = re.compile(r"(access_token=)[^&\s\"']+")


class RoutingError(RuntimeError):
    """Raised when the routing provider fails or returns no valid route."""


@dataclass(frozen=True)
class RouteResult:
    source: str
    profile: str
    fetched_at: datetime
    origin: tuple[float, float]
    destination: tuple[float, float]
    distance_m: float
    duration_s: float
    coordinates: list[tuple[float, float]]  # GeoJSON (lon, lat)
    attribution: str = ATTRIBUTION
    safety_notice: str = SAFETY_NOTICE

    @property
    def distance_km(self) -> float:
        return round(self.distance_m / 1000.0, 2)

    @property
    def duration_min(self) -> float:
        return round(self.duration_s / 60.0, 1)

    def to_dict(self) -> dict[str, Any]:
        return {
            "source": self.source,
            "profile": self.profile,
            "fetched_at": self.fetched_at.isoformat(),
            "origin": {"lat": self.origin[0], "lon": self.origin[1]},
            "destination": {"lat": self.destination[0], "lon": self.destination[1]},
            "distance_m": round(self.distance_m, 1),
            "distance_km": self.distance_km,
            "duration_s": round(self.duration_s, 1),
            "duration_min": self.duration_min,
            "coordinates": [[lon, lat] for lon, lat in self.coordinates],
            "attribution": self.attribution,
            "safety_notice": self.safety_notice,
        }


def _validate_point(label: str, point: tuple[float, float]) -> tuple[float, float]:
    lat, lon = float(point[0]), float(point[1])
    if not (-90.0 <= lat <= 90.0):
        raise ValueError(f"{label} latitude out of range [-90, 90]: {lat}")
    if not (-180.0 <= lon <= 180.0):
        raise ValueError(f"{label} longitude out of range [-180, 180]: {lon}")
    return lat, lon


def _redact(text: str) -> str:
    return _TOKEN_PARAM_RE.sub(r"\1<REDACTED>", text)


def fetch_route(
    origin: tuple[float, float],
    destination: tuple[float, float],
    profile: str = "driving",
    access_token: str | None = None,
    timeout: int = 20,
) -> RouteResult:
    """Fetch an A->B route from Mapbox Directions API v5.

    Args:
        origin: (lat, lon) of starting point.
        destination: (lat, lon) of ending point.
        profile: one of 'driving', 'driving-traffic', 'walking', 'cycling'.
        access_token: optional override; defaults to MAPBOX_ACCESS_TOKEN in .env.
        timeout: HTTP timeout in seconds.
    """
    if profile not in ALLOWED_PROFILES:
        raise ValueError(f"Unsupported profile {profile!r}; expected one of {sorted(ALLOWED_PROFILES)}")
    o_lat, o_lon = _validate_point("origin", origin)
    d_lat, d_lon = _validate_point("destination", destination)
    token = access_token.strip() if access_token is not None else load_mapbox_token()
    if not token:
        raise RuntimeError("MAPBOX_ACCESS_TOKEN is empty.")

    url = f"{DIRECTIONS_URL}/{profile}/{o_lon},{o_lat};{d_lon},{d_lat}"
    try:
        resp = requests.get(
            url,
            params={
                "geometries": "geojson",
                "overview": "full",
                "steps": "false",
                "access_token": token,
            },
            timeout=timeout,
        )
        resp.raise_for_status()
        payload = resp.json()
    except requests.RequestException as exc:
        raise RoutingError(f"Mapbox Directions request failed: {_redact(str(exc))}") from None

    code = payload.get("code")
    routes = payload.get("routes") or []
    if code != "Ok" or not routes:
        msg = payload.get("message") or code or "no route found"
        raise RoutingError(f"Mapbox Directions returned no route: {msg}")

    best = routes[0]
    coords_raw = (best.get("geometry") or {}).get("coordinates") or []
    if len(coords_raw) < 2:
        raise RoutingError("Mapbox Directions returned an empty geometry")

    return RouteResult(
        source="Mapbox Directions",
        profile=profile,
        fetched_at=datetime.now(timezone.utc),
        origin=(o_lat, o_lon),
        destination=(d_lat, d_lon),
        distance_m=float(best["distance"]),
        duration_s=float(best["duration"]),
        coordinates=[(float(c[0]), float(c[1])) for c in coords_raw],
    )
