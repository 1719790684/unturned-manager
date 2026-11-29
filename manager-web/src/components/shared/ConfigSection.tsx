import type { ReactNode } from 'react';

/**
 * 配置表单分组容器——字段集的视觉分组。
 * 在 ConfigPage 和 SettingsPage 中复用，避免硬编码 inline style。
 *
 * 标题是可点击的折叠开关，默认展开；用清晰的强调色与层级感，
 * 避免旧版灰色小字在分组间难以区分的问题。
 */
interface ConfigSectionProps {
  title: string;
  children: ReactNode;
  /** 分组下面再加一个子标题（可选） */
  subtitle?: string;
  /** 标题行右侧操作区（可选，如「管理物品清单」按钮） */
  actions?: ReactNode;
}

export function ConfigSection({
  title,
  subtitle,
  children,
  actions,
}: ConfigSectionProps) {
  return (
    <fieldset className="panel-config-section">
      <legend className="panel-config-legend">
        <span className="panel-config-legend-title">
          <span className="panel-config-legend-mark" aria-hidden="true" />
          <span>{title}</span>
        </span>
      </legend>
      {/* 标题行右侧操作区——单独放，避免 legend 内布局在窄屏溢出 */}
      {actions && <div className="panel-config-actions-row">{actions}</div>}
      {subtitle && <p className="panel-config-subtitle">{subtitle}</p>}
      <div className="space-y-3">{children}</div>
    </fieldset>
  );
}
