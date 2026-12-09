# C-14 Đo tải API

Báo cáo đo thực tế ngày 09/12/2026: `reports/c14_api_load_2026-12-09.md`.

**Chỉ tiêu (bản 1.0, mục 6):** p95 dưới 2 giây với 20 người dùng đồng thời, trên cấu hình máy ghi rõ, không tính thời gian gọi nguồn ngoài và LLM.

## 1. Công cụ

`scripts/loadtest/api_load.py` chỉ dùng thư viện chuẩn của Python 3.9 trở lên, không cần cài k6 hay Locust.

Mỗi người dùng ảo lặp lại một phiên giống người mở app, rồi nghỉ ngẫu nhiên 0–2 giây trước phiên kế tiếp. Một phiên gồm các bước sau:

1. `GET /stations`
2. `GET /stations/{id}/detail`
3. `GET /stations/{id}/history?days=3`
4. `GET /weather`
5. `GET /advice`
6. `POST /recommendations`
7. `GET /devices/{id}/alerts`

Các điểm tọa độ được chọn ngẫu nhiên trong 8 điểm ở nội thành Hà Nội.

Một số endpoint gọi dịch vụ ngoài: `POST /explanations` gọi Gemini, còn `POST /route-conditions` gọi Mapbox. Hai endpoint này mặc định không được đo, vì chỉ tiêu không tính thời gian gọi nguồn ngoài. Thêm `--with-external` để đo riêng; kết quả ghi trong bảng nhưng không tính vào p95 lõi.

Kết luận **ĐẠT** khi thỏa cả hai điều kiện:

- p95 gộp các endpoint lõi nhỏ hơn 2.000 ms.
- Từng endpoint lõi có tỷ lệ lỗi dưới 1%. Mã 404, ví dụ trạm chưa có lịch sử, là câu trả lời hợp lệ nên không tính là lỗi.

## 2. Cách chạy

Chạy trên một máy **khác** máy chủ nhưng cùng mạng, ví dụ máy cá nhân qua Tailscale. Như vậy thời gian đo gồm cả mạng giống điện thoại thật, và tải sinh ra không giành CPU với backend.

Trên Windows PowerShell có thể cần đặt `$env:PYTHONIOENCODING='utf-8'` trước khi chạy để in tiếng Việt đúng; không cần sửa code hoặc dữ liệu đo.

```bash
# 1. Kiểm tra API sống
curl -s "http://<địa-chỉ-máy-chủ>:8080/api/v1/stations?lat=21.03&lon=105.85" | head -c 300

# 2. Chạy thử 5 người, 30 giây
python scripts/loadtest/api_load.py --base http://<địa-chỉ-máy-chủ>:8080/api/v1 --users 5 --duration 30

# 3. Lần đo chính thức: 20 người, 5 phút, ghi kết quả
python scripts/loadtest/api_load.py --base http://<địa-chỉ-máy-chủ>:8080/api/v1 \
  --users 20 --duration 300 --out reports/c14_load_result.json

# 4. (Tùy chọn) đo riêng LLM và Mapbox: dùng 2 người để không tiêu hạn mức Gemini (10 lượt/phút)
python scripts/loadtest/api_load.py --base ... --users 2 --duration 60 --with-external
```

Mã thoát của script:

| Mã | Ý nghĩa |
|---|---|
| 0 | Đạt |
| 1 | Không đạt |
| 2 | Không gọi được API |

Lưu ý khi đo:

- Pipeline vẫn chạy bình thường trong lúc đo. Nên tránh phút 10–15 mỗi giờ, khi các job dữ liệu ghi vào DB, hoặc ghi rõ trong báo cáo là có đo trùng khung đó.
- `--with-external` có tạo lời giải thích thật, nên tốn hạn mức LLM. Bộ đếm hạn mức (10/phút, 200/ngày) sẽ chuyển sang văn bản mẫu khi chạm trần; đó là hành vi đúng.
- Lặp lại lần đo chính thức 2 lần và báo cáo lần **kém hơn**.

## 3. Báo cáo kết quả

Điền sau khi đo. Không sửa số trong bảng bằng tay; chép từ màn hình hoặc từ file JSON.

**Cấu hình**

| Mục | Giá trị |
|---|---|
| Ngày giờ đo (giờ VN) | |
| Máy chủ: CPU / RAM / hệ điều hành | |
| Docker: giới hạn CPU/RAM cho backend và db (nếu có) | |
| Phiên bản (commit) backend | |
| Số trạm, số bản ghi `air_measurements`, `weather_snapshots` | |
| Máy chạy script, mạng giữa hai máy (LAN / Tailscale / Internet) | |
| Lệnh đã chạy | |

**Kết quả (20 người, 300 giây)**

| Endpoint | Request | Lỗi | p50 (ms) | p95 (ms) | p99 (ms) |
|---|---:|---:|---:|---:|---:|
| GET /stations | | | | | |
| GET /stations/{id}/detail | | | | | |
| GET /stations/{id}/history | | | | | |
| GET /weather | | | | | |
| GET /advice | | | | | |
| POST /recommendations | | | | | |
| GET /devices/{id}/alerts | | | | | |
| **p95 lõi** | | | | | |

**Kết luận:** ĐẠT / KHÔNG ĐẠT.

**Nếu không đạt:** ghi endpoint chậm nhất, rồi kiểm tra thêm:

- Log backend có dòng chậm hay lỗi không.
- `EXPLAIN ANALYZE` câu truy vấn của endpoint đó.
- Đã có các chỉ mục ở migration 005, 008, 009, 011 chưa (`\di` trong psql).

## 4. Kiểm tra script trước khi dùng

Script đã được chạy với một server giả trả lời trong 5–30 ms và 5% lỗi 500 ở một endpoint. Kết quả: p95 khoảng 30 ms; endpoint có lỗi bị báo "từ 1% trở lên" và kết luận là KHÔNG ĐẠT; khi API không mở thì thoát với mã 2. Đây chỉ là kiểm tra cách script đếm, **chưa phải** số đo của brWeather.
