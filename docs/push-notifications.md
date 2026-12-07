# US7.2 Thông báo đẩy (Firebase Cloud Messaging)

**Trạng thái:** code xong (backend, app, kiểm thử). Còn phần cấu hình Firebase do người giữ tài khoản làm một lần (mục 1). Chưa có cấu hình thì app vẫn chạy, cảnh báo chỉ hiện trong app.

## Cách hoạt động

1. Trong tab Cảnh báo, người dùng bật **Thông báo đẩy**:
   - Android 13 trở lên hỏi quyền hiện thông báo.
   - App lấy mã nhận thông báo (FCM token) rồi gửi lên `PUT /api/v1/devices/{deviceId}/push-token`.
   - Mã được lưu ở cột `devices.push_token`. Không có tài khoản: thiết bị vẫn chỉ là UUID ẩn danh.
2. Mỗi giờ, `AlertService` tạo cảnh báo như US7.1.
   - **Chỉ cảnh báo không bị chống lặp mới được gửi đẩy**, nên vẫn giữ quy tắc một lần trong 60 phút.
   - Gửi đẩy lỗi không làm mất cảnh báo trong app.
   - FCM báo mã đã chết (app bị gỡ, mã đổi) thì backend xóa mã.
3. Người dùng chạm vào thông báo thì app mở tab Cảnh báo, kể cả khi app đang đóng.
4. Tắt công tắc thì app gọi `DELETE …/push-token` và xóa mã trên máy. Nút "Xóa dữ liệu" trong Cài đặt cũng xóa mã cùng thiết bị.
5. Nút **Gửi thông báo thử** gọi `POST …/push-test`. Lệnh này gửi một thông báo có nhãn "thông báo thử", dùng cho biên bản kiểm thử T7.2-4.

Backend gọi thẳng FCM HTTP v1 bằng thư viện chuẩn của Java (`push/FcmPushSender.java`), không cần Firebase Admin SDK. Nó ký JWT bằng khóa của service account, đổi lấy access token, rồi gửi.

## 1. Cấu hình một lần

Người giữ tài khoản Google của nhóm làm các bước sau. Không commit bất kỳ file nào dưới đây.

1. **Tạo dự án** tại console.firebase.google.com, gói miễn phí (Spark) là đủ cho FCM.
2. **App Android:** trong dự án, chọn **Add app → Android**, package name `com.brweather`. Tải `google-services.json` và chép vào `mobile/app/android/app/google-services.json`. `.gitignore` đã chặn file này.
3. **Service account cho backend:**
   - Vào **Project settings → Service accounts → Generate new private key**. Bạn nhận được một file JSON chứa khóa bí mật; giữ như mật khẩu.
   - Trên máy chủ, chép file vào `~/BrWeather/secrets/fcm-service-account.json`. Thư mục `secrets/` bị `.gitignore` chặn và được gắn vào container `backend` ở chế độ chỉ đọc.
   - Thêm vào `.env` của máy chủ: `FCM_SERVICE_ACCOUNT_FILE=/app/secrets/fcm-service-account.json`.
   - Chạy `docker compose up -d backend`. Log backend phải có dòng `push notifications: enabled for Firebase project …`.
4. **Cài thư viện cho app.** Chạy trên máy build, có mạng:
   ```bash
   cd mobile/app
   npm install @react-native-firebase/app @react-native-firebase/messaging
   ```
   - Lệnh này sửa `package.json` và `package-lock.json`. Commit cả hai file để CI (`npm ci`) dùng đúng phiên bản.
   - **Phải cài trước khi chạy Metro hoặc build:** `src/push.ts` có `require` thư viện này, Metro không đóng gói được nếu thiếu.
   - Jest vẫn chạy được khi thiếu thư viện, vì app tự chuyển sang chỉ cảnh báo trong app.
5. **Build lại app:** `npm run android`. Plugin `com.google.gms.google-services` chỉ được áp khi có `google-services.json` (`android/app/build.gradle`).

Lúc soạn, bản mới nhất của `@react-native-firebase/*` là 26.1.0. Chưa kiểm tra bản này có hợp với React Native 0.88.1 không. Nếu build lỗi, xem bảng tương thích trên rnfirebase.io và cài đúng phiên bản.

## 2. Kiểm thử trên thiết bị thật (T7.2-4)

| # | Bước | Mong đợi | Kết quả |
|---|---|---|---|
| 1 | Bật Thông báo đẩy, cho phép thông báo | Hiện "Đã bật…" | |
| 2 | Bấm "Gửi thông báo thử", rồi thoát app (vuốt khỏi đa nhiệm) | Thông báo "brWeather: thông báo thử" hiện trên điện thoại | |
| 3 | Chạm vào thông báo | App mở ở tab Cảnh báo | |
| 4 | Đặt ngưỡng thấp (ví dụ 25) cho một địa điểm đang vượt ngưỡng, bấm "Kiểm tra ngay", đóng app | Có thông báo "Cảnh báo PM2.5: …" kèm lý do | |
| 5 | Bấm "Kiểm tra ngay" lần nữa trong vòng 60 phút | Không có thông báo mới (chống lặp) | |
| 6 | Tắt Thông báo đẩy, lặp bước 2 | Báo máy chủ chưa có mã; không có thông báo | |
| 7 | Từ chối quyền thông báo (Android 13+) | App giải thích cách bật lại; cảnh báo vẫn hiện trong app | |

Ghi kèm: tên máy, phiên bản Android, ngày giờ, người thử.
