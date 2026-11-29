using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using Rocket.Core.Plugins;
using Logger = Rocket.Core.Logging.Logger;
using Rocket.Unturned.Player;
using SDG.Unturned;
using UnityEngine;

namespace UnturnedManager.PanelBridge
{
    /// <summary>
    /// 面板数据桥接插件——把在线玩家的游戏内状态写入快照文件，
    /// 供 Web 面板读取。不监听网络端口，不执行外部命令。
    ///
    /// 输出：Servers/&lt;实例&gt;/Rocket/PluginData/players.json
    /// 所有游戏对象访问都在 Unity 主线程（RefreshComponent.Update），
    /// 文件 IO 用 try/catch 包裹，绝不影响游戏逻辑。
    /// </summary>
    public class PanelBridgePlugin : RocketPlugin
    {
        private GameObject host;
        public static PanelBridgePlugin Instance;

        protected override void Load()
        {
            Instance = this;
            try
            {
                var detected = DetectActiveServerFolder();
                var serverDir = !string.IsNullOrEmpty(detected)
                    ? detected
                    : System.IO.Path.Combine(System.IO.Directory.GetCurrentDirectory(), "Servers", "Server");

                var dataDir = System.IO.Path.Combine(serverDir, "Rocket", "PluginData");
                System.IO.Directory.CreateDirectory(dataDir);
                var path = System.IO.Path.Combine(dataDir, "players.json");

                host = new GameObject("UnturnedManagerPanelBridge");
                UnityEngine.Object.DontDestroyOnLoad(host);
                var component = host.AddComponent<PanelBridgeComponent>();
                component.Configure(path, 3f);

                // 一次性导出服务端真实物品图鉴（ID + 名称），供面板使用
                ExportItemCatalog(dataDir);

                Logger.Log("[PanelBridge] 已加载，快照：" + path);
            }
            catch (Exception ex)
            {
                Logger.LogError("[PanelBridge] 加载失败：" + ex);
            }
        }

        protected override void Unload()
        {
            if (host != null)
            {
                UnityEngine.Object.Destroy(host);
                host = null;
            }
            Instance = null;
        }

        /// <summary>
        /// 遍历服务端运行时全部物品资产，导出真实 ID + 名称。
        /// 用反射读取属性名以兼容不同游戏版本（id / itemName / FriendlyName）。
        /// </summary>
        private static void ExportItemCatalog(string dataDir)
        {
            try
            {
                var assetType = typeof(EAssetType).GetField("ITEM");
                if (assetType == null) { Logger.LogWarning("[PanelBridge] 未找到 EAssetType.ITEM"); return; }
                var itemEnum = (EAssetType)assetType.GetValue(null);

                // 反射找 id 属性名（ushort）——Asset 基类上叫 id
                // Unturned 中 id 是字段（field），不是属性
                var idField = typeof(ItemAsset).GetField("id");
                if (idField == null)
                {
                    Logger.LogWarning("[PanelBridge] 未找到 ItemAsset.id 字段");
                    return;
                }

                var nameProp = typeof(ItemAsset).GetProperty("itemName");
                var friendlyProp = typeof(ItemAsset).GetProperty("FriendlyName");

                var sb = new System.Text.StringBuilder();
                sb.Append("{\"generatedAt\":\"").Append(DateTime.UtcNow.ToString("o")).Append("\",\"items\":[");
                var list = new List<string>();
                // Unturned 物品 ID 是 ushort，实际使用 < 4096；留有余量扫到 8191
                for (int id = 1; id <= 8191; id++)
                {
                    try
                    {
                        var asset = Assets.find(itemEnum, (ushort)id) as ItemAsset;
                        if (asset == null) continue;
                        ushort realId = (ushort)idField.GetValue(asset);
                        string name = "";
                        if (nameProp != null) name = nameProp.GetValue(asset, null) as string ?? "";
                        if (string.IsNullOrEmpty(name) && friendlyProp != null)
                            name = friendlyProp.GetValue(asset, null) as string ?? "";
                        if (string.IsNullOrEmpty(name)) continue;
                        list.Add("{\"id\":" + realId + ",\"name\":\"" + Esc(name) + "\"}");
                    }
                    catch { /* 单个物品失败不影响整体 */ }
                }
                sb.Append(string.Join(",", list)).Append("]}");
                System.IO.File.WriteAllText(System.IO.Path.Combine(dataDir, "catalog.json"),
                    sb.ToString(), new UTF8Encoding(false));
                Logger.Log("[PanelBridge] 已导出物品图鉴，共 " + list.Count + " 项");
            }
            catch (Exception ex)
            {
                Logger.LogWarning("[PanelBridge] 导出图鉴失败：" + ex.Message);
            }
        }

        private static string Esc(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            return s.Replace("\\", "\\\\").Replace("\"", "\\\"")
                    .Replace("\n", " ").Replace("\r", " ");
        }

