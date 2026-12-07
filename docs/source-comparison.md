# Câu giải thích chênh lệch giữa các nguồn PM2.5 (US4.3, T4.3-2)

**Trạng thái: bản nháp chờ nhóm duyệt.** Claude soạn ngày 07/12/2026 cho kiennt. Người dùng: nguyenhk (T4.3-3 API, T4.3-4 thẻ trên app), hungpvc (T4.3-1 aqicn).

- Câu mẫu: `rules/source_comparison_sentences.json`.
- Bản tham chiếu: `data-pipeline/src/brweather_data/source_comparison.py`. Kiểm thử: `data-pipeline/tests/test_source_comparison.py`.
- Bảng ca dùng chung (12 ca): `rules/source_comparison_cases.json`. Python và Java (`SourceComparisonTest`) cho cùng nguyên nhân và cùng câu.
- Backend (T4.3-1, T4.3-3): `GET /api/v1/sources/compare` trong `backend/.../compare/`. aqicn cần `AQICN_TOKEN`; thiếu token thì nguồn này có trạng thái `not_configured`, các nguồn khác vẫn so.
- App (T4.3-4): thẻ "Vì sao số này khác ứng dụng khác?" trên màn Không khí. Chỉ gọi API khi người dùng chạm vào thẻ, để không tốn lượt gọi aqicn.

**Còn chờ xác nhận:** aqicn trả `iaqi.pm25.v` dưới dạng chỉ số AQI thang Mỹ (theo tài liệu aqicn), nên backend gắn `scale = us_aqi`. hungpvc kiểm tra một câu trả lời thật ở T4.3-1; nếu sai thì sửa `LiveSources.parseAqicn`.

## Đầu vào: thuộc tính của mỗi nguồn

| Trường | Ví dụ | Ghi chú |
|---|---|---|
| `name` | `OpenAQ`, `aqicn`, `Open-Meteo` | Tên hiện trên thẻ |
| `kind` | `observed` / `modelled` | Số đo tại trạm hay dữ liệu mô hình |
| `scale` | `ugm3` / `us_aqi` / `vn_aqi` | Thang của con số hiển thị. aqicn thường trả chỉ số AQI theo thang của Mỹ, cần hungpvc xác nhận ở T4.3-1 |
| `distance_km` | `2.4` | Khoảng cách từ điểm người dùng chọn tới trạm; mô hình để `null` |
| `measured_at` | `2026-12-07T07:00:00Z` | Thời điểm đo, có múi giờ |
| `station_key` | `openaq:2161306` | Mã trạm theo nguồn; cùng một trạm vật lý thì dùng cùng mã nếu biết |
| `grid_km` | `45` | Chỉ cho dữ liệu mô hình (Open-Meteo Air Quality khoảng 45 km, theo `docs/data-sources.md`) |

Nguồn đầu tiên là số của app (OpenAQ). Các nguồn còn lại được so với nguồn đầu tiên.

## Nguyên nhân và câu mẫu

| Ưu tiên | Nguyên nhân | Khi nào | Câu mẫu |
|---|---|---|---|
| 1 | Khác thang | Khác `scale` | hai nguồn dùng thang khác nhau (…), nên cùng một mức bụi sẽ ra hai con số khác nhau |
| 2 | Lưới thô | Có nguồn `modelled` | {nguồn} là dữ liệu mô hình tính trên ô lưới rộng khoảng {N} km, chỉ cho mức chung của cả vùng chứ không đo tại một điểm |
| 3 | Khác trạm | Cả hai là số đo, khác mã trạm hoặc khoảng cách chênh từ 1 km | hai nguồn lấy số từ hai trạm khác nhau, cách điểm bạn chọn {a} km và {b} km |
| 4 | Khác giờ | Thời điểm đo chênh từ 60 phút | hai số được đo vào hai thời điểm cách nhau khoảng {x} |

Câu hiển thị: **"Số liệu khác nhau chủ yếu vì {tối đa 2 nguyên nhân ưu tiên cao nhất}."** Để thẻ chỉ có **một câu**, đúng tiêu chí US4.3.

- Không có nguyên nhân nào: "Hai nguồn đo cùng loại, cùng thang, gần cùng nơi và cùng lúc; chênh lệch nhỏ có thể do sai số của thiết bị đo."
- Thiếu nguồn so sánh: "Chưa đủ thông tin về nguồn so sánh để giải thích chênh lệch."
- Trường chưa biết (`null`) không bao giờ sinh nguyên nhân: không coi "không biết" là "giống" hay "khác".

Ví dụ: OpenAQ (trạm cách 2,4 km, 14 giờ) so với aqicn (trạm khác cách 6,1 km, 16 giờ):

> Số liệu khác nhau chủ yếu vì hai nguồn lấy số từ hai trạm khác nhau, cách điểm bạn chọn 2,4 km và 6,1 km, và hai số được đo vào hai thời điểm cách nhau khoảng 2 giờ.

## Lưu ý

- Câu không nói nguồn nào "đúng" hơn, và không gán nguyên nhân phát thải.
- aqicn chỉ hiển thị trực tiếp, không lưu (điều khoản): backend lấy thuộc tính aqicn ngay lúc gọi, không ghi vào kho.
