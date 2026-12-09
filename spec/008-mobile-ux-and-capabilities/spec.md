# Feature Specification: 008 — Nâng cấp trải nghiệm người dùng Mobile & Mở khóa năng lực Backend

- **Feature Branch:** `feature/mobile-ux-and-capabilities`
- **Created:** 2026-12-09
- **Status:** Implemented & Verified
- **Phạm vi:** `mobile/app/` (không thay đổi DB schema hoặc hợp đồng REST API hiện hành)
- **Hiến pháp áp dụng:** [spec/constitution.md](../constitution.md) (tuân thủ đầy đủ 5 cổng G1–G5)

---

## Bối cảnh & Mục tiêu sản phẩm

Hạ tầng dữ liệu và Backend của **brWeather** đã hỗ trợ đầy đủ 18 endpoint (PM2.5, thời tiết, dự báo 24h, bất thường, AI giải thích, chọn giờ ra ngoài `15–480` phút, tuyến đường theo tọa độ bất kỳ, cảnh báo ngưỡng `5–500 µg/m³`, cờ thời tiết SP-04, đối chiếu nguồn). Tuy nhiên, giao diện Mobile trước đây khóa cứng nhiều tham số, thiếu tương tác sâu và chưa giải quyết được trải nghiệm **"5 giây trước khi ra khỏi nhà"** cho người dân Hà Nội.

Đặc tả này định nghĩa gói nâng cấp toàn diện cho ứng dụng Mobile gồm 4 nhóm năng lực chính:
1. **Quyết định nhanh 5 giây & Onboarding 30 giây** (giảm ma sát ngay lần đầu mở app và mỗi sáng).
2. **Mở khóa năng lực Backend & tương tác dữ liệu** (biểu đồ PM2.5 chạm xem giờ, chi tiết 7 ngày, thời lượng/khung giờ tùy chỉnh, ngưỡng cảnh báo `5–500 µg/m³`, cảnh báo thời tiết SP-04, giờ yên lặng, ước lượng mô hình tham khảo khi trạm xa > 10 km).
3. **Bản đồ tuyến đường trực quan & chọn điểm A/B tùy ý** (vẽ tuyến trên MapLibre, tự chấm điểm A/B trên bản đồ, tìm kiếm địa chỉ Hà Nội qua OpenStreetMap Nominatim, lưu tuyến đi quen thuộc).
4. **Đời sống & Nồm ẩm Hà Nội** (chỉ số tham khảo từ dữ liệu Open-Meteo thật: nồm ẩm theo điểm sương Magnus, phơi đồ, rửa xe, bảo vệ UV).

---

## User Scenarios & Testing *(bắt buộc)*

### User Story 1 — Tóm tắt nhanh 5 giây & Onboarding 30 giây — **Priority: P1**

Là người dân Hà Nội bận rộn, khi mở app lần đầu tôi muốn thiết lập nhanh khu vực và nhóm nhạy cảm mà không cần đăng nhập; và mỗi sáng mở app tôi muốn nắm ngay nhiệt độ, PM2.5, khuyến cáo hành động và khung giờ thoáng nhất trong 5 giây.

**Acceptance Scenarios:**
1. **Given** người dùng mở app lần đầu (`brweather.onboarded` chưa đặt), **When** màn hình Onboarding hiện lên, **Then** người dùng có thể chọn khu vực Hà Nội, nhóm nhạy cảm (tùy chọn), bật tự động theo dõi cảnh báo PM2.5 (`35 µg/m³` cho nhóm nhạy cảm / `50 µg/m³` mặc định) hoặc bấm *"Bỏ qua"* mà không cần tài khoản hay ép cấp quyền GPS.
2. **Given** màn hình *Không khí* đã tải được dữ liệu trạm và/hoặc thời tiết, **When** hiển thị đầu trang, **Then** thẻ *"Tóm tắt nhanh hôm nay"* hiện nhiệt độ, PM2.5, các nhãn hành động (khẩu trang, áo mưa 12h tới, nồm ẩm nếu có) và khung giờ 60 phút thoáng nhất; chạm vào chuyển thẳng sang tab *Chọn giờ* hoặc *Thời tiết*.
3. **Given** toàn bộ dữ liệu trạm, thời tiết và gợi ý giờ đều thiếu (`null`), **When** tính tóm tắt nhanh, **Then** hàm `buildDailyBriefing` trả `null` và không hiển thị số liệu bịa đặt.

---

