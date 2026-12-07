# C-08 – Kịch bản UAT cho 5 luồng (dùng cho C-10, C-11)

Người làm: kiennt. Mẫu do Claude soạn 07/12/2026. **Xong khi: kịch bản được nhóm duyệt.**
Người thử: 5 người tuyển ở C-05 (`docs/qa/c05-tuyen-uat.md`). Buổi 1 (C-10): 3 người. Buổi 2 (C-11): 2 người.

## 0. Kiểm tra trước UAT (go / no-go, làm ngày 10/12)

UAT chỉ có ý nghĩa khi app chạy với **dữ liệu thật**. Đánh dấu từng dòng trước buổi 1; luồng nào chưa đạt thì vẫn cho thử nhưng ghi "dữ liệu mẫu" vào biên bản, và không tính vào tỷ lệ hoàn thành.

| # | Điều kiện | Kiểm bằng | Đạt? |
|---|---|---|---|
| 1 | Server chung có HTTPS, truy cập được từ mạng ngoài nhóm (C-07) | Mở `/api/v1/health` bằng 4G | |
| 2 | APK cài được trên máy chưa từng cài (C-16) | Cài thử trên 1 máy ngoài nhóm | |
| 3 | Pipeline chạy đủ 24 giờ gần nhất, có dự báo PM2.5 (job `forecast_pm25`) | `data_report runs`, `SELECT max(issued_at) FROM pm25_forecasts` | |
| 4 | Tab **Chọn giờ** gọi backend thật (`SAMPLE_ONLY.recommendations = false`) | Đọc `mobile/app/src/api/client.ts` | |
| 5 | Tab **Cảnh báo** gọi backend thật (`SAMPLE_ONLY.alerts = false`) | Như trên | |
| 6 | Màn điều kiện trên đường đi (US9.1) có trên app | Mở app | |
| 7 | Lời giải thích bất thường có trên app (US6.1), AI hoặc văn bản mẫu có nhãn | Mở chi tiết trạm có bất thường | |
| 8 | Có sẵn 1 điện thoại Android dự phòng đã cài app | | |

Ở thời điểm soạn (07/12), dòng 4, 5, 6, 7 **chưa đạt** theo source code trên `main`.

## 1. Cách chạy một buổi (≈ 45 phút/người)

1. **Mở đầu (5 phút):** giới thiệu app trong một câu, xin phép ghi chép (không ghi âm, không ghi tên). Nói rõ: "Chúng tôi thử app, không thử anh/chị. Không có câu trả lời sai."
2. **5 nhiệm vụ (30 phút):** đọc nhiệm vụ đúng như viết ở mục 2. **Không chỉ cách làm.** Nếu người thử bí quá 2 phút hoặc hỏi, ghi "cần hỗ trợ" rồi mới gợi ý.
3. **Câu hỏi hiểu đúng (5 phút):** hỏi các câu ở cột "Hỏi sau" của từng luồng.
4. **Kết thúc (5 phút):** 3 câu hỏi chung ở mục 4.

Người quan sát ghi vào biên bản (mục 3). Mỗi nhiệm vụ có 3 kết quả: **Tự làm được** / **Cần hỗ trợ** / **Không làm được**.

## 2. Năm luồng

### Luồng 1 – Xem dữ liệu không khí (US2.1, US2.2, US2.3, US4.1)

| Nhiệm vụ đọc cho người thử | Tự làm được khi | Hỏi sau |
|---|---|---|
| 1a. "Anh/chị hãy xem bụi mịn ở gần nơi anh/chị đang ở là bao nhiêu." | Đọc được giá trị µg/m³ và tên trạm | "Trạm đo đó cách anh/chị bao xa?" |
| 1b. "Tìm trên bản đồ khu vực nào đang có không khí tệ nhất." | Chạm được vào trạm màu đậm nhất | "Vùng màu xám nghĩa là gì?" (đúng: không có dữ liệu) |
| 1c. "Xem 3 ngày qua bụi mịn ở trạm này tăng hay giảm." | Mở biểu đồ, chọn 3 ngày, trả lời đúng xu hướng | "Chỗ biểu đồ bị đứt nghĩa là gì?" (đúng: giờ không có số đo) |
| 1d. "Theo app, con số này có đáng tin không? Vì sao?" | Đọc được mức tin cậy và nói lại lý do bằng lời của mình | Tiêu chí US4.1: ít nhất 4/5 hiểu đúng |

### Luồng 2 – Dự báo bụi mịn (US3.1, US4.2)

| Nhiệm vụ | Tự làm được khi | Hỏi sau |
|---|---|---|
| 2a. "Theo app, tối nay bụi mịn ở trạm gần anh/chị sẽ cao hơn hay thấp hơn bây giờ?" | Tìm được đường dự báo và trả lời đúng theo app | "Phần nét đứt khác phần nét liền thế nào?" (đúng: dự báo / số đo) |
| 2b. "Dự báo này được làm lúc mấy giờ?" | Đọc được thời điểm phát hành | "Anh/chị tin dự báo này đến đâu? App có cho biết nó hay sai bao nhiêu không?" |

