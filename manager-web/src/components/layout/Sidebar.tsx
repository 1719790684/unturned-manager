import { NavLink } from "react-router-dom";
import { motion } from "motion/react";
import {
  LayoutDashboard,
  Terminal,
  Settings,
  Package,
  FolderOpen,
  Rocket,
  Zap,
  Puzzle,
  User,
  LogOut,
  Archive,
  ScrollText,
  Palette,
  ShieldCheck,
  X,
} from "lucide-react";
import { ServerSelector } from "./ServerSelector.js";
import { useOptionalAuth } from "../../contexts/AuthContext.js";
import { useOptionalTheme } from "../../contexts/ThemeContext.js";
import { toast } from "sonner";

interface NavItem {
  to: string;
  icon: typeof LayoutDashboard;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", icon: LayoutDashboard, label: "仪表盘" },
  { to: "/console", icon: Terminal, label: "控制台" },
  { to: "/players", icon: User, label: "玩家" },
  { to: "/backups", icon: Archive, label: "存档备份" },
  { to: "/logs", icon: ScrollText, label: "日志中心" },
  { to: "/audit", icon: ShieldCheck, label: "审计日志" },
  { to: "/config/commands", icon: Settings, label: "配置" },
  { to: "/mods", icon: Package, label: "模组" },
  { to: "/ldm", icon: Puzzle, label: "Mod 框架" },
  { to: "/files", icon: FolderOpen, label: "文件" },
  { to: "/server-setup", icon: Rocket, label: "服务器设置" },
  { to: "/settings", icon: Zap, label: "系统设置" },
] as const;

interface SidebarProps {
  /** active 项指示器样式—— left-bar 左侧 3px 竖条（默认）/ background 背景色块 / pill 圆角胶囊 */
  indicatorStyle?: "left-bar" | "background" | "pill";
  /** 移动端抽屉是否展开 */
  mobileOpen?: boolean;
  /** 点击导航/关闭按钮时收起抽屉 */
  onClose?: () => void;
}

/**
 * Figma 5:29 Sidebar。
 *
 * active 项指示器用 motion 共享布局动画在两项之间滑动（layoutId = sidebar-active-bar）；
 * indicatorStyle 控制指示器形态，系统减弱动效偏好开启时退化为无动画。
 */
export function Sidebar({
  indicatorStyle = "left-bar",
  mobileOpen = false,
  onClose,
}: SidebarProps = {}) {
  const { theme, setTheme } = useOptionalTheme();
  const auth = useOptionalAuth();
  const handleLogout = () => {
    if (!auth) return;
    void auth.logout().then(() => toast.success("已退出登录"));
  };

  return (
    <aside
      data-testid="sidebar"
      data-indicator-style={indicatorStyle}
      data-mobile-open={mobileOpen ? "true" : "false"}
      className="panel-sidebar flex h-screen w-[260px] shrink-0 flex-col select-none"
    >
      {/* ── Logo ── */}
      <div className="flex items-center justify-between px-6 pt-5">
        <span className="text-xs font-normal tracking-normal text-emerald-500">
          UNTURNED MANAGER
        </span>
        {/* 移动端关闭按钮 */}
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭导航菜单"
          className="panel-mobile-close rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
        >
          <X size={18} />
        </button>
      </div>

      {/* ── 服务器选择器 ── */}
      <ServerSelector />

      {/* ── 导航 ── */}
      <nav className="mt-2">
        {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            onClick={onClose}
            className={({ isActive }) =>
              `relative flex items-center h-[40px] px-6 text-sm font-normal transition-colors ${
                isActive ? "" : "hover:text-slate-200"
              }`
            }
            style={({ isActive }) => ({
              color: isActive ? "var(--panel-nav-active)" : "var(--panel-nav-idle)",
              backgroundColor:
                isActive && indicatorStyle === "background"
                  ? "var(--panel-nav-active-bg)"
                  : isActive && indicatorStyle === "pill"
                    ? "var(--panel-nav-pill-bg)"
                    : "transparent",
              borderRadius:
                isActive && indicatorStyle === "pill" ? "9999px" : undefined,
              margin:
                isActive && indicatorStyle === "pill" ? "0 12px" : undefined,
            })}
          >
            {({ isActive }) => (
              <>
                {isActive && indicatorStyle === "left-bar" && (
                  <motion.span
                    layoutId="sidebar-active-bar"
                    data-testid="sidebar-active-bar"
                    className="absolute left-0 top-1/2 -translate-y-1/2 h-[22px] w-[3px] panel-nav-active-bar"
                    transition={{ type: "spring", stiffness: 400, damping: 35 }}
                    aria-hidden="true"
                  />
                )}
                {isActive && indicatorStyle === "pill" && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    data-testid="sidebar-active-pill"
                    className="absolute inset-0 rounded-full"
                    style={{ backgroundColor: "var(--panel-nav-pill-bg)" }}
                    transition={{ type: "spring", stiffness: 400, damping: 35 }}
                    aria-hidden="true"
                  />
                )}
                <Icon size={16} className="shrink-0" />
                <span className="ml-2">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* ── Divider ── */}
      <div
        className="mx-6 h-px shrink-0 mt-[20px] mb-[19px]"
        style={{ backgroundColor: "var(--panel-divider)" }}
      />

      {/* ── User ── */}
      <div className="flex items-center gap-2 px-6 h-[40px] shrink-0 text-sm font-normal text-slate-400">
        <User size={16} className="shrink-0" />
        <span>管理员</span>
        <button
          type="button"
          onClick={() => setTheme(theme === "game" ? "classic" : "game")}
          data-testid="sidebar-theme-toggle"
          aria-label="切换主题"
          title={theme === "game" ? "切换到经典深色" : "切换到游戏面板风格"}
          className="ml-auto p-1 rounded hover:text-slate-200 hover:bg-slate-800"
        >
          <Palette size={15} />
        </button>
        <button
          type="button"
          onClick={handleLogout}
          data-testid="sidebar-logout"
          aria-label="退出登录"
          title="退出登录"
          className="ml-auto p-1 rounded hover:text-slate-200 hover:bg-slate-800"
        >
          <LogOut size={15} />
        </button>
      </div>

      <div className="flex-1" />
    </aside>
  );
}
