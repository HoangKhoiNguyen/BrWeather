# Implementation Plan: 005 — Kết nối dịch vụ tính tuyến A→B (T9.1-1 / #124)

- **Branch:** `feature/t9.1-1-mapbox-routing` | **Spec:** [spec.md](./spec.md)
- **Date:** 2026-12-07 | **Status:** Implementing

---

## Summary

Xây dựng connector `data-pipeline/src/brweather_data/connectors/mapbox_routing.py` tích hợp **Mapbox Directions API v5** (theo đề xuất `SP-03`) trả về tuyến GeoJSON A→B đầy đủ cho các profile `driving`, `driving-traffic`, `walking`, `cycling`, kèm kiểm chứng trực tiếp 3 cặp điểm thử tại Hà Nội và unit test tự động trong `pytest`.

---

## Technical Context

- **API Endpoint:** `GET https://api.mapbox.com/directions/v5/mapbox/{profile}/{origin_lon},{origin_lat};{dest_lon},{dest_lat}`
- **Query Params:** `geometries=geojson`, `overview=full`, `steps=false`, `access_token=<MAPBOX_ACCESS_TOKEN>`
- **Config:** `MAPBOX_ACCESS_TOKEN` trong `.env` (khai báo mẫu trong `.env.example`, đọc qua `config.load_mapbox_token()`).
- **Attribution & Safety (ToS Mapbox):**
  - `attribution = "Directions powered by Mapbox"`
  - `safety_notice = "Thông tin tuyến chỉ mang tính tham khảo; luôn tuân thủ biển báo, luật giao thông và điều kiện thực tế."`

---

## Constitution Check

| Cổng | Trạng thái | Xác minh cụ thể |
|---|---|---|
| **G1 – Provenance & Null** | **PASS** | Mọi `RouteResult` kèm `source: "Mapbox Directions"`, `fetched_at` UTC, `attribution`, và không trả giá trị giả khi không tìm được tuyến. |
| **G2 – No Fabrication** | **PASS** | Sử dụng đúng khoảng cách/thời lượng/tọa độ từ Mapbox; kèm cảnh báo tuân thủ giao thông thực tế. |
| **G3 – Time & Immutability** | **PASS** | `fetched_at` dùng `datetime.now(timezone.utc)`. |
| **G4 – Privacy & Licensing** | **PASS** | `MAPBOX_ACCESS_TOKEN` chỉ nằm trong `.env`, không commit; mọi ngoại lệ HTTP được loại bỏ query `access_token` trước khi raise; hiển thị attribution Mapbox theo ToS. |
| **G5 – Testability** | **PASS** | Unit test mock đầy đủ (`test_mapbox_routing.py`) + smoke test thực tế 3 cặp điểm Hà Nội. |

---

## Project Structure

```text
BrWeather/
├── .env.example                                              # Thêm dòng MAPBOX_ACCESS_TOKEN=
├── spec/005-routing-directions/
│   ├── spec.md
│   ├── plan.md
│   ├── contracts/routing.md
│   └── tasks.md
└── data-pipeline/
    ├── src/brweather_data/
    │   ├── config.py                                         # Thêm load_mapbox_token()
    │   └── connectors/mapbox_routing.py                      # Connector Mapbox Directions API v5
    └── tests/
        └── test_mapbox_routing.py                            # Unit tests (mock HTTP + token redaction)
```
