import { Router } from 'express';
import { z } from 'zod';
import type { IAuditService } from '@unturned-manager/shared';
import { authenticateToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

const QuerySchema = z.object({
  category: z.enum(['auth', 'security', 'server', 'player']).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

/** 审计日志路由——只读查询。 */
export function createAuditRouter(service: IAuditService): Router {
  const router = Router();
  router.use(authenticateToken);

  router.get(
    '/',
    validate(QuerySchema, 'query'),
    asyncHandler(async (req, res) => {
      const q = req.query as unknown as {
        category?: 'auth' | 'security' | 'server' | 'player';
        limit?: number;
      };
      const data = await service.query(q);
      res.json({ data });
    }),
  );

  return router;
}
