import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../api/client.js';
import { errorMessage } from '../lib/utils.js';
import type { BackupListResponse } from '@unturned-manager/shared';

/** 存档备份列表与操作——15 秒轮询，操作后手动刷新 */
export function useBackups(serverId: string) {
  const [data, setData] = useState<BackupListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!serverId) return;
    try {
      const res = await apiClient.get<{ data: BackupListResponse }>(
        `/servers/${serverId}/backups`,
      );
      setData(res.data.data);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, '加载备份列表失败'));
    } finally {
      setLoading(false);
    }
  }, [serverId]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 15_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const create = useCallback(async (label?: string) => {
    await apiClient.post(`/servers/${serverId}/backups`, { label });
    await refresh();
  }, [serverId, refresh]);

  const restore = useCallback(async (backupId: string) => {
    await apiClient.post(`/servers/${serverId}/backups/${backupId}/restore`);
    await refresh();
  }, [serverId, refresh]);

  const remove = useCallback(async (backupId: string) => {
    await apiClient.delete(`/servers/${serverId}/backups/${backupId}`);
    await refresh();
  }, [serverId, refresh]);

  const downloadUrl = useCallback(
    (backupId: string) => `/api/servers/${serverId}/backups/${backupId}/download`,
    [serverId],
  );

  return { data, loading, error, refresh, create, restore, remove, downloadUrl };
}
