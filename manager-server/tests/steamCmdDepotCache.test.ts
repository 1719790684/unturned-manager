/**
 * SteamCmdManager depot manifest 缓存自愈单测。
 *
 * 覆盖 `state 0x6 / Access Denied` 的根因修复：
 * 容器重建后 depotcache 丢失，但 appmanifest 仍记录旧版本 manifest，
 * 匿名登录拿不到旧 manifest 请求码导致更新失败。
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { STEAM_APP_IDS } from '@unturned-manager/shared';
import { SteamCmdManager } from '../src/modules/steamcmd/SteamCmdManager.js';

function makeManager(): SteamCmdManager {
  return new SteamCmdManager(
    {} as never,
    { broadcast: () => undefined } as never,
    '/tmp/steamcmd/steamcmd.sh',
    () => [],
  );
}

/** 写 appmanifest，内含 installed_depots 的 manifest 编号 */
async function writeAcf(installDir: string, manifestIds: string[]): Promise<string> {
  const acfPath = path.join(
    installDir,
    'steamapps',
    `appmanifest_${STEAM_APP_IDS.U3DS_SERVER}.acf`,
  );
  await fs.mkdir(path.dirname(acfPath), { recursive: true });
  const depots = manifestIds
    .map((id, i) => `"${1110392 + i}"\n\t\t{\n\t\t\t"manifest"\t"${id}"\n\t\t}`)
    .join('\n\t');
  await fs.writeFile(
    acfPath,
    `"AppState"\n{\n\t"buildid"\t"26627066"\n\t"installed_depots"\n\t{\n\t${depots}\n\t}\n}\n`,
    'utf8',
  );
  return acfPath;
}

/** 写 depotcache 文件 */
async function writeCache(homeDir: string, depotId: number, manifestId: string) {
  const dir = path.join(homeDir, 'Steam', 'depotcache');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, `${depotId}_${manifestId}.manifest`), 'x');
}

describe('SteamCmdManager — depot manifest 缓存自愈', () => {
  let root: string;
  let installDir: string;
  let homeDir: string;

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'depotcache-test-'));
    installDir = path.join(root, 'install');
    homeDir = path.join(root, 'home');
    await fs.mkdir(installDir, { recursive: true });
    await fs.mkdir(homeDir, { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  const repair = (mgr: SteamCmdManager) =>
    (mgr as unknown as {
      repairStaleDepotCache(d: string, h: string): Promise<void>;
    }).repairStaleDepotCache(installDir, homeDir);

  it('缓存缺失时备份 appmanifest 以触发全量验证', async () => {
    const acf = await writeAcf(installDir, ['5303074284562698112']);
    await repair(makeManager());

    // 原 appmanifest 应被移走
    await expect(fs.access(acf)).rejects.toThrow();
    // 应留下 .denied-* 备份
    const files = await fs.readdir(path.dirname(acf));
    expect(files.some((f) => f.includes('.denied-'))).toBe(true);
  });

  it('缓存完好时不改动 appmanifest', async () => {
    const acf = await writeAcf(installDir, ['5303074284562698112']);
    await writeCache(homeDir, 1110392, '5303074284562698112');
    await repair(makeManager());

    await expect(fs.access(acf)).resolves.toBeUndefined();
    const content = await fs.readFile(acf, 'utf8');
    expect(content).toContain('5303074284562698112');
  });

  it('任一 depot manifest 缺失即触发修复', async () => {
    const acf = await writeAcf(installDir, [
      '1111111111111111',
      '2222222222222222',
    ]);
    await writeCache(homeDir, 1110392, '1111111111111111');
    // 第二个缺失
    await repair(makeManager());

    await expect(fs.access(acf)).rejects.toThrow();
  });

  it('appmanifest 不存在时静默跳过', async () => {
    await expect(repair(makeManager())).resolves.toBeUndefined();
  });
});