### Luồng 3 – Thời tiết (US1.1, US1.2, US1.3, US5.3)

| Nhiệm vụ | Tự làm được khi | Hỏi sau |
|---|---|---|
| 3a. "Bây giờ ngoài trời bao nhiêu độ, cảm giác như bao nhiêu?" | Đọc đúng hai số | |
| 3b. "Chiều nay mấy giờ dễ có mưa nhất?" | Lướt dải 24 giờ, chỉ ra giờ có khả năng mưa cao nhất | "Khả năng mưa 60% nghĩa là gì?" (sai nếu nói "mưa 60% thời gian") |
| 3c. "Ngày nào trong tuần tới nóng nhất?" | Tìm đúng ngày trong dự báo 7 ngày | Nếu có cờ thời tiết bất thường: "Đây là cảnh báo chính thức không?" (đúng: không, theo dự báo của nguồn) |

### Luồng 4 – Cảnh báo (US7.1, US6.2)

| Nhiệm vụ | Tự làm được khi | Hỏi sau |
|---|---|---|
| 4a. "Anh/chị muốn được báo khi bụi mịn ở nhà vượt 75. Hãy cài đặt điều đó." | Thêm địa điểm theo dõi và đặt ngưỡng 75 | |
| 4b. "Giờ anh/chị không muốn nhận cảnh báo nữa. Hãy tắt đi." | Tắt hoặc xóa được theo dõi | "App có biết gì về sức khỏe của anh/chị không?" |
| 4c. "Theo app, hôm nay anh/chị nên làm gì khi ra ngoài? Vì sao app khuyên vậy?" | Đọc được khuyến cáo và số liệu dẫn tới | "Dòng 'không thay thế tư vấn y tế' có ý nghĩa gì với anh/chị?" |

### Luồng 5 – Chọn giờ và đường đi (US8.1, US9.1)

| Nhiệm vụ | Tự làm được khi | Hỏi sau |
|---|---|---|
| 5a. "Ngày mai anh/chị muốn chạy bộ 45 phút, rảnh từ 5 giờ đến 9 giờ sáng. Hãy hỏi app nên đi lúc nào." | Nhập đủ thời lượng, khoảng giờ và nhận được khung giờ | Tiêu chí US8.1: ít nhất 4/5 tự hoàn thành. "Vì sao app chọn khung này?" |
| 5b. "Mai 7 giờ sáng anh/chị đi từ nhà đến chỗ làm. Xem đường đi có gì cần chú ý." | Nhập điểm đi, điểm đến, giờ; đọc được ít nhất 1 điểm trên tuyến | "App có nói chính xác từng đoạn phố không?" (đúng: không, chỉ vài điểm) |

## 3. Biên bản (mỗi người một bản)

```
Mã: P_   Buổi: 1 / 2   Ngày: __/12   Người quan sát: ____
Nhóm: đi lại hằng ngày / ngoài trời / nhạy cảm-chăm sóc / người mới   Tuổi: <30 / 30–45 / >45
Máy: ________  Dữ liệu: thật / mẫu (luồng nào: ___)

| Nhiệm vụ | Tự làm / Cần hỗ trợ / Không làm được | Thời gian | Hiểu đúng câu hỏi sau? | Ghi chú (người thử nói gì, bấm sai ở đâu) |
| 1a | | | | |
| …  | | | | |
| 5b | | | | |

Lỗi gặp phải: mức blocker / critical / minor – mô tả – ảnh chụp
Câu trả lời mục 4: …
```

Lỗi blocker/critical được tạo issue ngay sau buổi, gắn `type:task`, milestone Sprint 5, để làm C-12, C-13.

## 4. Câu hỏi chung cuối buổi

1. "Điều gì trong app khiến anh/chị bối rối nhất?"
2. "Anh/chị có dùng app này trong tuần tới không? Vì sao?"
3. "Nếu chỉ được giữ một tính năng, anh/chị giữ cái nào?"

## 5. Tổng hợp sau buổi 2 (C-11)

| Luồng | Số người tự làm được / 5 | Cần hỗ trợ | Không làm được | Tiêu chí | Đạt? |
|---|---|---|---|---|---|
| 1 Xem dữ liệu | | | | 1d: ≥ 4/5 hiểu nhãn tin cậy (US4.1) | |
| 2 Dự báo | | | | | |
| 3 Thời tiết | | | | 3b: không ai hiểu sai khả năng mưa (US1.2) | |
| 4 Cảnh báo | | | | | |
| 5 Chọn giờ / đường đi | | | | 5a: ≥ 4/5 tự hoàn thành (US8.1) | |

Một luồng được tính "tự làm được" khi người thử tự làm được mọi nhiệm vụ trong luồng. Báo cáo cuối (C-20) dùng bảng này.
