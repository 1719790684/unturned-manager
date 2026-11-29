import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import path from 'path';
import { PortService } from '../src/modules/server/PortService.js';
import { config } from '../src/config.js';

const serversRoot = path.join(config.installDir, 'Servers');
const ids = [`PORT${process.pid}A`, `PORT${process.pid}B`];

async function makeServer(id: string, port: number) {
  const dir = path.join(serversRoot, id, 'Server');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'Commands.dat'), `Name ${id}\nPort ${port}\n`);
}

describe('PortService — 端口冲突检测', () => {
  let svc: PortService;

  beforeEach(async () => {
    svc = new PortService();
    await makeServer(ids[0], 27015);
    await makeServer(ids[1], 27020);
  });

  afterEach(async () => {
    for (const id of ids) await fs.rm(path.join(serversRoot, id), { recursive: true, force: true });
  });

  it('扫描实例端口占用', async () => {
    const usage = await svc.listUsage();
    expect(usage.find((u) => u.serverId === ids[0])?.gamePort).toBe(27015);
    expect(usage.find((u) => u.serverId === ids[0])?.queryPort).toBe(27016);
  });

  it('检测游戏端口冲突', async () => {
    const conflicts = await svc.check(27015);
    expect(conflicts.some((c) => c.usedBy === ids[0])).toBe(true);
  });

  it('检测连接端口冲突（占用别人的 gamePort+1）', async () => {
    const conflicts = await svc.check(27019); // 27020 = 别人的 gamePort
    expect(conflicts.some((c) => c.port === 27020)).toBe(true);
  });

  it('编辑时排除自身不算冲突', async () => {
    const conflicts = await svc.check(27015, ids[0] as never);
    expect(conflicts).toHaveLength(0);
  });

  it('不冲突的端口返回空', async () => {
    expect(await svc.check(28000)).toHaveLength(0);
  });

  it('建议端口跳过已占用区间', async () => {
    const port = await svc.suggest(27015);
    expect(port).not.toBe(27015);
    expect(port).not.toBe(27020);
  });

  it('拒绝越界端口', async () => {
    await expect(svc.check(80)).rejects.toMatchObject({ code: 'port-invalid' });
  });
});
