import crypto from 'crypto';
import type Database from 'better-sqlite3';
import {
  serverIdPattern,
  type IScheduledTaskService,
  type IServerManager,
  type IPtyManager,
  type IBackupService,
  type ScheduledTask,
  type ScheduledTaskInput,
  type ServerId,
} from '@unturned-manager/shared';
import { logger } from '../../utils/logger.js';
import { AppError } from '../../utils/AppError.js';

/** cron 字段允许的最大范围 */
const CRON_RANGES: Record<string, [number, number]> = {
  minute: [0, 59],
  hour: [0, 23],
  day: [1, 31],
  month: [1, 12],
  weekday: [0, 6],
};

/** 单个 cron 字段是否匹配给定数值——支持通配、步进、范围、逗号列表 */
function fieldMatches(field: string, value: number, min: number, max: number): boolean {
  if (field === '*') return true;
  for (const part of field.split(',')) {
    const step = part.match(/^\*\/(\d+)$/);
    if (step) {
      const n = Number(step[1]);
      if (n > 0 && (value - min) % n === 0) return true;
      continue;
    }
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      if (value >= Number(range[1]) && value <= Number(range[2])) return true;
      continue;
    }
    if (/^\d+$/.test(part) && Number(part) === value) return true;
  }
  return false;
}

/** 校验 cron 五字段合法性 */
function validateCron(input: ScheduledTaskInput): void {
  for (const key of ['minute', 'hour', 'day', 'month', 'weekday'] as const) {
    const field = input[key];
    if (!field || field.length > 40) {
      throw new AppError('schedule-invalid-cron', `${key} 字段无效`, 400);
    }
    const rangeDef = CRON_RANGES[key] ?? [0, 59];
    const [min, max] = rangeDef;
    for (const part of field.split(',')) {
      if (part === '*' || /^\*\/(\d+)$/.test(part)) continue;
      const range = part.match(/^(\d+)-(\d+)$/);
      if (range) {
        const lo = Number(range[1]);
        const hi = Number(range[2]);
        if (lo < min || hi > max || lo > hi) {
          throw new AppError('schedule-invalid-cron', `${key} 字段超出范围`, 400);
        }
        continue;
      }
      if (/^\d+$/.test(part)) {
        const n = Number(part);
        if (n < min || n > max) {
          throw new AppError('schedule-invalid-cron', `${key} 字段超出范围`, 400);
        }
        continue;
      }
      throw new AppError('schedule-invalid-cron', `${key} 字段格式无效`, 400);
    }
  }
}

/** 校验动作白名单——不接受任意系统命令 */
function validateAction(action: string): void {
  const trimmed = action.trim();
  if (!/^(restart|stop|save|backup|broadcast:.{1,120})$/.test(trimmed)) {
    throw new AppError(
      'schedule-invalid-action',
      '动作只能是：重启、停服、存档、备份、广播',
      400,
    );
  }
}

type TaskRow = {
  id: string;
  server_id: string;
  name: string;
  minute: string;
  hour: string;
  day: string;
  month: string;
  weekday: string;
  action: string;
  enabled: number;
  reminder_minutes: number | null;
  reminder_message: string | null;
  last_run: string | null;
  created_at: string;
};

function toTask(row: TaskRow): ScheduledTask {
  return {
    id: row.id,
    name: row.name,
    minute: row.minute,
    hour: row.hour,
    day: row.day,
    month: row.month,
    weekday: row.weekday,
    shellCommand: row.action,
    enabled: row.enabled === 1,
    reminderMinutes: row.reminder_minutes ?? undefined,
    reminderMessage: row.reminder_message ?? undefined,
    lastRun: row.last_run,
    createdAt: row.created_at,
  };
}

/**
 * 定时任务服务——cron 五字段触发预设动作（重启/停服/存档/备份/广播）。
 *
 * 调度器每 30 秒检查一次，按「当前分钟」匹配；每个任务在同一分钟内只执行一次。
 * 动作不是任意 shell 命令，避免面板被当成命令执行入口。
 */
