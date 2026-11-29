import { describe, it, expect, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import { ScheduledTaskService } from '../src/modules/scheduledTasks/ScheduledTaskService.js';
import type { IServerManager, IPtyManager, IBackupService, ScheduledTaskInput } from '@unturned-manager/shared';

function makeDb(): Database.Database {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE scheduled_tasks (
      id TEXT PRIMARY KEY, server_id TEXT NOT NULL, name TEXT NOT NULL,
      minute TEXT, hour TEXT, day TEXT, month TEXT, weekday TEXT,
      action TEXT NOT NULL, enabled INTEGER DEFAULT 1,
      reminder_minutes INTEGER, reminder_message TEXT,
      last_run TEXT, created_at TEXT NOT NULL
    );
  `);
  return db;
}

const fakeServerManager = {
  listServersSync: () => ['S1'],
} as unknown as IServerManager;
const fakePty = { write: () => undefined } as unknown as IPtyManager;
const fakeBackup = { create: async () => ({ message: '' }) } as unknown as IBackupService;

const validInput: ScheduledTaskInput = {
  name: '每日重启',
  minute: '0', hour: '4', day: '*', month: '*', weekday: '*',
  shellCommand: 'restart', enabled: true,
};

describe('ScheduledTaskService — 定时任务', () => {
  let svc: ScheduledTaskService;
  let db: Database.Database;

  beforeEach(() => {
    db = makeDb();
    svc = new ScheduledTaskService(db, fakeServerManager, fakePty, fakeBackup);
  });

  it('创建并列出任务', async () => {
    const task = await svc.create('S1' as never, validInput);
    expect(task.name).toBe('每日重启');
    expect(task.shellCommand).toBe('restart');
    expect(task.enabled).toBe(true);
    const list = await svc.list('S1' as never);
    expect(list).toHaveLength(1);
  });

  it('更新与删除任务', async () => {
    const task = await svc.create('S1' as never, validInput);
    await svc.update('S1' as never, task.id, { enabled: false });
    const updated = (await svc.list('S1' as never))[0];
    expect(updated.enabled).toBe(false);
    await svc.remove('S1' as never, task.id);
    expect(await svc.list('S1' as never)).toHaveLength(0);
  });

  it('拒绝任意系统命令作为动作', async () => {
    await expect(
      svc.create('S1' as never, { ...validInput, shellCommand: 'rm -rf /' }),
    ).rejects.toMatchObject({ code: 'schedule-invalid-action' });
  });

  it('接受广播动作', async () => {
    const task = await svc.create('S1' as never, {
      ...validInput, shellCommand: 'broadcast:服务器即将重启',
    });
    expect(task.shellCommand).toContain('broadcast:');
  });

  it('拒绝越界的 cron 字段', async () => {
    await expect(
      svc.create('S1' as never, { ...validInput, minute: '99' }),
    ).rejects.toMatchObject({ code: 'schedule-invalid-cron' });
  });

  it('接受 */n 步进语法', async () => {
    const task = await svc.create('S1' as never, {
      ...validInput, minute: '*/10',
    });
    expect(task.minute).toBe('*/10');
  });

  it('拒绝不存在的实例', async () => {
    await expect(svc.create('NOPE' as never, validInput)).rejects.toMatchObject({
      code: 'server-not-found',
    });
  });

  it('提前提醒字段能保存与读取', async () => {
    const task = await svc.create('S1' as never, {
      ...validInput,
      reminderMinutes: 5,
      reminderMessage: '服务器即将重启，请保存',
    });
    expect(task.reminderMinutes).toBe(5);
    expect(task.reminderMessage).toContain('请保存');
    const updated = await svc.update('S1' as never, task.id, { reminderMinutes: 10 });
    expect(updated.reminderMinutes).toBe(10);
    expect(updated.reminderMessage).toBe('服务器即将重启，请保存');
  });

  it('启动与销毁调度器不抛错', () => {
    svc.start();
    svc.destroy();
  });
});
