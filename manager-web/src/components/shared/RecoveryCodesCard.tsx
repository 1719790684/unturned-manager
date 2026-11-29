import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { KeyRound, RefreshCw, Copy, Check } from 'lucide-react';
import { Card } from './Card.js';
import { Button } from '../ui/button.js';
import { PasswordInput } from './PasswordInput.js';
import { ConfirmDialog } from './ConfirmDialog.js';
import { apiClient } from '../../api/client.js';
import { errorMessage } from '../../lib/utils.js';

/**
 * 恢复码管理——忘记密码时的一次性登录凭证。
 * 明文只在生成时显示一次，之后服务端只保存哈希。
 */
export function RecoveryCodesCard() {
  const [count, setCount] = useState<number | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [current, setCurrent] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get<{ data: { count: number } }>('/auth/recovery-codes/count');
      setCount(res.data.data.count);
    } catch (err) {
      setError(errorMessage(err, '读取恢复码状态失败'));
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiClient.post<{ data: { codes: string[] } }>(
        '/auth/recovery-codes/generate',
        { current },
      );
      setCodes(res.data.data.codes);
      setCount(res.data.data.codes.length);
      setCurrent('');
      setConfirmOpen(false);
      toast.success('新恢复码已生成');
    } catch (err) {
      setError(errorMessage(err, '生成恢复码失败'));
    } finally {
      setBusy(false);
    }
  };

  const copyAll = async () => {
    if (!codes) return;
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('复制失败，请手动保存');
    }
  };

  return (
    <>
      <Card icon={KeyRound} title="恢复码">
        <div className="space-y-3">
          <p className="text-xs text-slate-400">
            忘记密码时可用恢复码登录并重设密码。每个码只能用一次，生成新的会使旧的全部失效。
          </p>

          <div className="flex items-center justify-between rounded-md border border-slate-700 px-3 py-2">
            <span className="text-sm text-slate-300">当前可用</span>
            <span className={`text-sm font-medium ${count === 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
              {count === null ? '读取中…' : count === 0 ? '未生成' : `${count} 个`}
            </span>
          </div>

          {error && <div className="text-xs text-red-400">{error}</div>}

          {codes === null ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmOpen(true)}
              className="gap-1"
            >
              <RefreshCw size={13} /> {count === 0 ? '生成恢复码' : '重新生成'}
            </Button>
          ) : (
            <div className="rounded-md border border-amber-700/50 bg-amber-950/30 p-3 space-y-2">
              <p className="text-xs text-amber-300">只显示这一次，请立即复制到安全的地方保存：</p>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-sm text-slate-100">
                {codes.map((c) => <div key={c}>{c}</div>)}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => void copyAll()} className="gap-1">
                  {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? '已复制' : '复制全部'}
                </Button>
                <Button size="sm" onClick={() => setCodes(null)}>我已保存</Button>
              </div>
            </div>
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title="生成恢复码"
        message="需要验证当前密码。生成后旧恢复码会全部失效，请确认已妥善保存新码。"
        confirmLabel="验证并生成"
        loading={busy}
        onConfirm={() => void generate()}
        onCancel={() => { setConfirmOpen(false); setCurrent(''); }}
      >
        <div className="mb-4 text-left">
          <PasswordInput
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            placeholder="当前密码"
            autoComplete="current-password"
          />
        </div>
      </ConfirmDialog>
    </>
  );
}
