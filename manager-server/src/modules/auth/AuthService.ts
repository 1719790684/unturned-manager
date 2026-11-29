import Database from 'better-sqlite3';
import * as argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import type { IAuthService, JwtPayload } from '@unturned-manager/shared';
import { config } from '../../config.js';
import { logger } from '../../utils/logger.js';
import { AppError } from '../../utils/AppError.js';

export class AuthService implements IAuthService {
  private db: Database.Database;

  constructor(db: Database.Database) {
    this.db = db;
  }

  async login(username: string, password: string): Promise<{ accessToken: string; refreshToken: string }> {
    const user = this.db.prepare('SELECT id, username, password_hash FROM users WHERE username = ?').get(username) as
      | { id: number; username: string; password_hash: string }
      | undefined;

    if (!user) {
      throw new AuthError('invalid_credentials', '用户名或密码错误');
    }

    const valid = await argon2.verify(user.password_hash, password);
    if (!valid) {
      throw new AuthError('invalid_credentials', '用户名或密码错误');
    }

    return this.issueTokens(user.id, user.username);
  }

  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    let payload: JwtPayload & { jti: string };
    try {
      payload = jwt.verify(refreshToken, config.jwtSecret) as JwtPayload & { jti: string };
    } catch {
      throw new AuthError('invalid_token', 'Refresh token 无效或已过期');
    }

    // 只允许刷新令牌换令牌：新令牌带 refresh 类型标识；旧令牌凭库中已登记的 jti 识别
    // 访问令牌没有 jti、也不在表内，无法冒充刷新令牌
    if (!payload.jti || (payload.tokenType && payload.tokenType !== 'refresh')) {
      throw new AuthError('invalid_token', 'Refresh token 无效或已过期');
    }

    // 检查是否已被撤销
    const revoked = this.db.prepare('SELECT revoked_at FROM refresh_tokens WHERE jti = ?').get(payload.jti) as
      | { revoked_at: string | null }
      | undefined;

    if (!revoked || revoked.revoked_at !== null) {
      throw new AuthError('invalid_token', 'Refresh token 已被撤销');
    }

    // 撤销旧 refresh token，签发新的（rotation）
    this.db.prepare('UPDATE refresh_tokens SET revoked_at = datetime(\'now\') WHERE jti = ?').run(payload.jti);

