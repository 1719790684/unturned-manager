import type { ServerId } from '../types/branded.js';

/** 日志类别 */
export type LogCategory = 'game' | 'panel';

/** 单条日志 */
export interface LogLine {
  /** 原始行号（从文件头部算起，便于定位） */
  lineNumber: number;
  /** 内容（已脱敏） */
  text: string;
}

/** 日志查询响应 */
export interface LogViewResponse {
  category: LogCategory;
  serverId: ServerId | null;
  /** 返回的行（按时间正序，旧→新） */
  lines: LogLine[];
  /** 文件总行数 */
  totalLines: number;
  /** 是否有更早的日志未返回（可继续往前翻） */
  hasOlder: boolean;
  /** 关键词过滤后的命中数 */
  matched: number;
}

/**
 * 日志中心——读取历史日志（游戏日志/面板日志），支持尾部窗口、关键词搜索与脱敏。
 */
export interface ILogCenterService {
  read(params: {
    category: LogCategory;
    serverId?: ServerId | null;
    /** 从尾部取多少行（默认 200，最大 1000） */
    tailLines?: number;
    /** 关键词（大小写不敏感） */
    keyword?: string;
  }): Promise<LogViewResponse>;
  /** 列出有日志文件的实例 ID */
  listGameLogs(): Promise<ServerId[]>;
}
