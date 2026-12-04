/**
 * 物品名称中英翻译——服务端导出的物品名绝大多数是英文原名，
 * 这里在展示层做本地化：中文优先，英文原名保留用于搜索与对照。
 *
 * 翻译分三层：
 *  1) 已有「中文 · 英文」格式直接拆分
 *  2) 精确词典（高频物资、枪械、医疗、食物）
 *  3) 词根组合翻译 + 保留英文兜底
 * 不改动服务端契约与图鉴数据，纯前端展示逻辑。
 */

export interface ItemName {
  /** 中文名（翻译失败时为英文原名） */
  zh: string;
  /** 英文原名 */
  en: string;
  /** 是否成功翻译出中文 */
  translated: boolean;
}

/** 常用物资精确词典——英文原名（小写）→ 中文 */
const EXACT: Record<string, string> = {
  // 医疗
  bandage: '绷带', dressing: '药用绷带', medkit: '医药箱', splint: '骨折夹板',
  suturekit: '缝合包', bloodbag: '血袋', vaccine: '疫苗', adrenaline: '肾上腺素',
  morphine: '吗啡', antibiotics: '抗生素', painkillers: '止痛药', vitamins: '维他命',
  'purification tablets': '净化药片', 'cough syrup': '止咳糖浆', rag: '破布',
  // 食物饮水
  water: '水', 'bottled water': '瓶装水', 'canned beans': '罐装豆子',
  'canned tuna': '金枪鱼罐头', 'canned cola': '罐装可乐', bread: '面包',
  eggs: '鸡蛋', cake: '蛋糕', apple: '苹果', 'apple juice': '苹果汁',
  chocolate: '巧克力', 'chocolate bar': '巧克力棒', chips: '薯片',
  mre: '军用口粮', 'tuna sandwich': '金枪鱼三明治', 'raw trout': '生鳟鱼',
  'cooked trout': '熟鳟鱼', 'canned tomato soup': '罐装西红柿汤',
  'canned chicken soup': '罐装鸡汤', 'bottled energy': '能量饮料',
  'portable gas can': '汽油桶', canteen: '水壶',
  // 枪械与弹药
  eaglefire: '鹰火突击步枪', timberwolf: '森林狼步枪', maplestrike: '枫木突击步枪',
  grizzly: '灰熊狙击枪', 'desert falcon': '沙漠之鹰', colt: '柯尔特手枪',
  cobra: '眼镜蛇手枪', schofield: '舒菲尔德步枪', ace: '王牌左轮',
  hawkhound: '猎鹰狙击枪', bluntforce: '钝力霰弹枪', honeybadger: '蜜獾消音步枪',
  nykorev: '尼克雷夫轻机枪', dragonfang: '龙牙轻机枪', ranger: '游骑兵步枪',
  snayperskya: '俄制狙击枪', pdw: '蜜獾冲锋枪', g18: 'G18手枪',
  'military magazine': '军用步枪弹匣', 'military drum': '军用步枪弹鼓',
  'timberwolf magazine': '森林狼弹匣', 'ranger magazine': '俄制步枪弹匣',
  'nykorev box': '尼克雷夫弹箱', 'dragonfang box': '龙牙弹箱',
  'snayperskya magazine': 'SVD弹匣', '1911 magazine': '柯尔特弹匣',
  'cobra magazine': '眼镜蛇弹匣', '12 gauge shells': '12号霰弹',
  rocket: '火箭弹', 'rocket launcher': '火箭筒',
  // 工具载具
  blowtorch: '喷灯', saw: '手锯', chainsaw: '电锯', flashlight: '手电筒',
  carjack: '千斤顶', binoculars: '望远镜', crossbow: '十字弩',
  'fishing rod': '钓鱼竿', gps: 'GPS定位器', gasmask: '防毒面具',
  // 背包衣物
  'red daypack': '红色小背包', 'black daypack': '黑色小背包',
  'blue daypack': '蓝色小背包', 'green daypack': '绿色小背包',
  'orange daypack': '橙色小背包', 'purple daypack': '紫色小背包',
  'travelpack': '旅行背包', 'black travelpack': '黑色旅行包', alicepack: '爱丽丝军用背包',
  'work jeans': '工装牛仔裤', 'orange hoodie': '橙色连帽衫',
};

