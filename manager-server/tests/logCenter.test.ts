import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { LogCenterService } from '../src/modules/logs/LogCenterService.js';
import { config } from '../src/config.js';
import { panelLogPath } from '../src/utils/logger.js';

const SID = `LOG${process.pid}`;
const logsDir = path.join(config.installDir, 'Logs');
const gameLog = path.join(logsDir, `Server_${SID}.log`);

describe('LogCenterService — 历史日志', () => {
  let svc: LogCenterService;

  beforeEach(async () => {
    svc = new LogCenterService();
    await fs.mkdir(logsDir, { recursive: true });
    await fs.writeFile(
      gameLog,
      ['line one', 'GSLT ABC123 secret', '连接玩家 76561191234567890:token', 'line four', 'error happened']
        .join('\n'),
    );
  });

  afterEach(async () => {
    await fs.rm(gameLog, { force: true }).catch(() => undefined);
  });

  it('读取游戏日志尾部', async () => {
    const view = await svc.read({ category: 'game', serverId: SID as never });
    expect(view.lines.length).toBe(5);
    expect(view.lines[0].text).toBe('line one');
  });

  it('关键词搜索', async () => {
    const view = await svc.read({ category: 'game', serverId: SID as never, keyword: 'error' });
    expect(view.lines.length).toBe(1);
    expect(view.lines[0].text).toContain('error happened');
  });

  it('脱敏令牌与登录凭据', async () => {
    const view = await svc.read({ category: 'game', serverId: SID as never });
    const all = view.lines.map((l) => l.text).join('\n');
    expect(all).toContain('GSLT [REDACTED]');
    expect(all).toContain('SteamID:[REDACTED]');
    expect(all).not.toContain('ABC123');
    expect(all).not.toContain('76561191234567890:token');
  });

  it('尾部行数限制', async () => {
    const view = await svc.read({ category: 'game', serverId: SID as never, tailLines: 2 });
    expect(view.lines.length).toBe(2);
    expect(view.lines[1].text).toBe('error happened');
  });

  it('不存在的日志返回空', async () => {
    const view = await svc.read({ category: 'game', serverId: 'NOSUCH' as never });
    expect(view.lines).toHaveLength(0);
  });

  it('列出有日志的实例', async () => {
    const ids = await svc.listGameLogs();
    expect(ids).toContain(SID);
  });

  it('面板日志文件路径有效', async () => {
    expect(panelLogPath).toContain('panel.log');
  });
});
