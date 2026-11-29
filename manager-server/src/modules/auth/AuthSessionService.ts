import type Database from 'better-sqlite3';
import type { AuthSessionInfo, IAuthSessionService } from '@unturned-manager/shared';
import { AppError } from '../../utils/AppError.js';

interface SessionRow {
  jti: string;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
}

/** 登录会话管理——基于 refresh_tokens 表，支持查看与撤销设备会话。 */
export class AuthSessionService implements IAuthSessionService {
  constructor(private db: Database.Database) {}

  async list(userId: number, currentJti?: string): Promise<AuthSessionInfo[]> {
    const rows = this.db
      .prepare(
        'SELECT jti, expires_at, revoked_at, created_at FROM refresh_tokens WHERE user_id = ? ORDER BY created_at DESC',
      )
      .all(userId) as SessionRow[];
    return rows.map((row) => ({
      jti: row.jti,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      revoked: row.revoked_at !== null,
      current: row.jti === currentJti,
    }));
  }

  async revoke(userId: number, jti: string): Promise<void> {
    const result = this.db
      .prepare(
        'UPDATE refresh_tokens SET revoked_at = datetime(\'now\') WHERE jti = ? AND user_id = ? AND revoked_at IS NULL',
      )
      .run(jti, userId);
    if (result.changes === 0) {
      throw new AppError('session-not-found', '会话不存在或已撤销', 404);
    }
  }

  async revokeAllExcept(userId: number, currentJti: string): Promise<number> {
    const result = this.db
      .prepare(
        'UPDATE refresh_tokens SET revoked_at = datetime(\'now\') WHERE user_id = ? AND jti != ? AND revoked_at IS NULL',
      )
      .run(userId, currentJti);
    return result.changes;
  }
}
