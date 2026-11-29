import fs from 'fs/promises';
import path from 'path';
import {
  serverIdPattern,
  type ServerId,
} from '@unturned-manager/shared';
import { config } from '../../config.js';
import { AppError } from '../../utils/AppError.js';
import { parseCommandsDatContent } from '../config/ConfigService.js';

/** 端口占用信息 */
export interface PortUsage {
  serverId: ServerId;
  gamePort: number;
  /** 连接端口（gamePort + 1） */
  queryPort: number;
}

/** 端口冲突检测结果 */
export interface PortConflict {
  port: number;
  /** 被哪个实例占用 */
  usedBy: ServerId;
  /** 占用的是游戏端口还是连接端口 */
  role: 'game' | 'query';
}

/**
 * 端口冲突检测——从磁盘扫描所有实例的 Commands.dat 读取真实端口。
 *
 * 不用内存 config，避免手工改过 Commands.dat 后内存与磁盘漂移导致误判。
 * 一组实例占用 gamePort 与 gamePort+1 两个端口，两者都不能与其他实例冲突。
 */
export class PortService {

  /** 扫描所有实例的端口占用 */
  async listUsage(): Promise<PortUsage[]> {
    const serversRoot = path.join(config.installDir, 'Servers');
    let ids: string[];
    try {
      ids = (await fs.readdir(serversRoot, { withFileTypes: true }))
        .filter((e) => e.isDirectory() && serverIdPattern.test(e.name))
        .map((e) => e.name);
    } catch {
      return [];
    }

    const usage: PortUsage[] = [];
    for (const id of ids) {
      try {
        const content = await fs.readFile(
          path.join(serversRoot, id, 'Server', 'Commands.dat'),
          'utf-8',
        );
        const port = Number(parseCommandsDatContent(content).known.Port);
        if (Number.isInteger(port) && port >= 1 && port <= 65534) {
          usage.push({ serverId: id as ServerId, gamePort: port, queryPort: port + 1 });
        }
      } catch {
        // 实例配置读取失败，跳过（不阻断端口检测）
      }
    }
    return usage;
  }

  /** 检查端口是否与现有实例冲突；exclude 用于编辑场景排除自己 */
  async check(gamePort: number, exclude?: ServerId): Promise<PortConflict[]> {
    if (!Number.isInteger(gamePort) || gamePort < 1024 || gamePort > 65534) {
      throw new AppError('port-invalid', '端口必须在 1024 到 65534 之间', 400);
    }
    if (gamePort + 1 > 65535) {
      throw new AppError('port-invalid', '连接端口会超出范围', 400);
    }
    const usage = await this.listUsage();
    const conflicts: PortConflict[] = [];
    for (const u of usage) {
      if (u.serverId === exclude) continue;
      if (u.gamePort === gamePort || u.queryPort === gamePort) {
        conflicts.push({ port: gamePort, usedBy: u.serverId, role: u.gamePort === gamePort ? 'game' : 'query' });
      }
      if (u.gamePort === gamePort + 1 || u.queryPort === gamePort + 1) {
        conflicts.push({ port: gamePort + 1, usedBy: u.serverId, role: u.gamePort === gamePort + 1 ? 'game' : 'query' });
      }
    }
    return conflicts;
  }

  /** 从 27015 起找第一个不与任何实例冲突的端口 */
  async suggest(start = 27015): Promise<number> {
    const usage = await this.listUsage();
    const occupied = new Set<number>();
    for (const u of usage) {
      occupied.add(u.gamePort);
      occupied.add(u.queryPort);
    }
    let candidate = Math.max(1024, Math.min(start, 65500));
    while (candidate < 65500) {
      if (!occupied.has(candidate) && !occupied.has(candidate + 1)) return candidate;
      candidate++;
    }
    throw new AppError('port-exhausted', '没有可用的端口区间', 409);
  }
}
