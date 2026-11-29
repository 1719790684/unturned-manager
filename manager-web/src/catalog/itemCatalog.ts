/**
 * 常用物资图鉴——Unturned 物品 ID 与中文名称/图标的对照。
 *
 * 只收录运维中最常发放的物资（医疗、弹药、食物、工具、载具等）。
 * 完整清单请以游戏内 ID 为准；未列出的物品可在发放对话框里手填 ID。
 */
export interface CatalogItem {
  id: number;
  name: string;
  icon: string;
  category: ItemCategory;
}

export type ItemCategory =
  | 'medical'
  | 'ammo'
  | 'food'
  | 'tool'
  | 'weapon'
  | 'clothing'
  | 'vehicle'
  | 'other';

export const ITEM_CATEGORIES: Array<{ id: ItemCategory; label: string; icon: string }> = [
  { id: 'medical', label: '医疗', icon: '➕' },
  { id: 'ammo', label: '弹药', icon: '🔫' },
  { id: 'food', label: '食物饮水', icon: '🍞' },
  { id: 'weapon', label: '武器', icon: '⚔️' },
  { id: 'tool', label: '工具', icon: '🔧' },
  { id: 'clothing', label: '衣物', icon: '👕' },
  { id: 'vehicle', label: '载具', icon: '🚗' },
  { id: 'other', label: '其他', icon: '📦' },
];

/** 常用物资——ID 为 Unturned 原生物品编号 */
export const ITEM_CATALOG: CatalogItem[] = [
  // 医疗
  { id: 22, name: '绷带', icon: '🩹', category: 'medical' },
  { id: 24, name: '急救包', icon: '🧰', category: 'medical' },
  { id: 25, name: '医疗包', icon: '⛑️', category: 'medical' },
  { id: 26, name: '除颤器', icon: '⚡', category: 'medical' },
  { id: 27, name: '维生素', icon: '💊', category: 'medical' },
  { id: 28, name: '止痛药', icon: '💊', category: 'medical' },
  { id: 29, name: '抗生素', icon: '💊', category: 'medical' },
  { id: 30, name: '血液袋', icon: '🩸', category: 'medical' },
  // 弹药
  { id: 13, name: '手枪弹', icon: '🔩', category: 'ammo' },
  { id: 14, name: '步枪弹', icon: '🔩', category: 'ammo' },
  { id: 15, name: '狙击弹', icon: '🔩', category: 'ammo' },
  { id: 16, name: '霰弹', icon: '🔩', category: 'ammo' },
  { id: 17, name: '冲锋枪弹', icon: '🔩', category: 'ammo' },
  { id: 19, name: '火箭弹', icon: '🚀', category: 'ammo' },
  { id: 20, name: '手雷', icon: '💣', category: 'ammo' },
  // 食物饮水
  { id: 277, name: '水', icon: '💧', category: 'food' },
  { id: 278, name: '泉水', icon: '💧', category: 'food' },
  { id: 279, name: '能量饮料', icon: '🥤', category: 'food' },
  { id: 280, name: '罐装食品', icon: '🥫', category: 'food' },
  { id: 281, name: '军用口粮', icon: '🍱', category: 'food' },
  { id: 282, name: '面包', icon: '🍞', category: 'food' },
  { id: 283, name: '苹果', icon: '🍎', category: 'food' },
  { id: 284, name: '烤肉', icon: '🍖', category: 'food' },
  // 工具
  { id: 4, name: '工兵铲', icon: '🪏', category: 'tool' },
  { id: 5, name: '斧头', icon: '🪓', category: 'tool' },
  { id: 6, name: '撬棍', icon: '🔨', category: 'tool' },
  { id: 7, name: '扳手', icon: '🔧', category: 'tool' },
  { id: 9, name: '手电筒', icon: '🔦', category: 'tool' },
  { id: 10, name: '指南针', icon: '🧭', category: 'tool' },
  { id: 11, name: '地图', icon: '🗺️', category: 'tool' },
  { id: 12, name: '手表', icon: '⌚', category: 'tool' },
  { id: 130, name: '焊枪', icon: '🔥', category: 'tool' },
  { id: 131, name: '发电机', icon: '⚙️', category: 'tool' },
  // 武器
  { id: 3, name: '菜刀', icon: '🔪', category: 'weapon' },
  { id: 47, name: '手枪', icon: '🔫', category: 'weapon' },
  { id: 48, name: '突击步枪', icon: '🔫', category: 'weapon' },
  { id: 49, name: '狙击步枪', icon: '🎯', category: 'weapon' },
  { id: 50, name: '霰弹枪', icon: '🔫', category: 'weapon' },
  { id: 51, name: '冲锋枪', icon: '🔫', category: 'weapon' },
  { id: 52, name: '火箭筒', icon: '🚀', category: 'weapon' },
  // 衣物
  { id: 53, name: '军用头盔', icon: '🪖', category: 'clothing' },
  { id: 54, name: '防弹衣', icon: '🦺', category: 'clothing' },
  { id: 55, name: '军装', icon: '👕', category: 'clothing' },
  { id: 56, name: '背包', icon: '🎒', category: 'clothing' },
  { id: 57, name: '夜视仪', icon: '👓', category: 'clothing' },
  // 载具
  { id: 138, name: '吉普车', icon: '🚙', category: 'vehicle' },
  { id: 139, name: '卡车', icon: '🚚', category: 'vehicle' },
  { id: 140, name: '摩托车', icon: '🏍️', category: 'vehicle' },
  { id: 141, name: '直升机', icon: '🚁', category: 'vehicle' },
  { id: 142, name: '船', icon: '🚤', category: 'vehicle' },
  // 其他
  { id: 1, name: '金币', icon: '🪙', category: 'other' },
  { id: 2, name: '经验书', icon: '📖', category: 'other' },
  { id: 36, name: '汽油', icon: '🛢️', category: 'other' },
  { id: 37, name: '电池', icon: '🔋', category: 'other' },
  { id: 38, name: '铁锭', icon: '🔩', category: 'other' },
  { id: 39, name: '木板', icon: '🪵', category: 'other' },
];

/** 按 ID 查物资 */
export function findItem(id: number): CatalogItem | undefined {
  return ITEM_CATALOG.find((item) => item.id === id);
}
