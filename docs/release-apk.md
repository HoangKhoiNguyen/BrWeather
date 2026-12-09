# C-16 Đóng gói APK đã ký và cài trên máy mới

**Xong khi:** người chưa từng cài app làm theo tài liệu này cài và chạy được, và có danh sách thiết bị đã thử.

App Android tối thiểu Android 7.0 (minSdk 24), build với compileSdk 37.

## 1. Chuẩn bị một lần

### 1.1 Địa chỉ API cho bản phát hành

Bản debug gọi `http://10.0.2.2:8080`, tức máy tính đang chạy emulator. Điện thoại thật cần địa chỉ máy chủ chung, và bản release **chỉ chấp nhận HTTPS**: Android chặn `http://` khi `usesCleartextTraffic=false`, đây là mặc định của bản release React Native.

Có hai cách lấy địa chỉ HTTPS (C-07, xem `docs/shared-environment.md` mục cuối):

| Cách | Địa chỉ | Hợp với |
|---|---|---|
| Proxy loopback + Tailscale Funnel (`docs/ops/c07-https-uat.md`) | `https://<tên-máy>.<tailnet>.ts.net` | UAT ngắn ngày, không cần tên miền |
| Caddy trước `backend` với một tên miền | `https://api.<tên-miền>` | Dùng lâu dài |

Sửa `mobile/app/src/config.ts`:

```ts
export const RELEASE_API_BASE_URL = 'https://<địa-chỉ-ở-trên>/api/v1';
```

Lệnh build release **tự dừng** nếu file này còn `CHANGE-ME`. Kiểm tra địa chỉ trên trình duyệt điện thoại trước khi build: `https://<địa-chỉ>/api/v1/stations?lat=21.03&lon=105.85` phải trả JSON.

### 1.2 Thông báo đẩy (nếu dùng)

Chép `google-services.json` của dự án Firebase vào `mobile/app/android/app/` trước khi build, và cài thư viện như `docs/push-notifications.md` mục 1. Thiếu file thì APK vẫn build được, nhưng thông báo đẩy báo "chưa cấu hình".

### 1.3 Khóa ký (upload key)

Chỉ một người giữ khóa, ví dụ người phụ trách FE. Mất khóa thì không phát hành bản cập nhật đè lên bản đã cài được; người dùng phải gỡ app rồi cài lại.

```bash
# keytool có sẵn trong JDK 21
keytool -genkeypair -v -storetype PKCS12 -keystore brweather-upload.jks \
  -alias brweather -keyalg RSA -keysize 2048 -validity 10000
```

Lệnh hỏi mật khẩu và vài thông tin; nhập tên nhóm là đủ. Cất file `.jks` **ngoài repo**, ví dụ `~/keys/brweather-upload.jks`. `.gitignore` đã chặn `*.jks` và `*.keystore`, nhưng vẫn không nên để file trong thư mục repo.

Khai báo khóa trong file Gradle **của người dùng**, không phải file trong repo. Trên Windows file nằm ở `C:\Users\<tên>\.gradle\gradle.properties`, trên macOS và Linux ở `~/.gradle/gradle.properties`:

```properties
BRWEATHER_UPLOAD_STORE_FILE=C:/Users/<tên>/keys/brweather-upload.jks
BRWEATHER_UPLOAD_STORE_PASSWORD=<mật khẩu kho khóa>
BRWEATHER_UPLOAD_KEY_ALIAS=brweather
BRWEATHER_UPLOAD_KEY_PASSWORD=<mật khẩu khóa>
```

Thiếu các dòng này thì Gradle vẫn build nhưng ký bằng khóa debug và in cảnh báo `signed with the debug key`. Bản đó không dùng để bàn giao.

Sao lưu file `.jks` và hai mật khẩu vào kho mật khẩu cá nhân (Bitwarden, 1Password...). Không gửi qua chat nhóm.

## 2. Build

```bash
cd mobile/app
npm ci                                   # cài đúng phiên bản trong package-lock.json
npx tsc --noEmit -p . && npx jest --ci   # kiểm tra trước khi đóng gói
cd android
./gradlew clean assembleRelease          # Windows: gradlew.bat clean assembleRelease
```

Kết quả nằm ở `mobile/app/android/app/build/outputs/apk/release/app-release.apk`. Đổi tên khi bàn giao, ví dụ `brWeather-1.0-rc1.apk`.

Mỗi lần phát hành bản mới, tăng phiên bản trong `android/app/build.gradle` (`defaultConfig`):

- `versionCode`: số nguyên, mỗi bản tăng 1. Android từ chối cài đè bản có `versionCode` nhỏ hơn hoặc bằng bản đang có.
- `versionName`: chuỗi hiển thị, ví dụ `"1.0-rc1"`.

Kiểm tra chữ ký và phiên bản. `apksigner` nằm trong `Android/Sdk/build-tools/<phiên bản>/`:

```bash
apksigner verify --print-certs app-release.apk   # phải là CN bạn nhập ở 1.3, không phải "Android Debug"
```

## 3. Cài trên máy chưa từng cài (người thử làm theo)

Gửi kèm phần này cho người thử. Họ không cần cài gì ngoài app.

1. Nhận file `brWeather-….apk` qua Google Drive hoặc Zalo, rồi tải về điện thoại.
2. Mở file. Android hỏi quyền **"Cài ứng dụng không rõ nguồn"** cho trình duyệt hoặc ứng dụng vừa dùng để mở file: bấm **Cài đặt → Cho phép từ nguồn này**, rồi quay lại.
3. Nếu Google Play Protect cảnh báo "ứng dụng chưa được xác minh", bấm **Thêm chi tiết → Vẫn cài đặt**. App chỉ phát hành nội bộ nên không có trên Play.
4. Mở **brWeather**. Màn hình đầu hiện PM2.5 của trạm gần điểm mặc định "Trung tâm Hà Nội" kèm nguồn số liệu.
5. Thử lần lượt:
   - bấm "Dùng vị trí hiện tại" và cho phép vị trí gần đúng;
   - mở một trạm;
   - mở tab Thời tiết;
   - mở tab Chọn giờ;
   - mở tab Đường đi;
   - thêm một địa điểm ở tab Cảnh báo.

Nếu màn hình báo "Không tải được dữ liệu", kiểm tra điện thoại có Internet không. Nếu dùng địa chỉ Tailscale **không** qua funnel, điện thoại phải cài và bật app Tailscale.

## 4. Biên bản cài đặt

Mỗi thiết bị một dòng. Bản 1.0 yêu cầu ít nhất một máy chưa từng cài; nên thử thêm một máy Android cũ (8–10) và một máy mới (13 trở lên).

| # | Thiết bị | Android | Người cài | Lần đầu cài? | Cài được | Mở được, có số liệu thật | Lỗi, ghi chú |
|---|---|---|---|---|---|---|---|
| 1 | | | | Có | | | |
| 2 | | | | | | | |
| 3 | | | | | | | |

Kèm theo biên bản:

- Tên file APK và kích thước.
- `versionName` và `versionCode`.
- Commit đã build.
- Kết quả `apksigner verify --print-certs`.
