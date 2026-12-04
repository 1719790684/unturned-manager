import { useEffect, useMemo, useState } from 'react';
import { Boxes, Search, LayoutGrid, List } from 'lucide-react';
import { DialogShell } from './DialogShell.js';
import { Button } from '../ui/button.js';
import { ITEM_CATEGORIES, ITEM_CATALOG, type ItemCategory } from '../../catalog/itemCatalog.js';
import { translateItemName, matchesItem } from '../../catalog/itemNameI18n.js';

interface GiveItemDialogProps {
  open: boolean;
  playerName: string;
  busy?: boolean;
  onConfirm: (itemId: number, amount: number) => void;
  onCancel: () => void;
}

/** 发放物资对话框——按分类浏览常用物资，也可手填物品编号。 */
export function GiveItemDialog({
  open,
  playerName,
  busy = false,
  onConfirm,
  onCancel,
}: GiveItemDialogProps) {
  const [category, setCategory] = useState<ItemCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [customId, setCustomId] = useState('');
  const [amount, setAmount] = useState(1);
  /** 视图模式：图标网格 / 紧凑列表 */
  const [view, setView] = useState<'grid' | 'list'>('grid');

  useEffect(() => {
    if (open) {
      setCategory('all');
      setQuery('');
      setSelectedId(null);
      setCustomId('');
      setAmount(1);
    }
  }, [open]);

  const filtered = useMemo(() => {
    return ITEM_CATALOG.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      return matchesItem(query, item.id, item.name);
    });
  }, [category, query]);

  const effectiveId = selectedId ?? (customId ? Number(customId) : null);
  const selectedRaw = ITEM_CATALOG.find((i) => i.id === effectiveId)?.name;
  const selectedName = selectedRaw
    ? translateItemName(selectedRaw).zh
    : (customId ? '自定义物资' : '未选择');

  return (
    <DialogShell open={open} onClose={onCancel} animation="fade-scale">
      <div
        className="flex max-h-[80vh] w-[520px] max-w-[95vw] flex-col rounded-lg p-5"
        style={{ backgroundColor: '#1E293B', border: '1px solid #334059' }}
      >
        <div className="mb-3 flex items-center gap-2">
          <Boxes size={20} className="text-emerald-400" />
          <div>
            <h3 className="m-0 text-sm font-medium text-slate-100">发放物资</h3>
            <p className="m-0 text-xs text-slate-400">给「{playerName}」发放物品</p>
          </div>
        </div>

        {/* 分类 */}
        <div className="mb-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className="rounded px-2 py-1 text-xs"
            style={{
              backgroundColor: category === 'all' ? 'rgba(34,197,94,0.16)' : 'transparent',
              color: category === 'all' ? '#4ADE80' : '#94A3B8',
              border: '1px solid #334059',
            }}
          >
            全部
          </button>
          {ITEM_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className="rounded px-2 py-1 text-xs"
              style={{
                backgroundColor: category === c.id ? 'rgba(34,197,94,0.16)' : 'transparent',
                color: category === c.id ? '#4ADE80' : '#94A3B8',
                border: '1px solid #334059',
              }}
            >
              {c.icon} {c.label}
            </button>
          ))}
        </div>

        {/* 搜索 + 视图切换 */}
        <div className="mb-2 flex items-center gap-2">
          <div className="flex flex-1 items-center gap-2 rounded border border-slate-700 bg-slate-900 px-2">
            <Search size={13} className="text-slate-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索中文名 / 英文名 / 编号"
              className="h-8 flex-1 bg-transparent text-sm text-slate-100 outline-none"
            />
          </div>
          <div className="flex overflow-hidden rounded border border-slate-700">
            <button
              type="button"
              onClick={() => setView('grid')}
              title="图标模式"
              aria-label="图标模式"
              className="flex h-8 w-8 items-center justify-center"
              style={{ backgroundColor: view === 'grid' ? 'rgba(34,197,94,0.16)' : 'transparent', color: view === 'grid' ? '#4ADE80' : '#94A3B8' }}
            >
              <LayoutGrid size={15} />
            </button>
            <button
              type="button"
              onClick={() => setView('list')}
              title="列表模式"
              aria-label="列表模式"
              className="flex h-8 w-8 items-center justify-center border-l border-slate-700"
              style={{ backgroundColor: view === 'list' ? 'rgba(34,197,94,0.16)' : 'transparent', color: view === 'list' ? '#4ADE80' : '#94A3B8' }}
            >
              <List size={15} />
            </button>
          </div>
        </div>

        {/* 物资列表：图标网格 / 紧凑列表 */}
        <div className="min-h-[140px] flex-1 overflow-auto rounded border border-slate-700 bg-slate-900/50 p-2">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">没有匹配的物资</div>
          ) : view === 'grid' ? (
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
              {filtered.map((item) => {
                const names = translateItemName(item.name);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setSelectedId(item.id); setCustomId(''); }}
                    title={`${names.zh}${names.en ? ` · ${names.en}` : ''}（编号 ${item.id}）`}
                    className="flex flex-col items-center gap-0.5 rounded p-1.5 text-center transition-colors"
                    style={{
                      backgroundColor: effectiveId === item.id ? 'rgba(34,197,94,0.16)' : 'transparent',
                      border: `1px solid ${effectiveId === item.id ? '#22C55E' : '#334059'}`,
                    }}
                  >
                    <span className="text-lg leading-none">{item.icon}</span>
                    <span className="w-full truncate text-[11px] text-slate-300">{names.zh}</span>
                    <span className="font-mono text-[10px] text-slate-500">{item.id}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-0.5">
              {filtered.map((item) => {
                const names = translateItemName(item.name);
                const cat = ITEM_CATEGORIES.find((c) => c.id === item.category);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setSelectedId(item.id); setCustomId(''); }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left transition-colors"
                    style={{
                      backgroundColor: effectiveId === item.id ? 'rgba(34,197,94,0.16)' : 'transparent',
                      border: `1px solid ${effectiveId === item.id ? '#22C55E' : 'transparent'}`,
                    }}
                  >
                    <span className="w-6 shrink-0 text-center text-base">{item.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs text-slate-200">{names.zh}</span>
                      {names.en && names.en !== names.zh && (
                        <span className="block truncate text-[10px] text-slate-500">{names.en}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-500">{cat?.label ?? ''}</span>
                    <span className="w-10 shrink-0 text-right font-mono text-[10px] text-slate-500">{item.id}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 自定义编号 + 数量 */}
        <div className="mt-3 flex items-end gap-3">
          <label className="flex-1">
            <span className="text-xs text-slate-400">自定义编号</span>
            <input
              type="number"
              min={1}
              max={65535}
              value={customId}
              onChange={(e) => {
                setCustomId(e.target.value);
                setSelectedId(null);
              }}
              placeholder="留空则使用上方选择"
              className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-900 px-2 text-sm text-slate-100"
            />
          </label>
          <label className="w-24">
            <span className="text-xs text-slate-400">数量</span>
            <input
              type="number"
              min={1}
              max={200}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-900 px-2 text-sm text-slate-100"
            />
          </label>
        </div>

        <div className="mt-3 rounded border border-slate-700 bg-slate-900/50 px-3 py-2 text-xs text-slate-400">
          将发放：<span className="font-medium text-slate-100">{selectedName}</span>
          <span className="font-mono text-slate-500">（编号 {effectiveId ?? '—'}）</span> × {amount}
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onCancel}>取消</Button>
          <Button
            size="sm"
            disabled={busy || !effectiveId || effectiveId < 1 || amount < 1}
            onClick={() => effectiveId && onConfirm(effectiveId, amount)}
          >
            {busy ? '发放中…' : '确认发放'}
          </Button>
        </div>
      </div>
    </DialogShell>
  );
}
