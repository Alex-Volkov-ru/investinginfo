import { ReactNode } from 'react';

export const AdminHelpHint = ({ children }: { children: ReactNode }) => (
  <div className="surface-inset mx-4 mb-4 rounded-2xl p-4 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{children}</div>
);

/* ── Секция с заголовком ── */

interface AdminSectionProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export const AdminSection = ({ title, subtitle, actions, children, className = '' }: AdminSectionProps) => (
  <section className={`admin-section !rounded-[20px] !border-gray-200/70 dark:!border-white/10 !shadow-none ${className}`}>
    <div className="admin-section-header">
      <div>
        <h3 className="section-heading !mb-0">{title}</h3>
        {subtitle && <p className="mt-1 text-sm leading-relaxed text-gray-500 dark:text-gray-400">{subtitle}</p>}
      </div>
      {actions && <div className="admin-section-actions">{actions}</div>}
    </div>
    <div className="admin-section-body">{children}</div>
  </section>
);

/* ── Таблица ── */

interface AdminTableProps {
  children: ReactNode;
  maxHeight?: string;
  className?: string;
}

export const AdminTableWrap = ({ children, maxHeight, className = '' }: AdminTableProps) => (
  <div
    className={`admin-table-wrap custom-scrollbar ${className}`}
    style={maxHeight ? { maxHeight } : undefined}
  >
    <table className="admin-table">{children}</table>
  </div>
);

export const AdminTableHead = ({ children }: { children: ReactNode }) => (
  <thead className="admin-table-head">{children}</thead>
);

export const AdminTableBody = ({ children }: { children: ReactNode }) => (
  <tbody className="admin-table-body">{children}</tbody>
);

export const AdminEmptyRow = ({ colSpan, children = 'Нет данных' }: { colSpan: number; children?: ReactNode }) => (
  <tr>
    <td colSpan={colSpan} className="admin-table-empty !py-10">
      <div className="empty-state !p-0 text-sm">{children}</div>
    </td>
  </tr>
);

/* ── Формы ── */

export const adminInputClass = 'input !min-h-[44px]';
export const adminSelectClass = 'input !min-h-[44px]';

interface AdminFieldProps {
  label: string;
  children: ReactNode;
  className?: string;
}

export const AdminField = ({ label, children, className = '' }: AdminFieldProps) => (
  <label className={`admin-field flex-1 min-w-[140px] ${className}`}>
    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</span>
    {children}
  </label>
);

export const AdminFormRow = ({ children }: { children: ReactNode }) => (
  <div className="admin-form-row">{children}</div>
);

/* ── Статистика ── */

interface StatItem {
  label: string;
  value: string;
  tone?: 'default' | 'green' | 'red' | 'blue' | 'amber';
}

export const AdminStatGrid = ({ items }: { items: StatItem[] }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 flex-1">
    {items.map((item) => (
      <div key={item.label} className="stat-card min-w-0 !p-4">
        <div className="stat-label">{item.label}</div>
        <div className={`mt-2 text-xl font-semibold tracking-tight tabular-nums break-words ${item.tone === 'red' ? 'text-red-600 dark:text-red-400' : item.tone === 'amber' ? 'text-amber-700 dark:text-amber-400' : item.tone === 'blue' ? 'text-blue-600 dark:text-blue-400' : item.tone === 'green' ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-900 dark:text-gray-100'}`}>{item.value}</div>
      </div>
    ))}
  </div>
);

/* ── Бейджи ── */

const badgeTone: Record<string, string> = {
  ok: 'admin-badge-ok',
  warn: 'admin-badge-warn',
  danger: 'admin-badge-danger',
  muted: 'admin-badge-muted',
};

export const AdminBadge = ({ tone = 'muted', children }: { tone?: keyof typeof badgeTone; children: ReactNode }) => (
  <span className={`admin-badge ${badgeTone[tone] || badgeTone.muted}`}>{children}</span>
);

/* ── Toolbar ── */

export const AdminToolbar = ({ left, right }: { left?: ReactNode; right?: ReactNode }) => (
  <div className="admin-toolbar">
    <div className="admin-toolbar-left">{left}</div>
    {right && <div className="admin-toolbar-right">{right}</div>}
  </div>
);

export const AdminLoading = () => (
  <div className="admin-loading" role="status" aria-live="polite">
    <div className="admin-loading-spinner" />
    <span>Загрузка...</span>
  </div>
);

/* ── Кнопка удаления в таблице ── */

export const AdminDeleteBtn = ({ onClick, label = 'Удалить' }: { onClick: () => void; label?: string }) => (
  <button type="button" className="admin-link-danger" onClick={onClick}>
    {label}
  </button>
);
