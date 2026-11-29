import type Database from 'better-sqlite3';
import type { AuditCategory, AuditEntry, AuditQuery, IAuditService } from '@unturned-manager/shared';

interface AuditRow {
  id: number;
  created_at: string;
  category: string;
  action: string;
  detail: string;
  ip: string;
  success: number;
}

/** 审计日志服务——只记录事件摘要，绝不写入密码或令牌原文。 */
export class AuditService implements IAuditService {
  constructor(private db: Database.Database) {}

  record(entry: {
    category: AuditCategory;
    action: string;
    detail?: string;
    ip?: string;
    success?: boolean;
  }): void {
    try {
      this.db
        .prepare(
          'INSERT INTO audit_log (category, action, detail, ip, success) VALUES (?, ?, ?, ?, ?)',
        )
        .run(
          entry.category,
          entry.action,
          this.sanitize(entry.detail ?? ''),
          entry.ip ?? '',
          entry.success === false ? 0 : 1,
        );
    } catch {
      // 审计写入失败不能影响主流程
    }
  }

  async query(params: AuditQuery = {}): Promise<AuditEntry[]> {
    const limit = Math.min(Math.max(params.limit ?? 100, 1), 500);
    const rows = (
      params.category
        ? this.db
            .prepare(
              'SELECT * FROM audit_log WHERE category = ? ORDER BY id DESC LIMIT ?',
            )
            .all(params.category, limit)
        : this.db
            .prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?')
            .all(limit)
    ) as AuditRow[];
    return rows.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      category: row.category as AuditCategory,
      action: row.action,
      detail: row.detail,
      ip: row.ip,
      success: row.success === 1,
    }));
  }

  /** 截断过长内容，防止把异常堆栈或敏感串整段写进日志 */
  private sanitize(text: string): string {
    return text.replace(/[\r\n]/g, ' ').slice(0, 300);
  }
}
