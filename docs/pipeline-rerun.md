# C-17 Chạy lại pipeline dữ liệu từ đầu

**Xong khi:** một người ngoài nhóm làm theo tài liệu này trên máy của họ, có dữ liệu PM2.5, thời tiết, mức tin cậy, bất thường và dự báo trong DB, và chạy được các báo cáo kiểm tra ở mục 5.

Thời gian ước tính khoảng 45 phút, phần lớn là cài đặt và chờ backfill.

## 1. Cần có

| Thứ | Phiên bản | Kiểm tra |
|---|---|---|
| Git | bất kỳ | `git --version` |
| Docker Desktop (hoặc Docker Engine + Compose v2) | Compose v2 | `docker compose version` |
| Python | 3.11 trở lên | `python --version` |
| Khóa OpenAQ của **chính bạn** | | Đăng ký tại explore.openaq.org, mục API key |

Khóa OpenAQ không được chia sẻ, nên người chạy lại tự đăng ký. Open-Meteo không cần khóa. Pipeline không cần khóa LLM hay Mapbox, vì hai khóa đó chỉ dùng ở backend.

## 2. Lấy mã và cấu hình

```bash
git clone https://github.com/HoangKhoiNguyen/BrWeather.git
cd BrWeather
cp .env.example .env
```

Mở `.env`, điền `OPENAQ_API_KEY=<khóa của bạn>`. Có thể đổi `POSTGRES_PASSWORD`; các dòng còn lại giữ nguyên. `ACTIVE_STATION_IDS` là 5 trạm OpenAQ quanh Hà Nội, kiểm tra ngày 31/10/2026 (`docs/data-sources.md`).

## 3. Cơ sở dữ liệu

```bash
docker compose up -d db migrate
docker compose logs migrate
```

Log của `migrate` phải kết thúc bằng `[migrate] Xong. Migration mới áp dụng: 13`. Chạy lại lệnh lần nữa thì số này là 0, vì migration chỉ áp một lần.

Postgres mở ở `localhost:5432` (`DB_BIND_ADDR`, `DB_HOST_PORT` trong `.env`).

## 4. Chạy pipeline

### Cách A: chạy từng job trên máy (dễ theo dõi, dùng cho lần đầu)

```bash
cd data-pipeline
python -m venv .venv
# Windows: .venv\Scripts\activate     macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
pytest -q                                   # kiểm thử không cần DB và mạng; phải xanh hết
```

Chạy các job **theo đúng thứ tự** sau. Thứ tự này giống scheduler: job sau dùng kết quả của job trước.

```bash
python -m brweather_data.jobs.backfill_pm25 --days 14     # 1. lịch sử PM2.5 14 ngày (vài phút)
python -m brweather_data.jobs.ingest_hourly               # 2. PM2.5 giờ mới nhất + thời tiết (hiện tại, 24 giờ, 7 ngày)
python -m brweather_data.jobs.flag_weather                # 3. cờ thời tiết vượt ngưỡng (SP-04)
python -m brweather_data.jobs.compute_reliability         # 4. mức tin cậy mỗi trạm
python -m brweather_data.jobs.detect_anomalies            # 5. bất thường PM2.5 và phân loại
python -m brweather_data.jobs.forecast_pm25               # 6. dự báo PM2.5 24 giờ (persistence)
python -m brweather_data.jobs.store_forecast_evaluation   # 7. MAE dự báo so với số đo (7 ngày)
python -m brweather_data.jobs.ingest_fires                # 8. điểm cháy vệ tinh quanh Hà Nội (NASA FIRMS)
```

Mỗi job ghi một dòng vào bảng `ingest_runs`. Một trạm lỗi không làm hỏng cả lượt; lượt đó có trạng thái `partial`, và chi tiết lỗi nằm trong cột `errors`.

Job 7 chỉ có số khi dự báo đã phát hành ít nhất vài giờ và đã có số đo thật cho các giờ đó. Ngay lần chạy đầu thì `mae` là NULL, `sufficient` là false; đó là kết quả đúng.

### Cách B: chạy liên tục trong Docker (như máy chủ chung)

```bash
docker compose up -d --build pipeline
docker compose logs -f pipeline
```

Service `pipeline` chạy 7 job hằng giờ (cách A, bước 2 đến 8) ngay khi khởi động, sau đó vào phút 10 mỗi giờ. Backfill vẫn chạy tay một lần:

