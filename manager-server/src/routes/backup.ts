import { Router } from 'express';
import fs from 'fs';
import { z } from 'zod';
import type { IBackupService } from '@unturned-manager/shared';
import { authenticateToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

// params 含挂载点的实例 id 与路由内的 backupId——两者都要保留，避免 validate 净化时丢字段
const BackupIdSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]+$/),
  backupId: z.string().min(1),
});
const CreateBackupSchema = z.object({ label: z.string().max(30).optional() });

export function createBackupRouter(backupService: IBackupService): Router {
  // 挂载在 /servers/:id/backups——需要合并父路由的 serverId 参数
  const router = Router({ mergeParams: true });
  router.use(authenticateToken);

  // 备份列表
  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const data = await backupService.list(req.params.id as never);
      res.json({ data });
    }),
  );

  // 创建备份
  router.post(
    '/',
    validate(CreateBackupSchema),
    asyncHandler(async (req, res) => {
      const body = req.body as { label?: string };
      const data = await backupService.create(req.params.id as never, body.label);
      res.json({ data });
    }),
  );

  // 恢复备份
  router.post(
    '/:backupId/restore',
    validate(BackupIdSchema, 'params'),
    asyncHandler(async (req, res) => {
      const data = await backupService.restore(
        req.params.id as never,
        String(req.params.backupId),
      );
      res.json({ data });
    }),
  );

  // 删除备份
  router.delete(
    '/:backupId',
    validate(BackupIdSchema, 'params'),
    asyncHandler(async (req, res) => {
      const data = await backupService.remove(
        req.params.id as never,
        String(req.params.backupId),
      );
      res.json({ data });
    }),
  );

  // 下载备份（tar.gz 流式返回）
  router.get(
    '/:backupId/download',
    validate(BackupIdSchema, 'params'),
    asyncHandler(async (req, res) => {
      const { filePath, fileName } = await backupService.archivePath(
        req.params.id as never,
        String(req.params.backupId),
      );
      res.setHeader('Content-Type', 'application/gzip');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      const stream = fs.createReadStream(filePath);
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).json({ error: { code: 'backup-download-failed', message: '备份下载失败' } });
      });
      stream.pipe(res);
      stream.on('close', () => {
        fs.promises.unlink(filePath).catch(() => undefined);
      });
    }),
  );

  return router;
}
