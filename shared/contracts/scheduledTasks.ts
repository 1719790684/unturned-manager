import type { ServerId } from '../types/branded.js';

/** 定时任务（cron 五字段 + 动作） */
export interface ScheduledTask {
  id: string;
  name: string;
  minute: string;
  hour: string;
  day: string;
  month: string;
  weekday: string;
  /**
   * 要执行的动作（不是任意系统命令）——
   * restart / stop / save / backup / broadcast:<内容>
   */
  shellCommand: string;
  enabled: boolean;
  /** 提前多少分钟发公告（0/未设置 = 不提醒） */
  reminderMinutes?: number;
  /** 公告内容 */
  reminderMessage?: string;
  lastRun: string | null;
  createdAt: string;
}

/** 新建/编辑定时任务入参 */
export interface ScheduledTaskInput {
  name: string;
  minute: string;
  hour: string;
  day: string;
  month: string;
  weekday: string;
  shellCommand: string;
  enabled: boolean;
  reminderMinutes?: number;
  reminderMessage?: string;
}

/** 定时任务服务 */
export interface IScheduledTaskService {
  list(serverId: ServerId): Promise<ScheduledTask[]>;
  create(serverId: ServerId, input: ScheduledTaskInput): Promise<ScheduledTask>;
  update(serverId: ServerId, id: string, input: Partial<ScheduledTaskInput>): Promise<ScheduledTask>;
  remove(serverId: ServerId, id: string): Promise<void>;
  /** 启动调度循环（每 30 秒检查一次到期任务） */
  start(): void;
  destroy(): void;
}
