import { useState } from 'react';
import { toast } from 'sonner';
import {
  Archive,
  Plus,
  RotateCcw,
  Trash2,
  Download,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import type { BackupSummary } from '@unturned-manager/shared';
import { useRequireServer } from '../hooks/useRequireServer.js';
import { useServer } from '../hooks/useServer.js';
import { useBackups } from '../hooks/useBackups.js';
import { PageState } from '../components/shared/PageState.js';
import { NoInstanceGuide } from '../components/shared/NoInstanceGuide.js';
import { Button } from '../components/ui/button.js';
import { ConfirmDialog } from '../components/shared/ConfirmDialog.js';
import { formatSize, errorMessage } from '../lib/utils.js';

type PendingAction =
  | { kind: 'restore'; backup: BackupSummary }
  | { kind: 'remove'; backup: BackupSummary };

/** 存档备份页——创建、回滚、下载、删除备份。 */
export function BackupsPage() {
  const guard = useRequireServer();
  if (guard.status !== 'ready') {
    return <NoInstanceGuide reason={guard.status} />;
  }
  return <BackupsContent serverId={guard.serverId} />;
}

function BackupsContent({ serverId }: { serverId: string }) {
  const { servers } = useServer();
  const current = servers.find((s) => s.id === serverId);
  const isStopped = (current?.state ?? 'STOPPED') === 'STOPPED';
  const backups = useBackups(serverId);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleCreate = async () => {
    setCreating(true);
    try {
      await backups.create();
      toast.success('备份已创建');
    } catch (err) {
      toast.error(errorMessage(err, '创建备份失败'));
    } finally {
      setCreating(false);
    }
  };

  const handleConfirm = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      if (pending.kind === 'restore') {
        await backups.restore(pending.backup.id);
        toast.success('存档已恢复');
      } else {
        await backups.remove(pending.backup.id);
        toast.success('备份已删除');
      }
      setPending(null);
    } catch (err) {
      toast.error(errorMessage(err, '操作失败'));
    } finally {
      setBusy(false);
    }
  };

  const list = backups.data?.backups ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">存档备份</h1>
          <p className="text-sm text-slate-400 mt-1">
            最多保留 {backups.data?.keepLimit ?? 10} 份，超出后自动清理最旧的备份
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => void backups.refresh()}>
            <RefreshCw size={14} /> 刷新
          </Button>
          <Button size="sm" onClick={() => void handleCreate()} disabled={creating}>
            <Plus size={14} /> {creating ? '备份中…' : '创建备份'}
          </Button>
        </div>
      </div>

      {!isStopped && (
        <div className="flex items-center gap-2 rounded-md border border-amber-700 bg-amber-950/30 px-3 py-2 text-sm text-amber-300">
          <AlertCircle size={15} />
          服务端正在运行——此时备份可能不含最新数据，恢复前需要先停止服务端。
        </div>
      )}

      <PageState
        loading={backups.loading}
        error={backups.error}
        empty={list.length === 0}
        emptyText="还没有备份，点「创建备份」保存当前存档"
        emptyIcon={Archive}
        onRetry={() => void backups.refresh()}
      >
        <div className="space-y-2">
          {list.map((backup) => (
            <div
              key={backup.id}
              className="flex items-center gap-3 rounded-md border border-slate-700 bg-slate-900 px-4 py-3"
            >
              <Archive size={18} className="text-slate-400 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-sm text-slate-200 font-mono truncate">{backup.id}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {new Date(backup.createdAt).toLocaleString('zh-CN')} · {formatSize(backup.sizeBytes)}
                  {backup.capturedWhileRunning && ' · 运行中备份'}
                </div>
              </div>
              <a
                href={backups.downloadUrl(backup.id)}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
              >
                <Download size={14} /> 下载
              </a>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPending({ kind: 'restore', backup })}
                disabled={!isStopped}
                title={isStopped ? '恢复此备份' : '请先停止服务端'}
              >
                <RotateCcw size={14} /> 恢复
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPending({ kind: 'remove', backup })}
              >
                <Trash2 size={14} /> 删除
              </Button>
            </div>
          ))}
        </div>
      </PageState>

      <ConfirmDialog
        open={pending !== null}
        title={pending?.kind === 'restore' ? '恢复存档确认' : '删除备份确认'}
        message={
          pending?.kind === 'restore'
            ? `将用 ${pending.backup.id} 覆盖当前存档，覆盖后无法撤销。确认恢复？`
            : `将删除备份 ${pending?.backup.id ?? ''}，删除后无法找回。确认删除？`
        }
        confirmLabel={pending?.kind === 'restore' ? '确认恢复' : '确认删除'}
        variant="danger"
        icon={pending?.kind === 'restore' ? RotateCcw : Trash2}
        loading={busy}
        onConfirm={() => void handleConfirm()}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
