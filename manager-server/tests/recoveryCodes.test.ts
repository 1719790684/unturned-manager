import { describe, it, expect, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import * as argon2 from 'argon2';
import { AuthService } from '../src/modules/auth/AuthService.js';

async function makeDb(): Promise<Database.Database> {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE refresh_tokens (
      jti TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE recovery_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      code_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      used_at TEXT
    );
  `);
  db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(
    'admin',
    await argon2.hash('password123'),
  );
  return db;
}

describe('AuthService — 恢复码找回密码', () => {
  let db: Database.Database;
  let svc: AuthService;

  beforeEach(async () => {
    db = await makeDb();
    svc = new AuthService(db);
  });

  it('验证当前密码后才能生成恢复码', async () => {
    await expect(svc.generateRecoveryCodes(1, 'wrong')).rejects.toMatchObject({
      code: 'invalid_credentials',
    });
    const codes = await svc.generateRecoveryCodes(1, 'password123');
    expect(codes).toHaveLength(6);
    expect(codes[0]).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(await svc.countRecoveryCodes(1)).toBe(6);
  });

  it('恢复码可换取受限令牌并重设密码', async () => {
    const [code] = await svc.generateRecoveryCodes(1, 'password123');
    const { recoveryToken } = await svc.loginWithRecoveryCode('admin', code!);
    expect(recoveryToken).toBeTruthy();

    // 受限令牌不能当访问令牌用
    expect(svc.validateAccessToken(recoveryToken)).toBeNull();
    expect(svc.validateRecoveryToken(recoveryToken)).not.toBeNull();

    const tokens = await svc.resetPasswordWithRecovery(recoveryToken, 'newpassword456');
    expect(tokens.accessToken).toBeTruthy();
    expect(svc.validateAccessToken(tokens.accessToken)).not.toBeNull();

    // 重设后旧密码失效、新密码可用
    await expect(svc.login('admin', 'password123')).rejects.toMatchObject({
      code: 'invalid_credentials',
    });
    await expect(svc.login('admin', 'newpassword456')).resolves.toHaveProperty('accessToken');
  });

  it('恢复码用一次即作废', async () => {
    const [code] = await svc.generateRecoveryCodes(1, 'password123');
    await svc.loginWithRecoveryCode('admin', code!);
    expect(await svc.countRecoveryCodes(1)).toBe(5);
    await expect(svc.loginWithRecoveryCode('admin', code!)).rejects.toMatchObject({
      code: 'invalid_recovery_code',
    });
  });

  it('重设密码后所有恢复码作废', async () => {
    await svc.generateRecoveryCodes(1, 'password123');
    const [code] = await svc.generateRecoveryCodes(1, 'password123');
    const { recoveryToken } = await svc.loginWithRecoveryCode('admin', code!);
    await svc.resetPasswordWithRecovery(recoveryToken, 'newpassword456');
    expect(await svc.countRecoveryCodes(1)).toBe(0);
  });

  it('错误的恢复码被拒绝', async () => {
    await svc.generateRecoveryCodes(1, 'password123');
    await expect(svc.loginWithRecoveryCode('admin', 'ZZZZ-ZZZZ-ZZZZ')).rejects.toMatchObject({
      code: 'invalid_recovery_code',
    });
  });

  it('恢复码格式错误被拒绝', async () => {
    await expect(svc.loginWithRecoveryCode('admin', 'bad')).rejects.toMatchObject({
      code: 'invalid_recovery_code',
    });
  });

  it('访问令牌不能借道恢复码接口绕过密码校验', async () => {
    const { accessToken } = await svc.login('admin', 'password123');
    expect(svc.validateRecoveryToken(accessToken)).toBeNull();
    await expect(
      svc.resetPasswordWithRecovery(accessToken, 'newpassword456'),
    ).rejects.toMatchObject({ code: 'invalid_token' });
  });
});
