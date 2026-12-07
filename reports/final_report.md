# C-20 Báo cáo cuối dự án brWeather

**Trạng thái:** bản khung, ngày 07/12/2026.

- Phần mã nguồn, kiến trúc, dữ liệu và AI đã điền theo trạng thái repo, nhánh `feature/mvp-completion`.
- Các ô **[CHỜ]** cần kết quả UAT (C-10, C-11), đo tải (C-14), thử phục hồi (C-15), APK (C-16) và đánh giá trên dữ liệu thật (C-19).
- Hoàn thiện sau buổi UAT 2.

## 1. Mục tiêu sản phẩm và mức đạt

**Product Goal** (product backlog mục 2): đến hết Sprint 5, người dân Hà Nội mở app và biết được:

- thời tiết hiện tại, trong ngày và trong tuần;
- PM2.5 ở trạm gần mình và dự báo PM2.5 do nhóm tự xây dựng;
- các bất thường đang xảy ra kèm lời giải thích và khuyến cáo của AI;
- khung giờ phù hợp để ra ngoài;
- điều kiện tại vài điểm trên đoạn đường sắp đi.

Mọi con số đều có nguồn, thời điểm và độ tin cậy.

Cột "Mã nguồn" là trạng thái code và kiểm thử tự động. Cột "Nghiệm thu" là tiêu chí cần dữ liệu thật hoặc người thật.

