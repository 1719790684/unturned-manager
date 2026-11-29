using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using Rocket.Core.Plugins;
using Rocket.Unturned.Player;
using SDG.Unturned;
using UnityEngine;

namespace UnturnedManager.PanelBridge
{
    /// <summary>
    /// 面板数据桥接插件——定时把在线玩家的游戏内状态写入快照文件，
    /// 供 Web 面板读取。不监听任何网络端口，不执行外部命令。
    ///
    /// 输出：Servers/&lt;当前实例&gt;/Rocket/PluginData/players.json
    /// 关键约束：所有游戏对象访问都在 Unity 主线程（Update 回调内），
    /// 写文件是唯一 IO 操作，用 try/catch 保证绝不影响游戏逻辑。
    /// </summary>
    public class PanelBridgePlugin : RocketPlugin
    {
        private GameObject host;

        protected override void Load()
        {
            try
            {
                var detected = DetectActiveServerFolder();
                var serverDir = !string.IsNullOrEmpty(detected)
                    ? detected
                    : Path.Combine(Directory.GetCurrentDirectory(), "Servers", "Server");

                var dataDir = Path.Combine(serverDir, "Rocket", "PluginData");
                Directory.CreateDirectory(dataDir);
                var path = Path.Combine(dataDir, "players.json");

                // 挂一个 MonoBehaviour，在 Update 里计时——保证游戏对象访问在主线程
                host = new GameObject("UnturnedManagerPanelBridge");
                UnityEngine.Object.DontDestroyOnLoad(host);
                var component = host.AddComponent<PanelBridgeComponent>();
                component.Configure(path, 5f);

                Rocket.Logging.Logger.Log("[PanelBridge] 已加载，快照路径：" + path);
            }
            catch (Exception ex)
            {
                Rocket.Logging.Logger.LogError("[PanelBridge] 加载失败：" + ex.Message);
            }
        }

        protected override void Unload()
        {
            if (host != null)
            {
                UnityEngine.Object.Destroy(host);
                host = null;
            }
        }

        /// <summary>
        /// 从 Servers 目录推断当前实例——取最近修改过 Commands.dat 的目录。
        /// </summary>
        private static string DetectActiveServerFolder()
        {
            try
            {
                var serversRoot = Path.Combine(Directory.GetCurrentDirectory(), "Servers");
                if (!Directory.Exists(serversRoot)) return null;

                var best = Directory.GetDirectories(serversRoot)
                    .Select(d => new
                    {
                        Dir = d,
                        Commands = Path.Combine(d, "Server", "Commands.dat")
                    })
                    .Where(x => File.Exists(x.Commands))
                    .OrderByDescending(x => File.GetLastWriteTimeUtc(x.Commands))
                    .FirstOrDefault();

                return best == null ? null : best.Dir;
            }
            catch
            {
                return null;
            }
        }
    }

    /// <summary>
    /// 主线程组件——每 interval 秒写一次玩家快照。
    /// </summary>
    public class PanelBridgeComponent : MonoBehaviour
    {
        private string path;
        private float interval = 5f;
        private float elapsed;

        public void Configure(string snapshotPath, float seconds)
        {
            path = snapshotPath;
            interval = seconds;
            elapsed = interval; // 加载后立即写一次
        }

        private void Update()
        {
            elapsed += Time.unscaledDeltaTime;
            if (elapsed < interval) return;
            elapsed = 0f;
            WriteSnapshot();
        }

        private void WriteSnapshot()
        {
            if (string.IsNullOrEmpty(path)) return;
            try
            {
                var sb = new StringBuilder();
                sb.Append("{\n  \"generatedAt\": \"")
                  .Append(DateTime.UtcNow.ToString("o"))
                  .Append("\",\n  \"players\": [\n");

                var players = new List<string>();
                foreach (var up in UnturnedPlayer.AllPlayers)
                {
                    if (up == null || up.Player == null) continue;
                    try { players.Add(BuildPlayerJson(up)); }
                    catch { /* 单个玩家失败不影响整体 */ }
                }
                sb.Append(string.Join(",\n", players));
                sb.Append("\n  ]\n}");

                var tmp = path + ".tmp";
                File.WriteAllText(tmp, sb.ToString(), new UTF8Encoding(false));
                if (File.Exists(path)) File.Delete(path);
                File.Move(tmp, path);
            }
            catch (Exception ex)
            {
                Rocket.Logging.Logger.LogWarning("[PanelBridge] 写快照失败：" + ex.Message);
            }
        }

        private static string BuildPlayerJson(UnturnedPlayer up)
        {
            var p = up.Player;
            var pos = p.transform.position;
            var yaw = p.transform.rotation.eulerAngles.y;

            var vitals = string.Format(
                "{{\"health\":{0},\"hunger\":{1},\"thirst\":{2},\"infection\":{3},\"broken\":{4}}}",
                up.Health, up.Hunger, up.Thirst, up.Infection, up.Broken ? "true" : "false");

            var position = string.Format(
                "{{\"x\":{0},\"y\":{1},\"z\":{2},\"yaw\":{3},\"map\":\"{4}\"}}",
                N(pos.x), N(pos.y), N(pos.z), N(yaw), Esc(Level.info == null ? "" : Level.info.name));

            return string.Format(
                "{{\"steamId\":\"{0}\",\"name\":\"{1}\",\"character\":\"{2}\"," +
                "\"position\":{3},\"vitals\":{4},\"inventory\":{5},\"territory\":{6}," +
                "\"playtimeSeconds\":{7}}}",
                up.CSteamID.m_SteamID, Esc(up.SteamName), Esc(up.CharacterName),
                position, vitals, BuildInventoryJson(p.inventory), BuildTerritoryJson(up), 0);
        }

        private static string BuildInventoryJson(PlayerInventory inv)
        {
            var items = new List<string>();
            if (inv == null) return "[]";
            try
            {
                // 主背包 + 随身装备页
                var pages = new List<Items>();
                if (inv.items != null) pages.Add(inv.items);

                foreach (var page in pages)
                {
                    for (byte x = 0; x < page.width; x++)
                    {
                        for (byte y = 0; y < page.height; y++)
                        {
                            var item = page.getItem(x, y);
                            if (item == null) continue;
                            var asset = Items.find(item.id);
                            items.Add(string.Format(
                                "{{\"itemId\":{0},\"amount\":{1},\"name\":\"{2}\"}}",
                                item.id, item.amount,
                                Esc(asset == null ? "" : asset.itemName)));
                        }
                    }
                }
            }
            catch
            {
                // 版本差异导致读取失败时返回已收集部分
            }
            return "[" + string.Join(",", items) + "]";
        }

        private static string BuildTerritoryJson(UnturnedPlayer up)
        {
            int structures = 0, barricades = 0;
            try
            {
                ulong id = up.CSteamID.m_SteamID;
                structures = StructureManager.structures.Count(s => s != null && s.owner == id);
                barricades = BarricadeManager.barricades.Count(
                    r => r != null && r.barricade != null && r.barricade.owner == id);
            }
            catch
            {
                // 领地 API 版本差异——失败返回 0
            }
            return string.Format("{{\"structureCount\":{0},\"barricadeCount\":{1}}}", structures, barricades);
        }

        private static string N(float v)
        {
            return v.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture);
        }

        private static string Esc(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            return s.Replace("\\", "\\\\").Replace("\"", "\\\"")
                    .Replace("\n", " ").Replace("\r", " ");
        }
    }
}
