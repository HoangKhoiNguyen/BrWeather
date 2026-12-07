"""Tests for Mapbox Directions API connector (T9.1-1 / #124)."""
from datetime import timezone
from unittest.mock import Mock, patch

import pytest
import requests

from brweather_data.connectors.mapbox_routing import (
    ATTRIBUTION,
    RoutingError,
    fetch_route,
)


def _sample_mapbox_response():
    return {
        "code": "Ok",
        "routes": [
            {
                "distance": 7850.4,
                "duration": 1120.5,
                "geometry": {
                    "type": "LineString",
                    "coordinates": [
                        [105.85421, 21.02849],
                        [105.82210, 21.03215],
                        [105.79060, 21.03620],
                    ],
                },
            }
        ],
    }


@patch("brweather_data.connectors.mapbox_routing.requests.get")
def test_fetch_route_formats_lon_lat_url_and_returns_metadata(mock_get):
    resp = Mock()
    resp.json.return_value = _sample_mapbox_response()
    mock_get.return_value = resp

    route = fetch_route(
        origin=(21.0285, 105.8542),
        destination=(21.0362, 105.7906),
        profile="driving",
        access_token="pk.test_token_123",
    )

    called_url = mock_get.call_args.args[0]
    params = mock_get.call_args.kwargs["params"]
    assert called_url.endswith("/driving/105.8542,21.0285;105.7906,21.0362")
    assert params["geometries"] == "geojson"
    assert params["overview"] == "full"
    assert params["access_token"] == "pk.test_token_123"

    assert route.distance_km == 7.85
    assert route.duration_min == 18.7
    assert len(route.coordinates) == 3
    assert route.attribution == ATTRIBUTION
    assert route.fetched_at.tzinfo == timezone.utc

    as_dict = route.to_dict()
    assert as_dict["source"] == "Mapbox Directions"
    assert as_dict["origin"] == {"lat": 21.0285, "lon": 105.8542}
    assert as_dict["destination"] == {"lat": 21.0362, "lon": 105.7906}
    assert "luật giao thông" in as_dict["safety_notice"]


def test_fetch_route_rejects_invalid_profile_and_coordinates():
    with pytest.raises(ValueError):
        fetch_route((21.0, 105.8), (21.1, 105.9), profile="flying", access_token="pk.x")
    with pytest.raises(ValueError):
        fetch_route((95.0, 105.8), (21.1, 105.9), access_token="pk.x")
    with pytest.raises(ValueError):
        fetch_route((21.0, 105.8), (21.1, 200.0), access_token="pk.x")


def test_fetch_route_requires_non_empty_token(monkeypatch):
    monkeypatch.delenv("MAPBOX_ACCESS_TOKEN", raising=False)
    with pytest.raises(RuntimeError, match="MAPBOX_ACCESS_TOKEN"):
        fetch_route((21.0285, 105.8542), (21.0362, 105.7906))


@patch("brweather_data.connectors.mapbox_routing.requests.get")
def test_http_error_redacts_access_token(mock_get):
    secret = "pk.super_secret_token_xyz"
    mock_get.side_effect = requests.HTTPError(
        f"401 Client Error for url: https://api.mapbox.com/directions/v5/mapbox/driving/1,2;3,4?access_token={secret}&overview=full"
    )
    with pytest.raises(RoutingError) as exc_info:
        fetch_route((21.0285, 105.8542), (21.0362, 105.7906), access_token=secret)
    assert secret not in str(exc_info.value)
    assert "access_token=<REDACTED>" in str(exc_info.value)


@patch("brweather_data.connectors.mapbox_routing.requests.get")
def test_no_route_response_raises_routing_error(mock_get):
    resp = Mock()
    resp.json.return_value = {"code": "NoRoute", "message": "Impossible route between points", "routes": []}
    mock_get.return_value = resp
    with pytest.raises(RoutingError, match="Impossible route"):
        fetch_route((21.0285, 105.8542), (21.0362, 105.7906), access_token="pk.test")
