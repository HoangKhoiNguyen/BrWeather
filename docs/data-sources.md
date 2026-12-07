# Nguồn dữ liệu

| Nguồn | Dùng cho | Khóa | Lưu trữ được không | Ghi chú |
|---|---|---|---|---|
| OpenAQ API v3 | Số đo PM2.5 tại trạm (nguồn chính) | Có, mỗi người một khóa | Có, ghi nguồn | 60 lượt/phút, 2.000 lượt/giờ mỗi khóa. Không chia sẻ khóa. |
| Open-Meteo Weather | Thời tiết hiện tại, theo giờ, 7 ngày; lịch sử để huấn luyện | Không | Có, ghi nguồn (CC BY 4.0) | Phi thương mại, dưới 10.000 lượt/ngày |
| Open-Meteo Air Quality | PM2.5 từ mô hình (nền, dự phòng) | Không | Có, ghi nguồn | Độ phân giải toàn cầu khoảng 45 km: không dùng để nói khác biệt giữa các phố |
| aqicn (WAQI) | Đối chiếu, hiển thị trực tiếp | Có (token) | **Không**: điều khoản cấm phân phối lại dưới dạng cache/lưu trữ | Bắt buộc ghi nguồn World Air Quality Index Project và cơ quan gốc |
| Mapbox Directions API | Tuyến đường A → B (US9.1), backend gọi khi người dùng xem điều kiện trên đường | Có (`MAPBOX_ACCESS_TOKEN`) | Không lưu: chỉ dùng trong câu trả lời, không ghi vào DB | 100.000 lượt/tháng miễn phí, 300 lượt/phút (khảo sát 16/11/2026, `reports/routing_service_survey.md`). Phải ghi nguồn Mapbox ngay cạnh kết quả và nhắc tuân thủ luật giao thông (app đã có). Không có token thì backend chỉ ước lượng đường thẳng, ghi rõ "ước lượng" |
| Google Gemini API (bậc miễn phí) | Lời giải thích bất thường (US6.1) | Có (`LLM_API_KEY`) | Lưu kết quả trong bộ nhớ đệm của backend, không lưu DB | Bậc miễn phí dùng nội dung gửi lên để cải thiện sản phẩm (`docs/llm-provider-options.md`). Chỉ gửi số đo trạm công khai và mã bất thường, **không** gửi mã thiết bị hay vị trí người dùng. Hạn mức trong backend 10/phút, 200/ngày; vượt thì dùng văn bản mẫu có nhãn |
| Firebase Cloud Messaging | Gửi thông báo đẩy (US7.2) | `google-services.json` cho app, service account cho backend (`FCM_SERVICE_ACCOUNT_FILE`) | Chỉ lưu mã nhận thông báo của thiết bị (`devices.push_token`) | Nội dung gửi đi là tên địa điểm người dùng đặt và câu lý do cảnh báo; không gửi vị trí hay mã thiết bị. `docs/push-notifications.md` |
| OpenFreeMap (tile OpenStreetMap) | Nền bản đồ trong app | Không | App chỉ hiển thị, không lưu | Dữ liệu © OpenStreetMap contributors (ODbL); ghi nguồn trên bản đồ |
| NASA FIRMS (VIIRS NOAA-20/21 NRT) | Lớp điểm cháy vệ tinh 375m (US10.1), job `ingest_fires` mỗi giờ, bảng `fire_hotspots` | `FIRMS_MAP_KEY` cho Area API (không bắt buộc: thiếu khóa thì đọc CSV 48 giờ vùng ĐNÁ mở rồi lọc khung Hà Nội) | Có, ghi nguồn NASA FIRMS/LANCE/ESDIS (CC0) | 5.000 giao dịch/10 phút mỗi `MAP_KEY`; dùng bối cảnh, không gán nguyên nhân bụi (SP-02) |

## Trạm OpenAQ quanh Hà Nội (kiểm tra 31/10/2026, bán kính 25 km)

Đang hoạt động (dùng cho MVP):

