import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Monitor, Trash2, LogOut } from 'lucide-react';
import type { AuthSessionInfo } from '@unturned-manager/shared';
import { Card } from './Card.js';
import { Button } from '../ui/button.js';
import { apiClient } from '../../api/client.js';
import { getTokenJti } from '../../api/client.js';
import { errorMessage } from '../../lib/utils.js';

/** 登录会话管理——查看并撤销已登录的设备会话。 */
export function SessionsCard() {
  const [sessions, setSessions] = useState<AuthSessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentJti = (() => {
    const token = localStorage.getItem('refreshToken');
    return token ? getTokenJti(token) ?? '' : '';
  })();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<{ data: AuthSessionInfo[] }>(
        `/auth/sessions?current=${encodeURIComponent(currentJti)}`,
      );
      setSessions(res.data.data);
    } catch (err) {
      setError(errorMessage(err, '读取会话列表失败'));
    } finally {
      setLoading(false);
    }
  }, [currentJti]);

  useEffect(() => { void load(); }, [load]);

  const revoke = async (jti: string) => {
    setBusy(true);
    try {
      await apiClient.post('/auth/sessions/revoke', { jti });
      toast.success('会话已撤销');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, '撤销会话失败'));
    } finally {
      setBusy(false);
    }
  };

  const revokeOthers = async () => {
    setBusy(true);
    try {
      const res = await apiClient.post<{ data: { count: number } }>(
        '/auth/sessions/revoke-others',
        { jti: currentJti },
      );
      toast.success(`已撤销 ${res.data.data.count} 个其他会话`);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, '撤销会话失败'));
    } finally {
      setBusy(false);
    }
  };

  const activeCount = sessions.filter((s) => !s.revoked && s.expiresAt > new Date().toISOString()).length;

  return (
    <Card icon={Monitor} title="登录会话">
      <div className="space-y-3">
        <p className="m-0 text-xs text-slate-400">
          当前有 <span className="text-slate-100">{activeCount}</span> 个有效会话。撤销后对应设备需要重新登录。
        </p>
        {error && <div className="text-xs text-red-400">{error}</div>}
        {loading ? (
          <div className="text-xs text-slate-500">加载中…</div>
        ) : sessions.length === 0 ? (
          <div className="text-xs text-slate-500">暂无会话记录</div>
        ) : (
          <div className="max-h-40 space-y-1.5 overflow-auto">
            {sessions.map((s) => {
              const expired = s.expiresAt <= new Date().toISOString();
              return (
                <div
                  key={s.jti}
                  className="flex items-center gap-2 rounded border border-slate-700 px-2 py-1.5 text-xs"
                >
                  <Monitor size={13} className="shrink-0 text-slate-500" />
                  <div className="min-w-0 flex-1">
                    <div className="text-slate-300">
                      {s.current ? '当前设备' : s.jti.slice(0, 8)}
                      {s.current && <span className="ml-1 text-emerald-400">· 本机</span>}
                    </div>
                    <div className="font-mono text-[10px] text-slate-500">
                      创建 {s.createdAt.replace('T', ' ').slice(0, 16)}
                    </div>
                  </div>
                  <span className={`shrink-0 ${s.revoked || expired ? 'text-slate-600' : 'text-emerald-400'}`}>
                    {s.revoked ? '已撤销' : expired ? '已过期' : '有效'}
                  </span>
                  {!s.revoked && !s.current && (
                    <button
                      type="button"
                      onClick={() => void revoke(s.jti)}
                      disabled={busy}
                      title="撤销此会话"
                      className="shrink-0 rounded p-1 text-slate-500 hover:text-red-400"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void revokeOthers()}
          disabled={busy || activeCount <= 1}
          className="gap-1"
        >
          <LogOut size={12} /> 退出其他所有设备
        </Button>
      </div>
    </Card>
  );
}
