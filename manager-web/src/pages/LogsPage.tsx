import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FileText, Search, RefreshCw, ScrollText } from 'lucide-react';
import type { LogCategory, LogViewResponse } from '@unturned-manager/shared';
import { apiClient } from '../api/client.js';
import { errorMessage } from '../lib/utils.js';
import { useRequireServer } from '../hooks/useRequireServer.js';
import { useServer } from '../hooks/useServer.js';
import { TabBar } from '../components/shared/TabBar.js';
import { SearchInput } from '../components/shared/SearchInput.js';
import { Button } from '../components/ui/button.js';

/**
 * 日志中心——查看游戏日志与面板日志的历史记录，支持关键词搜索与脱敏。
 *
 * 全局页：游戏日志需选实例（沿用当前实例），面板日志不依赖实例。
 */
export function LogsPage() {
  const guard = useRequireServer();
  const { servers } = useServer();
  const [category, setCategory] = useState<LogCategory>('game');
  const [keyword, setKeyword] = useState('');
  const [tailLines, setTailLines] = useState(200);
  const [view, setView] = useState<LogViewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeServerId = guard.status === 'ready' ? guard.serverId : null;
  const current = servers.find((s) => s.id === activeServerId);
  const hasInstance = activeServerId !== null;

  const load = useCallback(async () => {
    if (category === 'game' && !hasInstance) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ category, tailLines: String(tailLines) });
      if (category === 'game' && activeServerId) params.set('serverId', activeServerId);
      if (keyword.trim()) params.set('keyword', keyword.trim());
      const res = await apiClient.get<{ data: LogViewResponse }>(`/logs?${params}`);
      setView(res.data.data);
    } catch (err) {
      setError(errorMessage(err, '读取日志失败'));
    } finally {
      setLoading(false);
    }
  }, [category, hasInstance, activeServerId, tailLines, keyword]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-col h-full gap-4">
      <div className="flex items-center justify-between shrink-0">
        <div>
          <h1 className="text-xl font-semibold">日志中心</h1>
          <p className="text-sm text-slate-500 mt-1">
            {category === 'game'
              ? `游戏日志 · ${current?.name ?? activeServerId ?? '未选择实例'}`
              : '面板日志 · 记录运行与操作信息'}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> 刷新
        </Button>
      </div>

      <TabBar
        tabs={[
          { key: 'game', label: '游戏日志', icon: ScrollText },
          { key: 'panel', label: '面板日志', icon: FileText },
        ]}
        active={category}
        onChange={(k) => setCategory(k as LogCategory)}
      />

      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <Search size={14} className="text-slate-500" />
          <SearchInput
            value={keyword}
            onChange={setKeyword}
            onEnter={() => void load()}
            placeholder="输入关键词过滤，回车搜索"
            width={260}
          />
        </div>
        <select
          value={tailLines}
          onChange={(e) => setTailLines(Number(e.target.value))}
          className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sm text-slate-200"
          aria-label="显示行数"
        >
          {[100, 200, 500, 1000].map((n) => (
            <option key={n} value={n}>最近 {n} 行</option>
          ))}
        </select>
        {view && (
          <span className="text-xs text-slate-500">
            显示 {view.matched} 行{view.hasOlder && ' · 更早日志未显示'}
          </span>
        )}
      </div>

      {error && (
        <div className="rounded-md border border-red-800 bg-red-950/30 px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      {category === 'game' && !hasInstance ? (
        <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
          请先在顶部选择一个服务器实例
        </div>
      ) : (
        <div className="flex-1 overflow-auto rounded-md border border-slate-700 bg-slate-950 font-mono text-xs leading-relaxed">
          {view?.lines.length ? (
            view.lines.map((line) => (
              <div key={line.lineNumber} className="flex hover:bg-slate-900">
                <span className="w-14 shrink-0 select-none text-right pr-3 text-slate-600 border-r border-slate-800">
                  {line.lineNumber}
                </span>
                <span className="px-3 text-slate-300 whitespace-pre-wrap break-all">
                  {line.text}
                </span>
              </div>
            ))
          ) : (
            <div className="p-6 text-center text-slate-500">
              {loading ? '加载中…' : '暂无日志记录'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
