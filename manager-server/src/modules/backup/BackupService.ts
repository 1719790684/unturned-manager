import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import * as tar from 'tar';
import {
  serverIdPattern,
  type IBackupService,
  type IServerManager,
  type BackupSummary,
  type BackupListResponse,
  type BackupActionResult,
  type ServerId,
} from '@unturned-manager/shared';
import { config } from '../../config.js';
import { logger } from '../../utils/logger.js';
import { AppError } from '../../utils/AppError.js';

/** 备份目录名（实例内，跟随实例删除） */
const BACKUP_DIR = 'Backups';
/** 默认保留份数 */
const DEFAULT_KEEP_LIMIT = 10;
/** 备份时排除的大目录（可重新下载/无存档价值） */
const EXCLUDED_DIRS = new Set(['Backups', 'Workshop', 'WorkshopCache', 'steamapps', 'steamcmd']);

/**
 * 存档备份服务——把实例目录里真正有存档价值的内容复制到 Backups/<时间戳>/。
 *
 * 备份内容 = 实例根目录除去排除目录后的全部内容（Server/、Players/、Logs/、Config.json 等）。
 * 回滚要求实例停止，避免写到正在运行的存档导致损坏。
 */
export class BackupService implements IBackupService {
  constructor(private serverManager: IServerManager) {}

  private instanceRoot(serverId: ServerId): string {
    if (!serverIdPattern.test(serverId)) {
      throw new AppError('server-not-found', '服务器实例不存在', 404);
    }
    return path.resolve(config.installDir, 'Servers', serverId);
  }

  private backupRoot(serverId: ServerId): string {
    return path.join(this.instanceRoot(serverId), BACKUP_DIR);
  }

  private assertExists(serverId: ServerId): string {
    const root = this.instanceRoot(serverId);
    if (!this.serverManager.listServersSync().includes(serverId)) {
      throw new AppError('server-not-found', '服务器实例不存在', 404);
    }
    return root;
  }

  /** 校验备份标识是纯时间戳目录名——防路径穿越 */
  private assertBackupId(backupId: string): string {
    if (!/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(?:-[A-Za-z0-9_-]+)?$/.test(backupId)) {
      throw new AppError('backup-invalid-id', '备份标识无效', 400);
    }
    return backupId;
  }

