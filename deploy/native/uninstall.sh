#!/usr/bin/env bash
# 卸载直接部署的面板——只停用并删除服务，保留游戏数据与配置。
set -euo pipefail

SERVICE_NAME="unturned-manager"

[ "$(id -u)" -eq 0 ] || { printf '[失败] 请用 root 运行：sudo bash %s\n' "$0" >&2; exit 1; }

if systemctl list-unit-files "$SERVICE_NAME.service" >/dev/null 2>&1; then
  printf '[卸载] 停止服务\n'
  systemctl stop "$SERVICE_NAME" 2>/dev/null || true
  systemctl disable "$SERVICE_NAME" 2>/dev/null || true
  rm -f "/etc/systemd/system/$SERVICE_NAME.service"
  systemctl daemon-reload
  printf '[完成] 服务已移除。游戏数据与配置保留在原目录，未删除。\n'
else
  printf '[提示] 未发现已注册的服务\n'
fi