        /// <summary>
        /// 推断当前实例目录——取最近修改 Commands.dat 的 Servers 子目录。
        /// </summary>
        private static string DetectActiveServerFolder()
        {
            try
            {
                // Rocket 插件工作目录是 <实例>/Rocket，向上找含 Server/Commands.dat 的实例目录
                var dir = new System.IO.DirectoryInfo(System.IO.Directory.GetCurrentDirectory());
                for (int i = 0; i < 5 && dir != null; i++, dir = dir.Parent)
                {
                    if (System.IO.File.Exists(System.IO.Path.Combine(dir.FullName, "Server", "Commands.dat")))
                        return dir.FullName;
                }
                return null;
            }
            catch { return null; }
        }
    }

    /// <summary>Unity 主线程组件——定时写玩家快照。</summary>
    public class PanelBridgeComponent : MonoBehaviour
    {
        private string path;
        private float interval = 3f;
        private float elapsed;

        public void Configure(string snapshotPath, float seconds)
        {
            path = snapshotPath;
            interval = seconds;
            elapsed = interval;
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
                sb.Append("{\"generatedAt\":\"")
                  .Append(DateTime.UtcNow.ToString("o"))
                  .Append("\",\"players\":[");

                var list = new List<string>();
                foreach (var sp in Provider.clients)
                {
                    if (sp == null || sp.player == null) continue;
                    try
                    {
                        var up = UnturnedPlayer.FromSteamPlayer(sp);
                        if (up != null) list.Add(BuildPlayer(up));
                    }
                    catch (Exception ex)
                    {
                        Logger.LogWarning("[PanelBridge] 读取玩家失败：" + ex.Message);
                    }
                }
                sb.Append(string.Join(",", list));
                sb.Append("]}");

                var tmp = path + ".tmp";
                System.IO.File.WriteAllText(tmp, sb.ToString(), new UTF8Encoding(false));
                if (System.IO.File.Exists(path)) System.IO.File.Delete(path);
                System.IO.File.Move(tmp, path);
            }
            catch (Exception ex)
            {
                Logger.LogWarning("[PanelBridge] 写快照失败：" + ex.Message);
            }
        }

        private static string BuildPlayer(UnturnedPlayer up)
        {
            var pos = up.Position;
            var vitals = string.Format(
                "{{\"health\":{0},\"hunger\":{1},\"thirst\":{2},\"infection\":{3},\"broken\":{4}}}",
                up.Health, up.Hunger, up.Thirst, up.Infection, up.Broken ? "true" : "false");
            var position = string.Format(
                "{{\"x\":{0},\"y\":{1},\"z\":{2},\"yaw\":{3},\"map\":\"{4}\"}}",
                N(pos.x), N(pos.y), N(pos.z), N(up.Rotation), Esc(Level.info == null ? "" : Level.info.name));

            return string.Format(
                "{{\"steamId\":\"{0}\",\"name\":\"{1}\",\"character\":\"{2}\"," +
                "\"position\":{3},\"vitals\":{4},\"inventory\":{5},\"territory\":{6}," +
                "\"playtimeSeconds\":0}}",
                up.CSteamID.m_SteamID, Esc(up.SteamName), Esc(up.CharacterName),
                position, vitals, BuildInventory(up), BuildTerritory(up));
        }

        /// <summary>遍历 8 个背包页（0=主背包，其余为衣物/装备栏）。</summary>
        private static string BuildInventory(UnturnedPlayer up)
        {
            var items = new List<string>();
            try
            {
                var inv = up.Inventory;
                for (byte page = 0; page < 8; page++)
                {
                    byte count = inv.getItemCount(page);
                    for (byte i = 0; i < count; i++)
                    {
                        var item = inv.getItem(page, i);
                        if (item == null || item.item == null) continue;
                        items.Add(string.Format(
                            "{{\"itemId\":{0},\"amount\":{1},\"slot\":\"页{2}\"}}",
                            item.item.id, item.item.amount, page));
                    }
                }
            }
            catch (Exception ex)
            {
                Logger.LogWarning("[PanelBridge] 读取背包失败：" + ex.Message);
            }
            return "[" + string.Join(",", items) + "]";
        }

        /// <summary>领地统计——遍历 region 中的建筑/路障，按 owner 计数。</summary>
        private static string BuildTerritory(UnturnedPlayer up)
        {
            int structures = 0, barricades = 0;
            ulong id = up.CSteamID.m_SteamID;
            // 服务端版本的 owner 在 internal BarricadeData 上，C# 插件无法直接读取；
            // 这里退化为统计玩家当前所在区域的建筑/路障数量。
            // 统计全图建筑/路障总数（owner 在 internal 数据上无法直接读取）。
            try
            {
                foreach (var region in StructureManager.regions)
                    structures += region.structures.Count;
                foreach (var region in BarricadeManager.regions)
                    barricades += region.barricades.Count;
            }
            catch (Exception ex)
            {
                Logger.LogWarning("[PanelBridge] 读取领地失败：" + ex.Message);
            }
            ulong unused = id;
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
