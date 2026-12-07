# brWeather Project Constitution

> Tài liệu hiến pháp dự án theo chuẩn [github/spec-kit](https://github.com/github/spec-kit) (`/speckit.constitution`).
> Mọi đặc tả (`spec.md`), kế hoạch kỹ thuật (`plan.md`), Pull Request và thay đổi kiến trúc trong brWeather **bắt buộc** tuân thủ các nguyên tắc dưới đây.

- **Phiên bản:** 1.0.0
- **Ngày phê duyệt:** 07/12/2026
- **Phạm vi áp dụng:** `data-pipeline/`, `backend/`, `mobile/`, `db/`, `rules/`, `scripts/`, `docs/`, `spec/`

---

## Nguyên tắc cốt lõi (Core Principles)

### I. Trung thực dữ liệu & Truy xuất nguồn gốc (Data Honesty & Provenance) — BẤT BIẾN
- Mọi con số hiển thị cho người dùng **bắt buộc** đi kèm 4 thuộc tính: **nguồn** (`source`, ví dụ `OpenAQ`, `Open-Meteo`), **loại dữ liệu** (`kind`: `observed` | `modelled` | `forecast`), **thời điểm** (`measuredAt` / `validTime` / `fetchedAt` / `issuedAt`), và **đơn vị** (`µg/m³`, `°C`, `%`, `mm`, `km/h`).
- **Tuyệt đối không bịa số liệu hoặc hardcode giá trị động** trên giao diện hay API (ví dụ: không hardcode điểm sương, không nội suy không gian giữa các trạm đo rồi trình bày như số đo thật).
- **Thiếu dữ liệu luôn là `null`, không bao giờ chuyển thành `0`.** Trên UI phải hiển thị `"Không có dữ liệu"` (hoặc khoảng trống trên biểu đồ — không vẽ cột/điểm `0`, không nối đường qua giờ thiếu).
- **Dữ liệu cũ phải được gắn nhãn rõ ràng:** dữ liệu quá **3 giờ** (`STALE_HOURS = 3`) phải mang trạng thái `stale` và hiển thị nhãn `"Cũ"` kèm giờ cập nhật gần nhất.
- Dữ liệu thô từ nguồn bên ngoài (`OpenAQ`, `Open-Meteo`) phải lưu lại trong `raw_payloads` và liên kết được tới bản ghi sạch (`raw_payload_id`, `run_id`) để kiểm tra nguồn gốc khi cần.

### II. Tôn trọng thang đo & Khuyến cáo an toàn (Measurement Integrity & Safe Advice)
- **Không tự quy đổi PM2.5 sang AQI** bằng công thức chưa xác minh. Mọi mức màu PM2.5 phải dùng trực tiếp nồng độ `µg/m³` và ghi rõ tên thang tham khảo: *Mức tham khảo theo ngưỡng PM2.5 của VN_AQI (QĐ 1459/QĐ-TCMT)*.
- **Không diễn giải sai xác suất mưa:** khả năng mưa (`%`) là xác suất xảy ra mưa trong khung giờ đó, không bao giờ diễn giải thành "mưa X% thời gian".
- **Trạm ở xa phải cảnh báo:** nếu trạm đo gần nhất cách địa điểm người dùng chọn **> 10 km** (`FAR_STATION_KM = 10`), app bắt buộc hiển thị cảnh báo *"trạm ở xa, số liệu có thể không đại diện"*.
- **Khuyến cáo & AI giải thích có rào chắn an toàn:**
  - Bộ quy tắc khuyến cáo (`rules/recommendation_rules.json`) là nguồn duy nhất cho cả backend và pipeline; không đưa lời khuyên y khoa (thuốc, chẩn đoán, điều trị).
  - Mọi khuyến cáo bắt buộc kèm câu: *"Khuyến cáo chung, không thay thế tư vấn y tế."*
  - Mọi đầu ra từ LLM (F05) phải qua bộ kiểm tra số liệu so với đầu vào; nếu LLM lỗi, quá hạn mức chi phí, hoặc sinh số sai lệch thì **tự động chuyển sang văn bản mẫu dự phòng** (`usedFallback = true`).
  - Không công bố cấp độ rủi ro thiên tai thay cơ quan chức năng; không gán nguyên nhân phát thải cho bất thường PM2.5 hoặc điểm cháy FIRMS.

### III. Chuẩn thời gian & Bất biến lịch sử (UTC Storage & Append-Only Forecasts)
- **Lưu UTC, hiển thị giờ Việt Nam:** toàn bộ cột thời gian trong PostgreSQL (`TIMESTAMPTZ`), JSON API (ISO 8601 kết thúc bằng `Z`) và pipeline đều dùng **UTC**. Ứng dụng mobile tự quy đổi sang `Asia/Ho_Chi_Minh` (`UTC+7`) bất kể múi giờ máy người dùng.
- **Dự báo không bao giờ bị ghi đè (Append-Only):** bảng `pm25_forecasts` có trigger PostgreSQL chặn mọi lệnh `UPDATE` (kể cả upsert) để đảm bảo đánh giá sai số dự báo (MAE 1h/6h/24h) luôn trung thực.
- **Chống rò rỉ tương lai (No Look-Ahead Bias):** phát hiện bất thường (`ml/anomaly.py`) và huấn luyện mô hình dự báo chỉ được sử dụng dữ liệu quá khứ tại thời điểm đánh giá `t`; ngưỡng phải chọn trên tập train.
- **Thu thập chống trùng lặp (Idempotent Ingestion):** chạy lại `ingest_hourly` hoặc `backfill_pm25` trên cùng khoảng thời gian không được tạo bản ghi trùng; lỗi ở một trạm hoặc một bước (`pm25`/`weather`) không được rollback dữ liệu của các trạm khác.

### IV. Tuân thủ điều khoản nguồn dữ liệu & Quyền riêng tư (Compliance & Privacy)
- **Điều khoản nguồn:**
  - `OpenAQ API v3`: không chia sẻ khóa cá nhân; trên môi trường chung chỉ lưu khóa trong `.env` của VPS.
  - `Open-Meteo`: phi thương mại (< 10.000 lượt/ngày), bắt buộc ghi nguồn CC BY 4.0.
  - `aqicn (WAQI)`: **tuyệt đối không lưu trữ/cache vào DB** — chỉ hiển thị trực tiếp khi đối chiếu (US4.3) và ghi rõ nguồn World Air Quality Index Project + cơ quan gốc.
- **Quyền riêng tư người dùng:**
  - Không theo dõi vị trí chạy nền (*no background location*).
  - Chỉ xin quyền vị trí (`ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION`) đúng lúc người dùng bấm *"Dùng vị trí hiện tại"*; nếu từ chối vẫn phải cho chọn tay khu vực Hà Nội bình thường.
  - Cảnh báo lưu theo mã thiết bị ẩn danh (`device_id` UUID), không thu thập thông tin định danh cá nhân (PII) khi chưa cần thiết.
- **Bảo mật hạ tầng:**
  - Tuyệt đối **không commit** `.env`, khóa API, mật khẩu, dữ liệu thô lớn hay file mô hình nặng vào Git.
  - Trên VPS chung có IP công khai, Docker bắt buộc bind `DB_BIND_ADDR` và `API_BIND_ADDR` vào IP Tailscale (`100.x.y.z`), **không bind `0.0.0.0`**.

### V. Kỷ luật kỹ thuật & Kiểm thử (Engineering & Testing Discipline)
- **Kiến trúc tách lớp rõ ràng:**
  - `data-pipeline/` (Python 3.11+): thu thập, làm sạch, độ tin cậy, phát hiện bất thường, dự báo ML — **ghi** vào PostgreSQL.
  - `backend/` (Java 21 / Spring Boot 3.3): REST API `/api/v1/*`, xếp hạng khung giờ, quy tắc khuyến cáo, cảnh báo, LLM guardrail — **đọc** dữ liệu quan trắc/dự báo và quản lý trạng thái thiết bị/cảnh báo.
  - `mobile/app/` (React Native + TypeScript): giao diện Android, bản đồ MapLibre + OpenStreetMap, quy đổi giờ VN.
  - `db/`: `schema.sql` + `db/migrations/*.sql` chạy idempotent qua container `migrate`.
- **Kiểm thử bắt buộc trước khi merge PR:**
  - `db/tests/test_storage.sql` phải đạt sau migration.
  - `pytest` cho các module nghiệp vụ (`weather_checks`, `db_weather`, `ingest_jobs`, `reliability`, `anomalies`, `recommendations`).
  - `mvn test` cho backend Java.
  - `npx tsc --noEmit` và bộ kiểm thử nghiệp thu trên emulator (`docs/qa/`) cho mobile.
- **Quy trình PR:** `main` luôn chạy được; phát triển trên nhánh `feature/<tên-việc>`; mỗi PR cần ít nhất 1 thành viên khác review chéo trước khi merge.

---

## Cổng kiểm tra Hiến pháp (Constitution Gates cho mọi `plan.md`)

Trước khi triển khai bất kỳ tính năng mới nào, `plan.md` phải xác nhận **PASS** ở cả 5 cổng:

| Cổng | Câu hỏi kiểm tra |
|---|---|
| **G1 – Provenance & Null** | Mọi con số mới có `source`, `kind`, timestamp UTC và trả `null` (hiện `"Không có dữ liệu"`) khi thiếu chưa? |
| **G2 – No Fabrication** | Có chắc chắn không hardcode, không nội suy bịa số đo, không tự đổi PM2.5 sang AQI chưa? |
| **G3 – Time & Immutability** | Mọi timestamp lưu UTC, đổi giờ VN ở UI, và dự báo không ghi đè dữ liệu cũ chưa? |
| **G4 – Privacy & Licensing** | Có tuân thủ điều khoản nguồn (không cache `aqicn`, không lộ khóa API) và xin quyền vị trí đúng lúc chưa? |
| **G5 – Testability** | Có kiểm thử tự động (unit/storage/contract) và kịch bản nghiệm thu rõ ràng trong `docs/qa/` chưa? |

---

## Quản trị Hiến pháp (Governance)

- Mọi thay đổi ngưỡng nghiệp vụ (ví dụ: `FLATLINE_HOURS`, ngưỡng PM2.5 khẩu trang `50` vs `45 µg/m³`, ngưỡng nắng nóng `37/39°C`, bán kính lân cận `10 km`) phải được cập nhật đồng bộ ở **file quy tắc/code**, **bảng ca kiểm thử biên**, và **nhật ký quyết định** trong `research.md` hoặc `docs/`.
- Bản hiến pháp này chỉ thay đổi khi có đồng thuận của nhóm qua Pull Request và tăng số phiên bản theo chuẩn SemVer (`MAJOR.MINOR.PATCH`).
