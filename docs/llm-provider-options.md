# T6.1-1: Chọn nhà cung cấp LLM, điều khoản dữ liệu và hạn mức chi phí

**Trạng thái: đề xuất, chờ nhóm quyết định.** Claude soạn ngày 07/12/2026 cho kiennt. Giá và điều khoản thay đổi thường xuyên, **cần mở trang chính thức để kiểm tra lại lúc đăng ký**.

## 1. Nhu cầu thật của brWeather

- Mỗi lần gọi: lời nhắc khoảng 600–800 token đầu vào, khoảng 150–250 token đầu ra (3–4 câu tiếng Việt).
- Số lần gọi: mỗi bất thường gọi 1 lần (có cache). Khoảng 5 trạm × 1–4 sự kiện/tuần, cộng thêm demo, UAT và chạy 30 ca kiểm thử. Ước tính **dưới 1.000 lần gọi trong cả dự án**.
- Dữ liệu gửi đi: chỉ có số đo trạm công khai và tên trạm. **Không có dữ liệu cá nhân** (không vị trí, không mã thiết bị của người dùng).
- Yêu cầu chất lượng: viết tiếng Việt tự nhiên, làm theo lời nhắc, không bịa số. Bước kiểm tra (T6.1-5) vẫn chặn đầu ra sai, nên một mô hình nhỏ, giá rẻ là đủ.

Với 1.000 lần gọi (khoảng 0,8 triệu token đầu vào và 0,25 triệu token đầu ra), chi phí ở mọi phương án dưới đây đều **dưới 1 USD**. Vì vậy tiêu chí quyết định là **điều khoản dữ liệu, cách thanh toán và độ dễ dùng**, không phải giá.

## 2. Các phương án

| | A. Google Gemini API, bậc miễn phí | B. Gemini API hoặc Anthropic Claude API, bậc trả phí (mô hình nhỏ) | C. OpenAI API (mô hình mini) |
|---|---|---|---|
| Chi phí | 0 đồng trong giới hạn lượt gọi | Vài cent cho cả dự án (ví dụ Claude Haiku 5.5: 0,10 USD / 1 triệu token đầu vào, 0,50 USD / 1 triệu token đầu ra) | Vài cent cho cả dự án |
| Thẻ thanh toán | Không cần | Cần thẻ quốc tế, nạp trước | Cần thẻ quốc tế, nạp trước |
| Dữ liệu gửi đi có bị dùng để cải thiện mô hình | **Có**: bậc miễn phí dùng nội dung gửi lên để cải thiện sản phẩm, có thể có người đọc | Không (bậc trả phí) | Chưa kiểm tra trong lần soạn này, cần đọc điều khoản dữ liệu API trước khi chọn |
| Giới hạn lượt gọi | Có giới hạn theo phút/ngày, đủ cho demo | Cao | Cao |
| Điều kiện | Người dùng API từ 18 tuổi | | |

Nguồn đã xem ngày 07/12/2026: trang giá và Additional Terms của Gemini API (bảng "Used to improve our products": Yes ở bậc miễn phí, No ở bậc trả phí), trang giá Claude API. Riêng OpenAI chưa đọc điều khoản dữ liệu. Đọc lại khi đăng ký.

## 3. Đề xuất

1. **Giai đoạn phát triển và demo: phương án A** (Gemini bậc miễn phí, mô hình Flash/Flash-Lite). Lý do: không tốn tiền, không cần thẻ. Việc dữ liệu bị dùng để cải thiện mô hình chấp nhận được, vì đầu vào chỉ là số đo trạm công khai, không có dữ liệu người dùng. Phải ghi rõ điều này trong tài liệu nguồn dữ liệu (C-17).
2. **Nếu bậc miễn phí bị giới hạn lượt gọi khi UAT, hoặc mentor yêu cầu dữ liệu không bị dùng lại:** chuyển sang phương án B với một mô hình nhỏ, nạp 5 USD.
3. **Backend viết lớp gọi LLM tách riêng** (một interface, một lớp cho mỗi nhà cung cấp, chọn qua biến môi trường `LLM_PROVIDER`), để đổi nhà cung cấp không phải sửa logic. Bước kiểm tra đầu ra giữ nguyên.

## 4. Hạn mức chi phí và lượt gọi (đề xuất)

| Hạn mức | Giá trị | Khi vượt |
|---|---|---|
| Lượt gọi LLM mỗi ngày (cả server) | 200 | Trả văn bản mẫu, `fallback_reason = "quota_exceeded"` |
| Lượt gọi mỗi phút | 10 | Như trên |
| Ngân sách tháng (nếu dùng bậc trả phí) | 5 USD, đặt giới hạn cứng trên trang quản lý của nhà cung cấp | Nhà cung cấp từ chối, backend trả văn bản mẫu |
| Thời gian chờ mỗi lần gọi | 10 giây | `fallback_reason = "llm_error"` |
| Token đầu ra tối đa | 400 | |

## 5. Nhóm cần quyết định (Refinement thứ Ba)

- [ ] Chọn A hay B cho giai đoạn UAT 11–17/12.
- [ ] Ai giữ khóa API: đề xuất kiennt tạo khóa, đặt vào `.env` trên server chung, không commit.
- [ ] Đồng ý các hạn mức ở mục 4.
