# Quickstart & Verification Guide: 001 — Core Weather & Air Quality

Hướng dẫn chạy toàn bộ stack brWeather cục bộ (hoặc trên VPS chung) và xác minh các tiêu chí Sprint 1.

---

## 1. Yêu cầu môi trường

- Docker Desktop (WSL 2 trên Windows)
- Python 3.11+ (nếu chạy pytest ngoài Docker), JDK 21 + Maven 3.9, Node.js 22+, Android Studio / Android SDK + Emulator

## 2. Cấu hình biến môi trường

```powershell
Copy-Item .env.example .env
# Điền OPENAQ_API_KEY cá nhân vào .env (tuyệt đối không commit .env)
```

## 3. Khởi động toàn bộ Stack (DB + Migrate + Backend + Pipeline)

```powershell
docker compose up -d --build db migrate backend pipeline
docker compose ps -a
```

Kiểm tra migration chạy lại lần 2 an toàn (idempotent):

```powershell
docker compose run --rm migrate
# Kỳ vọng: [migrate] Xong. Migration mới áp dụng: 0
```

## 4. Xác minh Pipeline & Dữ liệu thật (T1.2-1 / #48 & T2.1-1 / #52)

```powershell
# Kiểm tra báo cáo 24 giờ liên tục theo UTC cho mọi tọa độ thời tiết (T1.2-1)
docker compose exec -T pipeline python -m brweather_data.jobs.data_report weather

# Kiểm tra lịch sử lượt chạy ingest_hourly & tỷ lệ thành công (T2.1-1)
docker compose exec -T pipeline python -m brweather_data.jobs.data_report runs --hours 24

# Chạy lại ingest_hourly để kiểm chứng idempotency (records=0, 0 lỗi)
docker compose exec -T pipeline python -m brweather_data.jobs.ingest_hourly
```

Kiểm tra REST API Backend:

```powershell
Invoke-RestMethod http://localhost:8080/api/v1/health
Invoke-RestMethod "http://localhost:8080/api/v1/weather?lat=21.0285&lon=105.8542"
Invoke-RestMethod "http://localhost:8080/api/v1/stations?lat=21.0285&lon=105.8542"
```

## 5. Chạy bộ kiểm thử tự động

```powershell
# 1) Kiểm thử ràng buộc DB (chạy trong transaction ROLLBACK, không ảnh hưởng dữ liệu thật)
docker compose run --rm -T -e PGHOST=db -e PGUSER=brweather -e PGPASSWORD=change-me -e PGDATABASE=brweather --entrypoint bash migrate -c "psql -v ON_ERROR_STOP=1 -f /db/tests/test_storage.sql"

# 2) Kiểm thử unit & integration cho data-pipeline (58 tests)
docker compose run --rm -T -v "${PWD}\data-pipeline\tests:/app/tests:ro" --entrypoint bash pipeline -c "pip install -q pytest && pytest -v tests/test_weather_checks.py tests/test_db_weather.py tests/test_ingest_jobs.py tests/test_reliability.py tests/test_quality_and_ml.py tests/test_open_meteo.py"

# 3) Kiểm thử unit cho Backend Java
cd backend; mvn -q test; cd ..

# 4) Kiểm tra TypeScript cho Mobile
cd mobile\app; npm.cmd ci; npx.cmd tsc --noEmit; cd ..\..
```

## 6. Chạy ứng dụng trên Android Emulator (Nghiệm thu US1.1 & US2.2)

```powershell
# Terminal 1: Khởi động Metro bundler
cd mobile\app; npx.cmd react-native start --port 8081

# Terminal 2: Cài và mở app trên emulator đang chạy
adb reverse tcp:8081 tcp:8081
cd mobile\app\android; .\gradlew.bat installDebug
adb shell am start -n com.brweather/.MainActivity
```

> **Lưu ý Android 17 (API 37):** Ở lần chạy đầu, bấm **Allow** trên hộp thoại quyền mạng cục bộ (`Allow brWeather to find, connect to... nearby devices`) để app kết nối tới Metro (`localhost:8081`) và Backend (`10.0.2.2:8080`).
