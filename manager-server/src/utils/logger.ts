import pino from 'pino';
import fs from 'fs';
import path from 'path';
import { config } from '../config.js';

// 面板日志落盘——日志中心读取此文件；目录不存在时先创建
const panelLogPath = path.resolve(config.dataDir, 'panel.log');
try {
  fs.mkdirSync(path.dirname(panelLogPath), { recursive: true });
} catch {
  // 目录创建失败时仍输出到 stdout，不让日志设施阻断启动
}

const streams: pino.StreamEntry[] = [{ stream: process.stdout }];
try {
  streams.push({ stream: pino.destination({ dest: panelLogPath, append: true, sync: false }) });
} catch {
  // 文件流创建失败时只保留 stdout
}

export const logger = pino(
  {
    level: config.logLevel,
    ...(config.nodeEnv !== 'production' && streams.length === 1
      ? {
          transport: {
            target: 'pino-pretty',
            options: { colorize: true, translateTime: 'HH:MM:ss' },
          },
        }
      : {}),
  },
  pino.multistream(streams),
);

export { panelLogPath };