| Story | Ưu tiên | Mã nguồn | Nghiệm thu | Kết luận |
|---|---|---|---|---|
| US1.1 Thời tiết hiện tại | Must | Xong | Ghi rõ dữ liệu mô hình Open-Meteo | **[CHỜ]** UAT |
| US1.2 Dự báo theo giờ | Must | Xong (đúng ngày khi qua nửa đêm, có kiểm thử) | | **[CHỜ]** |
| US1.3 Dự báo 7 ngày | Must | Xong (ngày theo giờ VN, thời điểm phát hành) | | **[CHỜ]** |
| US1.4 Lưu địa điểm | Should | Xong (tối đa 5, lưu trên máy) | | **[CHỜ]** |
| US2.1 PM2.5 trạm gần | Must | Xong (khoảng cách, nhãn "trạm ở xa" > 10 km) | | **[CHỜ]** |
| US2.2 Bản đồ trạm | Must | Xong (không nội suy, trạm không có số màu xám) | | **[CHỜ]** |
| US2.3 Diễn biến 1/3/7 ngày | Must | Xong (giờ thiếu để trống) | | **[CHỜ]** |
| US4.1 Mức tin cậy | Must | Xong (4 kiểm tra, lý do dễ hiểu) | ≥ 4/5 người hiểu đúng (T4.1-7) | **[CHỜ]** |
| US4.2 Dự báo đã đúng đến đâu | Must | Xong (MAE 7 ngày, "chưa đủ dữ liệu") | Cần ≥ 3 ngày dự báo thật | **[CHỜ]** |
| US4.3 Vì sao khác nguồn | Should | Xong (API so sánh OpenAQ, aqicn, Open-Meteo; 12 ca Python và Java; thẻ trên app) | Cần `AQICN_TOKEN`; xác nhận thang của aqicn | **[CHỜ]** |
| US3.1 Dự báo 24 giờ | Must | Xong (persistence, phát hành mỗi giờ, quy tắc trạm đủ dữ liệu) | | **[CHỜ]** |
| US3.2 Dự báo sát hơn (học máy) | Should | Đã đánh giá: mô hình cây không đạt ≥ 10% ở mốc 6 giờ | Giữ baseline, ghi rõ | **Đóng theo tiêu chí: giữ baseline** |
| US5.1 Bất thường PM2.5 | Must | Xong (chỉ dùng quá khứ, đánh dấu trên biểu đồ, danh sách 14 ngày) | ≥ 20 ca có người rà soát | **[CHỜ]** |
| US5.2 Lỗi đo hay biến động thật | Must | Xong (10/10 ca giả lập) | | **[CHỜ]** phân bố trên dữ liệu thật |
| US5.3 Thời tiết vượt ngưỡng | Must | Xong (ngưỡng SP-04, cờ trên giờ và ngày) | | **[CHỜ]** |
| US6.1 Lời giải thích AI | Must | Xong (kiểm tra số, văn bản mẫu, hạn mức) | 30/30 với LLM thật | **[CHỜ]** |
| US6.2 Khuyến cáo | Must | Xong (27 ca Python và Java) | Bộ quy tắc được nhóm duyệt | **[CHỜ]** duyệt |
| US6.3 Khuyến cáo nhóm nhạy cảm | Should | Xong (12 ca) | | **[CHỜ]** |
| US8.1 Chọn giờ ra ngoài | Must | Xong (tối đa 3 khung kèm lý do, 10 ca) | ≥ 4/5 người hoàn thành | **[CHỜ]** UAT |
| US7.1 Cảnh báo trong app | Must | Xong (mỗi giờ, chống lặp 60 phút, tắt và xóa được, 11 ca) | | **[CHỜ]** |
| US7.2 Thông báo đẩy | Should | Xong code (FCM HTTP v1, chỉ gửi cảnh báo không bị chống lặp, chạm mở tab Cảnh báo, nút gửi thử) | Cần dự án Firebase và kiểm thử trên máy thật (T7.2-4, `docs/push-notifications.md`) | **[CHỜ]** |
| US9.1 Điều kiện trên đường | Must | Xong (3–5 điểm, tóm tắt, khuyến cáo, ghi chú giới hạn) | Cần token Mapbox để có tuyến thật | **[CHỜ]** |
| US9.2 Giờ khởi hành | Should | Xong (tối đa 3 giờ, dùng hàm chấm điểm US8.1) | | **[CHỜ]** |
| US10.1 Điểm cháy | Could | Xong (job `ingest_fires`, bảng `fire_hotspots`, API `/fires`, điểm 🔥 trên bản đồ kèm "phát hiện từ vệ tinh") | Kiểm tra trên máy chủ: job chạy được, có điểm khi có cháy | **[CHỜ]** |
| US10.2 Cảnh báo thiên tai | Could | Thu hẹp theo SP-02: liên kết tới trang cảnh báo chính thức (kttv.gov.vn, luquetsatlo.nchmf.gov.vn); app không tự tạo hay tóm tắt cảnh báo | | **[CHỜ]** PO xác nhận phạm vi thu hẹp |

**Tổng hợp [CHỜ]:** x/17 story Must đạt; y story Should đạt.

## 2. Kiến trúc

```
OpenAQ v3 ─┐                 ┌─ backend Spring Boot (Java 21) ── REST /api/v1 ── app React Native (Android)
Open-Meteo ┼─ pipeline Python ─ PostgreSQL 16 ─┤        │                                  │
           │  (mỗi giờ, 7 job)                 │        ├─ Gemini (lời giải thích, có hạn mức)   └─ lưu trên máy: địa điểm,
           │                                    │        └─ Mapbox Directions (tuyến đường)          nhóm nhạy cảm, mã thiết bị
           └────────── rules/*.json (quy tắc dùng chung Python ↔ Java) ─┘
```

- **Pipeline** (`data-pipeline/`) chạy mỗi giờ theo thứ tự:
  1. thu thập;
  2. cờ thời tiết;
  3. mức tin cậy;
  4. bất thường;
  5. dự báo;
  6. đánh giá dự báo;
  7. điểm cháy vệ tinh.

  Mỗi job ghi nhật ký vào `ingest_runs`, và một trạm lỗi không làm hỏng cả lượt.
