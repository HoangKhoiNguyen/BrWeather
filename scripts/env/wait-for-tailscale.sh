#!/usr/bin/env bash
# Chờ IP Tailscale được gán trước khi Docker bind cổng của môi trường chung.
source "$(dirname "$0")/_common.sh"

db_addr="$(env_get DB_BIND_ADDR)"
api_addr="$(env_get API_BIND_ADDR)"
if [[ -z "$db_addr" || "$db_addr" != "$api_addr" || ! "$db_addr" =~ ^100\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$ ]]; then
  echo "DB_BIND_ADDR và API_BIND_ADDR phải cùng là IP Tailscale 100.x.y.z trong .env" >&2
  exit 1
fi

for ((attempt=1; attempt<=90; attempt++)); do
  active_ip="$(tailscale ip -4 2>/dev/null || true)"
  if [[ "$active_ip" == "$db_addr" ]] &&
     ip -4 addr show dev tailscale0 2>/dev/null | grep -Fq "inet ${db_addr}/"; then
    exit 0
  fi
  sleep 2
done

echo "Tailscale chưa gán IP ${db_addr} sau 180 giây" >&2
exit 1
