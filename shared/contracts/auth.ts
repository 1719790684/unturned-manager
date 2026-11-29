export type TokenType = 'access' | 'refresh';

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
}
