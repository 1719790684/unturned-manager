import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Settings, Save, RefreshCw, AlertCircle } from 'lucide-react';
import type {
  RocketConfigFields,
  RocketUnturnedConfigFields,
} from '@unturned-manager/shared';
import { Card } from '../shared/Card.js';
import { ConfigToggle } from '../shared/ConfigToggle.js';
import { Button } from '../ui/button.js';
import { LdmAboutCard } from './LdmAboutCard.js';
import { apiClient } from '../../api/client.js';
import { errorMessage } from '../../lib/utils.js';

interface FrameworkConfigTabProps {
  serverId: string;
  onDirtyChange?: (dirty: boolean) => void;
}

type FieldValue = string | number | boolean;
type FieldKey = keyof RocketConfigFields | keyof RocketUnturnedConfigFields;

const DEFAULT_ROCKET: RocketConfigFields = {
  languageCode: 'en',
  maxFrames: 60,
  automaticShutdownEnabled: false,
  automaticShutdownInterval: 86400,
  webPermissionsEnabled: false,
  webPermissionsUrl: '',
  webPermissionsInterval: 180,
  webConfigurationsEnabled: false,
  webConfigurationsUrl: '',
};

const DEFAULT_UNTURNED: RocketUnturnedConfigFields = {
  automaticSaveEnabled: true,
  automaticSaveInterval: 1800,
  characterNameValidation: false,
  characterNameValidationRule: '([\\x00-\\AA]|[\\w_\\ \\.\\+\\-])+',
  logSuspiciousPlayerMovement: true,
  enableItemBlacklist: false,
  enableItemSpawnLimit: false,
  maxSpawnAmount: 10,
  enableVehicleBlacklist: false,
};

