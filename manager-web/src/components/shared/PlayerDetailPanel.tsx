import { useState } from 'react';
import {
  Activity, MapPin, Backpack, Home, Clock, ChevronDown, ChevronUp, Navigation,
  Crosshair, Target, Wrench, Boxes, Map, Shirt, Trash2, Plus, Skull, Gamepad2,
} from 'lucide-react';
import type {
  PlayerDetail, MapInfo, HeldItem, GunDetails, GunAttachments, PlayerClothing,
  InventoryPage,
} from '@unturned-manager/shared';
import { findItem } from '../../catalog/itemCatalog.js';
import { translateItemName } from '../../catalog/itemNameI18n.js';
import { Button } from '../ui/button.js';

interface PlayerDetailPanelProps {
  detail: PlayerDetail;
  mapInfo?: MapInfo;
  /** 玩家是否为管理员——管理员才显示模式快捷功能 */
  isAdmin?: boolean;
  /** 回收背包物品 */
  onRecycle?: (page: number, index: number, itemId: number) => void;
  /** 再发放物品（可选数量） */
  onGive?: (itemId: number, amount: number) => void;
  /** 切换游戏模式 */
  onGameMode?: (mode: string) => void;
  busy?: boolean;
}

/** 数值状态条——0-100 */
function VitalBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0 text-xs text-slate-400">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-700">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${Math.max(0, Math.min(100, value))}%`, backgroundColor: color }}
        />
      </div>
      <span className="w-8 shrink-0 text-right font-mono text-xs text-slate-400">{value}</span>
    </div>
  );
}

/** 地图坐标 → 百分比位置。Unturned 世界坐标以地图中心为原点，范围 -size/2..size/2。 */
function coordToPercent(value: number, size: number): number {
  if (!size || size <= 0) return 50 + Math.max(-45, Math.min(45, value / 4));
  const half = size / 2;
  const pct = 50 + (value / half) * 50;
  return Math.max(2, Math.min(98, pct));
}

/** 地图可视化——网格 + 玩家点位 + 朝向箭头，坐标按地图尺寸归一化 */
function MapView({ position, mapInfo }: { position: PlayerDetail['position']; mapInfo?: MapInfo }) {
  const left = coordToPercent(position.x, mapInfo?.size ?? 0);
  const top = coordToPercent(position.z, mapInfo?.size ?? 0);
  const dir = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][
    Math.round((((position.yaw % 360) + 360) % 360) / 45) % 8
  ];
  return (
    <div className="relative h-36 overflow-hidden rounded border border-slate-700 bg-slate-950">
      {/* 网格 */}
      <div
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'linear-gradient(to right, #334155 1px, transparent 1px), linear-gradient(to bottom, #334155 1px, transparent 1px)',
          backgroundSize: '16.66% 16.66%',
        }}
      />
      <div className="absolute left-1/2 top-0 h-full w-px bg-slate-700/60" />
      <div className="absolute left-0 top-1/2 h-px w-full bg-slate-700/60" />
      {/* 方位标注 */}
      <span className="absolute left-1/2 top-1 -translate-x-1/2 text-[9px] text-slate-600">N</span>
      <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] text-slate-600">S</span>
      <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[9px] text-slate-600">W</span>
      <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[9px] text-slate-600">E</span>
      {/* 玩家点位 */}
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2"
        style={{ left: `${left}%`, top: `${top}%` }}
        title={`X ${Math.round(position.x)} / Z ${Math.round(position.z)} · ${dir} ${Math.round(position.yaw)}°`}
      >
        <div
          className="absolute -left-1/2 -top-1/2 origin-center"
          style={{ transform: `rotate(${position.yaw}deg)` }}
        >
          <div className="h-0 w-0 border-x-[6px] border-b-[13px] border-x-transparent border-b-emerald-400" />
        </div>
        <div className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]" />
      </div>
      <div className="absolute bottom-1 right-1.5 rounded bg-slate-900/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
        {mapInfo?.name || position.map || '未知地图'}
      </div>
    </div>
  );
}

/** 配件标签 */
function AttachmentTag({ label, id, name }: { label: string; id: number; name?: string }) {
  const has = id > 0;
  return (
    <div
      className={`flex flex-col rounded border px-2 py-1 ${has ? 'border-slate-600 bg-slate-800/70' : 'border-slate-800 bg-slate-900/40'}`}
      title={`${label}：${name || (has ? `编号 ${id}` : '无')}`}
    >
      <span className="text-[10px] text-slate-500">{label}</span>
      <span className={`max-w-[90px] truncate text-[11px] ${has ? 'text-slate-200' : 'text-slate-600'}`}>
        {has ? (name || `#${id}`) : '无'}
      </span>
    </div>
  );
}

