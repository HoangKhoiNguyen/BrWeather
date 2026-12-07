# Research & Technical Decisions: 001 — Core Weather & Air Quality

Tổng hợp kết quả các spike nghiên cứu và quyết định kiến trúc cho Giai đoạn 1 (Sprint 1).

---

## 1. Cổng dữ liệu OpenAQ Hà Nội (SP-01 / #36)

- **Nguồn chi tiết:** [reports/data_gate_conclusion.md](../../reports/data_gate_conclusion.md), [reports/openaq_hanoi_coverage_30d.md](../../reports/openaq_hanoi_coverage_30d.md)
- **Kết quả kiểm tra 5 trạm hoạt động trong bán kính 25 km quanh Hà Nội:**
  - `2161306` — Minh Khai – Bắc Từ Liêm (từ 01/2024)
  - `2161292` — Số 46 Lưu Quang Vũ (từ 01/2024)
  - `4946812` — Công viên Nhân Chính – Khuất Duy Tiến (từ 07/2025)
  - `4946813` — Số 1 Giải Phóng – Bạch Mai / ĐHBK (từ 07/2025; thường gián đoạn tín hiệu — lý tưởng để kiểm thử trạng thái `missing`)
  - `6123215` — Dragon (từ 11/2025)
- **Trạm lịch sử phục vụ nghiên cứu/huấn luyện:** `7441` ("Hanoi", 11/2016–04/2025) và `4946811` ("556 Nguyễn Văn Cừ", 07/2025–07/2026).
- **Quyết định:** Không nội suy không gian giữa các trạm vì mật độ trạm Hà Nội thưa (chỉ 5 trạm hoạt động, khoảng cách 3–12 km); hiển thị trực tiếp số đo tại trạm gần nhất kèm khoảng cách và cảnh báo khi > 10 km.

---

## 2. Nguồn thời tiết Open-Meteo (T1.1-1 / #42 & T1.2-1 / #48)

- **Quyết định:** Dùng `https://api.open-meteo.com/v1/forecast` với `timezone=UTC`, `wind_speed_unit=kmh`, `forecast_days=7`.
- **Lý do:** Miễn phí cho mục đích phi thương mại (< 10.000 lượt/ngày), không cần API key, giấy phép CC BY 4.0 cho phép lưu trữ snapshot khi ghi nguồn rõ ràng (`Dữ liệu mô hình – Open-Meteo`).
- **Biến thu thập:**
  - `current` (8 biến): `temperature_2m`, `apparent_temperature`, `relative_humidity_2m`, `precipitation`, `weather_code`, `wind_speed_10m`, `wind_direction_10m`, `uv_index`.
  - `hourly` (10 biến): 8 biến trên + `precipitation_probability`, `boundary_layer_height` (phục vụ mô hình dự báo PM2.5 ở Sprint 4).
  - `daily` (7 biến): `temperature_2m_max`, `temperature_2m_min`, `precipitation_sum`, `precipitation_probability_max`, `weather_code`, `sunrise`, `sunset`.

---

## 3. Bản đồ di động: MapLibre + OpenFreeMap / OpenStreetMap (T2.2-1 / #57)

- **Quyết định:** Dùng `@maplibre/maplibre-react-native` với vector style `https://tiles.openfreemap.org/styles/liberty`.
- **Lý do:** Không cần khóa Google Maps/Mapbox trả phí, hỗ trợ đầy đủ marker tùy biến theo màu PM2.5 và hiển thị attribution OpenStreetMap trực tiếp trên bản đồ.
- **Lưu ý triển khai:** Trên Android emulator cần tắt/không dựa vào nội suy heatmap; các trạm vẽ bằng `<Marker>` rời rạc, trạm `pm25 === null` màu xám (`#CBD5E1`).

---

## 4. Môi trường chung chạy 24/7 (C-03 / #40)

- **Nguồn chi tiết:** [docs/shared-environment.md](../../docs/shared-environment.md)
- **Quyết định (chốt ngày 17/11/2026):**
  - **Server:** Oracle Cloud Always Free `VM.Standard.A1.Flex` (ARM, 2 OCPU / **6 GB RAM** / 50 GB boot volume, region **Singapore**, Ubuntu 24.04). Chọn 6 GB thay vì 12 GB để mức dùng RAM (~1,5–2,5 GB) luôn > 20%, tránh bị Oracle thu hồi máy do nhàn rỗi.
  - **Mạng truy cập:** **Tailscale** (gói Personal miễn phí ≤ 6 người) tạo mạng riêng `100.x.y.z`; Docker bind `DB_BIND_ADDR` và `API_BIND_ADDR` vào IP Tailscale thay vì `0.0.0.0` (vì cổng Docker đi vòng qua `ufw`).
  - **Khóa OpenAQ chung:** Chỉ đặt trong `.env` trên VPS, không chia sẻ qua chat; thành viên không chạy pipeline bằng khóa chung trên máy cá nhân.
  - **Bền vững dữ liệu:** Volume ngoài `brweather_shared_pgdata` + container `backup` chạy `pg_dump` lúc 02:00 giờ VN hằng ngày (giữ 7 ngày).
