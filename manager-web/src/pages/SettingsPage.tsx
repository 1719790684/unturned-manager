import { useState, useEffect } from 'react';
import {
  Shield, Key, Globe, FileText, Wrench, Network, Loader2,
  CheckCircle2, XCircle, AlertCircle, Save, Check, Trash2,
} from 'lucide-react';
import { Button } from '../components/ui/button.js';
import { Input } from '../components/ui/input.js';
import { PasswordInput } from '../components/shared/PasswordInput.js';
import { Card } from '../components/shared/Card.js';
import { StaggerContainer } from '../components/shared/StaggerContainer.js';
import { apiClient } from '../api/client.js';
import { useTheme, THEMES } from '../contexts/ThemeContext.js';
import { useNavigate } from 'react-router-dom';
import { RecoveryCodesCard } from '../components/shared/RecoveryCodesCard.js';
import { SessionsCard } from '../components/shared/SessionsCard.js';
import { errorMessage } from '../lib/utils.js';

/**
 * Settings 页面——Figma 23:19917 🎨 System Settings。
 *
 * 4 张设置卡片：账户安全 / 安全配置 / 网页设置 / 面板日志。
 */
export function SettingsPage() {
  const { theme, setTheme, motion, setMotion } = useTheme();
  const navigate = useNavigate();
  const [passwordForm, setPasswordForm] = useState({ current: '', newPass: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Steam WebAPI Key
  const [webApiKey, setWebApiKey] = useState('');
  const [webApiKeyExists, setWebApiKeyExists] = useState(false);
  const [keyLoading, setKeyLoading] = useState(false);
  const [keySaving, setKeySaving] = useState(false);
  const [keySaved, setKeySaved] = useState(false);

  // Steam mod 下载诊断
  const [testRunning, setTestRunning] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [testResult, setTestResult] = useState<any>(null);
  // 安全状态（真实数据）
  const [security, setSecurity] = useState<{
    accessTokenMinutes: number; refreshTokenDays: number;
    passwordHash: string; recoveryCodesRemaining: number;
    credentialRedaction: boolean;
  } | null>(null);
  // 默认页面（本地偏好）
  const [defaultPage, setDefaultPage] = useState(() => localStorage.getItem('default-page') || '/');


  /** 加载 WebAPI Key 配置状态 */
  const fetchKeyStatus = async () => {
    setKeyLoading(true);
    try {
      const res = await apiClient.get('/settings/webapi-key');
      setWebApiKeyExists(res.data.data?.exists ?? false);
    } catch { /* ignore */ }
    finally { setKeyLoading(false); }
  };

  useEffect(() => {
    fetchKeyStatus();
    void apiClient.get('/settings/security-status')
      .then((res) => setSecurity(res.data.data))
      .catch(() => undefined);
  }, []);

  /** 保存 WebAPI Key */
  const handleSaveKey = async () => {
    if (!webApiKey.trim() || webApiKey.trim().length < 32) {
      setError('Steam WebAPI Key 至少需要 32 个字符');
      return;
    }
    setKeySaving(true); setError(null);
    try {
      await apiClient.post('/settings/webapi-key', { apiKey: webApiKey.trim() });
      setWebApiKeyExists(true);
      setWebApiKey('');
      setKeySaved(true);
      setTimeout(() => setKeySaved(false), 2000);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg ?? '保存 WebAPI Key 失败');
    } finally { setKeySaving(false); }
  };

  /** 删除 WebAPI Key */
  const handleDeleteKey = async () => {
    setKeySaving(true); setError(null);
    try {
      await apiClient.delete('/settings/webapi-key');
      setWebApiKeyExists(false);
      setKeySaved(true);
      setTimeout(() => setKeySaved(false), 2000);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg ?? '删除 WebAPI Key 失败');
    } finally { setKeySaving(false); }
  };

  /** 触发 Steam mod 下载诊断 */
  const handleTestModDownload = async () => {
    setTestRunning(true);
    setTestResult(null);
    try {
      const res = await apiClient.post('/system/test-mod-download');
      setTestResult(res.data.data);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg ?? '诊断请求失败');
    } finally {
      setTestRunning(false);
    }
  };

  const handleChangePassword = async () => {
    if (passwordForm.newPass !== passwordForm.confirm) {
      setError('两次输入的新密码不一致');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiClient.post('/auth/change-password', {
        current: passwordForm.current,
        newPass: passwordForm.newPass,
        confirm: passwordForm.confirm,
      });
      setSaved(true);
      setPasswordForm({ current: '', newPass: '', confirm: '' });
      setTimeout(() => setSaved(false), 2000);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg ?? '修改密码失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full gap-4 overflow-auto">
      <h1 className="text-2xl font-semibold" style={{ color: '#F1F5FB' }}>系统设置</h1>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-lg text-xs"
          style={{ backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#EF4444' }}>
          <AlertCircle size={14} /> {error}
        </div>
      )}

      {saved && (
        <div className="flex items-center gap-2 p-3 rounded-lg text-xs"
          style={{ backgroundColor: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', color: '#22C55E' }}>
          <Check size={14} /> 设置已保存
        </div>
      )}

      <StaggerContainer
        className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 content-start"
        childClassNames={["", "", "", "", "md:col-span-2"]}
      >
        {/* 账户安全 */}
        <Card icon={Key} title="账户安全">
          <div className="space-y-3">
            {[
              ['current', '当前密码'],
              ['newPass', '新密码'],
              ['confirm', '确认新密码'],
            ].map(([key, label]) => (
              <label key={key as string} className="block">
                <span className="text-xs" style={{ color: '#64748B' }}>{label as string}</span>
                <PasswordInput
                  value={String(passwordForm[key as keyof typeof passwordForm] ?? '')}
                  onChange={(e) => setPasswordForm((prev) => ({ ...prev, [key as string]: e.target.value }))}
                  className="mt-1 h-8 text-sm"
                />
              </label>
            ))}
            <Button onClick={handleChangePassword} disabled={saving}
              className="h-7 text-xs" style={{ backgroundColor: '#22C55E', color: '#fff' }}>
              <Save size={12} className="mr-1" /> {saving ? '保存中...' : '修改密码'}
            </Button>
          </div>
        </Card>

        {/* 安全配置——展示面板真实生效的安全参数 */}
        <Card icon={Shield} title="安全配置">
          <div className="space-y-2 text-sm" style={{ color: '#94A3B8' }}>
            <div className="flex items-center justify-between">
              <span>登录有效期</span>
              <span style={{ color: '#F1F5FB' }}>{security ? `${security.accessTokenMinutes} 分钟` : '读取中…'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>免登录有效期</span>
              <span style={{ color: '#F1F5FB' }}>{security ? `${security.refreshTokenDays} 天` : '读取中…'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>密码存储方式</span>
              <span style={{ color: '#F1F5FB' }}>{security?.passwordHash ?? '读取中…'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>恢复码剩余</span>
              <span style={{ color: '#F1F5FB' }}>{security ? `${security.recoveryCodesRemaining} 个` : '读取中…'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>敏感信息脱敏</span>
              <span style={{ color: '#22C55E' }}>{security?.credentialRedaction ? '已启用' : '读取中…'}</span>
            </div>
            <p className="text-xs pt-1" style={{ color: '#64748B' }}>
              恢复码可在忘记密码时自助重设，在下方「恢复码」卡片中管理。
            </p>
          </div>
        </Card>

        {/* 网页设置 */}
        <Card icon={Globe} title="网页设置">
          <div className="space-y-2 text-sm" style={{ color: '#94A3B8' }}>
            <div className="flex flex-col gap-2">
              <span>主题</span>
              <div className="flex gap-2 flex-wrap">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTheme(t.id)}
                    data-testid={`theme-option-${t.id}`}
                    aria-pressed={theme === t.id}
                    className="px-3 py-2 rounded-md border text-left transition-colors"
                    style={{
                      borderColor: theme === t.id ? '#22C55E' : '#334059',
                      backgroundColor: theme === t.id ? 'rgba(34,197,94,0.12)' : 'transparent',
                      color: theme === t.id ? '#4ADE80' : '#94A3B8',
                    }}
                  >
                    <span className="block font-medium">{t.name}</span>
                    <span className="block text-xs" style={{ color: '#64748B' }}>{t.description}</span>
                    <span className="block text-xs mt-1" style={{ color: theme === t.id ? '#4ADE80' : '#475569' }}>
                      {t.traits.join(' · ')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span>界面动效</span>
              <button
                type="button"
                onClick={() => setMotion(!motion)}
                data-testid="motion-toggle"
                aria-pressed={motion}
                className="px-3 py-1 rounded border text-xs"
                style={{
                  borderColor: motion ? '#22C55E' : '#334059',
                  color: motion ? '#4ADE80' : '#94A3B8',
                }}
              >
                {motion ? '已开启' : '已关闭'}
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span>语言</span>
              <span style={{ color: '#64748B' }}>中文（固定）</span>
            </div>
            <div className="flex items-center justify-between">
              <span>登录后进入</span>
              <select
                value={defaultPage}
                onChange={(e) => { setDefaultPage(e.target.value); localStorage.setItem('default-page', e.target.value); }}
                className="rounded border px-2 py-1 text-xs"
                style={{ backgroundColor: '#0F172A', borderColor: '#334059', color: '#F1F5FB' }}
                aria-label="默认页面"
              >
                <option value="/">仪表盘</option>
                <option value="/server-setup">服务器</option>
                <option value="/console">控制台</option>
                <option value="/config">配置</option>
                <option value="/players">玩家</option>
              </select>
            </div>
          </div>
        </Card>

        {/* 面板日志——跳转到日志中心查看真实历史 */}
        <Card icon={FileText} title="面板日志">
          <div className="space-y-2 text-sm" style={{ color: '#94A3B8' }}>
            <p className="text-xs m-0">
              面板运行日志与游戏日志已统一归档到日志中心，支持按分类查看、日期切换与关键词搜索。
            </p>
            <Button variant="secondary" size="sm" onClick={() => navigate('/logs')} className="gap-1">
              <FileText size={12} /> 打开日志中心
            </Button>
          </div>
        </Card>

        {/* 恢复码——忘记密码时的自助找回 */}
        <RecoveryCodesCard />

        {/* 登录会话管理 */}
        <SessionsCard />

        {/* Steam WebAPI Key — 模组页面依赖此项 */}
        <Card icon={Wrench} title="Steam WebAPI Key">
          <div className="space-y-3">
            <p className="text-xs" style={{ color: '#94A3B8' }}>
              用于从 Steam 创意工坊获取 Mod 元数据（名称、作者、预览图等）。
              {!webApiKeyExists && (
                <span style={{ color: '#F59E0B' }}> 未配置——模组页面将无法浏览创意工坊。</span>
              )}
            </p>

            {keyLoading ? (
              <span className="text-xs text-slate-500">加载中...</span>
            ) : webApiKeyExists ? (
              <div className="flex items-center gap-3">
                <span className="text-sm" style={{ color: '#22C55E' }}>✓ 已配置</span>
                <Button onClick={handleDeleteKey} disabled={keySaving} variant="outline" size="sm"
                  className="h-7 text-xs gap-1 text-red-500 border-red-500/30">
                  <Trash2 size={12} /> 删除
                </Button>
                {keySaved && <span className="text-xs text-emerald-500"><Check size={12} className="inline" /> 已更新</span>}
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <Input
                  value={webApiKey}
                  onChange={(e) => setWebApiKey(e.target.value)}
                  placeholder="粘贴 Steam WebAPI Key（32 位 hex）"
                  className="flex-1 h-8 text-sm"
                  style={{ backgroundColor: '#0F172A', borderColor: '#334059', color: '#F1F5FB' }}
                />
                <Button onClick={handleSaveKey} disabled={keySaving || webApiKey.trim().length < 32}
                  size="sm" className="h-8 text-xs gap-1 bg-emerald-500 text-white">
                  <Save size={12} /> 保存
                </Button>
              </div>
            )}

            <p className="text-xs" style={{ color: '#64748B' }}>
              在{' '}
              <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noopener noreferrer"
                className="underline" style={{ color: '#3B82F6' }}>
                steamcommunity.com/dev/apikey
              </a>{' '}
              免费申请（需要 Steam 账号，任意域名均可）。密钥存储在服务端加密保存。
            </p>
          </div>
        </Card>

        {/* Steam mod 下载诊断——TCP 层探活（api + content CDN）+ SteamCMD 状态 */}
        <Card icon={Network} title="Steam mod 下载测试">
          <div className="space-y-3">
            <p className="text-xs" style={{ color: '#94A3B8' }}>
              一键测试服务器下载 Steam mod 的网络连通性。如果无法下载，去模组页面顶部看手动安装说明。
            </p>
            <Button onClick={handleTestModDownload} disabled={testRunning}
              size="sm" className="h-8 text-xs gap-1"
              style={{ backgroundColor: '#22C55E', color: '#fff' }}>
              {testRunning
                ? <><Loader2 size={12} className="animate-spin mr-1" /> 测试中...</>
                : '运行诊断'}
            </Button>

            {testResult && (
              <div className="space-y-2 pt-2 border-t" style={{ borderColor: '#334059' }}>
                <TestRow
                  label="API 域名 (api.steampowered.com)"
                  ok={testResult.network?.apiSteampowered?.ok}
                  detail={testResult.network?.apiSteampowered}
                />
                <TestRow
                  label="内容 CDN (steamcontent.com)"
                  ok={testResult.network?.steamcontent?.ok}
                  detail={testResult.network?.steamcontent}
                />
                <div className="flex items-center gap-2 text-xs" style={{ color: '#94A3B8' }}>
                  {testResult.steamcmd?.installed
                    ? <CheckCircle2 size={12} style={{ color: '#22C55E' }} />
                    : <XCircle size={12} style={{ color: '#EF4444' }} />}
                  <span>SteamCMD:&nbsp;</span>
                  <span style={{ color: '#F1F5FB' }}>
                    {testResult.steamcmd?.installed
                      ? `已安装 (${testResult.steamcmd.version || '未知版本'})`
                      : '未安装'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </Card>
      </StaggerContainer>
    </div>
  );
}

/** 诊断单行结果——网络探活项目用 */
function TestRow({ label, ok, detail }: {
  label: string;
  ok?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  detail?: any;
}) {
  return (
    <div className="flex items-center gap-2 text-xs" style={{ color: '#94A3B8' }}>
      {ok
        ? <CheckCircle2 size={12} style={{ color: '#22C55E' }} />
        : <XCircle size={12} style={{ color: '#EF4444' }} />}
      <span>{label}</span>
      {detail && (
        <span style={{ color: ok ? '#22C55E' : '#EF4444' }}>
          {ok ? `通 (${detail.latencyMs}ms)` : `失败: ${detail.error}`}
        </span>
      )}
    </div>
  );
}
