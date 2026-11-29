import { describe, it, expect, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import { AuditService } from '../src/modules/audit/AuditService.js';

function makeDb(): Database.Database {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      category TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      ip TEXT NOT NULL DEFAULT '',
      success INTEGER NOT NULL DEFAULT 1
    );
  `);
  return db;
}

describe('AuditService — 审计日志', () => {
  let db: Database.Database;
  let svc: AuditService;

  beforeEach(() => {
    db = makeDb();
    svc = new AuditService(db);
  });

  it('记录并查询事件', async () => {
    svc.record({ category: 'auth', action: '登录成功', detail: '用户 admin', ip: '127.0.0.1' });
    const entries = await svc.query();
    expect(entries).toHaveLength(1);
    expect(entries[0].action).toBe('登录成功');
    expect(entries[0].success).toBe(true);
  });

  it('按分类过滤', async () => {
    svc.record({ category: 'auth', action: '登录' });
    svc.record({ category: 'player', action: '踢出玩家' });
    const entries = await svc.query({ category: 'player' });
    expect(entries).toHaveLength(1);
    expect(entries[0].action).toBe('踢出玩家');
  });

  it('失败事件正确标记', async () => {
    svc.record({ category: 'auth', action: '登录失败', success: false });
    const entries = await svc.query();
    expect(entries[0].success).toBe(false);
  });

  it('详情截断并去掉换行', async () => {
    svc.record({ category: 'security', action: '测试', detail: 'x'.repeat(500) + '\n第二行' });
    const entries = await svc.query();
    expect(entries[0].detail.length).toBeLessThanOrEqual(300);
    expect(entries[0].detail).not.toContain('\n');
  });

  it('返回顺序为新到旧', async () => {
    svc.record({ category: 'auth', action: '第一条' });
    svc.record({ category: 'auth', action: '第二条' });
    const entries = await svc.query();
    expect(entries[0].action).toBe('第二条');
  });
});
