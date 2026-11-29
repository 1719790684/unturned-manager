-- 008: 定时任务表——按实例存储 cron 计划（重启/停服/存档/备份/广播）
CREATE TABLE IF NOT EXISTS scheduled_tasks (
  id TEXT PRIMARY KEY,
  server_id TEXT NOT NULL,
  name TEXT NOT NULL,
  minute TEXT NOT NULL,
  hour TEXT NOT NULL,
  day TEXT NOT NULL,
  month TEXT NOT NULL,
  weekday TEXT NOT NULL,
  action TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_run TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scheduled_tasks_server ON scheduled_tasks(server_id);