  private async directorySize(dir: string): Promise<number> {
    let total = 0;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        total += await this.directorySize(full);
      } else if (entry.isFile()) {
        try {
          total += (await fs.stat(full)).size;
        } catch {
          // 文件在统计期间消失，忽略
        }
      }
    }
    return total;
  }

  async list(serverId: ServerId): Promise<BackupListResponse> {
    this.assertExists(serverId);
    const root = this.backupRoot(serverId);
    let names: string[];
    try {
      names = await fs.readdir(root, { withFileTypes: true }).then((entries) =>
        entries.filter((e) => e.isDirectory()).map((e) => e.name),
      );
    } catch {
      return { serverId, backups: [], keepLimit: DEFAULT_KEEP_LIMIT };
    }

    const backups: BackupSummary[] = [];
    for (const name of names.sort().reverse()) {
      const dir = path.join(root, name);
      try {
        const stat = await fs.stat(dir);
        backups.push({
          id: name,
          createdAt: stat.mtime.toISOString(),
          sizeBytes: await this.directorySize(dir),
          capturedWhileRunning: name.includes('-running'),
        });
      } catch {
        // 备份目录读取失败，跳过
      }
    }
    return { serverId, backups, keepLimit: DEFAULT_KEEP_LIMIT };
  }

  async create(serverId: ServerId, label?: string): Promise<BackupActionResult> {
    const root = this.assertExists(serverId);
    const state = this.serverManager.getState(serverId);
    const running = state === 'RUNNING' || state === 'STARTING';

    // 目录名：时间戳 + 可选标签 + 运行中标记
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19)
      .replace('T', '_');
    const safeLabel = label ? `-${label.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24)}` : '';
    const id = `${stamp}${safeLabel}${running ? '-running' : ''}`;
    const dest = path.join(this.backupRoot(serverId), id);

    await fs.mkdir(dest, { recursive: true });
    const entries = await fs.readdir(root, { withFileTypes: true });
    for (const entry of entries) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      const src = path.join(root, entry.name);
      const target = path.join(dest, entry.name);
      try {
        await fs.cp(src, target, { recursive: true, force: true });
      } catch (err) {
        // 单个条目复制失败：清理半成品并上抛，避免留下不完整的备份
        await fs.rm(dest, { recursive: true, force: true }).catch(() => undefined);
        throw new AppError(
          'backup-create-failed',
          `备份失败：${(err as Error).message}`,
          500,
        );
      }
    }

    // 清理超出上限的旧备份
    await this.pruneOld(serverId);
    logger.info({ serverId, backupId: id, running }, '存档备份已创建');
    return { message: running ? '备份已创建（运行中，建议停服后再备份一次）' : '备份已创建', backupId: id };
  }

  async restore(serverId: ServerId, backupId: string): Promise<BackupActionResult> {
    const root = this.assertExists(serverId);
    const id = this.assertBackupId(backupId);
    const state = this.serverManager.getState(serverId);
    if (state !== 'STOPPED') {
      throw new AppError('backup-restore-running', '请先停止服务端，再恢复存档', 409);
    }
    const src = path.join(this.backupRoot(serverId), id);
    try {
      await fs.access(src);
    } catch {
      throw new AppError('backup-not-found', '备份不存在', 404);
    }

    // 用备份内容覆盖实例根目录（保留 Backups 本身与排除目录）
    const entries = await fs.readdir(src, { withFileTypes: true });
    for (const entry of entries) {
      const from = path.join(src, entry.name);
      const to = path.join(root, entry.name);
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      await fs.cp(from, to, { recursive: true, force: true });
    }
    logger.info({ serverId, backupId: id }, '存档已从备份恢复');
    return { message: '存档已恢复', backupId: id };
  }

  async remove(serverId: ServerId, backupId: string): Promise<BackupActionResult> {
    this.assertExists(serverId);
    const id = this.assertBackupId(backupId);
    const dir = path.join(this.backupRoot(serverId), id);
    try {
      await fs.access(dir);
    } catch {
      throw new AppError('backup-not-found', '备份不存在', 404);
    }
    await fs.rm(dir, { recursive: true, force: true });
    return { message: '备份已删除', backupId: id };
  }

  async archivePath(serverId: ServerId, backupId: string): Promise<{ filePath: string; fileName: string }> {
    this.assertExists(serverId);
    const id = this.assertBackupId(backupId);
    const src = path.join(this.backupRoot(serverId), id);
    try {
      await fs.access(src);
    } catch {
      throw new AppError('backup-not-found', '备份不存在', 404);
    }

    // 打包到临时目录，避免污染实例目录
    const tmpFile = path.join(os.tmpdir(), `unturned-backup-${serverId}-${id}.tar.gz`);
    await tar.create(
      { gzip: true, file: tmpFile, cwd: src },
      await fs.readdir(src),
    );
    return { filePath: tmpFile, fileName: `${serverId}-${id}.tar.gz` };
  }

  /** 保留最近 N 份，删除更旧的 */
  private async pruneOld(serverId: ServerId): Promise<void> {
    const root = this.backupRoot(serverId);
    let names: string[];
    try {
      names = (await fs.readdir(root, { withFileTypes: true }))
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort();
    } catch {
      return;
    }
    // 时间戳命名，字典序即时间序——最旧在前
    const toRemove = names.slice(0, Math.max(0, names.length - DEFAULT_KEEP_LIMIT));
    for (const name of toRemove) {
      await fs.rm(path.join(root, name), { recursive: true, force: true });
    }
    if (toRemove.length > 0) {
      logger.info({ serverId, count: toRemove.length }, '已清理超出上限的旧备份');
    }
  }
}
