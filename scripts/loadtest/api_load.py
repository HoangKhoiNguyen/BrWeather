#!/usr/bin/env python3
"""C-14: đo tải API brWeather, chỉ dùng thư viện chuẩn của Python (không cần cài k6 hay Locust).

Mô phỏng N người dùng đồng thời. Mỗi người lặp lại một "phiên" giống người mở app: danh sách trạm,
chi tiết trạm, lịch sử 3 ngày, thời tiết, khuyến cáo, chọn giờ. Đo thời gian từng request rồi in p50,
p95, p99 và tỷ lệ lỗi theo endpoint. Chỉ tiêu (bản 1.0, mục 6): p95 < 2 giây với 20 người đồng thời.

Mặc định KHÔNG gọi /explanations (LLM) và /route-conditions (Mapbox) vì chỉ tiêu không tính thời gian gọi
nguồn ngoài và LLM. Thêm --with-external để đo cả hai (ghi riêng trong báo cáo).

    python scripts/loadtest/api_load.py --base http://localhost:8080/api/v1 --users 20 --duration 120
    python scripts/loadtest/api_load.py --base ... --out reports/c14_load_result.json

Mã thoát: 0 khi p95 các endpoint lõi < ngưỡng và mỗi endpoint lõi lỗi dưới 1%; 1 khi không đạt; 2 khi không gọi được API.
"""
import argparse
import json
import random
import statistics
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from collections import defaultdict

# Các điểm quanh Hà Nội (quận trung tâm), chọn ngẫu nhiên để không chỉ đo một bản ghi đã nằm trong cache
POINTS = [
    (21.0285, 105.8542), (21.0362, 105.7906), (21.0122, 105.8019), (21.0005, 105.8415),
    (21.0491, 105.8040), (20.9810, 105.8420), (21.0590, 105.7710), (21.0170, 105.8250),
]


def percentile(sorted_values, p):
    """Nearest-rank percentile; sorted_values must be sorted and non-empty."""
    k = max(0, min(len(sorted_values) - 1, int(round(p / 100 * len(sorted_values) + 0.5)) - 1))
    return sorted_values[k]


class Recorder:
    def __init__(self):
        self.lock = threading.Lock()
        self.times = defaultdict(list)   # endpoint -> [seconds]
        self.errors = defaultdict(int)   # endpoint -> count
        self.samples = defaultdict(list)  # endpoint -> a few error messages

    def add(self, name, seconds, error=None):
        with self.lock:
            self.times[name].append(seconds)
            if error is not None:
                self.errors[name] += 1
                if len(self.samples[name]) < 3:
                    self.samples[name].append(error)


def call(base, rec, name, method, path, body=None, timeout=15.0):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(base + path, data=data, method=method,
                                 headers={"Content-Type": "application/json", "Accept": "application/json"})
    start = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            payload = res.read()
        rec.add(name, time.perf_counter() - start)
        return json.loads(payload) if payload else None
    except urllib.error.HTTPError as e:
        # 404 (trạm không có dữ liệu) vẫn là trả lời hợp lệ của API, không tính là lỗi tải
        rec.add(name, time.perf_counter() - start, None if e.code == 404 else f"HTTP {e.code}")
    except Exception as e:  # timeout, connection refused...
        rec.add(name, time.perf_counter() - start, type(e).__name__ + ": " + str(e)[:80])
    return None


def session(base, rec, with_external, rnd):
    lat, lon = rnd.choice(POINTS)
    stations = call(base, rec, "GET /stations", "GET", f"/stations?lat={lat}&lon={lon}") or []
    station_id = stations[0]["id"] if isinstance(stations, list) and stations and "id" in stations[0] else None
    if station_id is not None:
        detail = call(base, rec, "GET /stations/{id}/detail", "GET", f"/stations/{station_id}/detail")
        call(base, rec, "GET /stations/{id}/history", "GET", f"/stations/{station_id}/history?days=3")
    else:
        detail = None
    call(base, rec, "GET /weather", "GET", f"/weather?lat={lat}&lon={lon}")
    call(base, rec, "GET /advice", "GET", f"/advice?lat={lat}&lon={lon}")
    call(base, rec, "POST /recommendations", "POST", "/recommendations",
         {"lat": lat, "lon": lon, "durationMinutes": 45, "windowStartHour": 5, "windowEndHour": 21})
    device = str(uuid.UUID(int=rnd.getrandbits(128)))
    call(base, rec, "GET /devices/{id}/alerts", "GET", f"/devices/{device}/alerts?days=7")
    if with_external:
        anomalies = (detail or {}).get("anomalies") or []
        if anomalies:
            call(base, rec, "POST /explanations (LLM)", "POST", "/explanations", {"anomalyId": anomalies[0]["id"]})
        lat2, lon2 = rnd.choice(POINTS)
        call(base, rec, "POST /route-conditions (Mapbox)", "POST", "/route-conditions",
             {"from": {"lat": lat, "lon": lon, "label": "A"}, "to": {"lat": lat2, "lon": lon2, "label": "B"},
              "profile": "driving"})


