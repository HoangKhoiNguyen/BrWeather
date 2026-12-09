# C-07 – HTTPS công khai cho UAT ngắn ngày

Máy chủ chung C-03 vẫn chỉ mở API và PostgreSQL trên IP Tailscale. Để người ngoài nhóm thử app trong 3–5 ngày, một proxy Nginx riêng nhận kết nối tại `127.0.0.1:18080` trên EC2; Tailscale Funnel cấp URL HTTPS công khai và chuyển tiếp vào proxy. Không cần mở thêm inbound rule trong EC2 Security Group.

## Bật

Trên EC2, sau khi code và `.env` của máy chủ đã cập nhật:

```bash
cd ~/BrWeather
docker compose -f compose.uat.yml config --quiet
docker compose -f compose.uat.yml up -d --wait
curl -fsS http://127.0.0.1:18080/api/v1/health
sudo tailscale funnel --bg 18080
tailscale funnel status
```

Nếu Tailscale yêu cầu bật Funnel cho tailnet, người quản trị mở đường dẫn mà CLI đưa ra và chấp thuận, rồi chạy lại lệnh `sudo tailscale funnel --bg 18080`. Trên EC2, tài khoản `ubuntu` cần `sudo` để lưu cấu hình Funnel. Funnel mặc định cấp HTTPS tại `https://<tên-máy>.<tailnet>.ts.net`; dùng chính URL từ `tailscale funnel status`. Proxy chỉ chuyển tiếp đường dẫn `/api/v1/`, trả 404 cho các đường dẫn khác. Chỉ đưa URL này cho người thử sau khi xác nhận API không chứa dữ liệu bí mật.

Từ máy **không đăng nhập tailnet** (ví dụ điện thoại dùng 4G, tắt Tailscale), mở `https://<URL Funnel>/api/v1/health` và một endpoint dữ liệu như `/api/v1/stations?lat=21.03&lon=105.85`. Health phải trả `{"status":"ok"}` và endpoint dữ liệu phải trả JSON. Ghi lại URL và thời điểm thử trên issue #131. Không dùng IP Tailscale hoặc mạng Wi-Fi có Tailscale để thay cho bước kiểm tra này.

Funnel công khai mọi endpoint `/api/v1/` trong thời gian bật, kể cả các endpoint cho thiết bị. Không đưa khóa hay mật khẩu vào URL, không bật lâu hơn đợt UAT. `--bg` giữ cấu hình Funnel sau reboot; container proxy có `restart: unless-stopped`.

## Kiểm tra khi có lỗi

```bash
docker compose -f compose.uat.yml ps
docker compose -f compose.uat.yml logs --tail=50 api-proxy
curl -fsS "http://$(tailscale ip -4):8080/api/v1/health"
curl -fsS http://127.0.0.1:18080/api/v1/health
tailscale funnel status
```

Nếu API qua IP Tailscale hoạt động nhưng loopback không hoạt động, kiểm tra `API_BIND_ADDR` và `API_HOST_PORT` trong `.env`, rồi tạo lại proxy. Nếu loopback hoạt động nhưng URL HTTPS không hoạt động, kiểm tra Funnel đã được bật cho tailnet và chứng chỉ HTTPS đã sẵn sàng.

## Tắt sau UAT

```bash
sudo tailscale funnel --https=443 off
docker compose -f compose.uat.yml down
tailscale funnel status
```

Chỉ project `brweather-uat` bị dừng; stack C-03 và volume PostgreSQL vẫn chạy.
