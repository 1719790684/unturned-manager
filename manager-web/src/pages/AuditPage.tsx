import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, RefreshCw, CheckCircle2, XCircle, List, LogIn, Lock, Users, Server } from 'lucide-react';
import type { AuditCategory, AuditEntry } from '@unturned-manager/shared';
import { apiClient } from '../api/client.js';
import { errorMessage } from '../lib/utils.js';
import { TabBar } from '../components/shared/TabBar.js';
import { Button } from '../components/ui/button.js';

const CATEGORIES = [
  { key: 'all', label: '全部', icon: List },
  { key: 'auth', label: '登录', icon: LogIn },
  { key: 'security', label: '安全', icon: Lock },
  { key: 'player', label: '玩家', icon: Users },
  { key: 'server', label: '服务端', icon: Server },
];

/** 审计日志页——查看登录、安全与玩家操作的关键事件记录。 */
export function AuditPage() {
  const [category, setCategory] = useState<AuditCategory | 'all'>('all');
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '200' });
      if (category !== 'all') params.set('category', category);
      const res = await apiClient.get<{ data: AuditEntry[] }>(`/audit?${params}`);
      setEntries(res.data.data);
    } catch (err) {
      setError(errorMessage(err, '读取审计日志失败'));
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck size={20} className="text-emerald-500" />
          <div>
            <h1 className="m-0 text-xl font-semibold text-slate-100">审计日志</h1>
            <p className="m-0 mt-0.5 text-xs text-slate-500">记录登录、安全与玩家操作的关键事件</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> 刷新
        </Button>
      </div>

      <TabBar tabs={CATEGORIES} active={category} onChange={(k) => setCategory(k as AuditCategory | 'all')} />

      {error && (
        <div className="rounded-md border border-red-800 bg-red-950/30 px-3 py-2 text-sm text-red-300">{error}</div>
      )}

      <div className="flex-1 overflow-auto rounded-md border border-slate-700">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-slate-800 text-xs text-slate-400">
            <tr>
              <th className="px-3 py-2 font-medium">时间</th>
              <th className="px-3 py-2 font-medium">事件</th>
              <th className="px-3 py-2 font-medium">详情</th>
              <th className="px-3 py-2 font-medium">来源</th>
              <th className="px-3 py-2 font-medium">结果</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700">
            {entries.map((entry) => (
              <tr key={entry.id} className="hover:bg-slate-800/50">
                <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-slate-500">
                  {entry.createdAt.replace('T', ' ').slice(0, 19)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-slate-200">{entry.action}</td>
                <td className="px-3 py-2 text-slate-400">{entry.detail || '—'}</td>
                <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-slate-500">{entry.ip || '—'}</td>
                <td className="px-3 py-2">
                  {entry.success ? (
                    <CheckCircle2 size={15} className="text-emerald-500" />
                  ) : (
                    <XCircle size={15} className="text-red-500" />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && entries.length === 0 && (
          <div className="py-12 text-center text-sm text-slate-500">暂无记录</div>
        )}
      </div>
    </div>
  );
}
