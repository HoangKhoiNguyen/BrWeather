#!/usr/bin/env bash
# C-15: thử phục hồi một bản sao lưu vào CƠ SỞ DỮ LIỆU THỬ (không đụng dữ liệu đang chạy), rồi đối chiếu
# số dòng từng bảng với cơ sở dữ liệu thật và chạy vài truy vấn mà API dùng.
#
#   scripts/env/restore-test.sh                       # dùng bản sao lưu mới nhất trong backups/
#   scripts/env/restore-test.sh backups/brweather_20261207_190000.dump
#   KEEP=1 scripts/env/restore-test.sh ...            # giữ lại DB thử để xem thêm (mặc định xóa sau khi kiểm)
#
# Kết quả in ra màn hình và ghi vào backups/restore-test_<thời điểm>.log để nộp làm bằng chứng.
# Chỉ đọc file .dump và DB thật; chỉ tạo/xóa DB tên brweather_restore_test.
source "$(dirname "$0")/_common.sh"

dump="${1:-$(ls -t backups/brweather_*.dump 2>/dev/null | head -1)}"
[[ -n "$dump" && -f "$dump" ]] || { echo "Không có file .dump (chạy scripts/env/backup.sh trước)" >&2; exit 1; }
TEST_DB="brweather_restore_test"
log="backups/restore-test_$(date -u +%Y%m%d_%H%M%S).log"
mkdir -p backups
exec > >(tee "$log") 2>&1

echo "== Thử phục hồi $(basename "$dump") ($(du -h "$dump" | cut -f1)) vào DB $TEST_DB"
echo "   Thời điểm (UTC): $(date -u +%FT%TZ); máy: $(hostname)"

# psql chạy trong container db, kết nối DB tùy chọn ($1); SQL đọc từ stdin
psql_in() { compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$1" -X -At -v ON_ERROR_STOP=1' sh "$1"; }

echo "DROP DATABASE IF EXISTS $TEST_DB; CREATE DATABASE $TEST_DB;" | psql_in postgres >/dev/null

start=$(date +%s)
if ! compose exec -T db sh -c 'pg_restore --no-owner --exit-on-error -U "$POSTGRES_USER" -d "$1"' sh "$TEST_DB" < "$dump"; then
  echo "KẾT QUẢ: THẤT BẠI — pg_restore báo lỗi (xem dòng phía trên)"
  exit 1
fi
echo "   pg_restore xong sau $(( $(date +%s) - start )) giây"

COUNT_SQL="
SELECT format('%-24s %s', relname, n) FROM (
  SELECT c.relname, (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %I', c.relname), false, true, '')))[1]::text::bigint AS n
  FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
  WHERE s.nspname = 'public' AND c.relkind = 'r' ORDER BY c.relname) t;"

live_db="$(env_get POSTGRES_DB)"; live_db="${live_db:-brweather}"
echo
echo "== Số dòng: bản phục hồi | DB đang chạy (DB đang chạy có thể nhiều hơn vì pipeline ghi tiếp sau lúc sao lưu)"
paste -d'|' <(echo "$COUNT_SQL" | psql_in "$TEST_DB") <(echo "$COUNT_SQL" | psql_in "$live_db" | awk '{print $2}')

echo
echo "== Truy vấn API dùng, chạy trên bản phục hồi"
psql_in "$TEST_DB" <<'SQL'
\set QUIET 1
SET TIME ZONE 'UTC';
SELECT 'migration mới nhất: ' || max(version) FROM schema_migrations;
SELECT 'trạm có số đo mới nhất: ' || count(*) FILTER (WHERE measured_at IS NOT NULL) || '/' || count(*) FROM v_pm25_latest;
SELECT 'số đo PM2.5 mới nhất (UTC): ' || coalesce(max(measured_at)::text, 'không có') FROM air_measurements WHERE parameter = 'pm25';
SELECT 'snapshot thời tiết mới nhất (UTC): ' || coalesce(max(fetched_at)::text, 'không có') FROM weather_snapshots;
SELECT 'bản dự báo mới nhất (UTC): ' || coalesce(max(issued_at)::text, 'không có') FROM pm25_forecasts;
SELECT 'trigger chặn sửa dự báo: ' || CASE WHEN count(*) > 0 THEN 'có' ELSE 'THIẾU' END
  FROM pg_trigger WHERE tgname = 'pm25_forecasts_no_update';
SQL

if [[ "${KEEP:-0}" == "1" ]]; then
  echo; echo "Giữ DB $TEST_DB để xem thêm. Xóa khi xong: echo 'DROP DATABASE $TEST_DB;' | (psql trong container db)"
else
  echo "DROP DATABASE $TEST_DB;" | psql_in postgres >/dev/null
  echo; echo "Đã xóa DB thử $TEST_DB."
fi
echo "KẾT QUẢ: THÀNH CÔNG — bằng chứng lưu ở $log"