- **Kho dữ liệu:** 16 bảng, 6 view, 2 hàm; 13 migration áp tự động (`docs/data-dictionary.md`). Dự báo đã phát hành không sửa được: có trigger chặn.
- **Backend** đọc kho và chạy cảnh báo mỗi giờ. Khuyến cáo, chọn giờ, cảnh báo và kiểm tra lời giải thích dùng chung bộ quy tắc và bộ ca kiểm thử với bản tham chiếu Python.
- **App** có 5 tab (Không khí, Thời tiết, Chọn giờ, Đường đi, Cảnh báo) và màn Cài đặt. Không cần đăng nhập. Mã thiết bị là UUID ẩn danh, người dùng xóa được.
- **Vận hành:** Docker Compose trên một máy ảo, truy cập qua Tailscale; sao lưu mỗi ngày (`docs/ops/c15-sao-luu-phuc-hoi.md`).

## 3. Dữ liệu: nguồn, điều khoản, giới hạn

Nguồn và điều khoản: `docs/data-sources.md`. Giới hạn cần nêu khi trình bày kết quả:

- **Ít trạm.** Chỉ 3/5 trạm OpenAQ quanh Hà Nội đạt cổng dữ liệu (≥ 80% số giờ trong 90 ngày): 4946812, 4946813 và 6123215. Hai trạm còn lại chỉ có khoảng 22% số giờ.
- **Trạm cộng đồng.** Dragon (6123215) là cảm biến AirGradient, không phải trạm chuẩn. Giấy phép của 4946812 và 4946813 chưa xác minh.
- **Dữ liệu mô hình có độ phân giải thô.** Thời tiết Open-Meteo là dữ liệu mô hình theo lưới; PM2.5 mô hình của Open-Meteo có lưới khoảng 45 km. Không dùng để nói khác biệt giữa các phố.
- **Độ trễ OpenAQ.** Số đo về trễ so với giờ đo, và có trạm mất tín hiệu nhiều giờ. App gắn nhãn "dữ liệu cũ" thay vì ẩn. **[CHỜ]** Ghi độ trễ trung vị đo được: `fetched_at - measured_at` trong `air_measurements`.
- **Phạm vi.** Không gán nguyên nhân phát thải; không tự dự báo thời tiết; không chính xác theo từng đoạn phố.

## 4. AI

Tóm tắt `reports/ai_evaluation_report.md` (C-19):

- **Dự báo.** Persistence được chọn trên validation; MAE test 5,95 / 16,22 / 17,03 µg/m³ ở mốc 1 / 6 / 24 giờ. Mô hình cây có và không có thời tiết **không** đạt cải thiện ≥ 10% ở mốc 6 giờ (kém hơn 0,20%), nên giữ baseline. Chia tập theo thời gian, test chỉ mở một lần, không chỉnh theo test.
- **Bất thường.** Dùng robust z trên trung vị 72 giờ, ngưỡng chỉ chọn trên train. Không báo precision và recall vì không có nhãn chuẩn; thay bằng 20 ca rà soát **[CHỜ]**.
- **Phân loại** lỗi đo và biến động thật: 10/10 ca giả lập đúng.
- **Lời giải thích.**
  - Bước kiểm tra chặn đúng 22/22 câu sai giả lập và cho qua 26/26 câu đúng.
  - Văn bản mẫu đạt 30/30.
  - Kết quả với LLM thật: **[CHỜ]** x/30.

## 5. Kiểm thử và vận hành

