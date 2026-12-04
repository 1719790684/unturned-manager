import { useState } from 'react';
import {
  Activity, MapPin, Backpack, Home, Clock, ChevronDown, ChevronUp, Navigation,
  Crosshair, Target, Wrench, Boxes, Map,
} from 'lucide-react';
import type { PlayerDetail, MapInfo, HeldItem, GunDetails, GunAttachments } from '@unturned-manager/shared';
import { findItem } from '../../catalog/itemCatalog.js';

interface PlayerDetailPanelProps {
  detail: PlayerDetail;
  mapInfo?: MapInfo;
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

/** 玩家游戏内详情面板——地图/状态/手持/背包/领地，数据来自服务端插件快照。 */
export function PlayerDetailPanel({ detail, mapInfo }: PlayerDetailPanelProps) {
  const [open, setOpen] = useState(false);
  const { position, vitals, inventory, territory, heldItem } = detail;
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
                    return (
                      <div
                        key={`${entry.itemId}-${i}`}
                        className="flex flex-col items-center rounded border border-slate-700 bg-slate-800/60 p-1"
                        title={`${meta?.name ?? entry.name ?? '未知物品'}（编号 ${entry.itemId}）${entry.slot ? ` · ${entry.slot}` : ''}`}
                      >
                        <span className="text-base leading-none">{meta?.icon ?? '📦'}</span>
                        <span className="w-full truncate text-center text-[10px] text-slate-400">
                          {meta?.name ?? entry.name ?? entry.itemId}
                        </span>
                        <span className="font-mono text-[10px] text-emerald-400">×{entry.amount}</span>
                      </div>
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
    </div>
  );
}
