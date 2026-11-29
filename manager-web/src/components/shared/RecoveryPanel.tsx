import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, KeyRound, ShieldCheck } from 'lucide-react';
import { Input } from '../ui/input.js';
import { Label } from '../ui/label.js';
import { Button } from '../ui/button.js';
import { PasswordInput } from './PasswordInput.js';
import { apiClient } from '../../api/client.js';
import { errorMessage } from '../../lib/utils.js';
import { useAuth } from '../../contexts/AuthContext.js';

interface RecoveryPanelProps {
  onBack: () => void;
}

/** 忘记密码找回面板——用一次性恢复码换取受限令牌，再重设密码并登录。 */
export function RecoveryPanel({ onBack }: RecoveryPanelProps) {
  const { completeRecovery } = useAuth();
  const [step, setStep] = useState<'code' | 'password'>('code');
  const [username, setUsername] = useState('admin');
  const [code, setCode] = useState('');
  const [recoveryToken, setRecoveryToken] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitCode = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiClient.post<{ data: { recoveryToken: string } }>(
        '/auth/login-with-recovery',
        { username: username.trim(), code: code.trim() },
      );
      setRecoveryToken(res.data.data.recoveryToken);
      setStep('password');
    } catch (err) {
      setError(errorMessage(err, '恢复码验证失败'));
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = async () => {
    if (newPass.length < 8) {
      setError('新密码至少 8 位');
      return;
    }
    if (newPass !== confirm) {
      setError('两次输入的新密码不一致');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await apiClient.post<{
        data: { accessToken: string; refreshToken: string };
      }>('/auth/reset-with-recovery', { recoveryToken, newPass, confirm });
      completeRecovery(username.trim(), res.data.data);
      toast.success('密码已重设，所有旧会话与恢复码已失效');
    } catch (err) {
      setError(errorMessage(err, '重设密码失败'));
      setRecoveryToken('');
      setStep('code');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex w-full flex-col gap-5">
      <div className="flex items-center gap-3">
        <KeyRound size={22} className="text-emerald-400" />
        <div>
          <h2 className="m-0 text-xl font-semibold text-slate-100">找回管理员密码</h2>
          <p className="m-0 mt-1 text-xs text-slate-400">
            {step === 'code'
              ? '输入你在系统设置里保存的一次性恢复码'
              : '恢复码已验证，请设置新密码'}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-700/50 bg-red-950/40 px-3 py-2 text-sm text-red-300" role="alert">
          {error}
        </div>
      )}

      {step === 'code' ? (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recovery-username" className="text-sm text-slate-200">用户名</Label>
            <Input
              id="recovery-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              className="h-10 rounded-lg text-sm"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recovery-code" className="text-sm text-slate-200">恢复码</Label>
            <Input
              id="recovery-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="XXXX-XXXX-XXXX"
              autoComplete="off"
              className="h-10 rounded-lg font-mono text-sm tracking-wider"
            />
            <p className="m-0 text-xs text-slate-500">
              每个恢复码只能用一次。若从未生成过恢复码，需要在服务器上执行重置脚本。
            </p>
          </div>
          <Button onClick={() => void submitCode()} disabled={busy || !code.trim()} className="h-10 w-full">
            {busy ? '验证中…' : '验证恢复码'}
          </Button>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recovery-newpass" className="text-sm text-slate-200">新密码</Label>
            <PasswordInput
              id="recovery-newpass"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              autoComplete="new-password"
              className="h-10 rounded-lg text-sm"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recovery-confirm" className="text-sm text-slate-200">确认新密码</Label>
            <PasswordInput
              id="recovery-confirm"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              className="h-10 rounded-lg text-sm"
            />
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-amber-700/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-300">
            <ShieldCheck size={15} className="mt-0.5 shrink-0" />
            重设后，所有恢复码与已登录会话都会立即失效，需要用新密码重新登录。
          </div>
          <Button onClick={() => void submitPassword()} disabled={busy} className="h-10 w-full">
            {busy ? '保存中…' : '重设密码并登录'}
          </Button>
        </>
      )}

      <button
        type="button"
        onClick={onBack}
        className="mx-auto flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
      >
        <ArrowLeft size={13} /> 返回登录
      </button>
    </div>
  );
}
