import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import path from 'path';
import { BackupService } from '../src/modules/backup/BackupService.js';
import { config } from '../src/config.js';
import type { IServerManager } from '@unturned-manager/shared';

const TEST_ROOT = config.installDir;
const SID = `B${process.pid}`;

function makeServerManager(state = 'STOPPED'): IServerManager {
  return {
    listServersSync: () => [SID],
    getState: () => state,
  } as unknown as IServerManager;
}

describe('BackupService — 存档备份与回滚', () => {
  let instanceDir: string;

  beforeEach(async () => {
    instanceDir = path.join(TEST_ROOT, 'Servers', SID);
    await fs.mkdir(path.join(instanceDir, 'Server'), { recursive: true });
    await fs.mkdir(path.join(instanceDir, 'Players'), { recursive: true });
    await fs.mkdir(path.join(instanceDir, 'Workshop'), { recursive: true });
    await fs.writeFile(path.join(instanceDir, 'Server', 'Commands.dat'), 'Name Test');
    await fs.writeFile(path.join(instanceDir, 'Players', 'p.dat'), 'player');
    await fs.writeFile(path.join(instanceDir, 'Workshop', 'big.dat'), 'should-not-backup');
  });

  afterEach(async () => {
    await fs.rm(path.join(TEST_ROOT, 'Servers', SID), { recursive: true, force: true });
  });

  it('创建备份并列出，排除工坊大目录', async () => {
    const svc = new BackupService(makeServerManager());
    const result = await svc.create(SID as never);
    expect(result.backupId).toBeTruthy();

    const list = await svc.list(SID as never);
    expect(list.backups).toHaveLength(1);
    expect(list.backups[0].sizeBytes).toBeGreaterThan(0);

    const backupDir = path.join(instanceDir, 'Backups', result.backupId!);
    await expect(fs.access(path.join(backupDir, 'Server', 'Commands.dat'))).resolves.toBeUndefined();
    await expect(fs.access(path.join(backupDir, 'Workshop'))).rejects.toThrow();
  });

  it('运行中备份带标记', async () => {
    const svc = new BackupService(makeServerManager('RUNNING'));
    const result = await svc.create(SID as never);
    expect(result.backupId).toContain('-running');
    expect(result.message).toContain('运行中');
  });

  it('服务端运行时拒绝回滚', async () => {
    const svc = new BackupService(makeServerManager('RUNNING'));
    const result = await svc.create(SID as never);
    await expect(svc.restore(SID as never, result.backupId!)).rejects.toMatchObject({
      code: 'backup-restore-running',
    });
  });

  it('回滚恢复存档内容', async () => {
    const svc = new BackupService(makeServerManager());
    const result = await svc.create(SID as never);
    // 改动存档
    await fs.writeFile(path.join(instanceDir, 'Server', 'Commands.dat'), 'Name Changed');
    // 回滚
    await svc.restore(SID as never, result.backupId!);
    const restored = await fs.readFile(path.join(instanceDir, 'Server', 'Commands.dat'), 'utf-8');
    expect(restored).toBe('Name Test');
  });

  it('拒绝路径穿越的备份标识', async () => {
    const svc = new BackupService(makeServerManager());
    await expect(svc.remove(SID as never, '../../etc')).rejects.toMatchObject({
      code: 'backup-invalid-id',
    });
  });

  it('拒绝非法实例名', async () => {
    const svc = new BackupService(makeServerManager());
    await expect(svc.list('../evil' as never)).rejects.toMatchObject({
      code: 'server-not-found',
    });
  });

  it('删除备份', async () => {
    const svc = new BackupService(makeServerManager());
    const result = await svc.create(SID as never);
    await svc.remove(SID as never, result.backupId!);
    const list = await svc.list(SID as never);
    expect(list.backups).toHaveLength(0);
  });
});