### User Story 2 — Chọn điểm A/B trên bản đồ, tìm địa chỉ & bản đồ tuyến đường — **Priority: P1**

Là người di chuyển tại Hà Nội, tôi muốn tự chấm điểm đi/đến trên bản đồ hoặc tìm địa chỉ cụ thể, xem tuyến đường vẽ trực tiếp trên bản đồ kèm màu PM2.5 từng điểm, và lưu lại tuyến đi làm quen thuộc để tra cứu 1 chạm.

**Acceptance Scenarios:**
1. **Given** người dùng ở tab *Đường đi* (hoặc *Chọn địa điểm*), **When** bật *"Chấm trên bản đồ"* và chạm một vị trí trên bản đồ MapLibre, **Then** ghim di chuyển tới đúng `(lat, lon)` vừa chạm, hiển thị ngay nhãn tọa độ fallback và tự động cập nhật tên đường/phường ngắn qua Nominatim reverse geocoding khi có mạng.
2. **Given** người dùng nhập từ khóa địa chỉ Hà Nội (≥ 2 ký tự) ở mục *"Tìm địa chỉ"*, **When** bấm Tìm, **Then** trả về tối đa 5 gợi ý trong khung tọa độ Hà Nội (OpenStreetMap Nominatim); chọn một kết quả sẽ cập nhật ngay Điểm đi (A), Điểm đến (B) hoặc địa điểm đang xem.
3. **Given** `POST /route-conditions` trả về kết quả tuyến đường, **When** hiển thị kết quả, **Then** bản đồ MapLibre vẽ đường tuyến (nét liền cho Mapbox, nét đứt cho ước lượng đường thẳng) cùng marker `A`, `B` và các điểm giữa tô màu theo PM2.5; chạm vào marker hiện thông tin nhanh của điểm đó.
4. **Given** người dùng lưu một tuyến đường đặt tên (tối đa 5 tuyến trên máy), **When** bấm vào tuyến đã lưu, **Then** app nạp ngay điểm đi, điểm đến, phương tiện và chạy tra cứu điều kiện; nút *"⇄ Đảo chiều"* hoán đổi nhanh A ↔ B.

---

### User Story 3 — Tương tác dữ liệu sâu & Đời sống / Nồm ẩm Hà Nội — **Priority: P1**

Là người xem biểu đồ và thời tiết, tôi muốn chạm từng cột PM2.5 để xem số liệu chính xác từng giờ, mở chi tiết từng ngày trong dự báo 7 ngày và xem gợi ý nồm ẩm/đời sống dựa trên số liệu thật.

**Acceptance Scenarios:**
1. **Given** biểu đồ `BarChart` ở màn hình chi tiết trạm (lịch sử 1/3/7 ngày hoặc dự báo 24h), **When** chạm vào một cột bất kỳ, **Then** cột được làm nổi bật và hiện thẻ chi tiết giờ VN, giá trị `µg/m³` (hoặc `"Không có dữ liệu"` nếu `null`), mức màu VN_AQI, nhãn *Số đo / Dự báo* và dấu hiệu bất thường nếu có.
2. **Given** bảng dự báo 7 ngày ở tab *Thời tiết*, **When** chạm vào một ngày, **Then** mở rộng chi tiết gồm trạng thái thời tiết, nhiệt độ thấp/cao, xác suất mưa tối đa, tổng mưa `mm`, giờ mọc/lặn mặt trời và các cờ vượt ngưỡng SP-04 (nếu có).
3. **Given** dữ liệu thời tiết Open-Meteo hiện tại có độ ẩm ≥ 85% và điểm sương Magnus gần nhiệt độ (`dewC >= 18` hoặc `T - dewC <= 2.5`), **When** hiển thị thẻ *"Đời sống & Nồm ẩm Hà Nội"*, **Then** hiện cảnh báo *"Nguy cơ nồm ẩm cao"* kèm số độ ẩm & điểm sương; nếu thiếu đầu vào (`null`), mục tương ứng phải hiện `"Chưa đủ dữ liệu"`.

---

### User Story 4 — Mở khóa năng lực Backend ở Chọn giờ, Cảnh báo & Trạm ở xa — **Priority: P2**

Là người dùng thường xuyên, tôi muốn chọn thời lượng (`15–480` phút) và khung giờ tùy chỉnh ở *Chọn giờ*, đặt ngưỡng PM2.5 tùy ý (`5–500 µg/m³`), xem cảnh báo thời tiết SP-04, cài đặt giờ yên lặng, và xem thêm số liệu mô hình tham khảo khi trạm đo thật ở xa (> 10 km).

