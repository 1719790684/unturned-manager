/** 登录会话信息 */
export interface AuthSessionInfo {
  /** 令牌唯一标识 */
  jti: string;
  /** 创建时间（ISO 8601） */
  createdAt: string;
  /** 过期时间（ISO 8601） */
  expiresAt: string;
  /** 是否已撤销 */
  revoked: boolean;
  /** 是否为当前会话 */
  current: boolean;
}

/** 登录会话管理契约 */
export interface IAuthSessionService {
  list(userId: number, currentJti?: string): Promise<AuthSessionInfo[]>;
  revoke(userId: number, jti: string): Promise<void>;
  revokeAllExcept(userId: number, currentJti: string): Promise<number>;
}
