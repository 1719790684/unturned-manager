import { describe, it, expect, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import jwt from 'jsonwebtoken';
import { AuthService } from '../src/modules/auth/AuthService.js';
import { FilesService } from '../src/modules/files/FilesService.js';
import { config } from '../src/config.js';
import type { IFileLockProvider, ServerId } from '@unturned-manager/shared';

const fakeLock = {} as IFileLockProvider;

function makeAuthService(): AuthService {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, password_hash TEXT);
    CREATE TABLE refresh_tokens (jti TEXT PRIMARY KEY, user_id INTEGER, expires_at TEXT, revoked_at TEXT);
  `);
  return new AuthService(db);
}

describe('P0 安全 — 令牌类型与归属', () => {
  it('刷新令牌不能当访问令牌通过鉴权', () => {
    const refresh = jwt.sign(
      { userId: 1, username: 'admin', role: 'admin', tokenType: 'refresh' },
      config.jwtSecret,
      { expiresIn: '7d', subject: '1', jwtid: 'jti-refresh' },
    );
    const svc = makeAuthService();
    expect(svc.validateAccessToken(refresh)).toBeNull();
  });

  it('访问令牌不能当刷新令牌续命', async () => {
    const access = jwt.sign(
      { userId: 1, username: 'admin', role: 'admin', tokenType: 'access' },
      config.jwtSecret,
      { expiresIn: '15m', subject: '1' },
    );
    const svc = makeAuthService();
    await expect(svc.refresh(access)).rejects.toMatchObject({ code: 'invalid_token' });
  });

  it('访问令牌能正常通过鉴权', () => {
    const access = jwt.sign(
      { userId: 1, username: 'admin', role: 'admin', tokenType: 'access' },
      config.jwtSecret,
      { expiresIn: '15m', subject: '1' },
    );
    const svc = makeAuthService();
    const payload = svc.validateAccessToken(access);
    expect(payload?.tokenType).toBe('access');
    expect(payload?.userId).toBe(1);
  });

  it('注销只撤销属于该用户的令牌', async () => {
    const db = new Database(':memory:');
    db.exec(`
      CREATE TABLE refresh_tokens (jti TEXT PRIMARY KEY, user_id INTEGER, expires_at TEXT, revoked_at TEXT);
      INSERT INTO refresh_tokens (jti, user_id, expires_at) VALUES ('mine', 1, 'x'), ('others', 2, 'x');
    `);
    const svc = new AuthService(db as never);
    await svc.logout('mine', 1);
    const rows = db.prepare('SELECT jti, revoked_at FROM refresh_tokens').all() as Array<{ jti: string; revoked_at: string | null }>;
    expect(rows.find((r) => r.jti === 'mine')?.revoked_at).not.toBeNull();
    expect(rows.find((r) => r.jti === 'others')?.revoked_at).toBeNull();
  });
});

describe('P0 安全 — 路径穿越', () => {
  it('拒绝含路径分隔符的实例名', async () => {
    const svc = new FilesService(fakeLock);
    await expect(
      svc.listDirectory('..%2F..%2Fetc' as ServerId, ''),
    ).rejects.toMatchObject({ code: 'server_not_found' });
  });

  it('拒绝兄弟目录穿越的相对路径', async () => {
    const svc = new FilesService(fakeLock);
    await expect(
      svc.readFile('foo' as ServerId, '../foo2/secret.txt'),
    ).rejects.toMatchObject({ code: 'path_invalid' });
  });

  it('正常实例名 + 合法相对路径不被拒绝（走到文件系统而非安全校验）', async () => {
    const svc = new FilesService(fakeLock);
    // 合法路径应越过安全校验；文件不存在会在 fs 层抛 ENOENT，而非 403
    await expect(
      svc.readFile('validServer-01' as ServerId, 'Server/Config.json'),
    ).rejects.not.toMatchObject({ code: 'path_forbidden' });
  });
});