/** 词根词典——英文单词 → 中文（用于组合翻译） */
const WORDS: Record<string, string> = {
  // 颜色
  red: '红色', green: '绿色', blue: '蓝色', orange: '橙色', purple: '紫色',
  yellow: '黄色', white: '白色', black: '黑色', gray: '灰色', grey: '灰色',
  gold: '金色', rainbow: '彩虹', pink: '粉色', brown: '棕色',
  // 材质
  maple: '枫木', birch: '桦木', pine: '松木', metal: '金属', iron: '铁质',
  wood: '木质', leather: '皮革', cloth: '布料', raw: '生', cooked: '熟',
  refined: '精制', makeshift: '简易',
  // 配件/装备
  magazine: '弹匣', drum: '弹鼓', box: '弹箱', crate: '弹药箱',
  'iron sights': '机械瞄具', sights: '瞄具', scope: '瞄准镜', suppressor: '消音器',
  'vertical grip': '垂直握把', grip: '握把', barrel: '枪管', tactical: '战术',
  helmet: '头盔', vest: '背心', pants: '裤子', shirt: '衬衫', cap: '帽子',
  hat: '帽子', hoodie: '连帽衫', bandana: '头巾', beret: '贝雷帽',
  mask: '面罩', tie: '领带', scarf: '围巾', jeans: '牛仔裤', shorts: '短裤',
  'sweater vest': '毛线背心', parka: '派克大衣', poncho: '斗篷', suit: '西装',
  'gas mask': '防毒面具', armor: '护甲', plate: '护甲板',
  // 建筑
  barricade: '路障', fortification: '防御工事', floor: '地板', wall: '墙体',
  roof: '屋顶', doorway: '门框', window: '窗户', pillar: '柱子',
  ramp: '斜坡', hole: '洞', structure: '建筑',
  // 食物
  canned: '罐装', bottled: '瓶装', sandwich: '三明治', soup: '汤',
  beans: '豆子', tuna: '金枪鱼', tomato: '西红柿', chicken: '鸡肉',
  cola: '可乐', juice: '果汁', energy: '能量饮料', pie: '派',
  mushroom: '蘑菇', seed: '种子', brick: '砖块', stack: '堆叠',
  // 载具与工具
  vehicle: '载具', car: '汽车', truck: '卡车', tank: '坦克',
  bedroll: '睡袋', cot: '行军床', table: '桌子', umbrella: '雨伞',
  spraypaint: '喷漆', flare: '信号弹', smoke: '烟雾弹',
  // 品质与形容词
  military: '军用', civilian: '民用', police: '警用', low: '低',
  caliber: '口径', ammunition: '弹药', small: '小', large: '大',
  classic: '经典', anniversary: '纪念', mystery: '神秘', free: '免费',
  pro: '专业', workshop: '工坊', arctic: '极地', desert: '沙漠',
  arid: '干旱', frost: '霜冻', ranger: '游骑兵', coalition: '联盟',
  // 国家/阵营（保留音译）
  kuwait: '科威特', rio: '里约', cali: '加州', ireland: '爱尔兰',
  // 其它
  top: '上衣', bottom: '下装', tops: '上衣', bottoms: '下装',
  ghillie: '吉利服', balaclava: '头套', toque: '针织帽',
  dufflebag: '手提包', backpack: '背包',
  daypack: '小背包', trunks: '行李箱', jammies: '睡衣',
  bowtie: '领结', monocle: '单片眼镜', 'top hat': '礼帽', tophat: '礼帽',
  skater: '滑板', dango: '团子', candy: '糖果', 'candy land': '糖果乐园',
  effect: '特效', ragdoll: '布娃娃',
};

/** 把英文名按词根组合翻译成中文；返回空串表示无法翻译 */
function translateByWords(en: string): string {
  const lower = en.toLowerCase().trim();
  // 精确匹配（整个名称）
  if (EXACT[lower]) return EXACT[lower];

  // 按空格切词，逐个翻译
  const parts = lower.split(/[\s_]+/).filter(Boolean);
  if (parts.length === 0) return '';

  // 含专有名词时仍继续翻译其它词，专有名词保留原文（见下方循环）

  const translated: string[] = [];
  let knownCount = 0;
  for (const p of parts) {
    const clean = p.replace(/[^a-z0-9]/g, '');
    if (!clean) continue;
    if (WORDS[clean]) {
      translated.push(WORDS[clean]);
      knownCount++;
    } else if (/^\d+[a-z]?$/.test(clean)) {
      translated.push(clean); // 数字/8x 保留
    } else {
      // 未知词（专有名词/品牌）保留英文原文，不整体降级
      translated.push(p);
    }
  }
  if (translated.length === 0) return '';
  // 至少有一个词被翻译才认为翻译成功；否则保留英文
  if (knownCount === 0) return '';
  const result = translated.join('');
  return result === en ? '' : result;
}

/**
 * 翻译物品名——返回中文 + 英文原名。
 * 支持输入已有的「中文 · 英文」格式。
 */
export function translateItemName(raw: string): ItemName {
  const name = (raw ?? '').trim();
  if (!name) return { zh: '', en: '', translated: false };

  // 已是「中文 · 英文」格式
  const sep = name.indexOf(' · ');
  if (sep > 0) {
    const zh = name.slice(0, sep).trim();
    const en = name.slice(sep + 3).trim();
    if (/[\u4e00-\u9fa5]/.test(zh)) return { zh, en, translated: true };
  }

  // 已是纯中文
  if (/[\u4e00-\u9fa5]/.test(name)) return { zh: name, en: '', translated: true };

  const zh = translateByWords(name);
  if (zh) return { zh, en: name, translated: true };

  // 无法翻译——保留英文
  return { zh: name, en: '', translated: false };
}

/** 搜索匹配——中文名、英文名、编号都能命中 */
export function matchesItem(query: string, id: number, rawName: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (String(id).includes(q)) return true;
  if (rawName.toLowerCase().includes(q)) return true;
  const { zh, en } = translateItemName(rawName);
  if (zh.toLowerCase().includes(q)) return true;
  if (en.toLowerCase().includes(q)) return true;
  return false;
}
