import type { ServerId } from '../types/branded.js';

/** 一次存档备份的摘要 */
export interface BackupSummary {
  /** 备份唯一标识（时间戳目录名） */
  id: string;
  /** 创建时间 ISO 字符串 */
  createdAt: string;
  /** 备份占用字节数 */
  sizeBytes: number;
  /** 备份时服务端是否在运行（运行中备份可能不含最新内存数据） */
  capturedWhileRunning: boolean;
}

/** 备份列表响应 */
export interface BackupListResponse {
  serverId: ServerId;
  backups: BackupSummary[];
  /** 最多保留份数 */
  keepLimit: number;
}

/** 备份操作结果 */
export interface BackupActionResult {
  message: string;
  backupId?: string;
}

/**
 * 存档备份服务——手动/自动备份、回滚、下载、清理。
 *
 * 备份目录位于实例目录下的 Backups/，跟随实例一起删除；
 * 回滚要求实例处于停止状态，避免写到正在运行的存档。
 */
export interface IBackupService {
  list(serverId: ServerId): Promise<BackupListResponse>;
  create(serverId: ServerId, label?: string): Promise<BackupActionResult>;
  restore(serverId: ServerId, backupId: string): Promise<BackupActionResult>;
  remove(serverId: ServerId, backupId: string): Promise<BackupActionResult>;
  /** 打包备份为 zip 的绝对路径（供下载路由流式返回） */
  archivePath(serverId: ServerId, backupId: string): Promise<{ filePath: string; fileName: string }>;
}