| Hạng mục | Kết quả | Bằng chứng |
|---|---|---|
| Kiểm thử tự động: Python | 377 kiểm thử đạt (ngày 07/12/2026) | `pytest` trong `data-pipeline/` |
| Kiểm thử tự động: Java | **[CHỜ]** `mvn test` đầy đủ | |
| Kiểm thử tự động: app | 37 kiểm thử, 12 bộ đạt; kiểm tra kiểu TypeScript sạch | `npx jest`, `npx tsc --noEmit` |
| Pipeline: ≥ 95% lượt chạy thành công trong 7 ngày | **[CHỜ]** | `data_report runs --hours 168` |
| Đo tải: p95 < 2 giây với 20 người | **[CHỜ]** | `docs/qa/c14-do-tai-api.md` |
| Sao lưu và thử phục hồi | **[CHỜ]** | `docs/ops/c15-sao-luu-phuc-hoi.md` |
| APK đã ký, cài trên máy mới | **[CHỜ]** | `docs/release-apk.md` |
| Không lộ khóa trong repo | **[CHỜ]** quét (ví dụ `gitleaks detect`) | |
| UAT 5 người, ≥ 4/5 hoàn thành mỗi luồng | **[CHỜ]** | `docs/qa/c08-kich-ban-uat.md` mục 5 |

### Kết quả UAT (chép từ C-11)

| Luồng | Hoàn thành không cần hỗ trợ | Lỗi chính |
|---|---|---|
| 1. Xem không khí và độ tin cậy | x/5 | |
| 2. Dự báo PM2.5 | x/5 | |
| 3. Thời tiết | x/5 | |
| 4. Cảnh báo | x/5 | |
| 5. Chọn giờ | x/5 | |

## 6. Backlog sau MVP

Xếp theo giá trị cho người dùng:

1. **Thêm trạm, ưu tiên trạm chuẩn.** Xin quyền dữ liệu trạm quan trắc chính thức (`reports/openaq_permission_request_draft.md`). Xác minh giấy phép 4946812 và 4946813.
2. **Dự báo:** đánh giá lại mô hình cây trên một mùa đông đầy đủ, với thời tiết dự báo theo đúng thời điểm phát hành thay cho ERA5.
3. **US10.2 đầy đủ**: hiển thị nội dung cảnh báo chính thức khi cơ quan KTTV có API hoặc nguồn dữ liệu máy đọc được.
4. Lưu lời giải thích AI vào DB thay cho bộ nhớ đệm, để không gọi lại sau khi khởi động lại backend.
5. HTTPS cố định có tên miền và giám sát (uptime, cảnh báo khi pipeline lỗi nhiều giờ).

## 7. Bài học

Điền sau retrospective cuối. Gợi ý, chỉ giữ những gì đúng với nhóm:

- Cổng dữ liệu tuần 1 đổi phạm vi sớm: từ 5 trạm còn 3.
- Chọn baseline trước khi thử mô hình giúp kết luận "không thay baseline" rõ ràng, không bị cảm tính.
- Kiểm tra đầu ra LLM bằng quy tắc, cộng văn bản mẫu dự phòng, giúp tính năng AI vẫn chạy khi hết hạn mức.
- Bộ ca kiểm thử dùng chung giữa Python và Java giúp tránh hai bản quy tắc chạy lệch nhau.
- Phân việc: một người giữ gần hết backend và app là điểm nghẽn. Lần sau cần chia theo luồng tính năng.

## 8. Nội dung đưa vào CV

Chỉ ghi những gì có bằng chứng trong repo:

- Pipeline dữ liệu chạy mỗi giờ, nhật ký từng lượt, chống trùng bằng khóa, lưu dữ liệu thô để truy nguồn gốc.
- Dự báo PM2.5 phát hành mỗi giờ, có quy tắc trạm đủ dữ liệu. Đánh giá mô hình chia tập theo thời gian, không rò rỉ. Kết luận giữ baseline khi mô hình không đạt chỉ tiêu.
- Phát hiện bất thường chỉ dùng dữ liệu quá khứ, phân loại lỗi đo và biến động thật bằng trạm lân cận.
- Lời giải thích bằng LLM có bước kiểm tra chặn số bịa và từ cấm, có văn bản mẫu dự phòng và hạn mức gọi.
- Quy tắc nghiệp vụ dùng chung giữa Python và Java, kiểm chứng bằng cùng bộ ca.
