# Biên bản kiểm thử chịu lỗi C-09 (`#133`): Mất nguồn, Dữ liệu rỗng, LLM lỗi

- **Người kiểm:** `hungw05` (`hungpvc`)
- **Ngày kiểm:** `08/12/2026`
- **Commit kiểm thử:** `69c9e0b` (`main`)
- **Môi trường:** Docker Compose (`db` PostgreSQL 16 + 13 migration, `backend` Spring Boot Java 21, `pipeline` Python 3.11) + Mobile React Native (`Medium_Phone_API_37.0`, Jest 12 suites).
- **Tiêu chí xong (`#133`):** Khi mất nguồn dữ liệu, dữ liệu rỗng hoặc LLM lỗi, hệ thống và app vẫn hiển thị nhãn cũ / văn bản dự phòng rõ ràng, **không sập** và **không bịa số** (`null` không bao giờ biến thành `0`).

---

## 1. Kết quả kiểm thử từng kịch bản chịu lỗi

| # | Kịch bản lỗi | Cách giả lập / Lệnh kiểm tra | Kết quả thực tế | Đánh giá |
|---|---|---|---|---|
| 1 | **Mất nguồn OpenAQ & Open-Meteo đồng thời (Pipeline)** | Tiêm lỗi `requests.ConnectionError("Simulated OpenAQ outage")` & `requests.Timeout("Simulated Open-Meteo timeout")` vào `brweather_data.jobs.ingest_hourly.run()` | `ingest_hourly.run()` trả `rc = 0` (không crash tiến trình), ghi bản ghi `run_id = 44` vào `ingest_runs` với `status = partial`, `records = 0`, lưu chi tiết mảng JSON `errors` theo từng trạm (`kind: "source"`, `stage: "weather"`). Toàn bộ dữ liệu cũ trong DB giữ nguyên vẹn. | **Đạt** |
| 2 | **Dữ liệu thời tiết rỗng / ngoài vùng phủ (`lat=0, lon=0`)** | `GET /api/v1/weather?lat=0&lon=0` | HTTP `404` JSON chuẩn: `{"error": "not_found", "message": "no recent weather data near this point"}`. Không trả `500`, không bịa số `0`. App (`WeatherScreen.tsx`) hiển thị thông báo thân thiện `Chưa có dữ liệu thời tiết cho ...`. | **Đạt** |
| 3 | **Tọa độ đầu vào không hợp lệ (`lat=999, lon=0`)** | `GET /api/v1/weather?lat=999&lon=0` | HTTP `400` JSON chuẩn: `{"error": "bad_request", "message": "lat must be in [-90, 90] and lon in [-180, 180]"}`. | **Đạt** |
| 4 | **Trạm ngừng gửi dữ liệu lâu ngày (dữ liệu cũ > 3h)** | `GET /api/v1/stations` với trạm `4946813` (ngừng gửi từ `2026-11-19T00:00:00Z`) | HTTP `200`, trạm trả `"status": "stale"`, `"reliability": "low"`, `"reliabilityReason": "Không có số đo nào trong 24 giờ qua."`, không ghi đè thành `0`. | **Đạt** |
| 5 | **Trạm không đủ dữ liệu để phát hành dự báo PM2.5** | `GET /api/v1/stations/4946813/forecast` | HTTP `200`: `{"stationId": 4946813, "available": false, "issuedAt": null, "modelVersion": null, "points": null}`. Không nội suy hay bịa đường dự báo. | **Đạt** |
| 6 | **LLM lỗi / chưa cấu hình `GEMINI_API_KEY` (Fallback văn bản mẫu)** | `POST /api/v1/explanations` với `{"anomalyId": 7}` (bất thường thật tại trạm Dragon, `GEMINI_API_KEY` để trống) | HTTP `200`: `"fallback": true`, `"fallback_reason": "llm_disabled"`, `"label": "Văn bản mẫu"`, `"model": "template-v1"`, `"issues": []`. Nội dung trích đúng số thực (`84,3 µg/m³`, trung vị `40,6 µg/m³`), thừa nhận trung thực không có trạm lân cận trong 10 km nên xếp nhóm `cần kiểm tra`. | **Đạt** |
| 7 | **Yêu cầu giải thích cho `anomalyId` không tồn tại** | `POST /api/v1/explanations` với `{"anomalyId": 999999}` | HTTP `404` JSON chuẩn: `{"error": "not_found", "message": "anomaly 999999 not found"}`, không sập backend. | **Đạt** |
| 8 | **Thiếu khóa nguồn đối chiếu `AQICN_TOKEN`** | `GET /api/v1/sources/compare?lat=21.0285&lon=105.8542` | HTTP `200`: nguồn `OpenAQ` vẫn trả bình thường (`status: "stale"`), nguồn `aqicn` trả `"value": null, "status": "not_configured"` kèm ghi công `aqicn.org`, không lưu DB và không làm lỗi toàn bộ thẻ so sánh. | **Đạt** |
| 9 | **Thiếu trường bắt buộc khi tính tuyến đường** | `POST /api/v1/route-conditions` thiếu `from`/`to` | HTTP `400`: `{"error": "bad_request", "message": "from and to with lat, lon are required"}`. | **Đạt** |
| 10 | **Dữ liệu thời tiết cũ > 3 giờ trên app** | Lùi `fetched_at` > 4 giờ trong `weather_snapshots` (kiểm cùng US1.3 mục 1.9) | App vẫn hiển thị bản đã lưu kèm badge `⚠️ Cũ · Cập nhật ...` và dòng cảnh báo `Chưa lấy được số liệu mới hơn 3 giờ, đang hiển thị bản đã lưu.`. | **Đạt** |

