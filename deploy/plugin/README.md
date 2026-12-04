# 玩家数据桥接插件

## 快照字段

`players.json` 顶层包含：
- `mapInfo`：地图名、尺寸（`Level.size`）、边界——前端据此把玩家坐标归一化到地图示意图
- `players[]`：每个玩家含 `position`、`vitals`、`inventory`、`territory`、`heldItem`（当前手持）

枪械详情（`heldItem.gun` 或 `inventory[].gun`）包含：
- `firemode`：SAFETY / SEMI / AUTO / BURST
- `ammoMagazine` / `ammoTotal`：当前弹匣与全部弹药数
- `ammoMin` / `ammoMax` / `firerate`：枪械资产属性
- `attachments`：瞄具/战术/握把/枪管/弹匣的 ID 与服务端真实名称（从 `state` 字节解析）

> 配件解析依赖 Unturned 枪械 state 字节序；手持枪械的弹药/开火模式通过反射读取 internal 字段，读取失败时降级为 -1 / unknown，不影响其它数据。
（已部署）

把玩家游戏内状态写入快照文件，供 Web 面板的玩家详情页读取。**不监听端口、不执行外部命令**，所有游戏对象访问都在 Unity 主线程。

## 状态：已编译、已安装、已验证

- 已安装到实例：`Servers/zhoubaiTest001/Rocket/Plugins/UnturnedManager.PanelBridge.dll`
- 快照路径：`Servers/<实例>/Rocket/PluginData/players.json`，每 3 秒更新
- 物品图鉴：`Servers/<实例>/Rocket/PluginData/catalog.json`，插件启动时遍历 `Assets.find(EAssetType.ITEM, id)` 导出服务端全部真实物品（实测 1937 项），已用于生成前端图鉴
- 已实测：面板发放 5 个绷带（ID 95）后，背包快照从 0 件变为 5 件，状态/位置/朝向均正常

### 关于物品 ID 的准确性

前端图鉴的 1937 条 ID 与名称来自本插件的服务端运行时导出，与服务端游戏版本完全一致。
以前使用网上静态 ID 表（3.20 版）存在大量错误（例如 ID 4 实际是 Eaglefire 而非工兵铲、ID 277 实际是 Carjack 而非水），现已全部更正。
服务端物品更新后，重新加载插件会刷新 `catalog.json`，可据此再生成前端图鉴。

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
