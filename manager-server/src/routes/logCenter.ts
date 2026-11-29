import { Router } from 'express';
import { z } from 'zod';
import type { ILogCenterService } from '@unturned-manager/shared';
import { authenticateToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

const ReadLogSchema = z.object({
  category: z.enum(['game', 'panel']),
  serverId: z.string().regex(/^[A-Za-z0-9_-]+$/).optional(),
  tailLines: z.coerce.number().int().min(1).max(1000).optional(),
  keyword: z.string().max(200).optional(),
}).refine(
  (d) => d.category !== 'game' || !!d.serverId,
  { message: '查看游戏日志需要指定服务器实例', path: ['serverId'] },
);

export function createLogCenterRouter(service: ILogCenterService): Router {
  const router = Router();
  router.use(authenticateToken);

  // 读取日志（分类 + 尾部行数 + 关键词）
  router.get(
    '/',
    validate(ReadLogSchema, 'query'),
    asyncHandler(async (req, res) => {
      const q = req.query as unknown as {
        category: 'game' | 'panel';
        serverId?: string;
        tailLines?: number;
        keyword?: string;
      };
      const data = await service.read({
        category: q.category,
        serverId: q.serverId as never,
        tailLines: q.tailLines,
        keyword: q.keyword,
      });
      res.json({ data });
    }),
  );

  // 有游戏日志的实例列表
  router.get(
    '/servers',
    asyncHandler(async (_req, res) => {
      const data = await service.listGameLogs();
      res.json({ data });
    }),
  );

  return router;
}