/** 框架配置 Tab——编辑 Rocket.config.xml 与 Rocket.Unturned.config.xml 的结构化字段。 */
export function FrameworkConfigTab({ serverId, onDirtyChange }: FrameworkConfigTabProps) {
  const [rocket, setRocket] = useState<RocketConfigFields>(DEFAULT_ROCKET);
  const [unturned, setUnturned] = useState<RocketUnturnedConfigFields>(DEFAULT_UNTURNED);
  const [rocketOriginal, setRocketOriginal] = useState('');
  const [unturnedOriginal, setUnturnedOriginal] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<'rocket' | 'unturned' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [r1, r2] = await Promise.all([
        apiClient.get<{ data: { fields: RocketConfigFields } }>(`/servers/${serverId}/ldm/rocket-config`),
        apiClient.get<{ data: { fields: RocketUnturnedConfigFields } }>(`/servers/${serverId}/ldm/rocket-unturned-config`),
      ]);
      const rocketFields = { ...DEFAULT_ROCKET, ...r1.data.data.fields };
      const unturnedFields = { ...DEFAULT_UNTURNED, ...r2.data.data.fields };
      setRocket(rocketFields);
      setUnturned(unturnedFields);
      setRocketOriginal(JSON.stringify(rocketFields));
      setUnturnedOriginal(JSON.stringify(unturnedFields));
      onDirtyChange?.(false);
    } catch (err) {
      setError(errorMessage(err, '读取框架配置失败'));
    } finally {
      setLoading(false);
    }
  }, [serverId, onDirtyChange]);

  useEffect(() => {
    void load();
  }, [load]);

  const change = (
    target: 'rocket' | 'unturned',
    key: FieldKey,
    value: FieldValue,
  ) => {
    if (target === 'rocket') {
      const next = { ...rocket, [key]: value } as RocketConfigFields;
      setRocket(next);
      onDirtyChange?.(JSON.stringify(next) !== rocketOriginal || JSON.stringify(unturned) !== unturnedOriginal);
    } else {
      const next = { ...unturned, [key]: value } as RocketUnturnedConfigFields;
      setUnturned(next);
      onDirtyChange?.(JSON.stringify(rocket) !== rocketOriginal || JSON.stringify(next) !== unturnedOriginal);
    }
  };

  const save = async (target: 'rocket' | 'unturned') => {
    setSaving(target);
    setError(null);
    try {
      if (target === 'rocket') {
        await apiClient.put(`/servers/${serverId}/ldm/rocket-config`, rocket);
        setRocketOriginal(JSON.stringify(rocket));
      } else {
        await apiClient.put(`/servers/${serverId}/ldm/rocket-unturned-config`, unturned);
        setUnturnedOriginal(JSON.stringify(unturned));
      }
      onDirtyChange?.(JSON.stringify(rocket) !== rocketOriginal || JSON.stringify(unturned) !== unturnedOriginal);
      toast.success('配置已保存，重启服务端后生效');
    } catch (err) {
      const msg = errorMessage(err, '保存配置失败');
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(null);
    }
  };

  const numberField = (
    target: 'rocket' | 'unturned',
    key: FieldKey,
    label: string,
    value: number,
    min: number,
    hint?: string,
  ) => (
    <label key={key} className="block">
      <span className="text-xs text-slate-400">{label}</span>
      <input
        type="number"
        min={min}
        value={value}
        onChange={(e) => change(target, key, Number(e.target.value))}
        className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100"
      />
      {hint && <span className="block text-xs text-slate-500 mt-1">{hint}</span>}
    </label>
  );

  const textField = (
    target: 'rocket' | 'unturned',
    key: FieldKey,
    label: string,
    value: string,
    hint?: string,
  ) => (
    <label key={key} className="block">
      <span className="text-xs text-slate-400">{label}</span>
      <input
        value={value}
        onChange={(e) => change(target, key, e.target.value)}
        className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100"
      />
      {hint && <span className="block text-xs text-slate-500 mt-1">{hint}</span>}
    </label>
  );

  if (loading) {
    return <div className="text-sm text-slate-400 py-6 text-center">正在读取框架配置…</div>;
  }

  return (
    <div className="space-y-3">
      <LdmAboutCard serverId={serverId} />

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-red-800 bg-red-950/30 px-3 py-2 text-sm text-red-300">
          <AlertCircle size={15} /> {error}
        </div>
      )}

      <Card title="Rocket 核心配置">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {textField('rocket', 'languageCode', '语言代码', rocket.languageCode, '如 en / zh-CN')}
          {numberField('rocket', 'maxFrames', '最大帧预算', rocket.maxFrames, 60)}
          <div className="flex items-center justify-between rounded-md border border-slate-700 px-3 py-2">
            <span className="text-sm text-slate-300">定时自动关服</span>
            <ConfigToggle
              label=""
              checked={rocket.automaticShutdownEnabled}
              onChange={(v) => change('rocket', 'automaticShutdownEnabled', v)}
            />
          </div>
          {numberField('rocket', 'automaticShutdownInterval', '自动关服间隔（秒）', rocket.automaticShutdownInterval, 60)}
          <div className="flex items-center justify-between rounded-md border border-slate-700 px-3 py-2">
            <span className="text-sm text-slate-300">启用远程权限同步</span>
            <ConfigToggle
              label=""
              checked={rocket.webPermissionsEnabled}
              onChange={(v) => change('rocket', 'webPermissionsEnabled', v)}
            />
          </div>
          {textField('rocket', 'webPermissionsUrl', '权限同步地址', rocket.webPermissionsUrl)}
          {numberField('rocket', 'webPermissionsInterval', '权限同步间隔（秒）', rocket.webPermissionsInterval, 1)}
          <div className="flex items-center justify-between rounded-md border border-slate-700 px-3 py-2">
            <span className="text-sm text-slate-300">启用远程配置同步</span>
            <ConfigToggle
              label=""
              checked={rocket.webConfigurationsEnabled}
              onChange={(v) => change('rocket', 'webConfigurationsEnabled', v)}
            />
          </div>
          {textField('rocket', 'webConfigurationsUrl', '配置同步地址', rocket.webConfigurationsUrl)}
        </div>
        <div className="flex items-center justify-end gap-2 mt-4">
          <Button variant="ghost" size="sm" onClick={() => void load()}>
            <RefreshCw size={14} /> 重新读取
          </Button>
          <Button size="sm" onClick={() => void save('rocket')} disabled={saving !== null || JSON.stringify(rocket) === rocketOriginal}>
            <Save size={14} /> {saving === 'rocket' ? '保存中…' : '保存'}
          </Button>
        </div>
      </Card>

      <Card title="Unturned 服务端配置">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="flex items-center justify-between rounded-md border border-slate-700 px-3 py-2">
            <span className="text-sm text-slate-300">自动存档</span>
            <ConfigToggle
              label=""
              checked={unturned.automaticSaveEnabled}
              onChange={(v) => change('unturned', 'automaticSaveEnabled', v)}
            />
          </div>
          {numberField('unturned', 'automaticSaveInterval', '自动存档间隔（秒）', unturned.automaticSaveInterval, 60)}
          <div className="flex items-center justify-between rounded-md border border-slate-700 px-3 py-2">
            <span className="text-sm text-slate-300">角色名校验</span>
            <ConfigToggle
              label=""
              checked={unturned.characterNameValidation}
              onChange={(v) => change('unturned', 'characterNameValidation', v)}
            />
          </div>
          {textField('unturned', 'characterNameValidationRule', '角色名允许规则（正则）', unturned.characterNameValidationRule)}
          <div className="flex items-center justify-between rounded-md border border-slate-700 px-3 py-2">
            <span className="text-sm text-slate-300">记录可疑移动</span>
            <ConfigToggle
              label=""
              checked={unturned.logSuspiciousPlayerMovement}
              onChange={(v) => change('unturned', 'logSuspiciousPlayerMovement', v)}
            />
          </div>
          <div className="flex items-center justify-between rounded-md border border-slate-700 px-3 py-2">
            <span className="text-sm text-slate-300">启用物品黑名单</span>
            <ConfigToggle
              label=""
              checked={unturned.enableItemBlacklist}
              onChange={(v) => change('unturned', 'enableItemBlacklist', v)}
            />
          </div>
          <div className="flex items-center justify-between rounded-md border border-slate-700 px-3 py-2">
            <span className="text-sm text-slate-300">启用物品数量限制</span>
            <ConfigToggle
              label=""
              checked={unturned.enableItemSpawnLimit}
              onChange={(v) => change('unturned', 'enableItemSpawnLimit', v)}
            />
          </div>
          {numberField('unturned', 'maxSpawnAmount', '单个物品最大数量', unturned.maxSpawnAmount, 1)}
          <div className="flex items-center justify-between rounded-md border border-slate-700 px-3 py-2">
            <span className="text-sm text-slate-300">启用载具黑名单</span>
            <ConfigToggle
              label=""
              checked={unturned.enableVehicleBlacklist}
              onChange={(v) => change('unturned', 'enableVehicleBlacklist', v)}
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 mt-4">
          <Button variant="ghost" size="sm" onClick={() => void load()}>
            <RefreshCw size={14} /> 重新读取
          </Button>
          <Button size="sm" onClick={() => void save('unturned')} disabled={saving !== null || JSON.stringify(unturned) === unturnedOriginal}>
            <Save size={14} /> {saving === 'unturned' ? '保存中…' : '保存'}
          </Button>
        </div>
      </Card>

      <p className="text-xs text-slate-500 flex items-center gap-1">
        <Settings size={12} />
        配置保存在服务端配置文件中，修改后需重启服务端才会生效；未在编辑器中出现的配置项会原样保留。
      </p>
    </div>
  );
}
