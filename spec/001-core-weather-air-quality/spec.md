# Feature Specification: 001 — Thời tiết, Chất lượng Không khí PM2.5, Bản đồ Trạm & Dự báo 24 giờ (MVP Sprint 1)

- **Feature Branch:** `001-core-weather-air-quality` (đã tích hợp trên `main` qua PR #171–#174)
- **Created:** 2026-11-13 (đồng bộ trạng thái thực tế: 2026-12-07)
- **Status:** In Verification (Pipeline & Backend đạt; QA Emulator đã ghi nhận lỗi cần sửa ở US1.1/US2.2; C-03 VPS chung đang mở)
- **GitHub Epics / Stories:** `#1` (E1), `#2` (E2), `#3` (E3), `#11` (US1.1), `#12` (US1.2), `#15` (US2.1), `#16` (US2.2), `#21` (US3.1), `#40` (C-03)

---

## User Scenarios & Testing *(bắt buộc)*

### User Story 1 — Xem thời tiết hiện tại tại địa điểm mình chọn (US1.1 / #11) — **Priority: P1**

Là người dân Hà Nội, tôi muốn xem thời tiết hiện tại tại địa điểm mình chọn (bằng GPS hoặc chọn tay theo quận/huyện) để biết trời đang thế nào trước khi ra ngoài.

- **Why this priority:** Đây là điểm vào chính của ứng dụng kết hợp thời tiết + không khí; cần chạy được cả khi người dùng từ chối quyền vị trí.
- **Independent Test:** Mở app trên emulator Android nối backend thật, từ chối quyền vị trí → chọn tay một quận (ví dụ Cầu Giấy) → kiểm tra đủ 8 trường hiện tại, đơn vị, nhãn nguồn Open-Meteo, giờ cập nhật VN và trạng thái cũ/null.

**Acceptance Scenarios:**
1. **Given** người dùng mở app lần đầu, **When** chưa bấm `"Dùng vị trí hiện tại"`, **Then** app không bật popup xin quyền vị trí và mặc định hiển thị `"Trung tâm Hà Nội"`.
2. **Given** người dùng mở màn Chọn địa điểm và bấm `"Dùng vị trí hiện tại"`, **When** người dùng chọn `"Don't allow"`, **Then** app hiện thông báo rõ ràng và vẫn cho phép chọn tay bất kỳ quận/huyện nào trong danh sách Hà Nội để cập nhật thời tiết.
3. **Given** người dùng cấp quyền vị trí (Precise hoặc Approximate) và thiết bị có GPS, **When** bấm `"Dùng vị trí hiện tại"`, **Then** app cập nhật địa điểm thành `"Vị trí của bạn"` và gọi API theo tọa độ GPS.
4. **Given** dữ liệu Open-Meteo có sẵn cho điểm gần nhất (≤ 25 km), **When** người dùng mở tab Thời tiết, **Then** app hiển thị đủ 8 chỉ số hiện tại (nhiệt độ, cảm giác như, độ ẩm, lượng mưa, tốc độ & hướng gió, chỉ số UV, trạng thái thời tiết), đúng đơn vị (`°C`, `%`, `mm`, `km/h`), nhãn `"Dữ liệu mô hình – Open-Meteo"` và giờ cập nhật theo giờ VN.
5. **Given** snapshot thời tiết mới nhất có `fetchedAt` cũ hơn 3 giờ, **When** hiển thị trên app, **Then** xuất hiện nhãn cảnh báo `"Cũ"` kèm giải thích rõ đang dùng bản đã lưu.
6. **Given** một trường thời tiết trả về `null` từ nguồn/API, **When** hiển thị trên app, **Then** trường đó hiển thị `"Không có dữ liệu"` và tuyệt đối không vẽ giá trị giả `0` hay hướng gió giả.

---

### User Story 2 — Xem dự báo thời tiết theo từng giờ trong 24 giờ tới (US1.2 / #12) — **Priority: P1**

Là người dân, tôi muốn xem dự báo thời tiết 24 giờ tới theo từng giờ để sắp xếp công việc trong ngày.

- **Why this priority:** Hỗ trợ trực tiếp quyết định mang áo mưa/chống nắng trong ngày và làm đầu vào cho tính năng chọn giờ ra ngoài (E8).
- **Independent Test:** Chạy `data_report weather` xác nhận mọi snapshot có đủ 24 giờ liên tục theo UTC, và kiểm tra dải 24 giờ trên app khi băng qua mốc 00:00 giờ VN.

**Acceptance Scenarios:**
1. **Given** pipeline vừa thu thập snapshot Open-Meteo, **When** chạy kiểm tra chất lượng `check_hourly_window`, **Then** mỗi tọa độ phải có đủ 24 bản ghi giờ liên tục theo UTC, sắp xếp tăng dần, không trùng giờ, đủ các trường bắt buộc.
2. **Given** dải 24 giờ trên app đi qua mốc nửa đêm (00:00 giờ VN), **When** người dùng cuộn ngang, **Then** app hiển thị vạch phân tách và nhãn ngày mới rõ ràng, không gây nhầm `01:00` ngày mai thành hôm nay.
3. **Given** mỗi giờ có giá trị `precipitationProbPct`, **When** hiển thị khả năng mưa, **Then** app ghi chú rõ đó là xác suất có mưa trong giờ đó, không diễn giải thành "mưa X% thời gian".

---

### User Story 3 — Xem PM2.5 hiện tại ở trạm đo gần địa điểm mình chọn (US2.1 / #15) — **Priority: P1**

Là người dân, tôi muốn xem nồng độ PM2.5 hiện tại ở trạm đo thật gần nhất để biết không khí quanh mình có ổn không.

- **Why this priority:** Giá trị cốt lõi của brWeather là số đo PM2.5 minh bạch từ trạm thật thay vì chỉ số AQI hộp đen.
- **Independent Test:** Chạy job `ingest_hourly` cho 5 trạm OpenAQ thật, gọi `GET /api/v1/stations?lat=&lon=` và kiểm tra thẻ trạm gần nhất trên màn hình `Không khí`.

**Acceptance Scenarios:**
1. **Given** pipeline thu thập theo giờ cho 5 trạm OpenAQ hoạt động tại Hà Nội (`2161306`, `2161292`, `4946812`, `4946813`, `6123215`), **When** chạy liên tục (kể cả chạy lặp lại), **Then** mọi lượt chạy đều có bản ghi trong `ingest_runs`, không sinh bản ghi trùng trong `air_measurements`, và lỗi ở 1 trạm không làm mất dữ liệu các trạm còn lại.
2. **Given** có ít nhất 1 trạm có số đo mới (`status = ok`), **When** người dùng mở màn hình Tổng quan, **Then** app hiển thị tên trạm gần nhất, khoảng cách (`km`), nồng độ `µg/m³`, mức màu kèm tên thang *"Mức tham khảo theo ngưỡng PM2.5 của VN_AQI (QĐ 1459/QĐ-TCMT)"*, nguồn `OpenAQ`, loại `Số đo`, và giờ đo theo giờ VN.
3. **Given** trạm gần nhất cách vị trí người dùng chọn > 10 km, **When** hiển thị thẻ PM2.5, **Then** app hiện cảnh báo `"trạm ở xa, số liệu có thể không phản ánh không khí nơi bạn chọn"`.

---

### User Story 4 — Xem các trạm đo trên bản đồ Hà Nội (US2.2 / #16) — **Priority: P1**

Là người dân, tôi muốn xem các trạm đo thật trên bản đồ Hà Nội để so sánh chất lượng không khí giữa các khu vực và chạm xem chi tiết từng trạm.

- **Why this priority:** Giúp người dân thấy rõ độ phủ thực tế của mạng lưới cảm biến tại Hà Nội và tránh ảo giác có số đo ở mọi con phố.
- **Independent Test:** Cuộn tới bản đồ MapLibre + OSM trên emulator, xác minh không có lớp nội suy vùng, phân biệt ghim màu theo PM2.5 với ghim xám thiếu dữ liệu, chạm vào cả hai loại ghim để mở `StationDetailScreen`.

**Acceptance Scenarios:**
1. **Given** màn hình Tổng quan tải xong danh sách trạm thật từ `/api/v1/stations`, **When** bản đồ MapLibre + OpenStreetMap hiển thị, **Then** chỉ có các ghim tròn rời rạc tại tọa độ trạm thật (kèm attribution OSM), không có lớp tô màu nội suy vùng giữa các trạm.
2. **Given** trạm không có số đo mới (ví dụ trạm `4946813` có `pm25 = null`), **When** hiển thị trên bản đồ và danh sách, **Then** ghim có màu xám (`#CBD5E1`) và trạng thái `"Không có dữ liệu"`.
3. **Given** người dùng chạm vào bất kỳ ghim trạm nào trên bản đồ (kể cả trạm thiếu dữ liệu), **When** sự kiện nhấn kích hoạt, **Then** app mở đúng màn hình chi tiết của trạm đó mà không bị sập.

---

### User Story 5 — Xem dự báo PM2.5 24 giờ tới tại trạm gần mình (US3.1 / #21) — **Priority: P2**

Là người dân, tôi muốn xem dự báo PM2.5 24 giờ tới phân biệt rõ với số đo quá khứ, và thấy thông báo minh bạch khi trạm chưa đủ dữ liệu dự báo.

- **Why this priority:** Hoàn thiện chuỗi giá trị nhìn trước 24 giờ (mốc demo Sprint 1), đồng thời xây nền tảng bảng dự báo bất biến cho đánh giá MAE ở Sprint 3.
- **Independent Test:** Gọi `GET /api/v1/stations/{id}/forecast` và mở `StationDetailScreen` cho cả trạm có dự báo và trạm chưa đủ lịch sử.

**Acceptance Scenarios:**
1. **Given** trạm đủ điều kiện dữ liệu lịch sử 48 giờ và job baseline (`persistence` / `seasonal_naive`) đã phát hành dự báo, **When** mở chi tiết trạm, **Then** dự báo 24 giờ được vẽ bằng nét đứt khác với cột số đo liền, ghi rõ `"Dự báo, không phải số đo"`, thời điểm phát hành (`issuedAt` giờ VN) và `modelVersion`.
2. **Given** trạm chưa đủ lịch sử để dự báo, **When** gọi `/stations/{id}/forecast` hoặc mở chi tiết trạm, **Then** API trả `available: false` (các trường dự báo là `null`), app hiển thị `"Chưa có dự báo"` trong khi số đo hiện tại và lịch sử 24 giờ vẫn hoạt động bình thường.
3. **Given** job dự báo chạy nhiều lần trong ngày, **When** lưu vào `pm25_forecasts`, **Then** bản ghi phát hành trước không bao giờ bị ghi đè (`UPDATE` bị chặn bởi trigger DB).

---

### Edge Cases

- **Ngoài vùng phủ thời tiết (> 25 km):** Backend `/api/v1/weather` trả `404`; app không treo/sập mà hiển thị thẻ thông báo lỗi rõ ràng.
- **Một trạm OpenAQ lỗi mạng/HTTP 429 hoặc không có số đo 48h (như `4946813`):** Pipeline commit độc lập từng trạm/bước (`pm25`, `weather`), gắn trạng thái `partial` nếu có lỗi cục bộ và lưu chi tiết lỗi (`kind: source | internal`) vào `ingest_runs.errors`.
- **Mất mạng / Backend ngừng hoạt động:** `client.ts` tự hủy request sau `TIMEOUT_MS = 10000 ms`, hiển thị trạng thái lỗi thay vì quay vòng vô hạn.
- **Khởi động lại máy chủ chung (C-03):** Dữ liệu nằm trong external volume `brweather_shared_pgdata`; sau reboot, các container `db`, `backend`, `pipeline`, `backup` tự khởi động lại và giữ nguyên dữ liệu.

---

## Requirements *(bắt buộc)*

### Functional Requirements

- **FR-001 (Ingest OpenAQ):** Pipeline phải thu thập PM2.5 theo giờ cho danh sách `ACTIVE_STATION_IDS` (5 trạm Hà Nội), lưu raw payload vào `raw_payloads`, ghi số đo sạch vào `air_measurements` theo khóa chính chống trùng `(source, station_id, parameter, measured_at)` và log mỗi lượt vào `ingest_runs`.
- **FR-002 (Ingest Open-Meteo):** Pipeline phải gọi Open-Meteo `timezone=UTC`, `wind_speed_unit=kmh`, `forecast_days=7`, lưu snapshot vào `weather_snapshots` (kèm `current_*` và `raw_payload_id`), `weather_hourly` (168 giờ) và `weather_daily` (7 ngày).
- **FR-003 (Weather 24h Quality Check):** `check_hourly_window` phải kiểm tra múi giờ UTC, thứ tự thời gian tăng dần, không trùng giờ, đủ 24 giờ liên tục từ giờ hiện tại và đủ trường bắt buộc; cảnh báo được ghi vào log và tổng hợp qua `data_report weather`.
- **FR-004 (REST API v1):** Backend Spring Boot phải cung cấp `/api/v1/health`, `/api/v1/weather?lat=&lon=`, `/api/v1/stations?lat=&lon=`, `/api/v1/stations/nearest?lat=&lon=`, `/api/v1/stations/{id}/forecast`, `/api/v1/stations/{id}/detail` theo đúng `contracts/rest-api.md`.
- **FR-005 (Append-Only Forecasts):** Cơ sở dữ liệu phải chặn mọi thao tác `UPDATE` trên `pm25_forecasts` bằng trigger và đánh chỉ mục `(station_id, target_time)`.
- **FR-006 (Mobile UX & Privacy):** Ứng dụng React Native phải hiển thị đầy đủ các màn hình `OverviewScreen` (kèm `StationMap`), `WeatherScreen`, `LocationScreen`, `StationDetailScreen`; chỉ xin quyền vị trí khi người dùng chủ động yêu cầu; tự đổi toàn bộ mốc thời gian UTC sang giờ VN (`UTC+7`).
- **FR-007 (Shared Always-On Environment — C-03):** Hệ thống Docker Compose (`docker-compose.yml` + `compose.shared.yml`) phải chạy đủ `db`, `migrate`, `backend`, `pipeline`, `backup`, giới hạn log `3 × 10 MB`, sao lưu tự động mỗi ngày lúc 02:00 giờ VN và chỉ mở cổng qua Tailscale trên VPS.

### Key Entities

- **`stations`**: Danh mục trạm quan trắc thật từ OpenAQ (`id`, `name`, `lat`, `lon`, `pm25_sensor_id`, `is_active`).
- **`raw_payloads`**: JSON thô lưu vết mọi phản hồi API từ OpenAQ và Open-Meteo.
- **`air_measurements`**: Chuỗi số đo PM2.5 sạch theo giờ UTC kèm `kind` (`observed`/`modelled`) và `quality_flag`.
- **`weather_snapshots` / `weather_hourly` / `weather_daily`**: Ảnh chụp dự báo thời tiết theo từng lượt lấy, không ghi đè snapshot cũ.
- **`pm25_forecasts`**: Dự báo PM2.5 bất biến theo `(station_id, issued_at, target_time)`.
- **`ingest_runs`**: Nhật ký mọi lượt chạy job kèm `status` (`running`/`success`/`partial`/`failed`), `records`, và mảng `errors`.

---

## Success Criteria *(đo lường được)*

- **SC-001:** 100% tọa độ thời tiết trong `data_report weather` đạt **24/24 giờ liên tục theo UTC** và **0 trường bắt buộc bị thiếu**. *(Đã xác minh đạt 5/5 điểm trên dữ liệu thật ngày 07/12/2026)*.
- **SC-002:** Job `ingest_hourly` chạy liên tục **24 giờ** trên môi trường chung (C-03), 100% lượt chạy có log trong `ingest_runs`, chạy lặp lại sinh **0 bản ghi trùng**. *(Đã xác minh idempotency và scheduler tự chạy phút 10 trên Docker cục bộ; chờ VPS C-03 chạy đủ 24 giờ)*.
- **SC-003:** Bộ kiểm thử tự động đạt 100%: `db/tests/test_storage.sql`, `mvn test` (backend), và `pytest` (58/58 test cốt lõi). *(Đã đạt)*.
- **SC-004:** Nghiệm thu US1.1 (`#47`) và US2.2 (`#59`) trên Android Emulator nối backend & dữ liệu thật hoàn tất biên bản kiểm thử và ghi nhận toàn bộ lỗi phát hiện được (`BUG-01` → `BUG-08` trong `docs/qa/acceptance-us1.1-us2.2.md`). *(Đã lập biên bản; US1.1 cần sửa BUG-01..03 trước khi chốt đạt hoàn toàn)*.
