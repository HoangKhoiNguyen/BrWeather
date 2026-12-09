# Tasks: 008 — Nâng cấp trải nghiệm người dùng Mobile & Mở khóa năng lực Backend

- **Spec:** [spec.md](./spec.md) | **Plan:** [plan.md](./plan.md)
- **Branch:** `feature/mobile-ux-and-capabilities`

## Phase 1 — Điều hướng, Biểu đồ tương tác, Thời tiết & Mở khóa Backend
- [x] **[T801]** Đưa nút Cài đặt lên Header `OverviewScreen` & `WeatherScreen`, thêm thanh chuyển nhanh địa điểm đã lưu (`App.tsx`, `OverviewScreen.tsx`).
- [x] **[T802]** Nâng cấp `BarChart` thành biểu đồ tương tác có tooltip theo giờ VN (`components/ui.tsx`).
- [x] **[T803]** Thêm Pull-to-Refresh, mở rộng chi tiết 7 ngày và thẻ *Đời sống & Nồm ẩm Hà Nội* (`utils/lifestyle.ts`, `screens/WeatherScreen.tsx`).
- [x] **[T804]** Mở khóa thời lượng `15–480` phút và khung giờ tùy chỉnh trong `PlannerScreen.tsx`; ngưỡng `5–500 µg/m³` trong `AlertsScreen.tsx`.
- [x] **[T805]** Bổ sung bảng chú giải 6 mức PM2.5 và nguồn dữ liệu minh bạch trong `SettingsScreen.tsx`.

## Phase 2 — Bản đồ tuyến đường, Tuyến quen thuộc, Cảnh báo SP-04 & Giờ yên lặng
- [x] **[T806]** Xây dựng `components/RouteMap.tsx` vẽ tuyến MapLibre + marker PM2.5 có tương tác.
- [x] **[T807]** Xây dựng `utils/commutes.ts` lưu tối đa 5 tuyến quen thuộc + nút đảo chiều trong `RouteScreen.tsx`.
- [x] **[T808]** Bổ sung thẻ cảnh báo thời tiết vượt ngưỡng SP-04, *Giờ yên lặng* (`utils/quietHours.ts`) và Pull-to-Refresh trong `AlertsScreen.tsx`.

## Phase 3 — Chấm điểm trên bản đồ & Tìm kiếm địa chỉ Hà Nội
- [x] **[T809]** Xây dựng `utils/geocode.ts` (OpenStreetMap Nominatim vùng Hà Nội + reverse geocoding fallback tọa độ).
- [x] **[T810]** Xây dựng `components/MapPinPicker.tsx` bắt sự kiện chạm bản đồ MapLibre.
- [x] **[T811]** Tích hợp chấm điểm A/B trên bản đồ và tìm địa chỉ vào `RouteScreen.tsx` & `LocationScreen.tsx`.

## Phase 4 — Chiến lược 5 giây, Fallback mô hình & Onboarding 30 giây
- [x] **[T812]** Xây dựng `utils/briefing.ts` và `components/DailyBriefingCard.tsx` gắn đầu `OverviewScreen.tsx`.
- [x] **[T813]** Xây dựng `components/ModelledFallbackCard.tsx` hiển thị ước lượng mô hình Open-Meteo khi trạm đo > 10 km hoặc thiếu.
- [x] **[T814]** Xây dựng `screens/OnboardingScreen.tsx` (30 giây, không đăng nhập) và tích hợp vào `App.tsx` + `storage.ts`.

## Phase 5 — Kiểm thử & Nghiệm thu
- [x] **[T815]** Viết unit test `__tests__/ux-upgrades.test.ts`, cập nhật mock `jest.setup.js`, xác minh `npx tsc --noEmit` và `npm test` (`14/14` suites, `49/49` tests pass).
