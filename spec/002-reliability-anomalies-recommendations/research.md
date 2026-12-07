# Research & Domain Decisions: 002 — Reliability, Anomalies & Recommendations

Tổng hợp căn cứ khoa học, văn bản pháp quy và các điểm cần nhóm chốt cho Giai đoạn 2 (Sprint 2).

---

## 1. Bốn kiểm tra độ tin cậy PM2.5 (`quality/reliability.py`)

- **Phạm vi hợp lý (`out_of_range`):** `0 ≤ PM2.5 ≤ 1000 µg/m³` (giá trị `NaN` hoặc ngoài khoảng bị gắn cờ).
- **Cảm biến đứng yên (`flatline`):** ≥ **6 giờ** liên tiếp trùng hệt một giá trị (cần PO chốt thống nhất giữa `5 giờ` trong ví dụ ban đầu và `6 giờ` trong code).
- **Độ trễ (`stale`):** số đo mới nhất cũ hơn **3 giờ** → `medium`; không có số đo nào trong **24 giờ** → `low`.
- **So với trạm lân cận (`neighbour_deviation`):**
  - Bán kính **10 km**, lệch thời điểm đo ≤ **2 giờ**.
  - So với **trung vị cục bộ gồm cả chính trạm đang xét** (quyết định kỹ thuật: tránh lỗi trung vị của 2 lân cận bị một trạm ngoại lai kéo lệch).
  - Ngưỡng đánh lệch: lệch tương đối **≥ 50% VÀ** lệch tuyệt đối **≥ 15 µg/m³**.

---

## 2. Phát hiện & Phân loại bất thường PM2.5 (`ml/anomaly.py`, `quality/anomaly_classifier.py`)

- **Nguồn chi tiết:** [docs/anomaly-parameters.md](../../docs/anomaly-parameters.md)
- **Thuật toán Robust Z-score chỉ nhìn quá khứ:**
  - Cửa sổ nền **72 giờ** trước `t` (3 chu kỳ ngày đêm), tối thiểu **36/72 giờ** hợp lệ mới kết luận.
  - Công thức: $z(t) = \frac{x(t) - m}{1.4826 \times \text{MAD}}$.
  - Điều kiện cờ: $|z| > 4.3$ (phân vị 0,99 trên tập train trạm Dragon đến 01/09/2026 là 4,28) **VÀ** $|x(t) - m| \ge 15\,\mu\text{g/m}^3$.
  - Gộp sự kiện cùng hướng, cho phép hở tối đa 1 giờ.
- **5 quy tắc phân loại theo thứ tự:**
  1. Có giá trị `out_of_range` trong sự kiện (±1h) hoặc ≥ 6 giờ `flatline` → `data` (`Có thể do lỗi đo`).
  2. Không có trạm lân cận nào trong 10 km có dữ liệu cùng lúc → `needs_review` (`Cần kiểm tra`).
  3. Ít nhất 1 trạm lân cận đổi cùng hướng (≥ 7,5 µg/m³ và ≥ 50% mức lệch tương đối) → `environment` (`Biến động thật`).
  4. Lân cận đứng yên + nhảy vọt 1 giờ rồi về ngay, hoặc xảy ra ngay sau ≥ 3 giờ mất tín hiệu → `data` (`Có thể do lỗi đo`).
  5. Lân cận đứng yên + kéo dài nhiều giờ → `needs_review` (`Cần kiểm tra`).
- **Điểm cần kiểm chứng trên dữ liệu thật:** Trạm `6123215` (Dragon, phía Đông) cách các trạm nội thành ~10 km nên có thể hay rơi vào quy tắc 2 (`no_neighbour`); cần kiểm lại `details.neighbour_count` khi rà soát 20 ca thật (`T5.1-6`).

---

## 3. Căn cứ 12 Quy tắc Khuyến cáo (`rules/recommendation_rules.json`)

- **Nguồn chi tiết:** [docs/recommendation-rules.md](../../docs/recommendation-rules.md), [docs/weather-thresholds.md](../../docs/weather-thresholds.md)
- **PM2.5:** Mốc `50 / 80 / 150 / 250 µg/m³` theo điểm gãy PM2.5 của **QĐ 1459/QĐ-TCMT**, gắn với khuyến cáo từng mức của **Bộ Y tế** và giới hạn 24h **QCVN 05:2023/BTNMT** (50 µg/m³; chú thích 45 µg/m³ từ 01/01/2026 — cần xác nhận bản PDF gốc và chốt mốc khẩu trang `50` hay `45`).
- **Mưa & Dông:** Khả năng mưa 6h ≥ 50% (ngưỡng nhóm chọn); mưa 12h > 25 mm (Trung tâm KTTV quốc gia); mã WMO `95/96/99` (TT 25/2022/TT-BTNMT).
- **Nắng nóng:** > 35°C, ≥ 37°C, ≥ 39°C (**QĐ 18/2021/QĐ-TTg**, Điều 5 & Điều 47 — hai mốc 37/39°C chờ mentor xác nhận).
- **Chỉ số UV:** ≥ 3 (che nắng) và ≥ 8 (tránh giữa trưa) theo hướng dẫn **WHO**.
