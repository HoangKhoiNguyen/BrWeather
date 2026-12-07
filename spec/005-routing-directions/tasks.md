# Tasks: 005 — Kết nối dịch vụ tính tuyến A→B (US9.1)

- **Input:** [spec.md](./spec.md), [plan.md](./plan.md), [contracts/routing.md](./contracts/routing.md)

---

## Phase 1: T9.1-1 (#124) — Connector Mapbox Directions & Kiểm thử 3 cặp điểm Hà Nội (`hungw05`)

- [x] T501 [US9.1] Viết đặc tả, kế hoạch kỹ thuật và hợp đồng JSON tại `spec/005-routing-directions/`
- [x] T502 [US9.1] Thêm `MAPBOX_ACCESS_TOKEN` vào `.env.example` và `load_mapbox_token()` trong `data-pipeline/src/brweather_data/config.py` (`#124`)
- [x] T503 [US9.1] Triển khai connector `data-pipeline/src/brweather_data/connectors/mapbox_routing.py` (hỗ trợ `driving`, `driving-traffic`, `walking`, `cycling`, ẩn token khi lỗi, attribution & safety notice) (`#124`)
- [x] T504 [US9.1] Viết bộ unit test tại `data-pipeline/tests/test_mapbox_routing.py` và chạy kiểm chứng thật 3 cặp điểm thử tại Hà Nội (`#124`)

---

## Phase 2: Hậu nối trên tuyến (Sprint 3 — `HoangKhoiNguyen`, `hieund215`)

- [ ] T505 [US9.1] Chọn 3–5 điểm trên tuyến và thời điểm đi qua từng điểm (`#125` / T9.1-2)
- [ ] T506 [US9.1] Endpoint điều kiện tuyến & giao diện Mobile (`#126`–`#130`)
