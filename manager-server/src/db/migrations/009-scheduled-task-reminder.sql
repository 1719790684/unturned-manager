-- 009: 定时任务提前提醒——执行前 N 分钟在游戏内发公告
ALTER TABLE scheduled_tasks ADD COLUMN reminder_minutes INTEGER;
ALTER TABLE scheduled_tasks ADD COLUMN reminder_message TEXT;
