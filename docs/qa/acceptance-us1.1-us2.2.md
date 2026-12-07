# Biên bản kiểm thử nghiệm thu US1.1 (T1.1-6 / #47) và US2.2 (T2.2-3 / #59)

Người kiểm: hungw05 (hungpvc) — Ngày kiểm: 07/12/2026.
Tham chiếu Story: [#11 (US1.1)](https://github.com/HoangKhoiNguyen/BrWeather/issues/11), [#16 (US2.2)](https://github.com/HoangKhoiNguyen/BrWeather/issues/16).

## Môi trường kiểm thử

- **Commit:** `4eaea5d` (nhánh `main`)
- **Thiết bị / Emulator:** Android Emulator `Medium_Phone_API_37.0` (`sdk_gphone64_x86_64`), Android 17 (API 37)
- **App build:** `mobile/app` debug APK (`React Native 0.88.1`, `USE_MOCK = false`, `BASE_URL = http://10.0.2.2:8080/api/v1`)
- **Backend & DB:** Docker Compose cục bộ (`postgres:16` + migration `001–009`, Spring Boot `3.3.5`, `brweather-pipeline`), dữ liệu thật thu trực tiếp từ OpenAQ (5 trạm Hà Nội) và Open-Meteo ngày 07/12/2026 (đã xóa các bản ghi seed mẫu `990001–990004` để kiểm trên 100% dữ liệu thật).

Truy vấn đối chiếu dữ liệu gốc trong DB:

```sql
-- US1.1: snapshot thời tiết hiện tại và giờ gần nhất
SELECT snapshot_id, lat, lon, fetched_at, valid_time, temperature_c, apparent_temperature_c,
       humidity_pct, precipitation_mm, wind_speed_kmh, wind_direction_deg, uv_index, weather_code
FROM v_weather_current_latest ORDER BY snapshot_id;

-- US2.2: 5 trạm OpenAQ thật và số đo mới nhất
SELECT station_id, name, lat, lon, measured_at, value, unit, quality_flag, usable
FROM v_pm25_latest ORDER BY station_id;
```

---

## US1.1 – Xem thời tiết hiện tại tại địa điểm mình chọn (T1.1-6 / #47)

Tiêu chí nghiệm thu (#11):
- Chọn địa điểm bằng vị trí hiện tại hoặc chọn tay; từ chối quyền vị trí vẫn chọn tay được.
- Hiện nhiệt độ, cảm giác như, độ ẩm, lượng mưa, gió (tốc độ, hướng), UV, trạng thái.
- Đơn vị `°C`, `%`, `mm`, `km/h`.
- Ghi rõ là dữ liệu mô hình Open-Meteo, không phải số đo tại trạm.
- DoD: Mọi con số có nguồn, thời điểm, loại dữ liệu; thiếu thì `"Không có dữ liệu"`; dữ liệu cũ có nhãn.

| # | Kịch bản kiểm thử | Kết quả mong đợi | Kết quả thực tế trên emulator | Đánh giá |
|---|---|---|---|---|
| 1.1 | Mở app lần đầu | Không tự bật popup xin quyền vị trí; mặc định hiển thị `Trung tâm Hà Nội` | Mở app không hỏi quyền vị trí; màn hình mặc định hiển thị `Trung tâm Hà Nội` | **Đạt** |
| 1.2 | Mở màn Chọn địa điểm, bấm `Dùng vị trí hiện tại` | Hộp thoại quyền Android (`Precise` / `Approximate` / `While using` / `Only this time` / `Don't allow`) chỉ hiện lúc bấm nút | Hộp thoại quyền hệ thống hiện đúng lúc bấm nút | **Đạt** |
| 1.3 | Chọn `Don't allow` (từ chối quyền vị trí) rồi chọn tay khu vực `Cầu Giấy` | Báo rõ chưa cấp quyền, không sập; chọn tay `Cầu Giấy` cập nhật lại dữ liệu thời tiết cho Cầu Giấy | Hiện thông báo `"Bạn chưa cho phép dùng vị trí. Hãy chọn khu vực bên dưới."`; chọn `Cầu Giấy` cập nhật `Đang xem: Cầu Giấy (Bạn chọn tay)`, màn Thời tiết đổi sang `Cầu Giấy` (gió đổi từ `8.9 km/h` sang `5.4 km/h`, cao nhất `32°`) | **Đạt** |
| 1.4 | Cấp quyền vị trí và gửi tọa độ giả lập (`adb emu geo fix`) rồi bấm `Dùng vị trí hiện tại` | App lấy được vị trí, cập nhật nhãn thành `Vị trí của bạn` (`Vị trí hiện tại`) | Cập nhật thành `Vị trí của bạn` / `Vị trí hiện tại` thành công | **Đạt** |
| 1.5 | Kiểm tra đủ 8 trường hiện tại trên `WeatherScreen` | Đủ nhiệt độ, cảm giác như, độ ẩm, lượng mưa, gió (tốc độ + hướng), UV, trạng thái | Đủ các thẻ: nhiệt độ `28°`, trạng thái `Nắng`, `Cảm giác 32°`, Độ ẩm `80%`, Gió `8.9 km/h` + la bàn, UV `3.6 (Trung bình)`, Lượng mưa `0 mm` | **Không đạt** (xem **BUG-01**, **BUG-02**) |
| 1.6 | Kiểm tra tính trung thực số liệu so với DB & API | Mọi số hiển thị khớp nguồn Open-Meteo, không có số bịa/hardcode | Thẻ `Độ ẩm` luôn in cứng `"Điểm sương khoảng 19°"` (hardcode tại `WeatherScreen.tsx:126`); la bàn gió dùng mũi tên `➤` (chỉ Đông ở `0deg`) xoay `deg + 180` nên lệch 90°; backend lấy `current` từ `weather_hourly` thay vì `v_weather_current_latest` | **Không đạt** (xem **BUG-01**, **BUG-02**, **BUG-05**) |
| 1.7 | Kiểm tra đơn vị hiển thị (`°C`, `%`, `mm`, `km/h`) | Hiển thị đúng đủ các đơn vị `°C`, `%`, `mm`, `km/h` | `%`, `mm`, `km/h` đúng; nhiệt độ chỉ ghi `°` (`28°`, `C: 31° T: 24° · Cảm giác 32°`), thiếu `C` (`°C`) | **Không đạt** (xem **BUG-04**) |
| 1.8 | Kiểm tra nhãn nguồn và thời điểm cập nhật | Ghi rõ dữ liệu mô hình Open-Meteo và giờ cập nhật (giờ VN) | Hiển thị 2 badge: `Dữ liệu mô hình – Open-Meteo` và `Cập nhật 09:30` (khớp `02:30 UTC + 7`) | **Đạt** |
| 1.9 | Dữ liệu cũ (> 3 giờ): lùi `fetched_at` 4 giờ trong DB rồi mở lại tab Thời tiết | Hiện nhãn `Cũ` và giải thích rõ | Hiện badge vàng `⚠️ Cũ · Cập nhật 06:13` và dòng `"Chưa lấy được số liệu mới hơn 3 giờ, đang hiển thị bản đã lưu."` | **Đạt** |
| 1.10 | Trường bị `NULL`: đặt `uv_index = NULL`, `wind_direction_deg = NULL` trong DB | Hiện `"Không có dữ liệu"`, không vẽ giá trị giả `0` | `fmt()` hiện `–` thay vì `"Không có dữ liệu"`; thanh UV vẫn vẽ chấm trắng ở mức `0`; la bàn gió vẫn vẽ mũi tên hướng cố định (`?? 0`) | **Không đạt** (xem **BUG-02**, **BUG-03**) |
| 1.11 | Điểm ngoài vùng phủ (> 25 km, backend trả 404) | Không sập, hiện thông báo rõ ràng | Hiện thẻ lỗi `"Chưa có dữ liệu thời tiết cho ... Thử chọn địa điểm khác hoặc quay lại sau."` | **Đạt** |
| 1.12 | Đổi địa điểm từ tab Thời tiết | Có thể đổi địa điểm thuận tiện | Tab `Thời tiết` không có nút mở `LocationScreen`, phải chuyển về tab `Không khí` mới bấm `Đổi ▾` được | **Cần cải thiện** (xem **BUG-04**) |

---

## US2.2 – Xem các trạm đo trên bản đồ Hà Nội (T2.2-3 / #59)

Tiêu chí nghiệm thu (#16):
- Chỉ hiện trạm có số đo thật, tô màu theo PM2.5, chạm để xem chi tiết.
- Không nội suy vùng giữa các trạm.
- Trạm không có số mới màu xám `"Không có dữ liệu"`.

Dữ liệu 5 trạm OpenAQ thật tại thời điểm kiểm thử (07/12/2026 ~10:05 giờ VN):
- `4946812` — Công viên Nhân Chính - Khuất Duy Tiến (`31.7 µg/m³`, `08:00`, `ok`)
- `6123215` — Dragon (`38.3 µg/m³` lúc `07:00`, chuyển `stale` sau 10:00; sau lượt 03:10 UTC cập nhật `44.6 µg/m³` lúc `08:00`, `ok`)
- `2161292` — Số 46, phố Lưu Quang Vũ (`25.5 µg/m³`, `20:00` hôm trước, `stale`)
- `2161306` — Minh Khai - Bắc Từ Liêm (`32.3 µg/m³`, `20:00` hôm trước, `stale`)
- `4946813` — Số 1 đường Giải Phóng - phường Bạch Mai - ĐHBK (`NULL`, `missing`)

| # | Kịch bản kiểm thử | Kết quả mong đợi | Kết quả thực tế trên emulator | Đánh giá |
|---|---|---|---|---|
| 2.1 | Mở tab `Không khí` và cuộn tới bản đồ | Bản đồ MapLibre + OpenStreetMap tải được nền bản đồ Hà Nội, có ghi nguồn OSM `(i)` | Bản đồ nền OpenFreeMap/OSM hiển thị rõ đường phố Hà Nội, sông Hồng, nút attribution `(i)` ở góc dưới phải | **Đạt** |
| 2.2 | Chỉ hiện trạm có số đo thật, không nội suy vùng | Chỉ có các ghim điểm rời rạc tại tọa độ trạm thật, không có lớp tô màu nội suy/heatmap giữa các trạm | Chỉ hiển thị các ghim tròn rời rạc tại đúng vị trí trạm thật + chấm xanh vị trí đang xem; không có lớp nội suy vùng | **Đạt** |
| 2.3 | Tô màu ghim theo mức PM2.5 | Trạm có số đo được tô đúng màu theo thang PM2.5 (`32`, `38` → vàng `Trung bình`) | Ghim `32` (`4946812`), `38` (`6123215`), `26` (`2161292`) tô đúng màu vàng (`#FACC15`) | **Đạt** |
| 2.4 | Trạm không có dữ liệu (`status = missing`, trạm `4946813`) | Ghim màu xám, hiển thị trạng thái `"Không có dữ liệu"` | Trên bản đồ ghim `4946813` màu xám (`#CBD5E1`) với dấu `–` (`accessibilityLabel` có `"không có dữ liệu"`); trong danh sách ngay dưới ghi rõ `–` và `"Không có dữ liệu"` | **Đạt** |
| 2.5 | Trạm có dữ liệu cũ (`status = stale`, ví dụ `2161292` cũ 14 giờ) | Theo tiêu chí `"Trạm không có số mới màu xám 'Không có dữ liệu'"` | Trên bản đồ ghim `2161292` (`26`) và `6123215` khi cũ (`38`) vẫn giữ màu vàng nhưng làm mờ (`opacity: 0.55`) chứ không chuyển màu xám | **Không đạt / cần PO chốt** (xem **BUG-06**) |
| 2.6 | Chạm vào ghim trạm có số đo (`32` — `4946812`) trên bản đồ | Mở đúng màn chi tiết trạm `Công viên Nhân Chính - Khuất Duy Tiến`, hiện số `31.7 µg/m³`, biểu đồ 24 giờ qua (giờ thiếu để trống), thẻ dự báo `"Chưa có dự báo"` | Mở đúng trạm `4946812`, số `31.7 µg/m³`, biểu đồ 24 giờ qua có 23 cột và 1 ô trống ở giờ thiếu `10:00`, thẻ `"Chưa có dự báo"` rõ ràng | **Đạt** |
| 2.7 | Chạm vào ghim xám không có dữ liệu (`–` — `4946813`) trên bản đồ | Mở đúng trạm `Số 1 đường Giải Phóng - phường Bạch Mai - ĐHBK`, hiện `"Không có dữ liệu"`, không sập, không vẽ cột 0 | Mở đúng trạm `4946813`, hiện `—` / `"Không có dữ liệu"` / `"Chưa có số đo mới tại trạm này."`, thanh đo không có con trỏ giả, biểu đồ 24 giờ để trống hoàn toàn, không sập | **Đạt** |
| 2.8 | Khung nhìn ban đầu của bản đồ với đủ 5 trạm Hà Nội | Người dùng thấy đủ các trạm Hà Nội hoặc có thể nhận biết dễ dàng | Zoom cố định `10.4` cắt mất trạm `2161306` (`Minh Khai - Bắc Từ Liêm`, 12.1 km phía Tây Bắc) khỏi khung nhìn ban đầu; chưa có chú giải màu ghim ngay trên bản đồ | **Cần cải thiện** (xem **BUG-06**) |

---

## Danh sách lỗi ghi nhận

| Mã | Issue GitHub | Story / Task | Mức độ | Vị trí code | Mô tả lỗi & cách tái hiện |
|---|---|---|---|---|---|
| **BUG-01** | [#178](https://github.com/HoangKhoiNguyen/BrWeather/issues/178) | US1.1 (#47) | **Cao** | `mobile/app/src/screens/WeatherScreen.tsx:126` | **Hardcode số liệu giả `"Điểm sương khoảng 19°"`** trong thẻ Độ ẩm. Dù nhiệt độ thực tế là 28°C và độ ẩm 80% (điểm sương thực ~24°C) hay đổi sang khu vực khác, vẫn luôn hiện `19°`. Vi phạm trực tiếp nguyên tắc không hiển thị số liệu giả. |
| **BUG-02** | [#178](https://github.com/HoangKhoiNguyen/BrWeather/issues/178) | US1.1 (#47) | **Trung bình** | `mobile/app/src/screens/WeatherScreen.tsx:129, 222-231` | **La bàn hướng gió bị lệch 90° và không xử lý `null`:** (1) Ký tự `➤` mặc định chỉ hướng Đông (90°), xoay `deg + 180°` nên gió Nam (~180°) hiển thị mũi tên chỉ sang Đông thay vì Bắc; (2) Không hiện chữ hướng gió/góc độ; (3) Khi `windDirectionDeg = null`, fallback `?? 0` vẫn vẽ mũi tên giả thay vì `"Không có dữ liệu"`. |
| **BUG-03** | [#178](https://github.com/HoangKhoiNguyen/BrWeather/issues/178) | US1.1 (#47) | **Trung bình** | `mobile/app/src/screens/WeatherScreen.tsx:13, 131-133, 146-149`; `ui.tsx:51-53` | **Chưa tuân thủ DoD khi trường bị `null`:** (1) `fmt()` trả `'–'` thay vì `"Không có dữ liệu"`; (2) `BigTemp` khi `temperatureC = null` vẫn ghép thành `–°`; (3) Thẻ `Chỉ số UV` khi `uvIndex = null` vẫn vẽ chấm trắng ở vị trí `0` (`ratio = (null ?? 0) / 11`), dễ gây hiểu nhầm UV = 0. |
| **BUG-04** | [#178](https://github.com/HoangKhoiNguyen/BrWeather/issues/178) | US1.1 (#47) | **Thấp** | `mobile/app/src/screens/WeatherScreen.tsx:13, 47-53, 148`; `App.tsx:115` | **Thiếu ký hiệu đơn vị `°C` và nút đổi địa điểm trên tab Thời tiết:** Nhiệt độ chỉ hiển thị `°` (`28°`, `C: 31° T: 24° · Cảm giác 32°`) thay vì `°C` theo tiêu chí US1.1; tab `Thời tiết` không bấm vào tên địa điểm để mở `LocationScreen` được như tab `Không khí`. |
| **BUG-05** | [#176](https://github.com/HoangKhoiNguyen/BrWeather/issues/176) | US1.1 (#47) | **Thấp** | `backend/src/main/java/vn/brweather/service/WeatherService.java:51-55` | **Backend lấy `current` từ `weather_hourly` thay vì `v_weather_current_latest`:** Dù pipeline đã lưu các cột `current_*` của Open-Meteo (migration 001–002), `WeatherService.build()` vẫn lấy hàng gần nhất trong `weather_hourly`, làm giá trị hiện tại lệch nhẹ với `v_weather_current_latest` (ví dụ `26.3°C` lúc `02:00 UTC` so với `27.0°C` lúc `02:30 UTC`). |
| **BUG-06** | [#179](https://github.com/HoangKhoiNguyen/BrWeather/issues/179) | US2.2 (#59) | **Trung bình** | `mobile/app/src/components/StationMap.tsx:25, 31-46` | **Trạm dữ liệu cũ (`stale`) trên bản đồ & khung nhìn:** (1) Trạm `stale` (như `2161292` cũ > 13 giờ) vẫn tô màu theo giá trị PM2.5 cũ với `opacity: 0.55` thay vì màu xám `"Không có dữ liệu"` (cần PO chốt rõ ranh giới `stale` vs `missing` trên bản đồ); (2) Zoom mặc định `10.4` cắt mất trạm `2161306` ở Tây Bắc và chưa có chú giải màu ngay dưới/trên bản đồ. |
| **BUG-07** | [#179](https://github.com/HoangKhoiNguyen/BrWeather/issues/179) | US2.2 (#59) | **Thấp** | `mobile/app/src/components/ui.tsx:220, 235`; `StationDetailScreen.tsx:108-123` | **Biểu đồ & thẻ bất thường khi mảng rỗng:** `BarChart` truy cập `data[i].time` mà không kiểm tra `data.length === 0` (có thể crash nếu API trả mảng rỗng); thẻ `"BẤT THƯỜNG GẦN ĐÂY"` vẫn hiển thị khung rỗng khi `anomalies` là `[]`. |
| **BUG-08** | [#177](https://github.com/HoangKhoiNguyen/BrWeather/issues/177) | QA / CI | **Thấp** | `mobile/app/__tests__/App.test.tsx` | **`npm test` (Jest) thất bại:** Chưa cấu hình mock cho native module `@react-native-community/geolocation` (và `@maplibre/maplibre-react-native`), khiến test suite `App.test.tsx` lỗi ngay lúc import (`npx tsc --noEmit` đạt). |

---

## Kết luận nghiệm thu

| Story | Task | Số ca đạt | Lỗi mở | Đạt nghiệm thu? | Người kiểm, ngày |
|---|---|---|---|---|---|
| **US1.1** | T1.1-6 (#47) | 7/12 (4 không đạt, 1 cần cải thiện) | [#178](https://github.com/HoangKhoiNguyen/BrWeather/issues/178), [#176](https://github.com/HoangKhoiNguyen/BrWeather/issues/176) | **Chưa đạt hoàn toàn** — cần sửa ít nhất BUG-01 (số liệu hardcode), BUG-02 (la bàn gió), BUG-03 (hiển thị `null`) rồi kiểm lại | hungw05, 07/12/2026 |
| **US2.2** | T2.2-3 (#59) | 6/8 (1 cần PO chốt, 1 cần cải thiện) | [#179](https://github.com/HoangKhoiNguyen/BrWeather/issues/179) | **Đạt cơ bản** (bản đồ thật, không nội suy, chạm mở đúng chi tiết cả trạm có số lẫn trạm thiếu dữ liệu); cần chốt xử lý màu trạm `stale` (BUG-06) | hungw05, 07/12/2026 |
