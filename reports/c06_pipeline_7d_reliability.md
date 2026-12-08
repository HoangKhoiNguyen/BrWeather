# Báo cáo thử nghiệm 7 ngày pipeline chạy liên tục — C-06 (`#98`)

- **Người thực hiện:** `hungw05` (`hungpvc`)
- **Môi trường thử nghiệm:** VPS AWS chung C-03 (`ip-172-31-6-137`, Tailscale `100.98.57.9`, Docker Compose `db` + `backend` + `pipeline`)
- **Mốc bắt đầu:** `2026-12-08 15:44:31 UTC` (`22:44` giờ VN ngày `08/12/2026`)
- **Mốc kết thúc dự kiến (đủ 7 ngày / 168 giờ):** `2026-12-15 15:44:31 UTC` (`22:44` giờ VN ngày `15/12/2026`, trước hạn bàn giao `17/12`)
- **Tiêu chí nghiệm thu (`#98`):** Tỷ lệ lượt chạy thành công `≥ 95%`, tách rõ **lỗi nguồn (`source`)** và **lỗi nội bộ (`internal`)**.
- **Trạng thái hiện tại:** **Đang chạy (Mốc khởi động — Day 0)** *(sẽ cập nhật bảng tổng kết đủ 168 giờ vào ngày `15/12/2026`; không bịa số liệu cho các giờ chưa chạy).*

---

## 1. Số liệu thực tế mốc khởi động (truy vấn trực tiếp `ingest_runs` lúc `08/12/2026 23:55` giờ VN)

| Job | Tổng lượt | `success` | `partial` | `failed` | Tỷ lệ `success` | Lỗi nguồn (`source`) | Lỗi nội bộ (`internal`) | Lượt đầu (UTC) | Lượt cuối (UTC) |
|---|---:|---:|---:|---:|---:|---:|---:|---|---|
| `ingest_hourly` | 3 | 3 | 0 | 0 | **100.0%** | 0 | 0 | `2026-12-08 15:44` | `2026-12-08 16:10` |
| `flag_weather` | 3 | 3 | 0 | 0 | **100.0%** | 0 | 0 | `2026-12-08 15:44` | `2026-12-08 16:10` |
| `compute_reliability` | 3 | 3 | 0 | 0 | **100.0%** | 0 | 0 | `2026-12-08 15:44` | `2026-12-08 16:10` |
| `detect_anomalies` | 3 | 3 | 0 | 0 | **100.0%** | 0 | 0 | `2026-12-08 15:44` | `2026-12-08 16:10` |
| `forecast_pm25` | 3 | 3 | 0 | 0 | **100.0%** | 0 | 0 | `2026-12-08 15:44` | `2026-12-08 16:10` |
| `store_forecast_evaluation` | 3 | 3 | 0 | 0 | **100.0%** | 0 | 0 | `2026-12-08 15:44` | `2026-12-08 16:10` |
| `ingest_fires` | 3 | 3 | 0 | 0 | **100.0%** | 0 | 0 | `2026-12-08 15:44` | `2026-12-08 16:10` |
| `backfill_pm25` *(chạy tay `#72`)* | 1 | 1 | 0 | 0 | **100.0%** | 0 | 0 | `2026-12-08 16:45` | `2026-12-08 16:45` |
| **Tổng cộng (7 job định kỳ)** | **21** | **21** | **0** | **0** | **100.0%** | **0** | **0** | `2026-12-08 15:44` | `2026-12-08 16:10` |

### Kết quả `data_report runs --hours 168` (mốc khởi động)
```text
      1 2026-12-08 15:44 success  records=179   errors=0 (source 0, internal 0)
      9 2026-12-08 15:52 success  records=0     errors=0 (source 0, internal 0)
     16 2026-12-08 16:10 success  records=2     errors=0 (source 0, internal 0)

ingest_hourly, 168 giờ qua: 3 lượt | success 3 | partial 0 | failed 0 | running 0 | tỷ lệ success 100.0%
Lỗi nguồn: 0, lỗi nội bộ: 0
```

---

## 2. Quy trình tổng kết đủ 7 ngày (ngày `15/12/2026`)

Khi VPS chung chạy đủ 168 giờ liên tục, chạy lệnh sau (trên VPS hoặc từ máy cá nhân qua Tailscale):

```bash
# Trên VPS chung
docker compose exec pipeline python -m brweather_data.jobs.data_report runs --hours 168

# Kiểm tra thêm từng job còn lại nếu cần
docker compose exec pipeline python -m brweather_data.jobs.data_report runs --job forecast_pm25 --hours 168
docker compose exec pipeline python -m brweather_data.jobs.data_report runs --job ingest_fires --hours 168
```

Sau khi cập nhật bảng tổng kết đủ 168 giờ vào mục 3 bên dưới và xác nhận `tỷ lệ success ≥ 95%`, tiến hành đóng `#98`.

## 3. Tổng kết sau 7 ngày (`15/12/2026`)

- **[CHỜ ĐỦ 7 NGÀY]** — Sẽ điền số liệu thật từ `ingest_runs` ngày `15/12/2026`.