    return this.issueTokens(payload.userId, payload.username);
  }

  async logout(refreshJti: string, userId: number): Promise<void> {
    this.db.prepare('UPDATE refresh_tokens SET revoked_at = datetime(\'now\') WHERE jti = ? AND user_id = ?').run(refreshJti, userId);
  }

  /**
   * 修改密码——Argon2id 重新哈希。Phase 0 落地，SettingsPage 改动密码卡调用。
   *
   * @param userId - 当前登录用户 ID
   * @param currentPassword - 当前密码（明文，仅用于校验）
   * @param newPassword - 新密码（明文，将被 Argon2id 哈希后入库）
   * @throws {AuthError} 当前密码错误时 `code='invalid_credentials'`
   */
  async changePassword(userId: number, currentPassword: string, newPassword: string): Promise<void> {
    const user = this.db
      .prepare('SELECT id, password_hash FROM users WHERE id = ?')
      .get(userId) as { id: number; password_hash: string } | undefined;
    if (!user) {
      throw new AuthError('user_not_found', '用户不存在', 404);
    }
    const valid = await argon2.verify(user.password_hash, currentPassword);
    if (!valid) {
      throw new AuthError('invalid_credentials', '当前密码错误', 400);
    }
    const newHash = await argon2.hash(newPassword);
    this.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, userId);
    // 修改密码后撤销所有 refresh token（旧设备全需重登）
    this.db.prepare('UPDATE refresh_tokens SET revoked_at = datetime(\'now\') WHERE user_id = ? AND revoked_at IS NULL').run(userId);
    logger.info({ userId }, 'User password changed');
  }

  // ── 恢复码（忘记密码时的自助找回）───────────────────────

  /** 恢复码尝试限流：同一用户名 5 次失败后锁 15 分钟（进程内，重启重置） */
  private recoveryAttempts = new Map<string, { count: number; resetAt: number }>();

  private checkRecoveryRateLimit(username: string): void {
    const entry = this.recoveryAttempts.get(username);
    const now = Date.now();
    if (entry && now < entry.resetAt && entry.count >= 5) {
      throw new AuthError('too_many_attempts', '尝试次数过多，请 15 分钟后再试', 429);
    }
    if (!entry || now >= entry.resetAt) {
      this.recoveryAttempts.set(username, { count: 0, resetAt: now + 15 * 60_000 });
    }
  }

  private recordRecoveryFailure(username: string): void {
    const entry = this.recoveryAttempts.get(username);
    if (entry) entry.count++;
  }

  async generateRecoveryCodes(userId: number, currentPassword: string): Promise<string[]> {
    const user = this.db
      .prepare('SELECT id, password_hash FROM users WHERE id = ?')
      .get(userId) as { id: number; password_hash: string } | undefined;
    if (!user) throw new AuthError('user_not_found', '用户不存在', 404);
    if (!(await argon2.verify(user.password_hash, currentPassword))) {
      throw new AuthError('invalid_credentials', '当前密码错误', 400);
    }

    // 生成 6 个码，去掉易混淆字符（0/O、1/I/l）
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const codes: string[] = [];
    const hashes: string[] = [];
    for (let i = 0; i < 6; i++) {
      let raw = '';
      for (let j = 0; j < 12; j++) {
        raw += alphabet[crypto.randomInt(alphabet.length)];
      }
      const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
      codes.push(formatted);
      hashes.push(await argon2.hash(formatted.replace(/-/g, ''), { type: argon2.argon2id }));
    }

    // 旧码全部作废——每次生成都是全新一组
    const insert = this.db.prepare(
      'INSERT INTO recovery_codes (user_id, code_hash) VALUES (?, ?)',
    );
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM recovery_codes WHERE user_id = ?').run(userId);
      for (const hash of hashes) insert.run(userId, hash);
    })();

    logger.info({ userId, count: codes.length }, 'Recovery codes generated');
    return codes;
  }

  async countRecoveryCodes(userId: number): Promise<number> {
    const row = this.db
      .prepare('SELECT COUNT(*) AS count FROM recovery_codes WHERE user_id = ? AND used_at IS NULL')
      .get(userId) as { count: number };
    return row.count;
  }

  async loginWithRecoveryCode(username: string, code: string): Promise<{ recoveryToken: string }> {
    const normalized = code.replace(/[\s-]/g, '').toUpperCase();
    if (!/^[A-Z2-9]{12}$/.test(normalized)) {
      throw new AuthError('invalid_recovery_code', '恢复码格式不正确');
    }

    this.checkRecoveryRateLimit(username);
    const user = this.db.prepare('SELECT id, username FROM users WHERE username = ?').get(username) as
      | { id: number; username: string }
      | undefined;
    if (!user) {
      this.recordRecoveryFailure(username);
      throw new AuthError('invalid_recovery_code', '用户名或恢复码错误');
    }

    const rows = this.db
      .prepare('SELECT id, code_hash FROM recovery_codes WHERE user_id = ? AND used_at IS NULL')
      .all(user.id) as Array<{ id: number; code_hash: string }>;

    let matchedId: number | null = null;
    for (const row of rows) {
      if (await argon2.verify(row.code_hash, normalized)) {
        matchedId = row.id;
        break;
      }
    }
    if (matchedId === null) {
      this.recordRecoveryFailure(username);
      throw new AuthError('invalid_recovery_code', '用户名或恢复码错误');
    }

    // 用一次即作废——即使中途失败也不会留下可用码
    this.db.prepare('UPDATE recovery_codes SET used_at = datetime(\'now\') WHERE id = ?').run(matchedId);
    this.recoveryAttempts.delete(username);

    const recoveryToken = jwt.sign(
      {
        userId: user.id,
        username: user.username,
        role: 'admin' as const,
        tokenType: 'recovery' as const,
      },
      config.jwtSecret,
      { expiresIn: '10m', subject: String(user.id) },
    );
    logger.info({ userId: user.id }, 'Recovery code redeemed');
    return { recoveryToken };
  }

  validateRecoveryToken(token: string): JwtPayload | null {
    try {
      const payload = jwt.verify(token, config.jwtSecret) as JwtPayload;
      // 只有 recovery 令牌能过重设密码校验——access 令牌不能借道绕过当前密码
      return payload.tokenType === 'recovery' ? payload : null;
    } catch {
      return null;
    }
  }

  async resetPasswordWithRecovery(
    recoveryToken: string,
    newPassword: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const payload = this.validateRecoveryToken(recoveryToken);
    if (!payload) throw new AuthError('invalid_token', '恢复令牌无效或已过期');

    const newHash = await argon2.hash(newPassword);
    this.db.transaction(() => {
      this.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, payload.userId);
      // 改密后所有恢复码与会话令牌全部作废
      this.db.prepare('DELETE FROM recovery_codes WHERE user_id = ?').run(payload.userId);
      this.db.prepare('UPDATE refresh_tokens SET revoked_at = datetime(\'now\') WHERE user_id = ? AND revoked_at IS NULL').run(payload.userId);
    })();

    logger.info({ userId: payload.userId }, 'Password reset via recovery code');
    return this.issueTokens(payload.userId, payload.username);
  }

  validateAccessToken(token: string): JwtPayload | null {
    try {
      const payload = jwt.verify(token, config.jwtSecret) as JwtPayload;
      // 只有访问令牌能过鉴权——刷新/恢复令牌即使没过期也不能当 Bearer 用
      return payload.tokenType === 'access' ? payload : null;
    } catch {
      return null;
    }
  }

  private issueTokens(userId: number, username: string): { accessToken: string; refreshToken: string } {
    const jti = crypto.randomUUID();

    const accessToken = jwt.sign(
      { userId, username, role: 'admin' as const, tokenType: 'access' as const },
      config.jwtSecret,
      { expiresIn: '15m', subject: String(userId) }
    );

    const refreshToken = jwt.sign(
      { userId, username, role: 'admin' as const, tokenType: 'refresh' as const },
      config.jwtSecret,
      { expiresIn: '7d', subject: String(userId), jwtid: jti }
    );

    // 持久化 refresh token
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    this.db.prepare('INSERT INTO refresh_tokens (jti, user_id, expires_at) VALUES (?, ?, ?)').run(jti, userId, expiresAt);

    logger.info({ userId, username }, 'User logged in');
    return { accessToken, refreshToken };
  }
}

/**
 * 认证错误——继承 AppError 以通过 errorHandler 的 instanceof 检查
 */
export class AuthError extends AppError {
  constructor(code: string, message: string, status = 401) {
    super(code, message, status);
    this.name = 'AuthError';
  }
}
