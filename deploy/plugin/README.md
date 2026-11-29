# 玩家数据桥接插件（已部署）

把玩家游戏内状态写入快照文件，供 Web 面板的玩家详情页读取。**不监听端口、不执行外部命令**，所有游戏对象访问都在 Unity 主线程。

## 状态：已编译、已安装、已验证

- 已安装到实例：`Servers/zhoubaiTest001/Rocket/Plugins/UnturnedManager.PanelBridge.dll`
- 快照路径：`Servers/<实例>/Rocket/PluginData/players.json`，每 3 秒更新
- 已实测：面板发放 5 个绷带（ID 95）后，背包快照从 0 件变为 5 件，状态/位置/朝向均正常

## 提供的数据

| 字段 | 来源 | 说明 |
|---|---|---|
| name / character | SteamName / CharacterName | Steam 昵称与角色名 |
| position | `UnturnedPlayer.Position` / `Rotation` | X/Y/Z 坐标、朝向、地图名 |
| vitals | `Health/Hunger/Thirst/Infection/Broken` | 生命、饥饿、口渴、感染、骨折 |
| inventory | `PlayerInventory.getItemCount/getItem` | 遍历 8 个背包页，含物品 ID、数量、所在页 |
| territory | `StructureManager.regions` / `BarricadeManager.regions` | **全图**建筑/路障总数（见下方限制） |

## 已知限制

- **玩家第一人称画面无法获取**：headless 服务端没有 GPU 与渲染管线，无法截图。面板提供的是基于坐标与朝向的方位图 + 罗盘。
- **领地是全区统计**：owner 信息在 internal `BarricadeData` 上，C# 插件无法直接读取，因此退化为全图建筑/路障总数，面板已标注。若需要精确到玩家个人的领地，需要反射访问 internal 字段（有版本兼容风险）。
- 物品名称不在快照里：插件只输出物品 ID，Web 端用图鉴匹配名称。图鉴未收录的物品显示编号。

## 重新编译

在装有服务端与 mono-devel 的机器上：

```bash
INSTALL_DIR=/opt/unturned ./build.sh
```

编译需要引用：Assembly-CSharp、UnityEngine、UnityEngine.CoreModule、netstandard、com.rlabrecque.steamworks.net、Rocket.API/Core/Unturned。

## 安装步骤

1. 停服
2. 复制 DLL 到 `<实例>/Rocket/Plugins/`
3. 启动服务端，日志出现 `[PanelBridge] 已加载` 即成功
4. 面板玩家页会自动读取快照；插件未加载时显示"需要安装数据插件"

**警告**：插件加载失败会影响服务端启动。更新前请先备份当前 DLL。
