import fs from 'fs/promises';
import path from 'path';
import type {
  IPlayerDetailsService,
  PlayerDetail,
  PlayerDetailsResponse,
  ServerId,
} from '@unturned-manager/shared';
import { config } from '../../config.js';

/**
 * 玩家详情服务——读取游戏内插件生成的玩家快照文件。
 *
 * 数据链路：Rocket 插件在游戏主线程采集玩家状态 → 写入
 * `Servers/<id>/Rocket/PluginData/players.json` → 本服务读取。
 * 不开放任何额外网络端口，避免暴露面与端口冲突。
 * 插件未安装或快照过期时 available=false，前端显示引导。
 */
export class PlayerDetailsService implements IPlayerDetailsService {
  /** 快照超过这个时长视为过期（毫秒） */
  private static readonly MAX_AGE_MS = 30_000;

  private snapshotPath(serverId: ServerId): string {
    return path.join(
      config.installDir,
      'Servers',
      serverId,
      'Rocket',
      'PluginData',
      'players.json',
    );
  }

  async getDetails(serverId: ServerId): Promise<PlayerDetailsResponse> {
    const filePath = this.snapshotPath(serverId);
    try {
      const [stat, content] = await Promise.all([
        fs.stat(filePath),
        fs.readFile(filePath, 'utf-8'),
      ]);
      if (Date.now() - stat.mtimeMs > PlayerDetailsService.MAX_AGE_MS) {
        return {
          serverId,
          available: false,
          players: [],
          note: '插件数据已过期，请确认服务端正在运行且插件已加载',
        };
      }
      const parsed = JSON.parse(content) as {
        generatedAt?: string;
        players?: PlayerDetail[];
      };
      const players = Array.isArray(parsed.players) ? parsed.players : [];
      return {
        serverId,
        available: true,
        players,
        note: parsed.generatedAt ? `数据更新于 ${parsed.generatedAt}` : undefined,
      };
    } catch {
      return {
        serverId,
        available: false,
        players: [],
        note: '未检测到插件数据，安装玩家数据插件后即可查看游戏内详情',
      };
    }
  }
}