def run(base, users, duration, think, with_external, seed):
    rec = Recorder()
    stop = time.monotonic() + duration

    def user(i):
        rnd = random.Random(seed + i)
        time.sleep(rnd.uniform(0, min(5.0, duration / 4)))  # khởi động dần, không dồn cùng một giây
        while time.monotonic() < stop:
            session(base, rec, with_external, rnd)
            time.sleep(rnd.uniform(0, think))

    threads = [threading.Thread(target=user, args=(i,), daemon=True) for i in range(users)]
    started = time.monotonic()
    for t in threads:
        t.start()
    for t in threads:
        t.join(duration + 60)
    return rec, time.monotonic() - started


def summarize(rec, elapsed, threshold, external_names=("(LLM)", "(Mapbox)")):
    rows = []
    core = []
    total_req = total_err = 0
    for name in sorted(rec.times):
        t = sorted(rec.times[name])
        errors = rec.errors.get(name, 0)
        total_req += len(t)
        total_err += errors
        if not any(x in name for x in external_names):
            core.extend(t)
        rows.append({
            "endpoint": name, "requests": len(t), "errors": errors,
            "p50_ms": round(statistics.median(t) * 1000), "p95_ms": round(percentile(t, 95) * 1000),
            "p99_ms": round(percentile(t, 99) * 1000), "max_ms": round(t[-1] * 1000),
            "error_samples": rec.samples.get(name, []),
        })
    core.sort()
    overall = {
        "requests": total_req, "errors": total_err,
        "error_rate_pct": round(100 * total_err / total_req, 2) if total_req else None,
        "throughput_rps": round(total_req / elapsed, 1) if elapsed else None,
        "p95_ms_core": round(percentile(core, 95) * 1000) if core else None,
        "threshold_ms": round(threshold * 1000),
    }
    # Lỗi phải dưới 1% ở TỪNG endpoint lõi, không chỉ trên tổng (tổng có thể che một endpoint hỏng)
    bad = [r["endpoint"] for r in rows if not any(x in r["endpoint"] for x in external_names)
           and r["errors"] >= 0.01 * r["requests"]]
    overall["endpoints_over_1pct_errors"] = bad
    overall["pass"] = bool(core) and overall["p95_ms_core"] < threshold * 1000 and not bad
    return rows, overall


def print_table(rows, overall):
    print(f"{'Endpoint':40} {'Req':>6} {'Lỗi':>5} {'p50':>7} {'p95':>7} {'p99':>7} {'max':>7}")
    for r in rows:
        print(f"{r['endpoint']:40} {r['requests']:>6} {r['errors']:>5} {r['p50_ms']:>6}ms {r['p95_ms']:>6}ms "
              f"{r['p99_ms']:>6}ms {r['max_ms']:>6}ms")
        for s in r["error_samples"]:
            print(f"    lỗi: {s}")
    print(f"\nTổng {overall['requests']} request, {overall['errors']} lỗi ({overall['error_rate_pct']}%), "
          f"{overall['throughput_rps']} request/giây")
    print(f"p95 các endpoint lõi (không tính LLM, Mapbox): {overall['p95_ms_core']} ms; ngưỡng "
          f"{overall['threshold_ms']} ms -> {'ĐẠT' if overall['pass'] else 'KHÔNG ĐẠT'}")
    if overall["endpoints_over_1pct_errors"]:
        print("Endpoint có tỷ lệ lỗi từ 1% trở lên: " + ", ".join(overall["endpoints_over_1pct_errors"]))


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--base", default="http://localhost:8080/api/v1", help="Địa chỉ API, có /api/v1")
    p.add_argument("--users", type=int, default=20, help="Số người dùng đồng thời (mặc định 20)")
    p.add_argument("--duration", type=float, default=120, help="Thời gian đo, giây (mặc định 120)")
    p.add_argument("--think", type=float, default=2.0, help="Nghỉ tối đa giữa hai phiên của một người, giây")
    p.add_argument("--threshold", type=float, default=2.0, help="Ngưỡng p95, giây (mặc định 2)")
    p.add_argument("--with-external", action="store_true", help="Đo thêm /explanations và /route-conditions")
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--out", help="Ghi kết quả JSON ra file này")
    a = p.parse_args(argv)

    probe = Recorder()
    if call(a.base, probe, "probe", "GET", "/stations?lat=21.03&lon=105.85", timeout=10) is None and probe.errors:
        print(f"Không gọi được {a.base}: {probe.samples['probe']}", file=sys.stderr)
        return 2

    print(f"Đo {a.users} người đồng thời trong {a.duration:.0f} giây vào {a.base} ...")
    started_utc = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    rec, elapsed = run(a.base, a.users, a.duration, a.think, a.with_external, a.seed)
    finished_utc = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    rows, overall = summarize(rec, elapsed, a.threshold)
    print_table(rows, overall)
    if a.out:
        config = {k: v for k, v in vars(a).items() if k != "out"}
        with open(a.out, "w", encoding="utf-8") as f:
            json.dump({"config": config, "started_utc": started_utc, "finished_utc": finished_utc,
                       "elapsed_s": round(elapsed, 1), "overall": overall, "endpoints": rows}, f,
                      ensure_ascii=False, indent=2)
        print(f"Đã ghi {a.out}")
    return 0 if overall["pass"] else 1


if __name__ == "__main__":
    sys.exit(main())
