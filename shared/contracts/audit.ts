/** 审计日志分类 */
export type AuditCategory = 'auth' | 'security' | 'server' | 'player';

/** 审计日志条目 */
export interface AuditEntry {
  id: number;
  createdAt: string;
  category: AuditCategory;
  action: string;
  detail: string;
  ip: string;
  success: boolean;
}

/** 审计日志查询参数 */
export interface AuditQuery {
  category?: AuditCategory;
  limit?: number;
}

/** 审计日志契约 */
export interface IAuditService {
  record(entry: {
    category: AuditCategory;
    action: string;
    detail?: string;
    ip?: string;
    success?: boolean;
  }): void;
  query(params?: AuditQuery): Promise<AuditEntry[]>;
}
