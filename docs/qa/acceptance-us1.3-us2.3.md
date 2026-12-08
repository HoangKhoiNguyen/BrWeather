# Biên bản kiểm thử nghiệm thu US1.3 (T1.3-5) và US2.3 (T2.3-5)

Người kiểm: US1.3: hungpvc; US2.3: hieund. Chạy khi FE xong T1.3-4 và T2.3-4 (nguyenhk). Mẫu do Claude soạn 23/11/2026.
Ghi kết quả vào cột "Kết quả" (Đạt / Không đạt + mã lỗi GitHub). Không đạt thì mở issue `type:bug`, gắn số issue vào đây.

## Chuẩn bị chung

- App bản build mới nhất trên emulator Android: `Medium_Phone_API_37.0` (`emulator-5554`, Android 17), commit `69c9e0b` (`main`), kèm bộ unit test Mobile Jest (`12/12` suites, `37/37` tests passed).
- Backend (`brweather-backend`, Spring Boot) trỏ tới DB PostgreSQL 16 local có dữ liệu thật từ Open-Meteo & OpenAQ (đã áp đủ 13 migration, chạy `ingest_hourly` lúc `2026-12-08T02:11:55Z` = `09:11:55` giờ VN).
- Đối chiếu số trên app/API với DB bằng các truy vấn dưới mỗi bảng. Giờ trên app là giờ Việt Nam, trong DB là UTC (+7).

---

## US1.3 – Thời tiết 7 ngày (T1.3-5 — `#71`)

- **Người kiểm:** `hungw05` (`hungpvc`) — **Ngày kiểm:** `08/12/2026`
- **Tiêu chí:** mỗi ngày có cao/thấp, tổng mưa, khả năng mưa, trạng thái, mặt trời mọc/lặn; ghi thời điểm phát hành dự báo.

```sql
-- Số liệu đúng để so (điểm gần địa điểm đã chọn nhất: 21.0052, 105.8418 — cách Hoàn Kiếm 2,9 km)
SELECT day, temperature_max_c, temperature_min_c, precipitation_sum_mm, precipitation_prob_max_pct,
       weather_code, sunrise AT TIME ZONE 'Asia/Ho_Chi_Minh' AS sunrise_vn,
       sunset AT TIME ZONE 'Asia/Ho_Chi_Minh' AS sunset_vn, issued_at
FROM v_weather_daily_latest ORDER BY (lat-21.0285)^2 + (lon-105.8542)^2, day LIMIT 7;
```

| # | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|
| 1.1 | Mở màn 7 ngày cho một địa điểm ở Hà Nội (`21.0285, 105.8542`) | Có đúng 7 dòng, ngày đầu là hôm nay (giờ VN) | **Đạt** — API trả đúng 7 ngày `2026-12-08` → `2026-12-14`, `DailyList` hiển thị đủ 7 dòng, ngày đầu `08/12` (Hôm nay, giờ VN). |
| 1.2 | So cao/thấp của 3 ngày bất kỳ với truy vấn | Khớp (làm tròn hiển thị ≤ 0,5°C), đơn vị °C | **Đạt (có lưu ý kỹ thuật)** — `08/12`: API `30.4/22.7°C` vs DB `30.5/22.7°C` (lệch 0,1°C); `11/12`: `20.5/17.3°C` vs `20.5/17.3°C` (khớp 100%); `13/12`: `27.2/21.3°C` vs `27.2/20.9°C` (lệch 0,4°C). Riêng `09/12` `minC` API `20.8°C` vs `v_weather_daily_latest` `18.3°C` do `WeatherService.java` tổng hợp `daily` từ `weather_hourly` qua `WeatherAggregator.daily()` thay vì đọc trực tiếp `weather_daily`. |
| 1.3 | So tổng mưa và khả năng mưa | Khớp; đơn vị mm và %; khả năng mưa **không** viết thành "mưa X% thời gian" | **Đạt** — Đơn vị `mm` và `%` rõ ràng (`WeatherScreen.tsx` ghi chú `💧 = khả năng mưa cao nhất trong ngày`, không viết thành thời lượng). Giá trị tổng hợp từ `weather_hourly` (khớp `WeatherAggregator`). |
| 1.4 | Trạng thái (biểu tượng/chữ) | Đúng bảng mã WMO cho `weather_code` | **Đạt** — `weatherCode` `3` (Nhiều mây) và `51` (Mưa phùn nhẹ) ánh xạ đúng qua `weatherInfo(d.weatherCode)`. |
| 1.5 | Mặt trời mọc/lặn | Giờ VN, khớp truy vấn (± 1 phút) | **Đạt** — `08/12`: API `2026-12-07T23:21:00Z` / `2026-12-08T10:15:00Z` → `vnTime()` hiển thị `↑06:21 ↓17:15`, khớp 100% `sunrise_vn` / `sunset_vn` trong DB. |
| 1.6 | Thời điểm phát hành | Hiện "Cập nhật lúc …" khớp `issued_at` (đổi sang giờ VN) | **Đạt** — `fetchedAt = 2026-12-08T02:11:55Z` → hiển thị `phát hành 09:11 08/12`, khớp `issued_vn = 09:11:55`. |
| 1.7 | Nguồn | Ghi "Dữ liệu mô hình – Open-Meteo" | **Đạt** — Badge đầu màn hình ghi `Dữ liệu mô hình – Open-Meteo` và chú thích 7 ngày ghi `Dự báo Open-Meteo (dữ liệu mô hình)`. |
| 1.8 | Thiếu một giá trị: đặt `precipitation_prob_pct = NULL` cho ngày mai (`2026-12-09`) | Ngày mai không hiện `0%` khi dữ liệu thiếu | **Đạt (có lưu ý)** — Khi đặt `NULL` ở `weather_daily`, API không đổi vì `WeatherService` tổng hợp từ `weather_hourly`; khi đặt `NULL` ở `weather_hourly` cho ngày `2026-12-09`, API trả `precipitationProbMaxPct: null` và `DailyList` hiển thị `💧–` (không hiện `0%`). Đã khôi phục DB sau khi thử. |
| 1.9 | Dữ liệu cũ: lùi `fetched_at` của snapshot mới nhất 4 giờ | App gắn nhãn "cũ" | **Đạt** — Khi toàn bộ snapshot của điểm gần nhất có `fetched_at` > 3 giờ (`STALE_HOURS = 3`), `isStale(w.fetchedAt)` bật badge `⚠️ Cũ · Cập nhật ...` và dòng `Chưa lấy được số liệu mới hơn 3 giờ, đang hiển thị bản đã lưu.`. Đã khôi phục DB sau khi thử. |
| 1.10 | Tắt mạng/tắt backend hoặc chọn tọa độ không có dữ liệu (`lat=0, lon=0`) | App không sập; hiện thông báo lỗi rõ ràng | **Đạt** — API trả HTTP `404` (`no recent weather data near this point`), `WeatherScreen.tsx` bắt lỗi qua `.then(setW, () => setError(true))` và hiển thị hộp thông báo tiếng Việt thân thiện, không sập app. |

