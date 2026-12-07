# Lời giải thích bất thường bằng AI (US6.1)

Task: T6.1-2 (#103) schema, T6.1-3 (#104) văn bản mẫu, T6.1-5 (#106) kiểm tra con số, T6.1-6 (#107) 30 ca kiểm thử. Người làm: kiennt.
Phần backend gọi LLM là T6.1-4 (#105); phần app là T6.1-7 (#108).

**Backend (đã làm):** `backend/src/main/java/vn/brweather/explain/`: `ExplanationRules` (bản Java của bản tham chiếu Python, chạy lại đủ 30 ca trong `ExplanationRulesTest`), `ExplanationInputs` (dựng đầu vào từ bảng `anomalies`), `GeminiClient` (gọi Gemini, khóa ở header, chờ tối đa 10 giây), `QuotaGuard` (10 lượt/phút, 200 lượt/ngày), `ExplanationService` (cache theo `anomaly_id` + `updated_at`). Cấu hình: `LLM_ENABLED=true`, `LLM_API_KEY`, `LLM_MODEL` (mặc định `gemini-flash-lite-latest`, kiểm tra lại tên mô hình trên ai.google.dev), `LLM_PER_MINUTE`, `LLM_PER_DAY`. Chưa bật hoặc chưa có khóa thì luôn trả văn bản mẫu có nhãn.

**App (đã làm):** nút "Vì sao? Giải thích" dưới mỗi bất thường ở màn chi tiết trạm (`components/AnomalyExplanation.tsx`).

| File | Nội dung |
|---|---|
| `rules/explanation_input.schema.json` | Đầu vào: backend dựng từ một dòng `anomalies` |
| `rules/explanation_output.schema.json` | Kết quả `POST /explanations` trả cho app |
| `rules/explanation_templates.json` | Văn bản mẫu, từ cấm, số câu, lời nhắc (prompt) cho LLM |
| `rules/explanation_cases.json` | 30 ca kiểm thử, kèm văn bản mẫu mong đợi và câu trả lời LLM mẫu cần qua/bị chặn |
| `data-pipeline/src/brweather_data/explanations.py` | Bản tham chiếu: kiểm tra đầu vào, sinh văn bản mẫu, chặn đầu ra, dựng prompt |
| `data-pipeline/tests/test_explanations.py` | Chạy cả 30 ca và các luật trên |

Backend làm theo cùng cách với bộ khuyến cáo US6.2: đọc các file `rules/*.json` và cho ra kết quả giống bản tham chiếu Python (cùng văn bản mẫu, cùng kết luận qua/chặn cho 30 ca).

## 1. Luồng xử lý (backend, T6.1-4)

```
anomalies (id) ──► dựng input (schema) ──► gọi LLM với prompt ──► kiểm tra đầu ra ──► qua: trả lời AI
                                                │                        │
                                     lỗi / hết hạn mức              bị chặn
                                                └──────► văn bản mẫu, fallback = true, nhãn "Văn bản mẫu"
```

- Khóa API chỉ nằm ở server (biến môi trường), không bao giờ ở app.
- Cache theo `anomaly_id` + `updated_at`: mỗi bất thường chỉ gọi LLM một lần, trừ khi sự kiện được cập nhật.
- Hạn mức: đặt theo T6.1-1. Khi vượt thì trả văn bản mẫu với `fallback_reason = "quota_exceeded"`.

## 2. Đầu vào (T6.1-2)

Mọi trường lấy từ bảng `anomalies`, không thêm nguồn khác:

| Trường | Lấy từ | Ghi chú |
|---|---|---|
| `anomaly_id`, `direction`, `start_time`, `end_time`, `peak_time`, `peak_value`, `baseline_value` | cột của `anomalies` | Thời gian ISO có múi giờ |
| `category` | `anomalies.category` | `data` / `environment` / `needs_review` |
| `reason`, `duration_hours`, `neighbour_count`, `identical_hours`, `gap_before_hours` | `details` | Không có thì `null` |
| `change_value` | `details.change` | Chỉ khi có trường này LLM mới được nêu chênh lệch |
| `confirming_count` | độ dài `details.confirming_neighbours` | Có lân cận mà không trạm nào xác nhận thì là 0 |
| `station.name` | `stations.name` | |

Giá trị thiếu là `null`, không bao giờ là 0. `reason` phải khớp `category` (bảng `category_by_reason`).

## 3. Kiểm tra đầu ra (T6.1-5)

Đầu ra của LLM bị chặn (dùng văn bản mẫu) khi có ít nhất một lỗi:

| Lỗi | Mã | Cách kiểm |
|---|---|---|
| Có con số không suy ra từ đầu vào | `number_not_in_input:<số>` | Lấy mọi số trong câu (bỏ chữ số trong "PM2.5", "µg/m³"; "14:00" đọc là 14; "07/12/2026" đọc là 7, 12, 2026). Mỗi số phải khớp một số được phép: giá trị trong đầu vào (lấy trị tuyệt đối), và giờ/ngày/tháng/năm của các thời điểm đầu vào **theo giờ Việt Nam** (kể cả giờ ngay sau `end_time`). Số nguyên được làm tròn (48 cho 48,25); số thập phân phải đúng tới 1 chữ số (48,9 cho 48,3 bị chặn) |
| Có từ cấm | `banned_term:<từ>` | So nguyên từ, không phân biệt hoa thường. Gồm: nguồn phát thải (giao thông, đốt, nhà máy, công trình, khói, cháy...), thời tiết (không có trong đầu vào), y tế (bệnh, thuốc...), khẳng định chắc chắn, tỉ lệ (gấp đôi, phần trăm, %) |
| Không đủ 3–4 câu | `sentence_count:<n>` | Đếm câu kết thúc bằng `.`, `!`, `?` |
| Rỗng | `empty` | |

**Giới hạn đã biết:** luật số chỉ kiểm tra con số *có* trong tập được phép, không kiểm tra nó được dùng đúng vai trò. Ví dụ: nếu ngày là 07/12 thì câu "lúc 7 giờ" vẫn qua, dù giờ thật là 14 giờ. Bộ 30 ca có ca giờ UTC (E28) cho thấy phần lớn lỗi giờ vẫn bị chặn; các trường hợp còn lại cần người rà soát khi chạy bộ 30 ca với LLM thật (C-19).

## 4. Văn bản mẫu (T6.1-3)

Mỗi lý do (`reason`) có 3 câu riêng, ghép sau 1 câu mở đầu chung, tổng cộng 4 câu. Câu mở đầu có biến thể khi thiếu mức nền hoặc thiếu giá trị đỉnh. Câu nào cần một con số đang `null` (ví dụ số trạm lân cận) thì bỏ hẳn câu đó, không viết 0. Văn bản mẫu luôn qua được bước kiểm tra ở mục 3 (đã kiểm trên cả 30 ca).

App hiển thị nhãn **"Văn bản mẫu"** (trường `label`) mỗi khi `fallback = true`.

## 5. Bộ 30 ca (T6.1-6)

`rules/explanation_cases.json` phủ: 7 lý do, tăng/giảm, 1 giờ và nhiều giờ, qua nửa đêm giờ Việt Nam, sự kiện qua 2 ngày, số thập phân, giá trị rất cao/rất thấp, tên trạm có chữ số, thiếu mức nền, thiếu giá trị đỉnh, thiếu số trạm lân cận. Ngoài ra có 22 câu trả lời LLM giả lập bị chặn đúng lý do: số bịa, phần trăm, "gấp đôi", đoán nguồn (giao thông, khói), thời tiết, mưa, lời khuyên y tế, "chắc chắn", giờ UTC, quá nhiều hoặc quá ít câu, rỗng.

Khi có LLM thật (T6.1-4), lấy kết quả "30/30" theo 3 bước:

1. Điền `LLM_API_KEY` (và `LLM_MODEL` nếu khác mặc định) vào `.env`, rồi chạy `python -m brweather_data.jobs.run_explanation_cases --out outputs.jsonl`. Job gửi 30 đầu vào tới Gemini với đúng prompt, nhiệt độ và giới hạn độ dài của backend, nhưng không qua cache hay văn bản mẫu. Mỗi lần gọi cách nhau 6,5 giây; cả lượt mất khoảng 3,5 phút và tốn 30 trong 200 lượt/ngày. (`POST /explanations` chỉ nhận `anomalyId` của sự kiện thật, nên không dùng được cho 30 ca.)
2. Mỗi kết quả là một dòng `{"case_id": "E01", "text": "..."}` trong `outputs.jsonl`; ca gọi lỗi có `"text": null` và bị tính là không đạt.
3. Chạy `python -m brweather_data.explanations outputs.jsonl` để in kết quả từng ca và tổng `x/30 passed`. Dán kết quả vào issue #107 và báo cáo C-19.
