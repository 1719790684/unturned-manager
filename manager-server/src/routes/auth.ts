import { Router } from 'express';
import { z } from 'zod';
import type { IAuthService } from '@unturned-manager/shared';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { authenticateToken } from '../middleware/auth.js';
import { LoginLimiter } from '../modules/auth/LoginLimiter.js';
import type { IAuditService } from '@unturned-manager/shared';

const LoginSchema = z.object({
  username: z.string().min(1, '用户名不能为空'),
  password: z.string().min(1, '密码不能为空'),
});

const RefreshSchema = z.object({
  refreshToken: z.string().min(1, 'refreshToken 不能为空'),
});

const LogoutSchema = z.object({
  refreshJti: z.string().optional(),
});

const ChangePasswordSchema = z.object({
  current: z.string().min(1, '当前密码不能为空'),
  newPass: z.string().min(8, '新密码至少 8 位'),
  confirm: z.string().min(1, '确认密码不能为空'),
}).refine((d) => d.newPass === d.confirm, {
  message: '两次输入的新密码不一致',
  path: ['confirm'],
});

export function createAuthRouter(authService: IAuthService, auditService: IAuditService): Router {
  const router = Router();
  const loginLimiter = new LoginLimiter();

  router.post(
    '/login',
    validate(LoginSchema),
    asyncHandler(async (req, res) => {
      const { username, password } = req.body as { username: string; password: string };
      // 按来源 IP 限流——连续失败达到阈值后临时锁定
      const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
      loginLimiter.check(clientKey);
      try {
        const tokens = await authService.login(username, password);
        loginLimiter.clear(clientKey);
        auditService.record({ category: 'auth', action: '登录成功', detail: `用户 ${username}`, ip: clientKey });
        res.json({ data: tokens });
      } catch (err) {
        loginLimiter.recordFailure(clientKey);
        auditService.record({ category: 'auth', action: '登录失败', detail: `用户 ${username}`, ip: clientKey, success: false });
        throw err;
      }
    }),
  );

  router.post(
    '/refresh',
    validate(RefreshSchema),
    asyncHandler(async (req, res) => {
      const { refreshToken } = req.body as { refreshToken: string };
      const tokens = await authService.refresh(refreshToken);
      res.json({ data: tokens });
    }),
  );

  router.post(
    '/logout',
    authenticateToken,
    validate(LogoutSchema),
    asyncHandler(async (req, res) => {
      const { refreshJti } = req.body as { refreshJti?: string };
      const user = (req as unknown as { user: { userId: number } }).user;
      if (refreshJti) {
        await authService.logout(refreshJti, user.userId);
      }
      res.json({ data: { message: '已注销' } });
    }),
  );

  // 修改密码（SettingsPage Card 1 使用）
  // Phase 0 先在 AuthService 上做扩展
  router.post(
    '/change-password',
    authenticateToken,
    validate(ChangePasswordSchema),
    asyncHandler(async (req, res) => {
      const user = (req as unknown as { user?: { userId: number } }).user;
      if (!user) {
        res.status(401).json({ error: { code: 'unauthorized', message: '未认证' } });
        return;
      }
      const body = req.body as { current: string; newPass: string };
      await authService.changePassword(user.userId, body.current, body.newPass);
      auditService.record({ category: 'security', action: '修改密码', detail: `用户 ID ${user.userId}`, ip: req.ip });
      res.json({ data: { message: '密码已更新' } });
    }),
  );

  // ── 恢复码：忘记密码时自助找回 ──────────────────────────

  const RecoveryCodeSchema = z.object({
    username: z.string().min(1, '用户名不能为空'),
    code: z.string().min(1, '恢复码不能为空'),
  });

  const ResetWithRecoverySchema = z.object({
    recoveryToken: z.string().min(1, '恢复令牌不能为空'),
    newPass: z.string().min(8, '新密码至少 8 位'),
    confirm: z.string().min(1, '确认密码不能为空'),
  }).refine((d) => d.newPass === d.confirm, {
    message: '两次输入的新密码不一致',
    path: ['confirm'],
  });

  const GenerateRecoverySchema = z.object({
    current: z.string().min(1, '当前密码不能为空'),
  });

  // 用恢复码换取仅能改密的受限令牌（公开端点）
  router.post(
    '/login-with-recovery',
    validate(RecoveryCodeSchema),
    asyncHandler(async (req, res) => {
      const { username, code } = req.body as { username: string; code: string };
      const data = await authService.loginWithRecoveryCode(username, code);
      auditService.record({ category: 'auth', action: '使用恢复码', detail: `用户 ${username}`, ip: req.ip });
      res.json({ data });
    }),
  );

  // 用受限令牌重设密码，成功后换发正常令牌（公开端点）
  router.post(
    '/reset-with-recovery',
    validate(ResetWithRecoverySchema),
    asyncHandler(async (req, res) => {
      const { recoveryToken, newPass } = req.body as { recoveryToken: string; newPass: string };
      const data = await authService.resetPasswordWithRecovery(recoveryToken, newPass);
      auditService.record({ category: 'security', action: '通过恢复码重设密码', ip: req.ip });
      res.json({ data });
    }),
  );

  // 查询剩余恢复码数量（需登录）
  router.get(
    '/recovery-codes/count',
    authenticateToken,
    asyncHandler(async (req, res) => {
      const user = (req as unknown as { user: { userId: number } }).user;
      const count = await authService.countRecoveryCodes(user.userId);
      res.json({ data: { count } });
    }),
  );

  // 生成新恢复码——需验证当前密码，旧码全部作废（需登录）
  router.post(
    '/recovery-codes/generate',
    authenticateToken,
    validate(GenerateRecoverySchema),
    asyncHandler(async (req, res) => {
      const user = (req as unknown as { user: { userId: number } }).user;
      const { current } = req.body as { current: string };
      const codes = await authService.generateRecoveryCodes(user.userId, current);
      auditService.record({ category: 'security', action: '生成恢复码', detail: `用户 ID ${user.userId}，共 ${codes.length} 个`, ip: req.ip });
      res.json({ data: { codes } });
    }),
  );

  return router;
}