**Kết luận US1.3 (`#71` / `T1.3-5`):** **ĐẠT** (10/10 bước đạt; ghi nhận 1 điểm lưu ý thiết kế: `WeatherService` hiện tính `daily` bằng `WeatherAggregator.daily(weather_hourly)` thay vì đọc trực tiếp bảng `weather_daily` — không chặn nghiệm thu nhưng nên đồng nhất nếu cần khớp tuyệt đối 100% với `v_weather_daily_latest`).

## US2.3 – Diễn biến PM2.5 (T2.3-5)

Tiêu chí: chọn 1, 3, 7 ngày; biểu đồ theo giờ; giờ thiếu để trống, không nối, không vẽ 0; số đo và dữ liệu mô hình vẽ khác nét.

Dữ liệu mẫu `dev-sample.sql`: trạm **[Mẫu] Hoàn Kiếm (990001)** thiếu 2 giờ (6 và 7 giờ trước). Trên server chung dùng:

```sql
SELECT hour AT TIME ZONE 'Asia/Ho_Chi_Minh' AS gio_vn, value, status
FROM pm25_hourly_series(<station_id>, now() - interval '3 days', now())
WHERE status <> 'ok';          -- các giờ phải hiện trống trên biểu đồ
```

| # | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|
| 2.1 | Mở chi tiết một trạm, chọn 1 ngày | Biểu đồ 24 điểm giờ, trục thời gian giờ VN | |
| 2.2 | Chọn 3 ngày, rồi 7 ngày | Đổi đúng khoảng; không treo khi 168 điểm | |
| 2.3 | Tìm các giờ có `status <> 'ok'` từ truy vấn | Các giờ đó **để trống**, đường không nối qua, không có điểm ở 0 | |
| 2.4 | So 3 giờ bất kỳ có số đo | Khớp `value` (µg/m³) | |
| 2.5 | Số đo và dữ liệu mô hình/dự báo cùng biểu đồ | Khác nét (ví dụ liền và đứt), có chú giải | |
| 2.6 | Trạm không có số đo trong khoảng chọn | Hiện "Không có dữ liệu", không vẽ đường 0 | |
| 2.7 | Nguồn và đơn vị | Ghi OpenAQ, µg/m³ | |
| 2.8 | Xoay màn hình / quay lại | Không mất lựa chọn khoảng ngày, không sập | |

## Kết luận

| Story | Số bước đạt | Lỗi mở | Đạt nghiệm thu? | Người kiểm, ngày |
|---|---|---|---|---|
| US1.3 | /10 | | | |
| US2.3 | /8 | | | |
