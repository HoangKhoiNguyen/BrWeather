# C-15 Sao lưu và phục hồi cơ sở dữ liệu

**Xong khi:** phục hồi thành công từ bản sao lưu trên môi trường thử, có bằng chứng (log) nộp được.

## 1. Sao lưu đang có

| Cách | Khi nào | File | Ghi chú |
|---|---|---|---|
| Service `backup` (`compose.shared.yml`, script `scripts/db/backup-loop.sh`) | Mỗi ngày lúc `BACKUP_HOUR_UTC` (mặc định 19 UTC, tức 2 giờ sáng VN), và một lần khi khởi động nếu hôm đó chưa có bản nào | `backups/brweather_YYYYMMDD_HHMMSS.dump` | Giữ `BACKUP_KEEP_DAYS` ngày (mặc định 7). Ghi ra file `.part` rồi mới đổi tên, nên bản lỗi giữa chừng không bị giữ lại |
| `scripts/env/backup.sh` | Chạy tay, ví dụ trước khi áp migration hay trước buổi UAT | `backups/brweather_..._manual.dump` | Cũng bị service `backup` xóa sau `BACKUP_KEEP_DAYS` ngày (cùng mẫu tên `brweather_*.dump`); muốn giữ lâu hơn thì chép ra ngoài |

Định dạng: `pg_dump -Fc` (custom, có nén), phục hồi bằng `pg_restore`. Bản sao lưu gồm toàn bộ bảng, view, hàm, trigger và bảng `schema_migrations`.

**Bản sao lưu nằm trên cùng máy chủ với DB.** Hỏng ổ đĩa hay mất VPS thì mất cả hai. Tối thiểu mỗi tuần một lần, chép file mới nhất ra máy khác:

```bash
# trên máy của bạn; thay <ngày> bằng ngày của bản mới nhất, ví dụ 20261207
scp <user>@<máy-chủ>:~/BrWeather/backups/brweather_<ngày>_*.dump .
```

File sao lưu chứa dữ liệu thô từ OpenAQ, Open-Meteo và mã thiết bị ẩn danh. Không chứa khóa API vì khóa nằm trong `.env`. Không đưa file `.dump` vào git.

## 2. Thử phục hồi (bằng chứng C-15)

`scripts/env/restore-test.sh` làm toàn bộ việc thử mà **không đụng DB đang chạy**:

1. Tạo DB riêng `brweather_restore_test` trong cùng container Postgres.
2. Chạy `pg_restore --exit-on-error` bản sao lưu vào DB đó.
3. In số dòng từng bảng của bản phục hồi cạnh số dòng DB đang chạy.
4. Chạy các truy vấn mà API dùng:
   - migration mới nhất;
   - `v_pm25_latest`;
   - thời điểm số đo, thời tiết và dự báo mới nhất;
   - kiểm tra trigger chặn sửa dự báo còn tồn tại.
5. Xóa DB thử. Đặt `KEEP=1` để giữ lại DB thử.
6. Ghi toàn bộ ra `backups/restore-test_<thời điểm>.log`.

Trên máy chủ chung:

```bash
cd ~/BrWeather
scripts/env/backup.sh                 # tạo một bản mới (hoặc dùng bản tự động của đêm qua)
scripts/env/restore-test.sh           # thử phục hồi bản mới nhất
```

**Đạt khi:**

- Dòng cuối của log là `KẾT QUẢ: THÀNH CÔNG`.
- Số dòng các bảng chính (`stations`, `air_measurements`, `weather_snapshots`, `pm25_forecasts`) của bản phục hồi bằng hoặc ít hơn một chút so với DB đang chạy. Ít hơn là do pipeline ghi tiếp sau lúc sao lưu.
- Các truy vấn kiểm tra đều có kết quả và có trigger.

Nộp file log cùng bảng ở mục 4.

**Đã kiểm tra trước khi giao:** với PostgreSQL thật, áp `db/schema.sql` và 12 migration lên DB trống, thêm dữ liệu mẫu, rồi `pg_dump -Fc` và `pg_restore` vào DB khác. Các câu SQL đếm dòng và truy vấn kiểm tra trong script chạy đúng trên bản phục hồi. Phần lệnh Docker (`compose exec`) chưa chạy được ở môi trường của tôi; lần chạy đầu trên máy chủ là lần kiểm tra thật.

## 3. Phục hồi thật khi có sự cố

Chỉ làm khi DB đang chạy bị hỏng hoặc mất dữ liệu. Thao tác này **ghi đè** dữ liệu hiện tại.

1. Báo nhóm và dừng các thao tác ghi tay.
2. Sao lưu tình trạng hiện tại, kể cả khi đang hỏng, để còn đường lùi: `scripts/env/backup.sh`.
3. Chạy thử bản định dùng bằng `scripts/env/restore-test.sh backups/<file>.dump` trước.
4. Phục hồi thật bằng `scripts/env/restore.sh backups/<file>.dump`. Script hỏi xác nhận `yes`, dừng `pipeline` và `backend`, chạy `pg_restore --clean --if-exists`, rồi bật lại.
5. Áp các migration mới hơn bản sao lưu, nếu có: `docker compose -f docker-compose.yml -f compose.shared.yml run --rm migrate`.
6. Kiểm tra:
   - `scripts/env/status.sh`;
   - mở app xem trạm và thời tiết;
   - đợi phút 10 của giờ kế tiếp và xem `python -m brweather_data.jobs.data_report runs` có lượt `success`.
7. Dữ liệu giữa lúc sao lưu và lúc hỏng bị mất. Phần số đo PM2.5 lấy lại được bằng `python -m brweather_data.jobs.backfill_pm25 --days <số ngày>`. Thời tiết và dự báo đã phát hành thì không lấy lại được; ghi khoảng thời gian bị mất vào báo cáo.

**Mục tiêu phục hồi** (ghi vào báo cáo cuối):

| Mục tiêu | Mức |
|---|---|
| Mất dữ liệu tối đa (RPO) | 24 giờ, vì sao lưu mỗi ngày một lần. Số đo PM2.5 có thể lấy lại từ OpenAQ |
| Thời gian khôi phục (RTO) | Thời gian `pg_restore` cộng khoảng 10 phút thao tác. Số thật lấy từ dòng "pg_restore xong sau … giây" trong log |

## 4. Biên bản thử phục hồi

| Mục | Giá trị |
|---|---|
| Ngày giờ thử (giờ VN) | |
| Người thực hiện | |
| File sao lưu, kích thước | |
| Thời gian `pg_restore` (giây) | |
| Số dòng `air_measurements` (bản phục hồi / đang chạy) | |
| Số dòng `pm25_forecasts` (bản phục hồi / đang chạy) | |
| Migration mới nhất trong bản phục hồi | |
| Kết quả | THÀNH CÔNG / THẤT BẠI |
| File log | `backups/restore-test_….log` |
