#!/usr/bin/env bash
# 编译面板数据桥接插件——在装有 Unturned 服务端的 Linux 机器上执行。
# 需要 mono-devel（提供编译器）。
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE="$SCRIPT_DIR/src/PanelBridgePlugin.cs"
OUTPUT="$SCRIPT_DIR/out"

# 服务端目录可通过环境变量覆盖
INSTALL_DIR="${INSTALL_DIR:-/opt/unturned}"
MANAGED="$INSTALL_DIR/Unturned_Headless_Data/Managed"
ROCKET_MOD="$INSTALL_DIR/Modules/Rocket.Unturned"

if [ ! -f "$SOURCE" ]; then
  printf '[失败] 找不到插件源码：%s\n' "$SOURCE" >&2
  exit 1
fi
if [ ! -f "$MANAGED/Assembly-CSharp.dll" ]; then
  printf '[失败] 找不到服务端程序集：%s\n' "$MANAGED/Assembly-CSharp.dll" >&2
  printf '请用 INSTALL_DIR 指定正确的服务端目录\n' >&2
  exit 1
fi
if [ ! -f "$ROCKET_MOD/Rocket.Unturned.dll" ]; then
  printf '[失败] 找不到 Rocket 程序集：%s\n' "$ROCKET_MOD" >&2
  printf '请先安装 LDM/Rocket 模块\n' >&2
  exit 1
fi

mkdir -p "$OUTPUT"
printf '[编译] 正在编译插件…\n'

mcs -target:library \
  -out:"$OUTPUT/UnturnedManager.PanelBridge.dll" \
  -r:"$MANAGED/netstandard.dll" \
  -r:"$MANAGED/Assembly-CSharp.dll" \
  -r:"$MANAGED/UnityEngine.dll" \
  -r:"$MANAGED/UnityEngine.CoreModule.dll" \
  -r:"$MANAGED/com.rlabrecque.steamworks.net.dll" \
  -r:"$ROCKET_MOD/Rocket.API.dll" \
  -r:"$ROCKET_MOD/Rocket.Core.dll" \
  -r:"$ROCKET_MOD/Rocket.Unturned.dll" \
  "$SOURCE"

printf '[完成] 插件已生成：%s\n' "$OUTPUT/UnturnedManager.PanelBridge.dll"
printf '[提示] 安装：把该 DLL 复制到实例的 Plugins 目录，例如：\n'
printf '  sudo cp %s /opt/unturned/Servers/<实例ID>/Rocket/Plugins/\n' "$OUTPUT/UnturnedManager.PanelBridge.dll"
printf '[提示] 然后重启游戏服务端，插件会在 Rocket/PluginData/players.json 生成快照。\n'
