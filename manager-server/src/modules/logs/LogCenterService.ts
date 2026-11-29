import fs from 'fs/promises';
import path from 'path';
import {
  serverIdPattern,
  type ILogCenterService,
  type LogCategory,
  type LogViewResponse,
  type LogLine,
  type ServerId,
} from '@unturned-manager/shared';
import { config } from '../../config.js';
import { panelLogPath } from '../../utils/logger.js';
import { redactSecrets } from '../../utils/redact.js';
import { AppError } from '../../utils/AppError.js';

/** 单次读取窗口上限（字节）——避免日志大时把整个文件读进内存 */
const MAX_WINDOW_BYTES = 512 * 1024;
/** 尾部行数默认与上限 */
const DEFAULT_TAIL = 200;
const MAX_TAIL = 1000;

/**
 * 日志中心服务——从文件尾部读取历史日志，按关键词过滤并脱敏。
 *
 * 读取永远只打开最后 512KB，超出部分视为更旧的日志（hasOlder=true）。
 */
export class LogCenterService implements ILogCenterService {
  private resolvePath(category: LogCategory, serverId?: ServerId | null): string {
    if (category === 'panel') {
      return panelLogPath;
    }
    if (!serverId || !serverIdPattern.test(serverId)) {
      throw new AppError('server-not-found', '服务器实例不存在', 404);
    }
    return path.join(config.installDir, 'Logs', `Server_${serverId}.log`);
  }

  async listGameLogs(): Promise<ServerId[]> {
    const logsDir = path.join(config.installDir, 'Logs');
    try {
      const entries = await fs.readdir(logsDir, { withFileTypes: true });
      return entries
        .filter((e) => e.isFile() && /^Server_.+\.log$/.test(e.name))
        .map((e) => e.name.slice('Server_'.length, -'.log'.length) as ServerId)
        .filter((id) => serverIdPattern.test(id));
    } catch {
      return [];
    }
  }

  async read(params: {
    category: LogCategory;
    serverId?: ServerId | null;
    tailLines?: number;
    keyword?: string;
  }): Promise<LogViewResponse> {
    const { category, serverId = null } = params;
    const tailLines = Math.min(
      Math.max(Math.trunc(params.tailLines ?? DEFAULT_TAIL), 1),
      MAX_TAIL,
    );
    const filePath = this.resolvePath(category, serverId);
    const keyword = params.keyword?.trim().toLowerCase() ?? '';

    let content: string;
    let hasOlder = false;
    try {
      const stat = await fs.stat(filePath);
      const size = stat.size;
      const start = Math.max(0, size - MAX_WINDOW_BYTES);
      const length = size - start;
      const handle = await fs.open(filePath, 'r');
      try {
        const buffer = Buffer.alloc(length);
        const { bytesRead } = await handle.read(buffer, 0, length, start);
        content = buffer.subarray(0, bytesRead).toString('utf-8');
      } finally {
        await handle.close();
      }
      hasOlder = start > 0;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return { category, serverId, lines: [], totalLines: 0, hasOlder: false, matched: 0 };
      }
      throw err;
    }

    // 丢掉窗口第一行（可能被截断的半行），再按行拆分
    const allLines = content.split(/\r?\n/);
    if (hasOlder && allLines.length > 0) allLines.shift();
    if (allLines.length > 0 && allLines[allLines.length - 1] === '') allLines.pop();

    // 估算文件总行数：无法精确知道窗口之前的行数，用「窗口内行数 + 已截断」标记代替
    const windowLineCount = allLines.length;
    const startLine = hasOlder ? windowLineCount : 0;

    let picked = allLines.slice(-tailLines);
    if (keyword) {
      picked = picked.filter((line) => line.toLowerCase().includes(keyword));
    }

    const offset = Math.max(0, windowLineCount - tailLines);
    const lines: LogLine[] = picked.map((line, i) => ({
      lineNumber: startLine + offset + i + 1,
      text: redactSecrets(line),
    }));

    return {
      category,
      serverId,
      lines,
      totalLines: hasOlder ? windowLineCount + 1 : windowLineCount,
      hasOlder,
      matched: lines.length,
    };
  }
}
