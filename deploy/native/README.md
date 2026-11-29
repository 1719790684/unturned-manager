# 直接部署（不使用容器）

这套脚本把面板作为普通 systemd 服务安装到 Linux 上，不依赖 Docker。适合希望直接管理进程、或容器不便使用的环境。

## 环境要求

- Ubuntu 22.04 / Debian 12（其他发行版需自行调整 `install.sh` 中的包名）
- Node.js 20 或更高版本
- 2G 以上可用内存（游戏服务端本身另需 1~1.5G）
- root 权限

## 安装

把整个项目上传到服务器（例如 `/tmp/unturned-manager`），然后执行：

```bash
cd /tmp/unturned-manager/deploy/native
sudo bash install.sh
```

脚本会自动完成：

1. 安装 32 位运行库与编译工具（Unturned 服务端需要）
2. 下载 SteamCMD
3. 创建无登录权限的运行用户 `unturned`
4. 复制项目到 `/opt/unturned-manager` 并安装依赖
5. 构建前端页面
6. 生成随机密钥与管理员初始密码（写入 `.env`，权限 600）
7. 注册并启动 systemd 服务

安装完成后终端会打印**初始管理员密码**和面板地址，请立即登录并修改密码。

## 可自定义的安装参数

通过环境变量覆盖默认值：

```bash
sudo PANEL_PORT=8080 GAME_DIR=/game INSTALL_BASE=/srv/panel bash install.sh
```

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PANEL_PORT` | `3001` | 面板监听端口 |
| `INSTALL_BASE` | `/opt/unturned-manager` | 面板程序目录 |
| `DATA_DIR` | `/var/lib/unturned-manager` | 数据库与日志目录 |
| `GAME_DIR` | `/opt/unturned` | 游戏服务端根目录 |
| `STEAMCMD_DIR` | `/opt/steamcmd` | SteamCMD 目录 |
| `RUN_USER` | `unturned` | 运行服务的系统用户 |

## 日常操作

```bash
# 查看状态
systemctl status unturned-manager

# 重启面板
systemctl restart unturned-manager

# 查看实时日志
journalctl -u unturned-manager -f

# 停止面板
systemctl stop unturned-manager
```

## 防火墙

面板端口需放行（默认 3001）。游戏端口由面板内的"端口放行"能力管理，或手动放行：

```bash
sudo ufw allow 3001/tcp
sudo ufw allow 27015/udp   # 游戏端口，按实际配置调整
sudo ufw allow 27016/udp   # 连接端口
```

## 升级

上传新代码到项目目录后重新执行安装脚本即可。脚本会保留已有 `.env`（密钥与密码不变），只更新程序文件与前端构建。

## 忘记管理员密码

两种方式，按情况选择：

**方式一：恢复码（推荐）**
在能登录时到「系统设置 → 恢复码」生成一组一次性恢复码并妥善保存。忘记密码后在登录页点「忘记密码？用恢复码找回」，输入用户名和任一恢复码，再设置新密码即可。恢复码用完即废，重设密码后其余码也会全部失效。

**方式二：命令行重置（恢复码也丢了）**
在有服务器访问权时执行：

```bash
cd /opt/unturned-manager/deploy/native
sudo bash reset-password.sh 你的新密码
```

新密码至少 8 位。执行后会重置管理员密码，并让所有旧会话与恢复码立即失效。

## 卸载

```bash
cd /opt/unturned-manager/deploy/native
sudo bash uninstall.sh
```

只移除 systemd 服务，游戏数据、存档与配置都会保留。

## 与容器部署的区别

| 项目 | 容器部署 | 直接部署 |
| --- | --- | --- |
| 运行方式 | Docker Compose | systemd 服务 |
| 依赖隔离 | 镜像内固定 | 依赖系统已装库 |
| 升级 | 重建镜像 | 重新执行安装脚本 |
| 数据目录 | 项目内 `data/`、`opt/` | `/var/lib`、`/opt/unturned` |
| 适用场景 | 快速迁移、环境一致 | 无容器环境、直接管理进程 |

两种方式使用同一份源码与同一套功能。