**Acceptance Scenarios:**
1. **Given** tab *Chọn giờ*, **When** người dùng tăng/giảm thời lượng (`±15` phút) hoặc chọn *"Tùy chỉnh"* khung giờ (kể cả qua nửa đêm), **Then** giá trị bị chặn an toàn trong `15..480` phút và `0..23h` trước khi gọi `POST /recommendations`.
2. **Given** tab *Cảnh báo*, **When** người dùng điều chỉnh ngưỡng PM2.5 bằng nút `−5 / +5`, **Then** ngưỡng bị chặn trong `5..500 µg/m³` đúng hợp đồng `PUT /devices/{deviceId}/subscriptions` và hiện mức VN_AQI tương ứng; đồng thời hiển thị thẻ *"Thời tiết vượt ngưỡng"* (SP-04) và cài đặt *"Giờ yên lặng"* (hỗ trợ khung qua đêm, mặc định `22:00–06:00`).
3. **Given** trạm OpenAQ gần nhất cách > 10 km hoặc không có trạm `ok`, **When** màn hình *Không khí* hiển thị, **Then** gọi `/sources/compare` và hiển thị thêm thẻ *"Ước lượng mô hình tại vị trí của bạn"* (Open-Meteo Air Quality) với nhãn *"Dữ liệu mô hình"* rõ ràng.

---

### Edge Cases

- **Mất mạng hoặc Nominatim giới hạn tần suất:** Chấm điểm trên bản đồ vẫn hoạt động tức thì với nhãn tọa độ `Điểm A (lat, lon)`; tìm kiếm địa chỉ hiển thị thông báo lỗi thân thiện và gợi ý chấm trực tiếp trên bản đồ.
- **Thiếu dữ liệu (`null`):** Biểu đồ tương tác, thẻ đời sống & nồm ẩm, và tóm tắt 5 giây không bao giờ chuyển `null` thành `0`.
- **Xóa dữ liệu trên máy:** Mọi khóa lưu cục bộ mới (`commutes`, `quietHours`, `onboarded`) nằm trong `KEYS` của `storage.ts` nên được xóa sạch khi người dùng bấm *"Xóa dữ liệu trên máy"* trong *Cài đặt*.

---

## Requirements *(bắt buộc)*

- **FR-801:** Đưa nút *Cài đặt (⚙️)* lên Header của `OverviewScreen` và `WeatherScreen`; thêm thanh chip chuyển nhanh địa điểm đã lưu trên `OverviewScreen` và Pull-to-Refresh trên `WeatherScreen`, `PlannerScreen`, `AlertsScreen`.
- **FR-802:** Nâng cấp `BarChart` hỗ trợ chạm chọn cột để xem tooltip chi tiết theo giờ VN.
- **FR-803:** Bổ sung `utils/lifestyle.ts` (4 chỉ số đời sống & nồm ẩm Hà Nội) và dòng dự báo 7 ngày có thể mở rộng trong `WeatherScreen`.
- **FR-804:** Mở khóa thời lượng `15–480` phút & khung giờ tùy chỉnh trong `PlannerScreen`; ngưỡng `5–500 µg/m³`, thẻ cờ thời tiết SP-04 và *Giờ yên lặng* (`utils/quietHours.ts`) trong `AlertsScreen`.
- **FR-805:** Bổ sung `components/RouteMap.tsx`, `components/MapPinPicker.tsx`, `utils/commutes.ts`, `utils/geocode.ts` cho `RouteScreen` và `LocationScreen`.
- **FR-806:** Bổ sung `utils/briefing.ts`, `components/DailyBriefingCard.tsx`, `components/ModelledFallbackCard.tsx`, `screens/OnboardingScreen.tsx` và bổ sung chú giải thang đo + nguồn dữ liệu trong `SettingsScreen`.

---

## Success Criteria *(đo lường được)*

- **SC-801:** `npx tsc --noEmit` đạt 0 lỗi trên toàn bộ `mobile/app/`.
- **SC-802:** 100% bộ kiểm thử Jest (`14/14` suites, `49/49` tests) đạt, bao gồm unit test mới cho `lifestyle`, `briefing`, `commutes`, `quietHours`, `geocode`, và ràng buộc `PlannerScreen`/`AlertsScreen`.
- **SC-803:** Không thay đổi hoặc làm vỡ bất kỳ hợp đồng API hay file cấu hình môi trường/bí mật nào (`.env`, `config.ts`).
