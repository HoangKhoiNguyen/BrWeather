# Biên bản kiểm thử nghiệm thu US2.1 (T2.1-5 / #56)

Người kiểm: hieund. Mẫu do Claude soạn 07/12/2026 (đề xuất, hieund chỉnh và chạy). Ghi kết quả vào cột "Kết quả" (**Đạt** / **Không đạt** + số issue `type:bug`).
Tham chiếu Story: [#15 (US2.1)](https://github.com/HoangKhoiNguyen/BrWeather/issues/15).

Tiêu chí nghiệm thu US2.1:
- Tên trạm đo thật gần nhất và khoảng cách.
- Giá trị µg/m³ và mức màu có tên thang; không tự quy đổi AQI.
- Trạm xa hơn 10 km ghi "trạm ở xa, có thể không đại diện".

Cộng thêm Definition of Done mục 2: con số có nguồn, thời điểm, loại dữ liệu; thiếu thì "Không có dữ liệu", không thành 0; dữ liệu cũ có nhãn.

## Môi trường kiểm thử (điền khi chạy)

- **Commit:** `_______` (nhánh `main`, nên có patch 06 và 07: bản đồ xám cho trạm cũ, dòng lý do tin cậy)
- **Emulator:** `_______` (Android ___)
- **App:** debug APK, `USE_MOCK = false`, `BASE_URL = _______`
- **Backend & DB:** Docker Compose cục bộ hoặc server chung (ghi rõ). Dữ liệu OpenAQ thật, không dùng seed mẫu.

Truy vấn đối chiếu:

```sql
-- Trạm đang hoạt động và số đo mới nhất (giờ VN = UTC + 7)
SELECT s.id, s.name, s.lat, s.lon, m.value, m.unit, m.measured_at, m.kind, m.quality_flag
FROM stations s
LEFT JOIN LATERAL (
    SELECT value, unit, measured_at, kind, quality_flag FROM air_measurements
    WHERE station_id = s.id AND parameter = 'pm25' AND source = 'openaq'
    ORDER BY measured_at DESC LIMIT 1
) m ON TRUE
WHERE s.is_active ORDER BY s.id;

-- Mức tin cậy và câu lý do mới nhất
SELECT station_id, computed_at, level, details ->> 'summary' AS reason FROM v_reliability_latest;
```

Khoảng cách tự tính để so (km, công thức haversine):

```sql
SELECT id, name,
       round((6371 * 2 * asin(sqrt(power(sin(radians(lat - :lat) / 2), 2)
             + cos(radians(:lat)) * cos(radians(lat)) * power(sin(radians(lon - :lon) / 2), 2))))::numeric, 1) AS km
FROM stations WHERE is_active ORDER BY km;
```

## Các bước

| # | Bước | Kết quả mong đợi | Kết quả |
|---|---|---|---|
| 1 | Chọn tay "Trung tâm Hà Nội", mở tab **Không khí** | Thẻ lớn là trạm có `km` nhỏ nhất theo truy vấn khoảng cách; tên trạm đúng tên trong `stations` | |
| 2 | Đọc khoảng cách trên thẻ | Khớp cột `km` (sai lệch ≤ 0,1 km) | |
| 3 | Đọc giá trị PM2.5 | Khớp `value` của trạm (làm tròn hiển thị), đơn vị **µg/m³** | |
| 4 | Kiểm tra màu và tên mức | Màu và tên mức đúng ngưỡng PM2.5 (Tốt ≤ 25, Trung bình ≤ 50, Kém ≤ 80, Xấu ≤ 150, Rất xấu ≤ 250, Nguy hại > 250); có dòng tên thang "Mức tham khảo theo ngưỡng PM2.5 của VN_AQI (QĐ 1459/QĐ-TCMT)" | |
| 5 | Tìm chữ "AQI" hoặc con số AQI trên thẻ | **Không** có số AQI quy đổi; chỉ có nồng độ µg/m³ | |
| 6 | Kiểm tra nguồn, loại, thời điểm | Thẻ ghi "OpenAQ", "Số đo" và giờ đo (giờ VN = `measured_at` + 7) | |
| 7 | Kiểm tra mức tin cậy | Có nhãn mức tin cậy khớp `level`; có một dòng lý do khớp `reason`. Mức thấp ghi "cần kiểm tra", **không** dùng màu đỏ | |
| 8 | Chọn một địa điểm cách mọi trạm hơn 10 km (ví dụ Sóc Sơn, Ba Vì; tính lại bằng truy vấn khoảng cách) | Có cảnh báo trạm ở xa, có thể không đại diện cho nơi đã chọn | |
| 9 | Chọn địa điểm cách trạm gần nhất dưới 10 km | **Không** có cảnh báo trạm xa | |
| 10 | Trạm có số cũ: tìm trạm có `measured_at` cũ hơn 3 giờ (hoặc lùi `measured_at` của một trạm 4 giờ trong DB thử nghiệm) | Thẻ ghi "Dữ liệu cũ" kèm giờ đo; không trình bày như số hiện tại | |
| 11 | Trạm không có số đo (`value` NULL hoặc không có bản ghi) | Hiện "Không có dữ liệu", **không** hiện 0, không sập | |
| 12 | Tắt backend rồi mở lại tab | Thông báo lỗi rõ ràng, không sập, không hiện số giả | |
| 13 | Từ chối quyền vị trí, chọn tay một quận khác | Thẻ đổi sang trạm gần quận đó, khoảng cách cập nhật | |

## Kết luận

- Số bước đạt: ___ / 13
- Lỗi phát hiện (mức, mô tả, issue): ___
- Kết luận US2.1: **Đạt / Không đạt** (đạt khi bước 1–9 và 11 đều đạt; lỗi minor ở bước 10, 12, 13 ghi issue riêng)