---

## 2. Bộ kiểm thử tự động bổ trợ

- **Backend Maven (`backend`):** `mvn -q test` thoát mã `0` — toàn bộ bộ kiểm thử Java (`ExplanationServiceTest`, `ExplanationRulesTest`, `AlertTest`, `PlannerTest`, `RouteTest`, `SourceComparisonTest`, `PushTest`, `RecommendationEngineTest`, `StationServiceTest`, `WeatherAggregatorTest`, `FireServiceTest`, `AdviceInputsTest`) đều **passed** (khi thiếu `FCM_SERVICE_ACCOUNT_FILE` tự tắt push an toàn: `push notifications: disabled`).
- **Mobile Jest (`mobile/app`):** `12/12` test suites, **`37/37` tests passed** (bao gồm `explanation.test.tsx`, `source-comparison.test.ts`, `weather-flags.test.ts`, `alerts.test.ts`, `fires.test.ts`, `route.test.ts`, `push.test.ts`, `App.test.tsx`).
- **Pipeline (`data-pipeline`):** Chạy trọn vẹn chuỗi 7 job theo `docs/pipeline-rerun.md` (`ingest_hourly` → `flag_weather` → `compute_reliability` → `detect_anomalies` → `forecast_pm25` → `store_forecast_evaluation` → `ingest_fires`), tất cả thoát mã `0` (`48` dòng dự báo `persistence-v1`, `20` điểm cháy vệ tinh NOAA-20/NOAA-21).

## 3. Kết luận C-09 (`#133`)

**ĐẠT (10/10 kịch bản).** Hệ thống giữ vững nguyên tắc Hiến pháp dự án (`spec/constitution.md`): khi mất nguồn ngoài, thiếu khóa API, dữ liệu rỗng hoặc LLM lỗi, pipeline vẫn ghi nhận lỗi có cấu trúc vào `ingest_runs` mà không làm mất dữ liệu cũ, backend trả mã HTTP/fallback chuẩn xác, và ứng dụng hiển thị nhãn cũ / văn bản mẫu an toàn, không sập.