```bash
docker compose exec pipeline python -m brweather_data.jobs.backfill_pm25 --days 14
```

## 5. Kiểm tra kết quả

Các lệnh sau chỉ đọc, không sửa DB. Với cách B, thêm `docker compose exec pipeline` phía trước mỗi lệnh.

```bash
python -m brweather_data.jobs.data_report runs --hours 24   # mỗi job: số lượt, success/partial/failed
python -m brweather_data.jobs.data_report pm25 --days 14    # số giờ có PM2.5 mỗi trạm
python -m brweather_data.jobs.data_report weather           # thời tiết: đủ 24 giờ liên tục mỗi điểm
python -m brweather_data.jobs.evaluate_forecasts --days 7   # MAE dự báo 1, 6, 24 giờ
```

Hoặc truy vấn trực tiếp (`docker compose exec db psql -U brweather -d brweather`):

```sql
SELECT station_id, name, measured_at, value, usable FROM v_pm25_latest;        -- số đo mới nhất mỗi trạm
SELECT station_id, level, reasons FROM v_reliability_latest;                    -- mức tin cậy
SELECT station_id, count(*) FROM v_pm25_forecast_latest GROUP BY 1;             -- 24 giờ dự báo mỗi trạm
SELECT category, count(*) FROM anomalies GROUP BY 1;                            -- bất thường theo loại
SELECT job, status, count(*) FROM ingest_runs
 WHERE started_at > now() - interval '1 day' GROUP BY 1, 2 ORDER BY 1, 2;      -- tỷ lệ thành công
```

**Đạt khi:**

- Có số đo mới nhất (`measured_at` trong vài giờ gần đây) ở ít nhất 3 trạm: `4946812`, `4946813`, `6123215`.
  - Hai trạm `2161306` và `2161292` thường thiếu dữ liệu (`reports/data_gate_conclusion.md`), nên không có số là bình thường.
- `weather_snapshots` có bản ghi mới.
- Mỗi trạm có số đo đều có mức tin cậy và 24 giờ dự báo.
- `ingest_runs` không có lượt `failed`.

## 6. Sự cố thường gặp

| Triệu chứng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `401` hoặc `403` từ OpenAQ trong `ingest_runs.errors` | Khóa sai hoặc chưa điền | Kiểm tra `OPENAQ_API_KEY` trong `.env`; với Docker thì chạy `docker compose up -d pipeline` lại để nạp `.env` mới |
| `429` từ OpenAQ | Vượt 60 lượt/phút hoặc 2.000 lượt/giờ | Chờ hết giờ; giảm `--days` hoặc tăng `--chunk-days` khi backfill; không chạy hai backfill cùng lúc |
| `column ... does not exist` | DB tạo từ bản cũ, chưa áp migration | `docker compose run --rm migrate` |
| `connection refused` tới Postgres | `db` chưa chạy hoặc sai cổng | `docker compose ps`; chạy trên máy thì `POSTGRES_HOST=localhost`, trong Docker thì Compose tự đặt `db` |
| Một trạm không có số mới | Trạm ngừng gửi dữ liệu lên OpenAQ | Kiểm tra trên explore.openaq.org; mức tin cậy có lý do `stale` (giảm còn `medium`, hoặc `low` nếu có thêm lỗi khác), app hiện nhãn dữ liệu cũ |
| Giờ hiển thị lệch 7 tiếng | Đọc thẳng giá trị UTC trong DB | Mọi cột thời gian lưu UTC (`timestamptz`); app và báo cáo đổi sang giờ Việt Nam khi hiển thị |

## 7. Dữ liệu và quy tắc dùng chung

- Từ điển dữ liệu (mỗi bảng, cột, nguồn): `docs/data-dictionary.md`.
- Nguồn, điều khoản, ghi nguồn: `docs/data-sources.md`.
- Ngưỡng và quy tắc mà pipeline và backend cùng đọc: thư mục `rules/`, và các tài liệu `docs/weather-thresholds.md`, `docs/anomaly-parameters.md`, `docs/reliability-reasons.md`, `docs/forecast-eligibility.md`.
- Sao lưu và phục hồi: `docs/ops/c15-sao-luu-phuc-hoi.md`.
