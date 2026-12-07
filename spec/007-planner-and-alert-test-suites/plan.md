# Implementation Plan: 007 — Bộ ca kiểm thử cố định Chọn giờ (#114) & Cảnh báo (#119)

- **Branch:** `feature/t8.1-6-t7.1-5-qa-case-suites` | **Spec:** [spec.md](./spec.md)
- **Date:** 2026-12-07 | **Status:** Implementing

---

## Summary

Áp dụng đúng mô hình đã thành công ở Sprint 2 (`rules/recommendation_cases.json` + `recommendations.py` + `test_recommendations.py`): định nghĩa 2 bộ ca kiểm thử cố định chuẩn JSON trong thư mục `rules/` cùng 2 bộ đánh giá tham chiếu nhẹ bằng Python thuần để `pytest` chạy tự động ngay lập tức, đồng thời làm hợp đồng kiểm thử chung cho Backend Java (`#110` và `#117`) khi triển khai.

---

## Constitution Check

| Cổng | Trạng thái | Xác minh cụ thể |
|---|---|---|
| **G1 – Provenance & Null** | **PASS** | Cả hai bộ ca đều có ca kiểm thử bắt buộc: `null` không bao giờ biến thành `0` (khung giờ bị loại; cảnh báo không phát). |
| **G2 – No Fabrication** | **PASS** | Khi không có khung hợp lệ phải trả `options = []` + `empty_reason`; cảnh báo phân biệt rõ `observed` vs `forecast` và chặn số đo `flatline`/`out_of_range`. |
| **G3 – Time & Immutability** | **PASS** | Thời gian sự kiện cảnh báo dùng ISO 8601 UTC; khung giờ chọn ra ngoài dùng giờ nguyên theo cửa sổ Việt Nam `[window_start_hour, window_end_hour]`. |
| **G4 – Privacy & Licensing** | **PASS** | Toàn bộ dữ liệu ca kiểm thử là dữ liệu tổng hợp cố định, không chứa thông tin cá nhân hay khóa API. |
| **G5 – Testability** | **PASS** | Toàn bộ ca chạy tự động bằng `pytest.mark.parametrize` và dùng chung được trong JUnit của Backend. |
