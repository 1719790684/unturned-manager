#!/usr/bin/env bash
# 应急重置管理员密码——当恢复码也丢失时，在有服务器访问权的情况下使用。
# 用法：sudo bash reset-password.sh 新密码
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# 直接部署时程序在 /opt/unturned-manager；容器部署时可传 INSTALL_DIR 覆盖
INSTALL_DIR="${INSTALL_DIR:-/opt/unturned-manager}"

if [ "$#" -lt 1 ] || [ -z "$1" ]; then
  printf '用法：sudo bash %s 新密码\n' "$0" >&2
  printf '新密码至少 8 位。执行后所有会话与恢复码会失效。\n' >&2
  exit 1
fi

NEW_PASSWORD="$1"
if [ "${#NEW_PASSWORD}" -lt 8 ]; then
  printf '[失败] 新密码至少 8 位\n' >&2
  exit 1
fi

if [ ! -d "$INSTALL_DIR" ]; then
  printf '[失败] 找不到程序目录 %s，请用 INSTALL_DIR 指定\n' "$INSTALL_DIR" >&2
  exit 1
fi

cd "$INSTALL_DIR"

# 用项目已有的 argon2 重新生成哈希，避免引入额外依赖
node --input-type=module - "$NEW_PASSWORD" <<'NODE'
import Database from 'better-sqlite3';
import * as argon2 from 'argon2';
import fs from 'fs';

const password = process.argv[2];
const envText = fs.existsSync('.env') ? fs.readFileSync('.env', 'utf-8') : '';
const match = envText.match(/^DB_PATH=(.+)$/m);
const dbPath = match ? match[1].trim() : './data/unturned-manager.db';

const db = new Database(dbPath);
const rows = db.prepare('SELECT id, username FROM users ORDER BY id LIMIT 1').all();
if (rows.length === 0) {
  console.error('[失败] 未找到管理员账号');
  process.exit(1);
}
const target = rows[0];
const hash = await argon2.hash(password);
db.transaction(() => {
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, target.id);
  db.prepare('UPDATE refresh_tokens SET revoked_at = datetime(\'now\') WHERE user_id = ? AND revoked_at IS NULL').run(target.id);
  db.prepare('DELETE FROM recovery_codes WHERE user_id = ?').run(target.id);
})();
db.close();
console.log(`[完成] 已重置账号「${target.username}」的密码`);
console.log('[提示] 所有旧会话与恢复码已失效，请用新密码重新登录');
NODE
