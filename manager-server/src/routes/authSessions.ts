import { Router } from 'express';
import { z } from 'zod';
import type { IAuthSessionService } from '@unturned-manager/shared';
import { authenticateToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

const RevokeSchema = z.object({
  jti: z.string().min(1, '会话标识不能为空'),
});

/** 登录会话管理路由——查看与撤销设备会话。 */
export function createAuthSessionsRouter(service: IAuthSessionService): Router {
  const router = Router();
  router.use(authenticateToken);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const user = (req as unknown as { user: { userId: number } }).user;
      const currentJti = typeof req.query.current === 'string' ? req.query.current : undefined;
      const data = await service.list(user.userId, currentJti);
      res.json({ data });
    }),
  );

  router.post(
    '/revoke',
    validate(RevokeSchema),
    asyncHandler(async (req, res) => {
      const user = (req as unknown as { user: { userId: number } }).user;
      const { jti } = req.body as { jti: string };
      await service.revoke(user.userId, jti);
      res.json({ data: { message: '会话已撤销' } });
    }),
  );

  router.post(
    '/revoke-others',
    validate(RevokeSchema),
    asyncHandler(async (req, res) => {
      const user = (req as unknown as { user: { userId: number } }).user;
      const { jti } = req.body as { jti: string };
      const count = await service.revokeAllExcept(user.userId, jti);
      res.json({ data: { message: `已撤销 ${count} 个其他会话`, count } });
    }),
  );

  return router;
}
