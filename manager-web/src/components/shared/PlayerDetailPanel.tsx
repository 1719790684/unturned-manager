import { useState } from 'react';
import { Activity, MapPin, Backpack, Home, Clock, ChevronDown, ChevronUp, Navigation } from 'lucide-react';
import type { PlayerDetail } from '@unturned-manager/shared';
import { findItem } from '../../catalog/itemCatalog.js';

interface PlayerDetailPanelProps {
  detail: PlayerDetail;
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

/** 玩家游戏内详情面板——位置/状态/背包/领地，数据来自服务端插件快照。 */
export function PlayerDetailPanel({ detail }: PlayerDetailPanelProps) {
  const [open, setOpen] = useState(false);
  const { position, vitals, inventory, territory } = detail;
  const playMinutes = Math.floor(detail.playtimeSeconds / 60);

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
          {/* 状态 + 位置 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded border border-slate-700 bg-slate-900/50 p-2.5">
              <div className="mb-2 flex items-center gap-1 text-xs text-slate-400"><Activity size={12} /> 生命状态</div>
              <div className="space-y-1.5">
                <VitalBar label="生命" value={vitals.health} color="#22C55E" />
                <VitalBar label="饥饿" value={vitals.hunger} color="#F59E0B" />
                <VitalBar label="口渴" value={vitals.thirst} color="#38BDF8" />
                <VitalBar label="感染" value={vitals.infection} color="#A855F7" />
              </div>
              {vitals.broken && (
                <div className="mt-2 text-xs text-red-400">⚠ 骨折状态</div>
              )}
            </div>

            <div className="rounded border border-slate-700 bg-slate-900/50 p-2.5">
              <div className="mb-2 flex items-center gap-1 text-xs text-slate-400"><MapPin size={12} /> 位置</div>
              {/* 简化的 2D 坐标图——以地图中心为原点，坐标归一化到 -100..100 */}
              <div className="relative h-20 overflow-hidden rounded border border-slate-700 bg-slate-950">
                <div className="absolute left-1/2 top-1/2 h-px w-full bg-slate-800" />
                <div className="absolute left-1/2 top-1/2 h-full w-px bg-slate-800" />
                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                  style={{
                    left: `${Math.max(4, Math.min(96, 50 + position.x / 4))}%`,
                    top: `${Math.max(4, Math.min(96, 50 + position.z / 4))}%`,
                  }}
                  title={`X ${Math.round(position.x)} / Z ${Math.round(position.z)} · 朝向 ${Math.round(position.yaw)}°`}
                >
                  {/* 朝向箭头——玩家视角方向 */}
                  <div
                    className="absolute -left-1/2 -top-1/2 origin-center"
                    style={{ transform: `rotate(${position.yaw}deg)` }}
                  >
                    <div className="h-0 w-0 border-x-[5px] border-b-[11px] border-x-transparent border-b-emerald-400" />
                  </div>
                  <div className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                </div>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-slate-500">
                <span>X {position.x.toFixed(1)}</span>
                <span>Y {position.y.toFixed(1)}</span>
                <span>Z {position.z.toFixed(1)}</span>
                <span>朝向 {Math.round(position.yaw)}°</span>
              </div>
              <div className="mt-1 text-xs text-slate-400">地图：{position.map || '未知'}</div>
              {/* 视角罗盘——按朝向显示玩家正对的方向 */}
              <div className="mt-2 flex items-center gap-2 rounded border border-slate-700 bg-slate-950 px-2 py-1.5">
                <div
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-emerald-500/40 text-emerald-400"
                  title="玩家朝向"
                  style={{ transform: `rotate(${position.yaw}deg)` }}
                >
                  <Navigation size={13} fill="currentColor" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-500">玩家视角朝向</div>
                  <div className="text-xs text-slate-300">
                    {['北', '东北', '东', '东南', '南', '西南', '西', '西北'][Math.round((((position.yaw % 360) + 360) % 360) / 45) % 8]}
                    <span className="ml-1 font-mono text-slate-500">{Math.round(position.yaw)}°</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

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
            </div>
            {inventory.length === 0 ? (
              <div className="py-2 text-center text-xs text-slate-500">背包为空</div>
            ) : (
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
            )}
          </div>

          <div className="flex items-center gap-1 text-[11px] text-slate-500">
            <Clock size={11} /> 本次在线约 {playMinutes} 分钟
          </div>
        </div>
      )}
    </div>
  );
}
