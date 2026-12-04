import type { ServerId } from '../types/branded.js';

/** 玩家生命状态 */
export interface PlayerVitals {
  health: number;
  hunger: number;
  thirst: number;
  infection: number;
  broken: boolean;
  /** 角色是否已死亡 */
  isDead?: boolean;
}

/** 穿戴的衣物槽位 */
export interface ClothingSlot {
  id: number;
  name?: string;
}

/** 玩家身上穿的衣服装备——7 个槽位 */
export interface PlayerClothing {
  hat: ClothingSlot;
  glasses: ClothingSlot;
  mask: ClothingSlot;
  shirt: ClothingSlot;
  pants: ClothingSlot;
  backpack: ClothingSlot;
  vest: ClothingSlot;
}

/** 背包页中的物品占位 */
export interface InventorySlotItem {
  index: number;
  /** 格子左上角坐标 */
  x: number;
  y: number;
  /** 占用格子宽高 */
  sizeX: number;
  sizeY: number;
  itemId: number;
  amount: number;
}

/** 背包页布局——每页格子数与物品占位 */
export interface InventoryPage {
  page: number;
  width: number;
  height: number;
  items: InventorySlotItem[];
}

/** 背包物品条目 */
export interface InventoryEntry {
  itemId: number;
  amount: number;
  /** 物品名称（插件提供，可能为空） */
  name?: string;
  /** 装备位置：背包/衣服/手（插件提供） */
  slot?: string;
  /** 物品耐久/品质 0-100 */
  quality?: number;
  /** 枪械详情（仅枪械类物品有） */
  gun?: GunDetails;
  /** 所在背包页 0-7（用于回收） */
  page?: number;
  /** 页内索引（用于回收） */
  index?: number;
  /** 格子左上角坐标 */
  x?: number;
  y?: number;
  /** 占用格子宽高 */
  sizeX?: number;
  sizeY?: number;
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

/**
 * 地图元数据——插件从 Level.info / Level.size 导出。
 * 前端据此把玩家坐标归一化到地图示意图上。
 */
export interface MapInfo {
  /** 地图名（如 PEI / Washington） */
  name: string;
  /** 地图尺寸（世界单位） */
  size: number;
  /** 地图边界宽度 */
  border: number;
}

/** 枪械配件——ID 为服务端真实物品 ID，0 表示无配件 */
export interface GunAttachments {
  sight: number;
  sightName?: string;
  tactical: number;
  tacticalName?: string;
  grip: number;
  gripName?: string;
  barrel: number;
  barrelName?: string;
  magazine: number;
  magazineName?: string;
}

/** 枪械详情——手持或背包中的枪械运行时状态 */
export interface GunDetails {
  /** 弹匣最小/最大容量（枪械资产属性） */
  ammoMin?: number;
  ammoMax?: number;
  /** 射速（发/秒） */
  firerate?: number;
  /** 开火模式：SAFETY / SEMI / AUTO / BURST / unknown */
  firemode?: string;
  /** 当前所有弹匣合计弹药数（-1 = 无法读取） */
  ammoTotal?: number;
  /** 当前弹匣弹药数（-1 = 无法读取） */
  ammoMagazine?: number;
  /** 是否正在换弹 / 瞄准（仅装备中的枪械有） */
  isReloading?: boolean;
  isAiming?: boolean;
  /** 已装配件 */
  attachments?: GunAttachments;
}

/** 手持物品——玩家当前装备的物品，枪械类含完整详情 */
export interface HeldItem {
  itemId: number;
  name?: string;
  isGun: boolean;
  gun?: GunDetails;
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
  /** 玩家当前手持物品（枪械含配件/弹药详情） */
  heldItem?: HeldItem | null;
  /** 身上穿的衣服装备 */
  clothing?: PlayerClothing;
  /** 背包各页格子布局与物品占位 */
  inventoryPages?: InventoryPage[];
}

/** 玩家详情响应 */
export interface PlayerDetailsResponse {
  serverId: ServerId;
  /** 数据是否来自插件（false = 插件未安装或未响应） */
  available: boolean;
  players: PlayerDetail[];
  /** 插件版本或状态说明 */
  note?: string;
  /** 当前地图元数据（所有玩家共享一张地图） */
  mapInfo?: MapInfo;
}

/** 玩家详情服务契约 */
export interface IPlayerDetailsService {
  getDetails(serverId: ServerId): Promise<PlayerDetailsResponse>;
}
