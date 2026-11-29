# 玩家数据桥接插件（实验性）

这个目录是**服务端插件源码**，目的是把玩家游戏内数据（位置、状态、背包、领地）写入快照文件，供 Web 面板的玩家详情页读取。

## 当前状态：未验证，请勿直接安装

在服务器上实测编译时，当前 Unturned 3.x 版本的 API 与常见教程中的旧版差异很大，源码尚未完全适配：

- `UnturnedPlayer.AllPlayers` 在新版中不存在
- `PlayerInventory.items` 由单页改为 `Items[]` 数组，`getItem` 签名不同
- `StructureManager.structures` / `BarricadeManager.barricades` 字段已变更
- `Rocket.Logging` 命名空间位置不同
- SteamID 类型 `CSteamID` 需要额外程序集引用

因此这个插件**没有被安装到正在运行的服务端**，也不会随面板升级自动启用。

## Web 端已就绪的部分

即使没有插件，以下功能已经可用：

- 玩家列表（在线玩家、管理员/黑名单状态）
- **发放物资**（按分类浏览物资图鉴、自定义编号、数量）
- 详情面板的数据接口与展示组件（等插件数据就绪后自动显示）

Web 面板读取快照的路径约定为：

```
Servers/<实例ID>/Rocket/PluginData/players.json
```

快照格式：

```json
{
  "generatedAt": "2026-11-30T00:00:00.000Z",
  "players": [
    {
      "steamId": "76561198...",
      "name": "玩家名",
      "character": "角色名",
      "position": { "x": 0, "y": 0, "z": 0, "yaw": 0, "map": "PEI" },
      "vitals": { "health": 100, "hunger": 90, "thirst": 80, "infection": 0, "broken": false },
      "inventory": [{ "itemId": 22, "amount": 5, "name": "绷带" }],
      "territory": { "structureCount": 0, "barricadeCount": 0 },
      "playtimeSeconds": 0
    }
  ]
}
```

快照超过 30 秒会被视为过期，面板显示"需要安装数据插件"的提示。

## 适配建议

如果要继续完成插件，建议按这个顺序：

1. 用 `monodis --method <程序集>` 反射确认当前版本的真实 API 签名
2. 先做一个最小插件：只写固定的测试 JSON，确认能编译、加载、写文件
3. 逐步加玩家集合遍历、状态读取
4. 最后加背包和领地（这两处 API 变化最大）

编译命令见 `build.sh`，需要在装有服务端和 mono-devel 的机器上执行。

**警告**：插件加载失败会导致服务端启动异常。请务必在测试实例上验证后再用于正式服。
