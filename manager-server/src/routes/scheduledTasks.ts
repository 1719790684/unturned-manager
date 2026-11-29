import { Router } from 'express';
import { z } from 'zod';
import type { IScheduledTaskService } from '@unturned-manager/shared';
import { authenticateToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

const TaskInputSchema = z.object({
  name: z.string().min(1).max(64),
  minute: z.string().min(1).max(40),
  hour: z.string().min(1).max(40),
  day: z.string().min(1).max(40),
  month: z.string().min(1).max(40),
  weekday: z.string().min(1).max(40),
  shellCommand: z.string().min(1).max(200),
  enabled: z.boolean(),
  reminderMinutes: z.number().int().min(0).max(120).optional(),
  reminderMessage: z.string().max(200).optional(),
});

const TaskPatchSchema = TaskInputSchema.partial();
// params 含挂载点的实例 id 与路由内的 taskId——两者都要保留，避免 validate 净化时丢字段
const TaskIdSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]+$/),
  taskId: z.string().min(1),
});

export function createScheduledTasksRouter(service: IScheduledTaskService): Router {
  // 挂载在 /servers/:id/scheduled-tasks——需要合并父路由的 serverId 参数
  const router = Router({ mergeParams: true });
  router.use(authenticateToken);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const data = await service.list(req.params.id as never);
      res.json({ data });
    }),
  );

  router.post(
    '/',
    validate(TaskInputSchema),
    asyncHandler(async (req, res) => {
      const data = await service.create(req.params.id as never, req.body as never);
      res.status(201).json({ data });
    }),
  );

  router.put(
    '/:taskId',
    validate(TaskInputSchema),
    validate(TaskIdSchema, 'params'),
    asyncHandler(async (req, res) => {
      const data = await service.update(
        req.params.id as never,
        String(req.params.taskId),
        req.body as never,
      );
      res.json({ data });
    }),
  );

  router.patch(
    '/:taskId',
    validate(TaskPatchSchema),
    validate(TaskIdSchema, 'params'),
    asyncHandler(async (req, res) => {
      const data = await service.update(
        req.params.id as never,
        String(req.params.taskId),
        req.body as never,
      );
      res.json({ data });
    }),
  );

  router.delete(
    '/:taskId',
    validate(TaskIdSchema, 'params'),
    asyncHandler(async (req, res) => {
      await service.remove(req.params.id as never, String(req.params.taskId));
      res.json({ data: { message: '任务已删除' } });
    }),
  );

  return router;
}