/** 枪械详情卡片 */
function GunCard({ gun, title }: { gun: GunDetails; title?: string }) {
  const a: GunAttachments | undefined = gun.attachments;
  const firemodeLabel: Record<string, string> = {
    SAFETY: '保险', SEMI: '半自动', AUTO: '全自动', BURST: '三连发', unknown: '未知',
  };
  return (
    <div className="rounded border border-slate-700 bg-slate-900/50 p-2.5">
      {title && <div className="mb-2 flex items-center gap-1 text-xs text-slate-400"><Crosshair size={12} /> {title}</div>}
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        {gun.firemode && (
          <div className="flex justify-between"><span className="text-slate-500">开火模式</span><span className="text-slate-200">{firemodeLabel[gun.firemode] ?? gun.firemode}</span></div>
        )}
        {gun.ammoMagazine !== undefined && gun.ammoMagazine >= 0 && (
          <div className="flex justify-between"><span className="text-slate-500">当前弹匣</span><span className="font-mono text-emerald-400">{gun.ammoMagazine}</span></div>
        )}
        {gun.ammoTotal !== undefined && gun.ammoTotal >= 0 && (
          <div className="flex justify-between"><span className="text-slate-500">弹药合计</span><span className="font-mono text-emerald-400">{gun.ammoTotal}</span></div>
        )}
        {gun.ammoMax !== undefined && gun.ammoMax > 0 && (
          <div className="flex justify-between"><span className="text-slate-500">弹匣容量</span><span className="font-mono text-slate-300">{gun.ammoMin}–{gun.ammoMax}</span></div>
        )}
        {gun.firerate !== undefined && gun.firerate > 0 && (
          <div className="flex justify-between"><span className="text-slate-500">射速</span><span className="font-mono text-slate-300">{gun.firerate.toFixed(1)} 发/秒</span></div>
        )}
        {gun.isReloading !== undefined && (
          <div className="flex justify-between"><span className="text-slate-500">状态</span><span className={gun.isReloading ? 'text-amber-400' : 'text-slate-300'}>{gun.isReloading ? '换弹中' : gun.isAiming ? '瞄准中' : '就绪'}</span></div>
        )}
      </div>
      {a && (
        <div className="mt-2">
          <div className="mb-1 flex items-center gap-1 text-[11px] text-slate-500"><Wrench size={11} /> 配件</div>
          <div className="grid grid-cols-5 gap-1">
            <AttachmentTag label="瞄具" id={a.sight} name={a.sightName} />
            <AttachmentTag label="战术" id={a.tactical} name={a.tacticalName} />
            <AttachmentTag label="握把" id={a.grip} name={a.gripName} />
            <AttachmentTag label="枪管" id={a.barrel} name={a.barrelName} />
            <AttachmentTag label="弹匣" id={a.magazine} name={a.magazineName} />
          </div>
        </div>
      )}
    </div>
  );
}

/** 手持物品卡片 */
function HeldItemCard({ held }: { held: HeldItem }) {
  const meta = findItem(held.itemId);
  const name = held.name || meta?.name || `物品 ${held.itemId}`;
  return (
    <div className="rounded border border-emerald-800/50 bg-emerald-950/20 p-2.5">
      <div className="mb-2 flex items-center gap-1 text-xs text-slate-400">
        <Target size={12} /> 当前手持
      </div>
      <div className="mb-2 flex items-center gap-2">
        <span className="text-xl">{meta?.icon ?? '📦'}</span>
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-slate-100">{name}</div>
          <div className="font-mono text-[10px] text-slate-500">编号 {held.itemId} · {held.isGun ? '枪械' : '物品'}</div>
        </div>
      </div>
      {held.isGun && held.gun && <GunCard gun={held.gun} />}
    </div>
  );
}

