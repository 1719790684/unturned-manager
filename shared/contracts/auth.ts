/** recovery 为受限令牌——只能用于重设密码，不能访问其他接口 */
export type TokenType = 'access' | 'refresh' | 'recovery';

export interface JwtPayload {
  userId: number;
  username: string;
  role: 'admin';
  tokenType: TokenType;
}

export interface IAuthService {
  login(username: string, password: string): Promise<{ accessToken: string; refreshToken: string }>;
  refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }>;
  logout(refreshJti: string, userId: number): Promise<void>;
  validateAccessToken(token: string): JwtPayload | null;
  changePassword(userId: number, currentPassword: string, newPassword: string): Promise<void>;
  /** 生成恢复码——需验证当前密码；旧码全部作废，明文只在本次返回 */
  generateRecoveryCodes(userId: number, currentPassword: string): Promise<string[]>;
  /** 剩余可用恢复码数量 */
  countRecoveryCodes(userId: number): Promise<number>;
  /** 用恢复码换取受限令牌（只能重设密码） */
  loginWithRecoveryCode(username: string, code: string): Promise<{ recoveryToken: string }>;
  /** 用受限令牌重设密码——成功后作废所有恢复码并返回正常令牌 */
  resetPasswordWithRecovery(
    recoveryToken: string,
    newPassword: string,
  ): Promise<{ accessToken: string; refreshToken: string }>;
  /** 校验受限令牌，返回载荷（仅重设密码接口使用） */
  validateRecoveryToken(token: string): JwtPayload | null;
}
