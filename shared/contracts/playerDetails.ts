import type { ServerId } from '../types/branded.js';

/** 玩家生命状态 */
export interface PlayerVitals {
  health: number;
  hunger: number;
  thirst: number;
  infection: number;
  broken: boolean;
}

/** 背包物品条目 */
export interface InventoryEntry {
  itemId: number;
  amount: number;
  /** 物品名称（插件提供，可能为空） */
  name?: string;
  /** 装备位置：背包/衣服/手（插件提供） */
  slot?: string;
}

/** 玩家位置与朝向 */
export interface PlayerPosition {
  x: number;
  y: number;
  z: number;
  /** 朝向角度 */
  yaw: number;
  /** 当前地图名 */
  map: string;
}

/** 领地/建造信息 */
export interface PlayerTerritory {
  /** 建造物数量 */
  structureCount: number;
  /** 路障数量 */
  barricadeCount: number;
  /** 拥有权限的组名（如果有） */
  group?: string;
}

/** 单个玩家的游戏内详情 */
export interface PlayerDetail {
  steamId: string;
  name: string;
  character: string;
  position: PlayerPosition;
  vitals: PlayerVitals;
  inventory: InventoryEntry[];
  territory: PlayerTerritory;
  /** 游戏内在线时长（秒） */
  playtimeSeconds: number;
}

/** 插件数据源响应 */
export interface PlayerDetailsResponse {
  serverId: ServerId;
  /** 数据是否来自插件（false = 插件未安装或未响应） */
  available: boolean;
  players: PlayerDetail[];
  /** 插件版本或状态说明 */
  note?: string;
}

/** 玩家详情服务契约 */
export interface IPlayerDetailsService {
  getDetails(serverId: ServerId): Promise<PlayerDetailsResponse>;
}