/** 衣服装备槽位卡——显示穿戴物品中文名 */
function ClothingCard({ clothing }: { clothing: PlayerClothing }) {
  const slots: Array<{ key: keyof PlayerClothing; label: string }> = [
    { key: 'hat', label: '帽子' }, { key: 'glasses', label: '眼镜' },
    { key: 'mask', label: '面罩' }, { key: 'shirt', label: '上衣' },
    { key: 'pants', label: '裤子' }, { key: 'backpack', label: '背包' },
    { key: 'vest', label: '背心' },
  ];
  return (
    <div className="rounded border border-slate-700 bg-slate-900/50 p-2.5">
      <div className="mb-2 flex items-center gap-1 text-xs text-slate-400"><Shirt size={12} /> 穿戴装备</div>
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
        {slots.map(({ key, label }) => {
          const slot = clothing[key];
          const worn = slot && slot.id > 0;
          const name = worn ? translateItemName(slot.name || `物品 ${slot.id}`).zh : '未穿戴';
          return (
            <div key={key} className="rounded border border-slate-700 bg-slate-800/60 px-2 py-1.5" title={`${label}：${name}`}>
              <div className="text-[10px] text-slate-500">{label}</div>
              <div className={`truncate text-[11px] ${worn ? 'text-slate-200' : 'text-slate-600'}`}>{name}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 背包格子视图——按页绘制网格，物品按 (x,y,sizeX,sizeY) 占位高亮 */
/** 不同物品的颜色标识——按格子内物品索引循环取色 */
const ITEM_COLORS = ['#22C55E', '#38BDF8', '#F59E0B', '#A855F7', '#EF4444', '#14B8A6', '#F472B6', '#84CC16'];

/** 页索引 → 穿戴部位名称（Unturned 背包页约定） */
const PAGE_LABELS: Record<number, string> = {
  0: '主背包', 1: '背心', 2: '上衣', 3: '裤子', 4: '背包', 5: '帽子', 6: '眼镜', 7: '面罩',
};

/** 背包格子视图——按页绘制网格，不同物品不同颜色，图例显示物品名称 */
function InventoryGrid({
  pages,
  onSelectItem,
}: {
  pages: InventoryPage[];
  onSelectItem?: (item: InventoryPage['items'][number], page: number) => void;
}) {
  const [activePage, setActivePage] = useState(pages[0]?.page ?? 0);
  const page = pages.find((p) => p.page === activePage) ?? pages[0];
  // 未穿戴的衣物页宽高为 0——显示提示而不是让整个模块消失
  if (!page) return null;
  const hasGrid = page.width > 0 && page.height > 0;

  // 给该页每个物品分配颜色（按 items 数组索引）
  const colorOf = (itemIndex: number) => ITEM_COLORS[itemIndex % ITEM_COLORS.length];
  const nameOf = (itemId: number) => translateItemName(findItem(itemId)?.name ?? `物品 ${itemId}`).zh;

  const cells: Array<{ x: number; y: number; itemIndex: number }> = [];
  if (hasGrid) {
    for (let y = 0; y < page.height; y++) {
      for (let x = 0; x < page.width; x++) {
        let occupied = -1;
        for (let i = 0; i < page.items.length; i++) {
          const it = page.items[i]!;
          if (x >= it.x && x < it.x + it.sizeX && y >= it.y && y < it.y + it.sizeY) {
            occupied = i;
            break;
          }
        }
        cells.push({ x, y, itemIndex: occupied });
      }
    }
  }

  return (
    <div className="rounded border border-slate-700 bg-slate-900/50 p-2.5">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1 text-xs text-slate-400">
          <Boxes size={12} /> 背包格子
          {hasGrid && <span className="ml-1 text-[10px] text-slate-500">{page.width}×{page.height} 格</span>}
        </div>
        <span className="text-[10px] text-slate-500">穿戴部位与物品占用</span>
      </div>

      {/* 页签——标注部位名称 */}
      <div className="mb-2 flex flex-wrap gap-1">
        {pages.map((p) => {
          const active = p.page === activePage;
          const empty = p.width <= 0 || p.height <= 0;
          return (
            <button key={p.page} type="button" onClick={() => setActivePage(p.page)}
              title={`页${p.page} ${PAGE_LABELS[p.page] ?? ''}${empty ? '（未穿戴）' : ''}`}
              className="rounded px-2 py-0.5 text-[10px]"
              style={{ backgroundColor: active ? 'rgba(34,197,94,0.16)' : 'transparent',
                       color: active ? '#4ADE80' : (empty ? '#64748B' : '#94A3B8'),
                       border: `1px solid ${active ? '#22C55E' : '#334059'}` }}>
              {PAGE_LABELS[p.page] ?? `页${p.page}`}
            </button>
          );
        })}
      </div>

      {hasGrid ? (
        <>
          <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${page.width}, minmax(0, 1fr))` }}>
            {cells.map((cell) => {
              const it = cell.itemIndex >= 0 ? page.items[cell.itemIndex] : undefined;
              const color = it ? colorOf(cell.itemIndex) : undefined;
              return (
                <button key={`${cell.x}-${cell.y}`} type="button"
                  disabled={!it || !onSelectItem}
                  onClick={() => it && onSelectItem?.(it, page.page)}
                  title={it ? `${nameOf(it.itemId)} ×${it.amount}（${cell.x},${cell.y}）· 点击操作` : `空格（${cell.x},${cell.y}）`}
                  className={`flex aspect-square items-center justify-center rounded text-[9px] font-mono ${it && onSelectItem ? 'hover:brightness-125' : ''}`}
                  style={{
                    backgroundColor: color ? `${color}33` : '#1E293B',
                    border: `1px solid ${color ?? '#334155'}`,
                    color: color ?? '#475569',
                    cursor: it && onSelectItem ? 'pointer' : 'default',
                  }}>
                  {it ? '▣' : '·'}
                </button>
              );
            })}
          </div>
          {/* 图例——每个物品的颜色 + 名称 + 数量 + 位置 */}
          {page.items.length > 0 && (
            <div className="mt-2 space-y-1 border-t border-slate-700 pt-2">
              {page.items.map((it, i) => (
                <button key={`${it.itemId}-${i}`} type="button"
                  disabled={!onSelectItem}
                  onClick={() => onSelectItem?.(it, page.page)}
                  title={onSelectItem ? '点击操作此物品' : undefined}
                  className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-[11px] hover:bg-slate-800 disabled:cursor-default">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: colorOf(i) }} />
                  <span className="min-w-0 flex-1 truncate text-slate-300">{nameOf(it.itemId)}</span>
                  <span className="shrink-0 text-slate-500">×{it.amount}</span>
                  <span className="shrink-0 font-mono text-[10px] text-slate-600">({it.x},{it.y}) {it.sizeX}×{it.sizeY}</span>
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="py-4 text-center text-xs text-slate-500">
          {PAGE_LABELS[page.page] ?? `页${page.page}`}未穿戴 / 无格子
        </div>
      )}
    </div>
  );
}

/** 管理员模式快捷——生存/创造等常用模式切换 */
function GameModeQuick({ onGameMode, busy }: { onGameMode?: (m: string) => void; busy?: boolean }) {
  const modes = [
    { id: 'normal', label: '普通生存', desc: '标准难度' },
    { id: 'easy', label: '简单生存', desc: '轻松难度' },
    { id: 'hard', label: '困难生存', desc: '硬核难度' },
    { id: 'pve', label: 'PvE 模式', desc: '无玩家对抗' },
  ];
  return (
    <div className="rounded border border-emerald-800/50 bg-emerald-950/20 p-2.5">
      <div className="mb-2 flex items-center gap-1 text-xs text-slate-400"><Gamepad2 size={12} /> 管理员快捷模式</div>
      <div className="grid grid-cols-2 gap-1.5">
        {modes.map((m) => (
          <button key={m.id} type="button" disabled={busy} onClick={() => onGameMode?.(m.id)}
            className="rounded border border-slate-700 bg-slate-800/60 px-2 py-1.5 text-left transition-colors hover:border-emerald-600 disabled:opacity-50">
            <span className="block text-[11px] text-slate-200">{m.label}</span>
            <span className="block text-[10px] text-slate-500">{m.desc}</span>
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[10px] text-slate-500">模式切换影响整台服务器的所有在线玩家</p>
    </div>
  );
}

/** 玩家游戏内详情面板——地图/状态/手持/背包/领地，数据来自服务端插件快照。 */
export function PlayerDetailPanel({
  detail, mapInfo, isAdmin, onRecycle, onGive, onGameMode, busy,
}: PlayerDetailPanelProps) {
  const [open, setOpen] = useState(false);
  const [recycleTarget, setRecycleTarget] = useState<{ page: number; index: number; itemId: number } | null>(null);
  const [giveTarget, setGiveTarget] = useState<{ itemId: number } | null>(null);
  const [giveAmount, setGiveAmount] = useState(1);
  /** 删除/回收二次确认——避免误点丢失物品 */
  const [confirmRemove, setConfirmRemove] = useState(false);
  const { position, vitals, inventory, territory, heldItem, clothing, inventoryPages } = detail;
  const playMinutes = Math.floor(detail.playtimeSeconds / 60);
  const gunsInBag = inventory.filter((e) => e.gun);

  return (
    <div className="mt-3 border-t border-slate-700 pt-3">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between text-xs text-slate-400 hover:text-slate-200"
        aria-expanded={open}
      >
        <span className="flex items-center gap-1"><Activity size={12} /> 游戏内详情</span>
        {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
      </button>

      {open && (
        <div className="panel-enter mt-3 space-y-3">
          {/* 死亡状态横幅 */}
          {vitals.isDead && (
            <div className="flex items-center gap-2 rounded border border-red-800/60 bg-red-950/30 px-3 py-2 text-xs text-red-400">
              <Skull size={14} /> 角色已死亡，正在等待复活
            </div>
          )}

          {/* 管理员快捷模式 */}
          {isAdmin && onGameMode && <GameModeQuick onGameMode={onGameMode} busy={busy} />}

          {/* 生命状态 + 地图 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded border border-slate-700 bg-slate-900/50 p-2.5">
              <div className="mb-2 flex items-center gap-1 text-xs text-slate-400"><Activity size={12} /> 生命状态</div>
              <div className="space-y-1.5">
                <VitalBar label="生命" value={vitals.health} color="#22C55E" />
                <VitalBar label="饥饿" value={vitals.hunger} color="#F59E0B" />
                <VitalBar label="口渴" value={vitals.thirst} color="#38BDF8" />
                <VitalBar label="感染" value={vitals.infection} color="#A855F7" />
              </div>
              {vitals.broken && <div className="mt-2 text-xs text-red-400">⚠ 骨折状态</div>}
              <div className="mt-3 flex items-center gap-1 text-[11px] text-slate-500"><Clock size={11} /> 本次在线约 {playMinutes} 分钟</div>
            </div>

            <div className="rounded border border-slate-700 bg-slate-900/50 p-2.5">
              <div className="mb-2 flex items-center gap-1 text-xs text-slate-400"><Map size={12} /> 地图位置</div>
              <MapView position={position} mapInfo={mapInfo} />
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-slate-500">
                <span>X {position.x.toFixed(1)}</span>
                <span>Y {position.y.toFixed(1)}</span>
                <span>Z {position.z.toFixed(1)}</span>
              </div>
              <div className="mt-2 flex items-center gap-2 rounded border border-slate-700 bg-slate-950 px-2 py-1.5">
                <div
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-emerald-500/40 text-emerald-400"
                  style={{ transform: `rotate(${position.yaw}deg)` }}
                >
                  <Navigation size={13} fill="currentColor" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-500">视角朝向</div>
                  <div className="text-xs text-slate-300">
                    {['北', '东北', '东', '东南', '南', '西南', '西', '西北'][Math.round((((position.yaw % 360) + 360) % 360) / 45) % 8]}
                    <span className="ml-1 font-mono text-slate-500">{Math.round(position.yaw)}°</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 手持物品 */}
          {heldItem && <HeldItemCard held={heldItem} />}

          {/* 衣服装备 */}
          {clothing && <ClothingCard clothing={clothing} />}

          {/* 背包格子视图 */}
          {inventoryPages && inventoryPages.length > 0 && (
            <InventoryGrid
              pages={inventoryPages}
              onSelectItem={onRecycle ? (it, pageNum) => {
                setGiveTarget({ itemId: it.itemId });
                setRecycleTarget({ page: pageNum, index: it.index, itemId: it.itemId });
                setConfirmRemove(false);
              } : undefined}
            />
          )}

          {/* 领地 */}
          <div className="rounded border border-slate-700 bg-slate-900/50 p-2.5">
            <div className="mb-1.5 flex items-center gap-1 text-xs text-slate-400"><Home size={12} /> 领地 <span className="ml-1 text-[10px] text-slate-500">（全图建筑统计）</span></div>
            <div className="flex flex-wrap gap-x-4 text-xs text-slate-300">
              <span>建筑 {territory.structureCount}</span>
              <span>路障 {territory.barricadeCount}</span>
              {territory.group && <span>权限组：{territory.group}</span>}
            </div>
          </div>

          {/* 背包 */}
          <div className="rounded border border-slate-700 bg-slate-900/50 p-2.5">
            <div className="mb-2 flex items-center gap-1 text-xs text-slate-400">
              <Backpack size={12} /> 背包（{inventory.length} 件）
              {gunsInBag.length > 0 && <span className="ml-1 text-[10px] text-slate-500">· {gunsInBag.length} 把枪械可展开配件</span>}
            </div>
            {inventory.length === 0 ? (
              <div className="py-2 text-center text-xs text-slate-500">背包为空</div>
            ) : (
              <div className="space-y-1">
                <div className="grid grid-cols-6 gap-1 sm:grid-cols-8">
                  {inventory.map((entry, i) => {
                    const meta = findItem(entry.itemId);
                    const raw = meta?.name ?? entry.name ?? `物品 ${entry.itemId}`;
                    const canOperate = onRecycle && onGive && entry.page !== undefined && entry.index !== undefined;
                    return (
                      <button
                        type="button"
                        key={`${entry.itemId}-${i}`}
                        disabled={!canOperate || busy}
                        onClick={() => {
                          setGiveTarget({ itemId: entry.itemId });
                          setGiveAmount(1);
                          if (entry.page !== undefined && entry.index !== undefined) {
                            setRecycleTarget({ page: entry.page, index: entry.index, itemId: entry.itemId });
                          }
                        }}
                        className="flex flex-col items-center rounded border border-slate-700 bg-slate-800/60 p-1 transition-colors hover:border-emerald-600 disabled:cursor-default disabled:opacity-100"
                        title={`${translateItemName(raw).zh}（编号 ${entry.itemId}）${entry.slot ? ` · ${entry.slot}` : ''}${canOperate ? ' · 点击操作' : ''}`}
                      >
                        <span className="text-base leading-none">{meta?.icon ?? '📦'}</span>
                        <span className="w-full truncate text-center text-[10px] text-slate-400">
                          {translateItemName(raw).zh}
                        </span>
                        <span className="font-mono text-[10px] text-emerald-400">×{entry.amount}</span>
                      </button>
                    );
                  })}
                </div>
                {/* 背包枪械配件详情 */}
                {gunsInBag.length > 0 && (
                  <div className="mt-2 space-y-2 border-t border-slate-700 pt-2">
                    {gunsInBag.map((entry, i) => (
                      <GunCard key={`gun-${i}`} gun={entry.gun!} title={findItem(entry.itemId)?.name ?? `枪械 ${entry.itemId}`} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 物品操作弹窗——回收 / 再发放（可选数量） */}
      {giveTarget && (
        <div className="mt-3 rounded border border-emerald-700 bg-emerald-950/20 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs text-slate-300">
              操作物品：{translateItemName(findItem(giveTarget.itemId)?.name ?? `物品 ${giveTarget.itemId}`).zh}
              <span className="ml-1 font-mono text-[10px] text-slate-500">#{giveTarget.itemId}</span>
            </span>
            <button type="button" onClick={() => { setGiveTarget(null); setRecycleTarget(null); }} className="text-xs text-slate-500 hover:text-slate-300">✕</button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1">
              <span className="text-[10px] text-slate-500">再发放数量</span>
              <input type="number" min={1} max={200} value={giveAmount}
                onChange={(e) => setGiveAmount(Math.max(1, Math.min(200, Number(e.target.value))))}
                className="mt-1 h-7 w-full rounded border border-slate-700 bg-slate-900 px-2 text-xs text-slate-100" />
            </label>
            <Button size="sm" disabled={busy} onClick={() => { onGive?.(giveTarget.itemId, giveAmount); setGiveTarget(null); setRecycleTarget(null); }}>
              <Plus size={12} /> 再发放
            </Button>
          </div>

          {recycleTarget && (
            <div className="mt-3 border-t border-slate-700 pt-2">
              <div className="mb-1.5 text-[10px] text-slate-500">从玩家身上移除此物品：</div>
              {!confirmRemove ? (
                <div className="flex flex-wrap gap-2">
                  <Button variant="destructive" size="sm" disabled={busy}
                    onClick={() => setConfirmRemove(true)}>
                    <Trash2 size={12} /> 删除
                  </Button>
                  <Button variant="secondary" size="sm" disabled={busy}
                    onClick={() => setConfirmRemove(true)}>
                    <Boxes size={12} /> 回收
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-amber-400">确定移除？此操作不可恢复</span>
                  <Button variant="destructive" size="sm" disabled={busy}
                    onClick={() => {
                      onRecycle?.(recycleTarget.page, recycleTarget.index, recycleTarget.itemId);
                      setGiveTarget(null); setRecycleTarget(null); setConfirmRemove(false);
                    }}>
                    确认移除
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(false)}>取消</Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