| id | Trạm | Bắt đầu |
|---|---|---|
| 2161306 | Minh Khai – Bắc Từ Liêm | 2024-01 |
| 2161292 | Số 46 Lưu Quang Vũ | 2024-01 |
| 4946812 | Công viên Nhân Chính – Khuất Duy Tiến | 2025-07 |
| 4946813 | Số 1 Giải Phóng – Bạch Mai (ĐHBK) | 2025-07 |
| 6123215 | Dragon | 2025-11 |

Đã ngừng, dùng làm lịch sử: 7441 "Hanoi" (2016-11 → 2025-04), 4946811 "556 Nguyễn Văn Cừ" (2025-07 → 2026-07), nhóm 2161xxx còn lại (2024 → 2025).

Chưa kiểm tra: tỷ lệ giờ có số đo bên trong mỗi khoảng. Chạy `scripts/check_data_gate.ps1`.

## Quy tắc chung

- Mỗi bản ghi lưu: nguồn, mã trạm/tọa độ, chất đo, giá trị, đơn vị, thời điểm đo (UTC), thời điểm lấy, loại dữ liệu (số đo/mô hình/dự báo), cờ chất lượng.
- Không nội suy rồi trình bày như số đo.
- Không tự quy đổi PM2.5 sang AQI bằng công thức chưa xác minh; AQI hiển thị phải ghi tên thang.

## Giấy phép theo từng trạm OpenAQ

OpenAQ là nơi tổng hợp; giấy phép thuộc **từng nhà cung cấp** và có thể khác nhau giữa các trạm. Kiểm tra trường `licenses` của từng location trên API OpenAQ v3 trước khi công bố số liệu của trạm đó.

| id | Trạm | Giấy phép đã xác minh | Ghi nguồn |
|---|---|---|---|
| 6123215 | Dragon (cảm biến AirGradient, `is_monitor=false`) | CC BY 4.0 | "srgillo via OpenAQ", kèm liên kết CC BY 4.0 và ghi rõ đã biến đổi (làm sạch, tổng hợp theo giờ) |
| 4946812, 4946813 | Mạng trạm Hà Nội | **Chưa xác minh** (`reports/data_gate_conclusion.md`) | Tạm ghi "Nguồn: OpenAQ"; cần xác minh trước báo cáo cuối |
| 2161306, 2161292 | | Chưa xác minh | Như trên |

Dragon là cảm biến cộng đồng, không phải trạm chuẩn. Không trình bày số của trạm này như số đo chính thức hay đại diện cho Hà Nội.

## App ghi nguồn ở đâu

| Màn hình | Ghi nguồn |
|---|---|
| Không khí, Chi tiết trạm | Tên nguồn (OpenAQ), loại (số đo / dự báo), thời điểm đo, mức tin cậy |
| Thời tiết | "Open-Meteo", loại "mô hình", thời điểm phát hành |
| Bất thường, lời giải thích | Nhãn "Giải thích bởi AI" hoặc "Văn bản mẫu" |
| Đường đi | Nguồn tuyến (Mapbox hoặc "ước lượng đường thẳng") và lời nhắc an toàn giao thông |
| Bản đồ | Nút ghi nguồn của MapLibre (lấy từ style OpenFreeMap: OpenStreetMap contributors) |

## Khóa và tài khoản

Toàn bộ khóa nằm trong `.env` (mẫu `.env.example`) và không bao giờ được commit:

- `OPENAQ_API_KEY`: mỗi người một khóa, không chia sẻ khóa (điều khoản OpenAQ).
- `LLM_API_KEY`: một khóa trên máy chủ chung; đặt giới hạn chi tiêu ở phía nhà cung cấp.
- `MAPBOX_ACCESS_TOKEN`: một token trên máy chủ chung; giới hạn token chỉ cho Directions API.
- `AQICN_TOKEN`: chỉ để đối chiếu trực tiếp, không lưu dữ liệu.

Khi một khóa bị lộ (bị commit, dán vào chat...), thu hồi khóa đó ở trang của nhà cung cấp ngay rồi tạo khóa mới. Xóa commit không đủ vì khóa vẫn nằm trong lịch sử git.

Quy trình chạy lại pipeline từ đầu: `docs/pipeline-rerun.md`.

