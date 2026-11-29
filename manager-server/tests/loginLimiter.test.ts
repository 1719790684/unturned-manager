import { describe, it, expect } from 'vitest';
import { LoginLimiter } from '../src/modules/auth/LoginLimiter.js';

describe('LoginLimiter — 登录失败锁定', () => {
  it('阈值内不锁定', () => {
    const limiter = new LoginLimiter(3, 15);
    limiter.check('ip1');
    limiter.recordFailure('ip1');
    limiter.recordFailure('ip1');
    expect(() => limiter.check('ip1')).not.toThrow();
  });

  it('达到阈值后锁定', () => {
    const limiter = new LoginLimiter(3, 15);
    for (let i = 0; i < 3; i++) limiter.recordFailure('ip2');
    expect(() => limiter.check('ip2')).toThrow('登录失败次数过多');
  });

  it('不同来源互不影响', () => {
    const limiter = new LoginLimiter(2, 15);
    limiter.recordFailure('a');
    limiter.recordFailure('a');
    expect(() => limiter.check('b')).not.toThrow();
  });

  it('登录成功后清除记录', () => {
    const limiter = new LoginLimiter(2, 15);
    limiter.recordFailure('c');
    limiter.clear('c');
    limiter.check('c');
    limiter.recordFailure('c');
    expect(() => limiter.check('c')).not.toThrow();
  });
});
