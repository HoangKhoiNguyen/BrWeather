# Feature Specification: 005 — Kết nối dịch vụ tính tuyến A→B (US9.1 / T9.1-1 / #124)

- **Feature Branch:** `feature/t9.1-1-mapbox-routing`
- **Created:** 2026-12-07
- **Status:** Implementing (T9.1-1 / #124)
- **GitHub References:** Story `#32` (US9.1), Task `#124` (`T9.1-1`), Phụ thuộc `#37` (`SP-03`), Hậu nối `#125` (`T9.1-2` chọn 3–5 điểm trên tuyến)
- **Căn cứ khảo sát:** [reports/routing_service_survey.md](../../reports/routing_service_survey.md) (SP-03 — chọn **Mapbox Directions API**, free tier 100.000 request/tháng)

---

## User Scenarios & Testing *(bắt buộc)*

### User Story 1 — Lấy tuyến đường A→B theo phương tiện tại Hà Nội (US9.1 / #32) — **Priority: P1**

Là người dân Hà Nội, tôi muốn hệ thống tính được tuyến đường đi từ điểm A đến điểm B (đi bộ, xe đạp, lái xe) kèm quãng đường, thời lượng ước tính và chuỗi tọa độ tuyến, làm đầu vào lấy mẫu 3–5 điểm thời tiết & PM2.5 dọc đường.

- **Independent Test:** Gọi `fetch_route(origin, destination, profile)` qua Mapbox Directions API với 3 cặp điểm thật tại Hà Nội (trung tâm, qua cầu vượt sông Hồng, đi bộ/xe đạp) và xác minh kết quả hợp lệ kèm attribution.

**Acceptance Scenarios:**
1. **Given** tọa độ điểm đi `(lat, lon)` và điểm đến `(lat, lon)` hợp lệ tại Hà Nội cùng `profile` thuộc `{"driving", "driving-traffic", "walking", "cycling"}`, **When** gọi `fetch_route`, **Then** trả về đối tượng `RouteResult` chứa `distance_m > 0`, `duration_s > 0`, `coordinates` (danh sách `(lon, lat)` GeoJSON không rỗng), `source = "Mapbox Directions"`, `attribution = "Directions powered by Mapbox"`, và `safety_notice` nhắc tuân thủ luật giao thông thực tế.
2. **Given** `MAPBOX_ACCESS_TOKEN` bị thiếu hoặc rỗng, **When** gọi `fetch_route`, **Then** ném lỗi rõ ràng (`RuntimeError`) hướng dẫn cấu hình `.env` — tuyệt đối không lộ token trong log/exception.
3. **Given** tọa độ ngoài phạm vi hợp lệ (`lat` ngoài `[-90, 90]` hoặc `lon` ngoài `[-180, 180]`) hoặc `profile` không được hỗ trợ, **When** gọi `fetch_route`, **Then** từ chối sớm bằng `ValueError` trước khi gọi mạng.
4. **Given** Mapbox trả về mã lỗi (`code != "Ok"` hoặc `routes` rỗng, hoặc HTTP 4xx/5xx/timeout), **When** xử lý phản hồi, **Then** ném `RoutingError` kèm thông điệp an toàn (không chứa `access_token` trong URL lỗi).

---

### Edge Cases

- **Thứ tự tọa độ Mapbox:** Mapbox Directions API nhận `{lon},{lat};{lon},{lat}` (kinh độ trước, vĩ độ sau). Hàm Python nhận `(lat, lon)` nhất quán với phần còn lại của `brweather_data` (`open_meteo.py`) và tự chuyển sang `lon,lat` khi dựng URL.
- **Bảo mật token trong thông báo lỗi:** `requests.HTTPError` mặc định có thể chứa full URL kèm `?access_token=...`; connector phải lọc bỏ/ẩn token khỏi thông điệp ngoại lệ trước khi raise.
- **Fallback `driving-traffic`:** Theo `SP-03`, khi khu vực chưa có dữ liệu giao thông thời gian thực, Mapbox tự trả kết quả `driving` — connector chấp nhận bình thường và giữ nguyên `profile` đã yêu cầu.

---

## Requirements *(bắt buộc)*

- **FR-501:** Bổ sung `MAPBOX_ACCESS_TOKEN` vào `.env.example` và hàm hỗ trợ đọc cấu hình trong `data-pipeline/src/brweather_data/config.py` (không bắt buộc với các job không dùng routing).
- **FR-502:** Triển khai connector `data-pipeline/src/brweather_data/connectors/mapbox_routing.py` gọi `https://api.mapbox.com/directions/v5/mapbox/{profile}/{lon1},{lat1};{lon2},{lat2}` với `geometries=geojson`, `overview=full`, `steps=false`.
- **FR-503:** Mọi kết quả tuyến phải kèm `source`, `profile`, `fetched_at` (UTC), `attribution` (`"Directions powered by Mapbox"`), và `safety_notice` (đúng điều kiện ToS Mapbox trong `SP-03`).
- **FR-504:** Có unit test đầy đủ tại `data-pipeline/tests/test_mapbox_routing.py` (mock HTTP) và kiểm chứng chạy thật với **3 cặp điểm thử tại Hà Nội** (Hoàn Kiếm → Cầu Giấy `driving`, ĐHBK → Long Biên qua cầu Chương Dương `cycling`, Hồ Tây → Ba Đình `walking`).

---

## Success Criteria *(đo lường được)*

- **SC-501:** Lấy được tuyến thật qua Mapbox Directions API cho **3/3 cặp điểm thử tại Hà Nội** (đủ `distance_km`, `duration_min`, `coordinates` ≥ 2 điểm).
- **SC-502:** 100% unit test trong `tests/test_mapbox_routing.py` đạt (gồm kiểm tra ẩn `access_token` khi có lỗi HTTP).
- **SC-503:** Không lộ `MAPBOX_ACCESS_TOKEN` trong code, log hay exception.
