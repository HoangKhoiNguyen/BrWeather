# Technical Plan: 008 — Nâng cấp trải nghiệm người dùng Mobile & Mở khóa năng lực Backend

- **Spec:** [spec.md](./spec.md)
- **Branch:** `feature/mobile-ux-and-capabilities`
- **Ngày lập:** 2026-12-09

---

## Technical Context

- **Nền tảng:** React Native + TypeScript (`mobile/app/`), bản đồ `@maplibre/maplibre-react-native` v11.5.1 (OpenFreeMap / OpenStreetMap), lưu trữ cục bộ `@react-native-async-storage/async-storage`.
- **Tích hợp Backend:** Tái sử dụng 100% REST API `/api/v1/*` hiện có (`/stations`, `/weather`, `/recommendations`, `/route-conditions`, `/sources/compare`, `/devices/{id}/subscriptions`, `/devices/{id}/alerts`) — không yêu cầu DB migration mới.
- **Geocoding:** OpenStreetMap Nominatim (`/search` giới hạn viewbox Hà Nội & `/reverse`) — miễn phí, không cần khóa API, có fallback tọa độ khi offline.

---

## Constitution Check *(bắt buộc theo `spec/constitution.md`)*

| Cổng | Kết quả | Lý giải |
|---|---|---|
| **G1 – Provenance & Null** | **PASS** | Mọi thẻ mới (`DailyBriefingCard`, `ModelledFallbackCard`, `Lifestyle`, `RouteMap`, `BarChart` tooltip) đều ghi nguồn (`OpenAQ`, `Open-Meteo`, `OpenStreetMap`), hiển thị `"Không có dữ liệu"` / `"Chưa đủ dữ liệu"` khi `null`. |
| **G2 – No Fabrication** | **PASS** | Không hardcode số liệu động, không tự quy đổi PM2.5 sang AQI; dùng đúng 6 mức tham khảo VN_AQI (QĐ 1459/QĐ-TCMT); `ModelledFallbackCard` gắn rõ nhãn `"Dữ liệu mô hình"`. |
| **G3 – Time & Immutability** | **PASS** | Toàn bộ thời gian hiển thị quy đổi qua `vnTime`/`vnDay`/`vnHourOf` (UTC+7); không sửa dữ liệu lịch sử/dự báo. |
| **G4 – Privacy & Licensing** | **PASS** | Không bắt đăng nhập, không lấy vị trí chạy nền, không commit `.env` hay khóa API; mọi dữ liệu cục bộ (`commutes`, `quietHours`, `onboarded`) xóa sạch được qua `clearAll()`. |
| **G5 – Testability** | **PASS** | Logic nghiệp vụ tách thành hàm thuần trong `src/utils/*`, có unit test tại `__tests__/ux-upgrades.test.ts`; toàn bộ `tsc --noEmit` và Jest pass. |

---

## Kiến trúc thay đổi theo module

1. **Tiện ích thuần (Pure Utils — `mobile/app/src/utils/`):**
   - `lifestyle.ts`: `buildLifestyleInsights(weather, dewC)` — 4 chỉ số đời sống & nồm ẩm Hà Nội.
   - `commutes.ts`: `addSavedCommute` + `useSavedCommutes` (tối đa 5 tuyến).
   - `quietHours.ts`: `isInQuietHours`, `stepQuietHour`, `useQuietHours`.
   - `geocode.ts`: `shortPlaceLabel`, `coordLabel`, `searchHanoiPlaces`, `reverseGeocode`.
   - `briefing.ts`: `buildDailyBriefing` — tổng hợp 5 giây.
2. **UI Components (`mobile/app/src/components/`):**
   - `ui.tsx`: `BarChart` tương tác chạm xem chi tiết cột.
   - `RouteMap.tsx`: bản đồ MapLibre vẽ tuyến `GeoJSONSource` + `Layer` + marker PM2.5.
   - `MapPinPicker.tsx`: bản đồ MapLibre bắt `onPress` để chấm điểm A/B hoặc vị trí đơn.
   - `DailyBriefingCard.tsx`: thẻ tóm tắt 5 giây ở đầu `OverviewScreen`.
   - `ModelledFallbackCard.tsx`: thẻ ước lượng mô hình Open-Meteo khi trạm đo > 10 km hoặc thiếu.
3. **Screens & App Shell (`mobile/app/App.tsx`, `mobile/app/src/screens/`):**
   - `App.tsx`: quản lý trạng thái `onboarded` lần đầu + truyền callback chuyển tab/địa điểm/cài đặt.
   - `OnboardingScreen.tsx`: thiết lập 30 giây lần đầu mở app.
   - `OverviewScreen.tsx`, `WeatherScreen.tsx`, `PlannerScreen.tsx`, `RouteScreen.tsx`, `AlertsScreen.tsx`, `LocationScreen.tsx`, `SettingsScreen.tsx`.
4. **Storage & Tests:**
   - `storage.ts`: thêm khóa `commutes`, `quietHours`, `onboarded` vào `KEYS`.
   - `jest.setup.js`: bổ sung stub `GeoJSONSource`, `Layer` cho MapLibre mock.
   - `__tests__/ux-upgrades.test.ts`: kiểm thử toàn bộ hàm thuần mới.