export class ScheduledTaskService implements IScheduledTaskService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastFiredMinute = new Map<string, string>();
  private lastRemindedMinute = new Map<string, string>();

  constructor(
    private db: Database.Database,
    private serverManager: IServerManager,
    private ptyManager: IPtyManager,
    private backupService: IBackupService,
  ) {}

  private assertServer(serverId: ServerId): void {
    if (!serverIdPattern.test(serverId) || !this.serverManager.listServersSync().includes(serverId)) {
      throw new AppError('server-not-found', '服务器实例不存在', 404);
    }
  }

  async list(serverId: ServerId): Promise<ScheduledTask[]> {
    this.assertServer(serverId);
    const rows = this.db
      .prepare('SELECT * FROM scheduled_tasks WHERE server_id = ? ORDER BY created_at')
      .all(serverId) as TaskRow[];
    return rows.map(toTask);
  }

  async create(serverId: ServerId, input: ScheduledTaskInput): Promise<ScheduledTask> {
    this.assertServer(serverId);
    validateCron(input);
    validateAction(input.shellCommand);
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO scheduled_tasks (id, server_id, name, minute, hour, day, month, weekday, action, enabled, reminder_minutes, reminder_message, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, serverId, input.name, input.minute, input.hour, input.day,
      input.month, input.weekday, input.shellCommand, input.enabled ? 1 : 0,
      input.reminderMinutes ?? null, input.reminderMessage ?? null, createdAt,
    );
    return this.getOne(serverId, id);
  }

  async update(serverId: ServerId, id: string, patch: Partial<ScheduledTaskInput>): Promise<ScheduledTask> {
    this.assertServer(serverId);
    const existing = this.getOne(serverId, id);
    const merged = { ...existing, ...patch };
    validateCron(merged);
    validateAction(merged.shellCommand);
    this.db.prepare(`
      UPDATE scheduled_tasks
      SET name = ?, minute = ?, hour = ?, day = ?, month = ?, weekday = ?, action = ?, enabled = ?, reminder_minutes = ?, reminder_message = ?
      WHERE id = ? AND server_id = ?
    `).run(
      merged.name, merged.minute, merged.hour, merged.day, merged.month,
      merged.weekday, merged.shellCommand, merged.enabled ? 1 : 0,
      merged.reminderMinutes ?? null, merged.reminderMessage ?? null, id, serverId,
    );
    return this.getOne(serverId, id);
  }

  async remove(serverId: ServerId, id: string): Promise<void> {
    this.assertServer(serverId);
    const result = this.db
      .prepare('DELETE FROM scheduled_tasks WHERE id = ? AND server_id = ?')
      .run(id, serverId);
    if (result.changes === 0) {
      throw new AppError('schedule-not-found', '任务不存在', 404);
    }
  }

  private getOne(serverId: ServerId, id: string): ScheduledTask {
    const row = this.db
      .prepare('SELECT * FROM scheduled_tasks WHERE id = ? AND server_id = ?')
      .get(id, serverId) as TaskRow | undefined;
    if (!row) {
      throw new AppError('schedule-not-found', '任务不存在', 404);
    }
    return toTask(row);
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), 30_000);
    this.timer.unref();
    logger.info('定时任务调度器已启动');
  }

  destroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** 检查到期任务——按当前分钟匹配，同一分钟只触发一次 */
  private async tick(): Promise<void> {
    try {
      const rows = this.db
        .prepare('SELECT * FROM scheduled_tasks WHERE enabled = 1')
        .all() as TaskRow[];
      if (rows.length === 0) return;

      const now = new Date();
      const minuteKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
      for (const row of rows) {
        // 提前提醒：当前时间 + 提前量若正好命中 cron，就发一次游戏内公告
        const reminderMinutes = row.reminder_minutes ?? 0;
        if (reminderMinutes > 0 && this.lastRemindedMinute.get(row.id) !== minuteKey) {
          const due = new Date(now.getTime() + reminderMinutes * 60_000);
          if (
            fieldMatches(row.minute, due.getMinutes(), 0, 59) &&
            fieldMatches(row.hour, due.getHours(), 0, 23) &&
            fieldMatches(row.day, due.getDate(), 1, 31) &&
            fieldMatches(row.month, due.getMonth() + 1, 1, 12) &&
            fieldMatches(row.weekday, due.getDay(), 0, 6)
          ) {
            this.lastRemindedMinute.set(row.id, minuteKey);
            this.sendReminder(row);
          }
        }

        const fired = this.lastFiredMinute.get(row.id);
        if (fired === minuteKey) continue;
        if (
          !fieldMatches(row.minute, now.getMinutes(), 0, 59) ||
          !fieldMatches(row.hour, now.getHours(), 0, 23) ||
          !fieldMatches(row.day, now.getDate(), 1, 31) ||
          !fieldMatches(row.month, now.getMonth() + 1, 1, 12) ||
          !fieldMatches(row.weekday, now.getDay(), 0, 6)
        ) continue;

        this.lastFiredMinute.set(row.id, minuteKey);
        await this.execute(row);
      }
    } catch (err) {
      logger.error({ err }, '定时任务检查失败');
    }
  }

  /** 发送提前提醒公告——过滤掉会被 bash 解释的字符 */
  private sendReminder(row: TaskRow): void {
    const minutes = row.reminder_minutes ?? 0;
    const fallback = `${row.name} 将在 ${minutes} 分钟后执行，请及时保存并撤离危险区域`;
    const raw = (row.reminder_message ?? '').trim() || fallback;
    const message = raw.replace(/["\r\n$`\\]/g, ' ').trim();
    try {
      this.ptyManager.write(row.server_id as ServerId, `Say "${message}"\n`);
      logger.info({ taskId: row.id, serverId: row.server_id, minutes }, '定时任务已发送提前提醒');
    } catch (err) {
      logger.error({ err, taskId: row.id }, '定时任务提醒发送失败');
    }
  }

  /** 执行单个任务动作 */
  private async execute(row: TaskRow): Promise<void> {
    const serverId = row.server_id as ServerId;
    const action = row.action.trim();
    try {
      if (action === 'restart') {
        await this.serverManager.restart(serverId, '定时任务：自动重启');
      } else if (action === 'stop') {
        await this.serverManager.stop(serverId, '定时任务：自动停服');
      } else if (action === 'save') {
        this.ptyManager.write(serverId, 'Save\n');
      } else if (action === 'backup') {
        await this.backupService.create(serverId, 'auto');
      } else if (action.startsWith('broadcast:')) {
        const message = action.slice('broadcast:'.length).replace(/["\r\n$`\\]/g, ' ').trim();
        this.ptyManager.write(serverId, `Say "${message}"\n`);
      }
      this.db.prepare('UPDATE scheduled_tasks SET last_run = ? WHERE id = ?').run(
        new Date().toISOString(), row.id,
      );
      logger.info({ taskId: row.id, serverId, action }, '定时任务已执行');
    } catch (err) {
      logger.error({ err, taskId: row.id, serverId }, '定时任务执行失败');
    }
  }
}
