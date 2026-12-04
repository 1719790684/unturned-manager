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
            ProcessCommands();
            WriteSnapshot();
        }

        /// <summary>
        /// 处理面板下发的命令队列（commands.json）——当前支持回收背包物品。
        /// 命令由面板写入，插件在游戏主线程反射执行 PlayerInventory.removeItem。
        /// 处理后写回 results 字段，面板可查询执行结果。
        /// </summary>
        private void ProcessCommands()
        {
            try
            {
                if (string.IsNullOrEmpty(path)) return;
                string cmdPath = System.IO.Path.Combine(
                    System.IO.Path.GetDirectoryName(path), "commands.json");
                if (!System.IO.File.Exists(cmdPath)) return;

                string json = System.IO.File.ReadAllText(cmdPath);
                if (!json.Contains("removeItem")) return; // 无待处理命令，快速返回

                var results = new List<string>();
                // 逐条解析 {id,action,steamId,page,index,processed}
                var regex = new System.Text.RegularExpressions.Regex(
                    "\\{[^{}]*\\\"action\\\"\\s*:\\s*\\\"removeItem\\\"[^{}]*\\}",
                    System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                foreach (System.Text.RegularExpressions.Match m in regex.Matches(json))
                {
                    string obj = m.Value;
                    if (obj.Contains("\"processed\":true")) continue;
                    string sid = ExtractJsonString(obj, "steamId");
                    int page = ExtractJsonInt(obj, "page", -1);
                    int index = ExtractJsonInt(obj, "index", -1);
                    bool ok = false;
                    if (page >= 0 && page < 8 && index >= 0 && !string.IsNullOrEmpty(sid))
                    {
                        foreach (var sp in Provider.clients)
                        {
                            if (sp == null || sp.player == null) continue;
                            try
                            {
                                var up = UnturnedPlayer.FromSteamPlayer(sp);
                                if (up == null || up.CSteamID.m_SteamID.ToString() != sid) continue;
                                var inv = sp.player.inventory;
                                if (inv == null) break;
                                // 反射调用 removeItem(byte page, byte index)——避免签名版本差异
                                var mi = inv.GetType().GetMethod("removeItem",
                                    System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic |
                                    System.Reflection.BindingFlags.Instance);
                                if (mi != null)
                                {
                                    mi.Invoke(inv, new object[] { (byte)page, (byte)index });
                                    ok = true;
                                }
                                break;
                            }
                            catch (Exception ex)
                            {
                                Logger.LogWarning("[PanelBridge] 回收物品失败：" + ex.Message);
                            }
                        }
                    }
                    results.Add(string.Format("{{\"id\":\"{0}\",\"steamId\":\"{1}\",\"ok\":{2}}}",
                        Esc(ExtractJsonString(obj, "id")), Esc(sid), ok ? "true" : "false"));
                }

                if (results.Count == 0) return;
                // 标记已处理——把 processed:false 替换为 true，并追加 results
                string updated = json.Replace("\"processed\":false", "\"processed\":true");
                // 没有 processed 字段的对象也标记（追加字段到结尾前）
                updated = System.Text.RegularExpressions.Regex.Replace(
                    updated, "(\\\"index\\\"\\s*:\\s*\\d+)(?!\\s*,\\s*\\\"processed\\\")",
                    "$1,\"processed\":true");
                if (!updated.Contains("\"results\""))
                {
                    updated = updated.TrimEnd().TrimEnd('}');
                    if (updated.EndsWith(",")) updated = updated.TrimEnd(',');
                    updated += ",\"results\":[" + string.Join(",", results) + "]}";
                }
                System.IO.File.WriteAllText(cmdPath, updated, new UTF8Encoding(false));
            }
            catch (Exception ex)
            {
                Logger.LogWarning("[PanelBridge] 处理命令队列失败：" + ex.Message);
            }
        }

        private static string ExtractJsonString(string json, string key)
        {
            var m = System.Text.RegularExpressions.Regex.Match(json,
                "\\\"" + System.Text.RegularExpressions.Regex.Escape(key) + "\\\"\\s*:\\s*\\\"([^\\\"]*)\\\"");
            return m.Success ? m.Groups[1].Value : "";
        }

        private static int ExtractJsonInt(string json, string key, int defaultValue)
        {
            var m = System.Text.RegularExpressions.Regex.Match(json,
                "\\\"" + System.Text.RegularExpressions.Regex.Escape(key) + "\\\"\\s*:\\s*(-?\\d+)");
            return m.Success ? int.Parse(m.Groups[1].Value) : defaultValue;
        }

        private void WriteSnapshot()
        {
            if (string.IsNullOrEmpty(path)) return;
            try
            {
                var sb = new StringBuilder();
                // 地图元数据放顶层——所有玩家共享一张地图，避免每个玩家重复
                sb.Append("{\"generatedAt\":\"")
                  .Append(DateTime.UtcNow.ToString("o"))
                  .Append("\",\"mapInfo\":").Append(BuildMapInfo())
                  .Append(",\"players\":[");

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
            bool isDead = false;
            try { isDead = up.Dead; } catch { }
            var vitals = string.Format(
                "{{\"health\":{0},\"hunger\":{1},\"thirst\":{2},\"infection\":{3},\"broken\":{4},\"isDead\":{5}}}",
                up.Health, up.Hunger, up.Thirst, up.Infection, up.Broken ? "true" : "false",
                isDead ? "true" : "false");
            var position = string.Format(
                "{{\"x\":{0},\"y\":{1},\"z\":{2},\"yaw\":{3},\"map\":\"{4}\"}}",
                N(pos.x), N(pos.y), N(pos.z), N(up.Rotation), Esc(Level.info == null ? "" : Level.info.name));

            return string.Format(
                "{{\"steamId\":\"{0}\",\"name\":\"{1}\",\"character\":\"{2}\"," +
                "\"position\":{3},\"vitals\":{4},\"inventory\":{5},\"territory\":{6}," +
                "\"playtimeSeconds\":0,\"heldItem\":{7},\"clothing\":{8},\"inventoryPages\":{9}}}",
                up.CSteamID.m_SteamID, Esc(up.SteamName), Esc(up.CharacterName),
                position, vitals, BuildInventory(up), BuildTerritory(up),
                BuildHeldItem(up), BuildClothing(up), BuildInventoryPages(up));
        }

        /// <summary>
        /// 衣服装备——7 个衣物槽位（帽子/眼镜/面罩/上衣/裤子/背包/背心）的物品 ID 与名称。
        /// </summary>
        private static string BuildClothing(UnturnedPlayer up)
        {
            var sb = new StringBuilder();
            sb.Append('{');
            try
            {
                var c = up.Player.clothing;
                if (c != null)
                {
                    sb.Append("\"hat\":").Append(ItemDesc(c.hat))
                      .Append(",\"glasses\":").Append(ItemDesc(c.glasses))
                      .Append(",\"mask\":").Append(ItemDesc(c.mask))
                      .Append(",\"shirt\":").Append(ItemDesc(c.shirt))
                      .Append(",\"pants\":").Append(ItemDesc(c.pants))
                      .Append(",\"backpack\":").Append(ItemDesc(c.backpack))
                      .Append(",\"vest\":").Append(ItemDesc(c.vest));
                }
            }
            catch (Exception ex)
            {
                Logger.LogWarning("[PanelBridge] 读取衣物失败：" + ex.Message);
            }
            sb.Append('}');
            return sb.ToString();
        }

        /// <summary>物品槽位描述——ID + 服务端真实名称，0 表示未穿戴。</summary>
        private static string ItemDesc(ushort id)
        {
            if (id == 0) return "{\"id\":0,\"name\":\"\"}";
            return string.Format("{{\"id\":{0},\"name\":\"{1}\"}}", id, Esc(AttachmentName(id)));
        }

        /// <summary>
        /// 背包页布局——每页的格子宽高与物品占用位置（x,y）。
        /// 前端据此绘制各衣物/背包提供的格子网格，并高亮物品所在格。
        /// Unturned 页 0=主背包，1=背心，2=衬衫，3=裤子，4=背包，5=帽子，6=眼镜，7=面罩（运行时以 getWidth 为准）。
        /// </summary>
        private static string BuildInventoryPages(UnturnedPlayer up)
        {
            var pages = new List<string>();
            try
            {
                var inv = up.Inventory;
                for (byte page = 0; page < 8; page++)
                {
                    byte width = 0, height = 0;
                    try { width = inv.getWidth(page); height = inv.getHeight(page); } catch { }
                    var items = new List<string>();
                    try
                    {
                        byte count = inv.getItemCount(page);
                        for (byte i = 0; i < count; i++)
                        {
                            var item = inv.getItem(page, i);
                            if (item == null || item.item == null) continue;
                            byte x = 0, y = 0, sizeX = 1, sizeY = 1;
                            try { x = item.x; y = item.y; sizeX = item.size_x; sizeY = item.size_y; } catch { }
                            items.Add(string.Format("{{\"index\":{0},\"x\":{1},\"y\":{2},\"sizeX\":{3},\"sizeY\":{4},\"itemId\":{5},\"amount\":{6}}}",
                                i, x, y, sizeX, sizeY, item.item.id, item.item.amount));
                        }
                    }
                    catch { }
                    pages.Add(string.Format("{{\"page\":{0},\"width\":{1},\"height\":{2},\"items\":[{3}]}}",
                        page, width, height, string.Join(",", items)));
                }
            }
            catch (Exception ex)
            {
                Logger.LogWarning("[PanelBridge] 读取背包页布局失败：" + ex.Message);
            }
            return "[" + string.Join(",", pages) + "]";
        }

        /// <summary>
        /// 地图元数据——地图名、尺寸、边界。前端据此把玩家坐标归一化到地图示意图上。
        /// Level.size 是地图像素尺寸，Level.border 是边界宽度（ Unturned 地图坐标通常在 -size/2..size/2）。
        /// </summary>
        private static string BuildMapInfo()
        {
            string name = "", sizeText = "0", borderText = "0";
            try
            {
                if (Level.info != null) name = Level.info.name ?? "";
                sizeText = N(Level.size);
                borderText = N(Level.border);
            }
            catch (Exception ex)
            {
                Logger.LogWarning("[PanelBridge] 读取地图信息失败：" + ex.Message);
            }
            return string.Format("{{\"name\":\"{0}\",\"size\":{1},\"border\":{2}}}",
                Esc(name), sizeText, borderText);
        }

        /// <summary>
        /// 手持物品详情——玩家当前装备的物品。若为枪械，导出枪械型号、弹药、开火模式、配件。
        /// 通过 Player.equipment 读取；headless 下 useable 可能为 null，
        /// 此时退回只报 itemID + 从 state 字节解析配件。
        /// </summary>
        private static string BuildHeldItem(UnturnedPlayer up)
        {
            try
            {
                var player = up.Player;
                if (player == null || player.equipment == null) return "null";
                var equip = player.equipment;
                ushort itemId = equip.itemID;
                if (itemId == 0) return "null";

                // 物品名称（通过资产图鉴反查）
                var asset = Assets.find(EAssetType.ITEM, itemId) as ItemAsset;
                string itemName = asset == null ? "" : (asset.itemName ?? asset.FriendlyName ?? "");

                var sb = new StringBuilder();
                sb.Append("{\"itemId\":").Append(itemId)
                  .Append(",\"name\":\"").Append(Esc(itemName)).Append('"');

                bool isGun = asset is ItemGunAsset;
                sb.Append(",\"isGun\":").Append(isGun ? "true" : "false");

                if (isGun)
                {
                    var gunAsset = (ItemGunAsset)asset;
                    sb.Append(",\"gun\":").Append(BuildGunDetails(equip, gunAsset));
                }
                sb.Append('}');
                return sb.ToString();
            }
            catch (Exception ex)
            {
                Logger.LogWarning("[PanelBridge] 读取手持物品失败：" + ex.Message);
                return "null";
            }
        }

        /// <summary>
        /// 枪械详情——从 equipment.state 字节解析配件 ID，从 useable 读取弹药/开火模式（若可用）。
        /// Unturned 枪械 state 字节序（服务端权威）：
        ///   [0..1] sightID, [2..3] tacticalID, [4..5] gripID, [6..7] barrelID, [8..9] magazineID（ushort 小端）
        /// 弹药数在 state 尾部（每个已装弹匣 ushort），若 useable 可读则直接用 ammo 数组。
        /// </summary>
        private static string BuildGunDetails(PlayerEquipment equip, ItemGunAsset gunAsset)
        {
            var sb = new StringBuilder();
            sb.Append('{');

            // 枪械静态属性
            sb.Append("\"ammoMin\":").Append(gunAsset.ammoMin)
              .Append(",\"ammoMax\":").Append(gunAsset.ammoMax)
              .Append(",\"firerate\":").Append(N(gunAsset.firerate));

            // 开火模式 + 弹药：useable 的这些字段是 internal，用反射读取
            string firemode = "unknown";
            int ammoTotal = -1;
            int ammoMagazine = -1;
            string ammoPerMagazine = "[]";
            try
            {
                var useable = equip.useable as UseableGun;
                if (useable != null)
                {
                    try
                    {
                        var fm = ReadMember(useable, "firemode");
                        if (fm != null) firemode = fm.ToString();
                    }
                    catch { }
                    try
                    {
                        var ammo = ReadMember(useable, "ammo") as ushort[];
                        if (ammo != null && ammo.Length > 0)
                        {
                            ammoMagazine = ammo[0];
                            int total = 0;
                            var mags = new List<string>();
                            for (int i = 0; i < ammo.Length; i++)
                            {
                                total += ammo[i];
                                mags.Add(ammo[i].ToString());
                            }
                            ammoTotal = total;
                            ammoPerMagazine = "[" + string.Join(",", mags) + "]";
                        }
                    }
                    catch { }
                    try
                    {
                        var reloading = ReadMember(useable, "isReloading");
                        var aiming = ReadMember(useable, "isAiming");
                        sb.Append(",\"isReloading\":").Append(reloading is bool && (bool)reloading ? "true" : "false");
                        sb.Append(",\"isAiming\":").Append(aiming is bool && (bool)aiming ? "true" : "false");
                    }
                    catch { }
                }
            }
            catch { }
            sb.Append(",\"ammoPerMagazine\":").Append(ammoPerMagazine);
            sb.Append(",\"firemode\":\"").Append(Esc(firemode)).Append('"')
              .Append(",\"ammoTotal\":").Append(ammoTotal)
              .Append(",\"ammoMagazine\":").Append(ammoMagazine);

            // 配件：从 state 字节解析；不足 10 字节则用资产默认配件
            // magazineID 是 internal，用公开方法 GetMagazineID() 读取
            ushort sight = gunAsset.sightID, tactical = gunAsset.tacticalID,
                   grip = gunAsset.gripID, barrel = gunAsset.barrelID;
            ushort magazine = 0;
            try
            {
                var getMag = typeof(ItemGunAsset).GetMethod("GetMagazineID",
                    System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic |
                    System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.InvokeMethod);
                if (getMag != null)
                {
                    var m = getMag.Invoke(gunAsset, null);
                    if (m is ushort) magazine = (ushort)m;
                    else if (m != null) magazine = Convert.ToUInt16(m);
                }
            }
            catch { }
            try
            {
                byte[] state = equip.state;
                if (state != null && state.Length >= 10)
                {
                    sight = BitConverter.ToUInt16(state, 0);
                    tactical = BitConverter.ToUInt16(state, 2);
                    grip = BitConverter.ToUInt16(state, 4);
                    barrel = BitConverter.ToUInt16(state, 6);
                    magazine = BitConverter.ToUInt16(state, 8);
                }
            }
            catch { }
            sb.Append(",\"attachments\":").Append(BuildAttachments(sight, tactical, grip, barrel, magazine));

            sb.Append('}');
            return sb.ToString();
        }

        /// <summary>
        /// 读取对象成员（字段或属性），包括 internal/private——Unturned 很多运行时字段不公开。
        /// </summary>
        private static object ReadMember(object obj, string name)
        {
            if (obj == null) return null;
            var type = obj.GetType();
            const System.Reflection.BindingFlags flags =
                System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic |
                System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.FlattenHierarchy;
            var field = type.GetField(name, flags);
            if (field != null) return field.GetValue(obj);
            var prop = type.GetProperty(name, flags);
            if (prop != null) return prop.GetValue(obj, null);
            return null;
        }

        /// <summary>背包中未装备枪械的详情——只有配件（无实时弹药/开火模式）。</summary>
        private static string BuildGunFromState(ushort sight, ushort tactical, ushort grip, ushort barrel, ushort magazine)
        {
            return string.Format("{{\"attachments\":{0}}}",
                BuildAttachments(sight, tactical, grip, barrel, magazine));
        }

        /// <summary>配件 ID + 名称（从服务端物品资产反查真实名称）。</summary>
        private static string BuildAttachments(ushort sight, ushort tactical, ushort grip, ushort barrel, ushort magazine)
        {
            return string.Format(
                "{{\"sight\":{0},\"sightName\":\"{1}\",\"tactical\":{2},\"tacticalName\":\"{3}\"," +
                "\"grip\":{4},\"gripName\":\"{5}\",\"barrel\":{6},\"barrelName\":\"{7}\"," +
                "\"magazine\":{8},\"magazineName\":\"{9}\"}}",
                sight, Esc(AttachmentName(sight)), tactical, Esc(AttachmentName(tactical)),
                grip, Esc(AttachmentName(grip)), barrel, Esc(AttachmentName(barrel)),
                magazine, Esc(AttachmentName(magazine)));
        }

        private static string AttachmentName(ushort id)
        {
            if (id == 0) return "";
            try
            {
                var asset = Assets.find(EAssetType.ITEM, id) as ItemAsset;
                if (asset == null) return "";
                return asset.itemName ?? asset.FriendlyName ?? "";
            }
            catch { return ""; }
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
                        // 枪械类物品附配件详情（从 item.state 解析）
                        string detail = "";
                        try
                        {
                            var asset = Assets.find(EAssetType.ITEM, item.item.id) as ItemAsset;
                            if (asset is ItemGunAsset && item.item.state != null && item.item.state.Length >= 10)
                            {
                                var st = item.item.state;
                                detail = ",\"gun\":" + BuildGunFromState(
                                    BitConverter.ToUInt16(st, 0), BitConverter.ToUInt16(st, 2),
                                    BitConverter.ToUInt16(st, 4), BitConverter.ToUInt16(st, 6),
                                    BitConverter.ToUInt16(st, 8));
                            }
                        }
                        catch { }
                        // page/index 是删除/回收命令的定位键——必须给数字，
                        // 前端只用 slot 字符串无法唯一定位到背包格子。
                        items.Add(string.Format(
                            "{{\"itemId\":{0},\"amount\":{1},\"slot\":\"页{2}\",\"page\":{2},\"index\":{3},\"quality\":{4},\"x\":{5},\"y\":{6},\"sizeX\":{7},\"sizeY\":{8}{9}}}",
                            item.item.id, item.item.amount, page, i, item.item.quality,
                            item.x, item.y, item.size_x, item.size_y, detail));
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
