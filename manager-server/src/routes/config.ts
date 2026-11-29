import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { IConfigService, IServerManager } from '@unturned-manager/shared';
import { AppError } from '../utils/AppError.js';
import {
  WriteCommandsDatSchema,
  WriteCommandsRawSchema,
  WriteConfigTxtSchema,
  WriteWorkshopFileIdsSchema,
} from '@unturned-manager/shared';
import { authenticateToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

export function createConfigRouter(configService: IConfigService, serverManager: IServerManager): Router {
  const router = Router();
  router.use(authenticateToken);

  // 服务端运行时禁止改核心配置——避免端口/地图变动导致运行中的实例错乱
  const guardRunningConfig: RequestHandler = (req, _res, next) => {
    const state = serverManager.getState(req.params.id as never);
    if (state === 'RUNNING' || state === 'STARTING') {
      next(new AppError(
        'config-running-forbidden',
        '服务端正在运行，请先停止再修改配置',
        409,
      ));
      return;
    }
    next();
  };

  // Commands.dat
  router.get(
    '/:id/config/commands',
    asyncHandler(async (req, res) => {
      const data = await configService.readCommandsDat(req.params.id as never);
      res.json({ data });
    }),
  );

  // 启动前检查（登录令牌缺失提醒）
  router.get(
    '/:id/config/startup-check',
    asyncHandler(async (req, res) => {
      const data = await configService.startupCheck(req.params.id as never);
      res.json({ data });
    }),
  );

  // Commands.dat 原始文本（服务器设置页的行式编辑——与结构化接口是两回事）
  router.get(
    '/:id/config/commands/raw',
    asyncHandler(async (req, res) => {
      const data = await configService.readCommandsRaw(req.params.id as never);
      res.json({ data });
    }),
  );

  router.put(
    '/:id/config/commands/raw',
    guardRunningConfig,
    validate(WriteCommandsRawSchema),
    asyncHandler(async (req, res) => {
      const body = req.body as { content: string; expectedMtime?: number };
      await configService.writeCommandsRaw(
        req.params.id as never,
        body.content,
        body.expectedMtime,
      );
      const { mtime } = await configService.readCommandsRaw(req.params.id as never);
      res.json({ data: { message: '命令已保存', mtime } });
    }),
  );

  router.put(
    '/:id/config/commands',
    guardRunningConfig,
    validate(WriteCommandsDatSchema),
    asyncHandler(async (req, res) => {
      // body 用 schema 推断类型：手写 cast 会漏掉 loadouts 字段，导致「保存配置后 Loadout 未写入 Commands.dat」。
      const body = req.body as z.infer<typeof WriteCommandsDatSchema>;
      await configService.writeCommandsDat(
        req.params.id as never,
        {
          known: body.known,
          unknown: body.unknown,
          comments: body.comments ?? [],
          loadouts: body.loadouts,
        },
        body.expectedMtime,
      );
      res.json({ data: { message: 'Commands.dat 已保存' } });
    }),
  );

  // Config.txt
  router.get(
    '/:id/config/txt',
    asyncHandler(async (req, res) => {
      const data = await configService.readConfigTxt(req.params.id as never);
      res.json({ data });
    }),
  );

  router.put(
    '/:id/config/txt',
    guardRunningConfig,
    validate(WriteConfigTxtSchema),
    asyncHandler(async (req, res) => {
      const body = req.body as { sections: Record<string, { name: string; entries: Array<{ key: string; value: string | null; comment: string | null; known: boolean; type?: 'string' | 'bool' | 'int' }> }>; expectedMtime?: number };
      await configService.writeConfigTxt(req.params.id as never, { sections: body.sections as never }, body.expectedMtime);
      res.json({ data: { message: 'Config.txt 已保存' } });
    }),
  );

  // WorkshopDownloadConfig.json
  router.get(
    '/:id/config/workshop',
    asyncHandler(async (req, res) => {
      const data = await configService.readWorkshopConfig(req.params.id as never);
      res.json({ data });
    }),
  );

  router.put(
    '/:id/config/workshop',
    validate(WriteWorkshopFileIdsSchema),
    asyncHandler(async (req, res) => {
      const body = req.body as { fileIds: string[]; expectedMtime?: number };
      await configService.writeWorkshopFileIds(req.params.id as never, body.fileIds as never, body.expectedMtime);
      res.json({ data: { message: 'Workshop File IDs 已更新' } });
    }),
  );

  return router;
}
