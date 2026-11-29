import { AppError } from '../../utils/AppError.js';

interface AttemptRecord {
  count: number;
  lockedUntil: number;
}

/**
 * 登录失败限流——同一来源连续失败达到阈值后临时锁定。
 *
 * 进程内计数，面板重启后重置（与恢复码限流一致）。
 * 按 IP 维度限制，避免针对单个用户名的拒绝服务。
 */
export class LoginLimiter {
  private records = new Map<string, AttemptRecord>();

  constructor(
    private readonly maxAttempts = 5,
    private readonly lockMinutes = 15,
  ) {}

  check(key: string): void {
    const record = this.records.get(key);
    if (!record) return;
    const now = Date.now();
    if (record.lockedUntil > now) {
      const minutes = Math.ceil((record.lockedUntil - now) / 60_000);
      throw new AppError(
        'login-locked',
        `登录失败次数过多，请在 ${minutes} 分钟后重试`,
        429,
      );
    }
    // 锁定已过期，重置计数
    if (record.lockedUntil > 0) this.records.delete(key);
  }

  recordFailure(key: string): void {
    const now = Date.now();
    const record = this.records.get(key) ?? { count: 0, lockedUntil: 0 };
    record.count++;
    if (record.count >= this.maxAttempts) {
      record.lockedUntil = now + this.lockMinutes * 60_000;
      record.count = 0;
    }
    this.records.set(key, record);
  }

  clear(key: string): void {
    this.records.delete(key);
  }
}
