import { cn } from '../../lib/utils.js';

interface SkeletonProps {
  className?: string;
  /** 行数（text 模式） */
  lines?: number;
}

/**
 * 骨架屏——数据加载时占位，避免空白与布局跳动。
 * 微光动画由 index.css 的 .panel-skeleton 提供，动效关闭时自动静止。
 */
export function Skeleton({ className, lines = 1 }: SkeletonProps) {
  if (lines === 1) {
    return <div className={cn('panel-skeleton h-4 w-full', className)} aria-hidden="true" />;
  }
  return (
    <div className="space-y-2" aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          className={cn('panel-skeleton h-4', i === lines - 1 ? 'w-2/3' : 'w-full', className)}
        />
      ))}
    </div>
  );
}

/** 卡片骨架——模拟一张卡片的内容区 */
export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('panel-card space-y-3', className)} aria-hidden="true">
      <div className="panel-skeleton h-5 w-1/3 rounded" />
      <Skeleton lines={3} />
      <div className="panel-skeleton h-8 w-24 rounded" />
    </div>
  );
}
