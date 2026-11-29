import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Shield,
  Plus,
  Trash2,
  Save,
  AlertCircle,
  RefreshCw,
  Users,
} from 'lucide-react';
import type {
  PermissionsConfigFields,
  PermissionsGroup,
} from '@unturned-manager/shared';
import { Card } from '../shared/Card.js';
import { InfoCard } from '../shared/InfoCard.js';
import { Button } from '../ui/button.js';
import { apiClient } from '../../api/client.js';
import { errorMessage } from '../../lib/utils.js';

interface PermissionsTabProps {
  serverId: string;
  onDirtyChange?: (dirty: boolean) => void;
}

const emptyGroup = (): PermissionsGroup => ({
  id: '',
  displayName: '',
  color: 'white',
  members: [],
  parentGroup: undefined,
  priority: 100,
  permissions: [],
});

/** 权限组编辑器——读取 Permissions.config.xml，编辑分组/成员/权限位并保存。 */
export function PermissionsTab({ serverId, onDirtyChange }: PermissionsTabProps) {
  const [fields, setFields] = useState<PermissionsConfigFields | null>(null);
  const [original, setOriginal] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<{
        data: { file: string; fields: PermissionsConfigFields; raw: string };
      }>(`/servers/${serverId}/ldm/permissions-config`);
      setFields(res.data.data.fields);
      setOriginal(JSON.stringify(res.data.data.fields));
      onDirtyChange?.(false);
    } catch (err) {
      setError(errorMessage(err, '读取权限配置失败'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverId]);

  const markDirty = (next: PermissionsConfigFields) => {
    setFields(next);
    onDirtyChange?.(JSON.stringify(next) !== original);
  };

  const updateGroup = (index: number, patch: Partial<PermissionsGroup>) => {
    if (!fields) return;
    const groups = fields.groups.map((g, i) => (i === index ? { ...g, ...patch } : g));
    markDirty({ ...fields, groups });
  };

  const addGroup = () => {
    if (!fields) return;
    markDirty({ ...fields, groups: [...fields.groups, emptyGroup()] });
  };

  const removeGroup = (index: number) => {
    if (!fields) return;
    markDirty({ ...fields, groups: fields.groups.filter((_, i) => i !== index) });
  };

  const save = async () => {
    if (!fields) return;
    setSaving(true);
    setError(null);
    try {
      await apiClient.put(`/servers/${serverId}/ldm/permissions-config`, fields);
      setOriginal(JSON.stringify(fields));
      onDirtyChange?.(false);
      toast.success('权限配置已保存，重启服务端后生效');
    } catch (err) {
      const msg = errorMessage(err, '保存失败');
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="text-sm text-slate-400 py-6 text-center">正在读取权限配置…</div>;
  }

  if (error && !fields) {
    return (
      <Card title="权限组编辑器">
        <div className="flex items-center gap-2 text-sm text-red-400">
          <AlertCircle size={15} /> {error}
        </div>
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => void load()}>
          <RefreshCw size={14} /> 重试
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <Card title="权限组编辑器">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm text-slate-400">
            共 {fields?.groups.length ?? 0} 个分组 · 默认组：{fields?.defaultGroup ?? '—'}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => void load()}>
              <RefreshCw size={14} /> 重新读取
            </Button>
            <Button size="sm" onClick={() => void save()} disabled={saving || original === JSON.stringify(fields)}>
              <Save size={14} /> {saving ? '保存中…' : '保存'}
            </Button>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-sm text-red-400 mb-3">
            <AlertCircle size={15} /> {error}
          </div>
        )}

        <div className="space-y-3">
          {fields?.groups.map((group, index) => (
            <div key={`${group.id}-${index}`} className="rounded-md border border-slate-700 bg-slate-950 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <Shield size={15} className="text-slate-400 shrink-0" />
                <input
                  value={group.id}
                  onChange={(e) => updateGroup(index, { id: e.target.value })}
                  placeholder="组标识（字母数字 . _ -）"
                  className="flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sm text-slate-100 font-mono"
                />
                <input
                  value={group.displayName}
                  onChange={(e) => updateGroup(index, { displayName: e.target.value })}
                  placeholder="显示名称"
                  className="w-32 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sm text-slate-100"
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeGroup(index)}
                  aria-label="删除分组"
                >
                  <Trash2 size={14} />
                </Button>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <label className="text-xs text-slate-500">颜色</label>
                <input
                  value={group.color}
                  onChange={(e) => updateGroup(index, { color: e.target.value })}
                  className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 font-mono"
                />
                <label className="text-xs text-slate-500 ml-2">优先级</label>
                <input
                  type="number"
                  value={group.priority}
                  onChange={(e) => updateGroup(index, { priority: Number(e.target.value) })}
                  className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                />
                <label className="text-xs text-slate-500 ml-2">继承组</label>
                <input
                  value={group.parentGroup ?? ''}
                  onChange={(e) => updateGroup(index, { parentGroup: e.target.value || undefined })}
                  placeholder="无"
                  className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 font-mono"
                />
              </div>
              <div>
                <div className="flex items-center gap-1 text-xs text-slate-500 mb-1">
                  <Users size={12} /> 成员 SteamID（每行一个，17 位数字）
                </div>
                <textarea
                  value={group.members.join('\n')}
                  onChange={(e) => updateGroup(index, {
                    members: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                  })}
                  rows={2}
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 font-mono"
                />
              </div>
              <div>
                <div className="text-xs text-slate-500 mb-1">权限节点（每行一个）</div>
                <textarea
                  value={group.permissions.join('\n')}
                  onChange={(e) => updateGroup(index, {
                    permissions: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                  })}
                  rows={2}
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 font-mono"
                />
              </div>
            </div>
          ))}
          {fields?.groups.length === 0 && (
            <div className="text-sm text-slate-500 py-4 text-center">还没有权限组，点「添加分组」开始</div>
          )}
        </div>

        <Button variant="secondary" size="sm" className="mt-3" onClick={addGroup}>
          <Plus size={14} /> 添加分组
        </Button>
      </Card>

      <InfoCard title="说明">
        <p className="text-xs leading-relaxed">
          权限组采用树形结构，每组可设置成员、权限节点、配色、继承关系与优先级。
          保存后需重启服务端才会生效；未在编辑器中出现的配置项会原样保留。
        </p>
      </InfoCard>
    </div>
  );
}
