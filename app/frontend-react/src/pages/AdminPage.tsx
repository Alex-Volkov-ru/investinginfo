import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { Check } from '../components/LocalIcons';
import { backupService, BackupInfo } from '../services/backupService';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { userService, UserListItem } from '../services/userService';
import { AdminInvestmentsTab } from '../components/admin/AdminInvestmentsTab';
import { AdminBudgetTab } from '../components/admin/AdminBudgetTab';
import { AdminObligationsTab } from '../components/admin/AdminObligationsTab';
import { AdminUserDrawer, AdminAuditLog } from '../components/admin/AdminUserExtras';
import { DeleteUserDialog } from '../components/admin/DeleteUserDialog';
import { adminService } from '../services/adminService';
import { apiClient } from '../lib/api';
import { BootstrapIcon } from '../components/BootstrapIcon';
import { usePresence } from '../contexts/PresenceContext';

type AdminTab = 'backups' | 'users' | 'investments' | 'budget' | 'obligations';

const AdminPage = () => {
  const { user } = useAuth();
  const { onlineUsers, isConnected, isUserOnline } = usePresence();
  const [activeTab, setActiveTab] = useState<AdminTab>('backups');

  const [loading, setLoading] = useState(false);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [diskUsage, setDiskUsage] = useState<any>(null);
  
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStaff, setFilterStaff] = useState<'all' | 'staff' | 'regular'>('all');
  const [presenceFilter, setPresenceFilter] = useState<'all' | 'online' | 'offline' | 'inactive'>('all');
  const [sortField, setSortField] = useState<'created_at' | 'last_login_at' | 'email'>('created_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [editingUser, setEditingUser] = useState<UserListItem | null>(null);
  const [editField, setEditField] = useState<'name' | 'email' | null>(null);
  const [editValue, setEditValue] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState<number | null>(null);
  const [backupMenuOpen, setBackupMenuOpen] = useState<string | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [selectedUser, setSelectedUser] = useState<UserListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserListItem | null>(null);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<number>>(new Set());

  const [confirm, setConfirm] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    confirmText?: string;
    confirmButtonClass?: string;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {} });

  const isStaff = !!user?.is_staff;

  const canShow = useMemo(() => isStaff, [isStaff]);

  const loadBackups = async () => {
    setLoading(true);
    try {
      const data = await backupService.list();
      setBackups(data.backups || []);
      setDiskUsage(data.disk_usage || null);
    } catch {
      // handled by interceptor
    } finally {
      setLoading(false);
    }
  };

  // Баг B4: пока идёт восстановление БД, часть запросов получает 503.
  // Обновляем список бэкапов с повторами (каждые 3 с, до 5 попыток) и
  // показываем info-сообщение вместо ошибки, запрос идёт без тоста
  // об ошибке (заголовок X-Silent-Error).
  const refreshBackupsAfterRestore = async (attempt = 0) => {
    if (attempt === 0) {
      toast.loading('Идёт восстановление базы данных, список обновим автоматически…', {
        id: 'backup-restore-retry',
      });
    }
    try {
      const res = await apiClient.get('/backups/list', {
        headers: { 'X-Silent-Error': '1' },
      });
      setBackups(res.data.backups || []);
      setDiskUsage(res.data.disk_usage || null);
      toast.dismiss('backup-restore-retry');
      toast.success('Список бэкапов обновлён');
    } catch {
      if (attempt < 5) {
        window.setTimeout(() => void refreshBackupsAfterRestore(attempt + 1), 3000);
      } else {
        toast.dismiss('backup-restore-retry');
        toast.error('Не удалось обновить список бэкапов');
      }
    }
  };

  const loadUsers = async () => {
    setUsersLoading(true);
    try {
      const data = await userService.listUsers();
      setUsers(data);
    } catch {
      // handled by interceptor
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    if (!canShow) return;
    if (activeTab === 'backups') {
      void loadBackups();
    } else if (activeTab === 'users' || activeTab === 'budget' || activeTab === 'obligations') {
      void loadUsers();
    }
  }, [activeTab, canShow]);

  const onCreateBackup = async () => {
    try {
      const res = await backupService.create();
      toast.success(res.message || 'Запущено создание бэкапа');
      setTimeout(() => void loadBackups(), 1500);
    } catch {
      // handled by interceptor
    }
  };

  const onRotate = async () => {
    try {
      const res = await backupService.rotate();
      toast.success(res.message || 'Ротация бэкапов запущена');
      setTimeout(() => void loadBackups(), 1500);
    } catch {
      // handled by interceptor
    }
  };

  const onUploadAndApply = () => {
    const file = uploadFile;
    if (!file) {
      toast.error('Выберите файл .sql или .sql.gz');
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.sql') && !lower.endsWith('.sql.gz')) {
      toast.error('Нужен файл .sql или .sql.gz');
      return;
    }
    setConfirm({
      isOpen: true,
      title: 'Применить загруженный бэкап',
      message: `Файл «${file.name}» заменит текущие данные в базе. После восстановления может понадобиться войти снова.`,
      confirmText: 'Загрузить и применить',
      confirmButtonClass: 'btn-danger',
      onConfirm: async () => {
        setConfirm((c) => ({ ...c, isOpen: false }));
        setUploading(true);
        try {
          const res = await backupService.upload(file, true);
          toast.success(res.message || 'Восстановление запущено');
          setUploadFile(null);
          if (uploadInputRef.current) uploadInputRef.current.value = '';
          setTimeout(() => void refreshBackupsAfterRestore(), 1500);
        } catch {
          // interceptor
        } finally {
          setUploading(false);
        }
      },
    });
  };

  const onRestore = async (filename: string) => {
    let statsText = '';
    try {
      const stats = await backupService.getCurrentStats();
      statsText = `\n\nТекущая БД: ${stats.users} пользов., ${stats.transactions} транз., ${stats.positions} поз., ${stats.portfolios} портф.`;
    } catch {
      // ignore
    }
    setConfirm({
      isOpen: true,
      title: 'Восстановление бэкапа',
      message: `Восстановить БД из ${filename}? Это перезапишет все данные в базе.${statsText}`,
      confirmText: 'Восстановить',
      confirmButtonClass: 'btn-danger',
      onConfirm: async () => {
        setConfirm((c) => ({ ...c, isOpen: false }));
        try {
          const res = await backupService.restore(filename, false);
          toast.success(res.message || 'Восстановление запущено');
          setTimeout(() => void refreshBackupsAfterRestore(), 1500);
        } catch {
          // handled by interceptor
        }
      },
    });
  };

  const onDelete = (filename: string) => {
    setConfirm({
      isOpen: true,
      title: 'Удаление бэкапа',
      message: `Удалить резервную копию «${filename}»? Файл будет удалён безвозвратно. Текущие данные базы не изменятся.`,
      confirmText: 'Удалить',
      confirmButtonClass: 'btn-danger',
      onConfirm: async () => {
        setConfirm((c) => ({ ...c, isOpen: false }));
        try {
          const res = await backupService.delete(filename);
          toast.success(res.message || 'Бэкап удален');
          await loadBackups();
        } catch {
          // handled by interceptor
        }
      },
    });
  };

  const handleToggleStaff = (user: UserListItem) => {
    const newStatus = !user.is_staff;
    setConfirm({
      isOpen: true,
      title: newStatus ? 'Назначить администратором' : 'Снять права администратора',
      message: `${newStatus ? 'Назначить' : 'Снять права администратора у'} пользователя ${user.email}?`,
      confirmText: newStatus ? 'Назначить' : 'Снять',
      confirmButtonClass: newStatus ? 'btn-primary' : 'btn-danger',
      onConfirm: async () => {
        setConfirm((c) => ({ ...c, isOpen: false }));
        try {
          await userService.toggleStaff(user.id, newStatus);
          toast.success(newStatus ? 'Права администратора назначены' : 'Права администратора сняты');
          await loadUsers();
        } catch {
          // handled by interceptor
        }
      },
    });
  };

  const openEditUser = (user: UserListItem, field: 'name' | 'email') => {
    setEditingUser(user);
    setEditField(field);
    setEditValue(field === 'name' ? (user.tg_username || '') : user.email);
  };

  const closeEditUser = () => {
    if (savingEdit) return;
    setEditingUser(null);
    setEditField(null);
    setEditValue('');
  };

  const handleSaveEdit = async () => {
    if (!editingUser || !editField) return;
    const value = editValue.trim();
    if (!value) return;
    setSavingEdit(true);
    try {
      if (editField === 'name') {
        await userService.adminUpdateName(editingUser.id, value);
        toast.success('Имя обновлено');
      } else {
        await userService.adminUpdateEmail(editingUser.id, value);
        toast.success('Почта обновлена');
      }
      await loadUsers();
      closeEditUser();
    } catch {
      // handled by interceptor
    } finally {
      setSavingEdit(false);
    }
  };

  const filteredAndSortedUsers = useMemo(() => {
    let filtered = users;

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (u) =>
          u.email.toLowerCase().includes(query) ||
          (u.tg_username && u.tg_username.toLowerCase().includes(query))
      );
    }

    if (filterStaff !== 'all') {
      filtered = filtered.filter((u) => (filterStaff === 'staff') === u.is_staff);
    }

    const inactiveMs = 30 * 24 * 60 * 60 * 1000;
    const isInactive = (u: UserListItem) =>
      !u.last_login_at || Date.now() - new Date(u.last_login_at).getTime() > inactiveMs;

    if (presenceFilter === 'online') {
      filtered = filtered.filter((u) => isUserOnline(u.id));
    } else if (presenceFilter === 'offline') {
      filtered = filtered.filter((u) => !isUserOnline(u.id));
    } else if (presenceFilter === 'inactive') {
      filtered = filtered.filter(isInactive);
    }

    const sorted = [...filtered].sort((a, b) => {
      let aVal: string | number | undefined;
      let bVal: string | number | undefined;

      if (sortField === 'email') {
        aVal = a.email.toLowerCase();
        bVal = b.email.toLowerCase();
      } else if (sortField === 'created_at') {
        aVal = new Date(a.created_at).getTime();
        bVal = new Date(b.created_at).getTime();
      } else if (sortField === 'last_login_at') {
        aVal = a.last_login_at ? new Date(a.last_login_at).getTime() : 0;
        bVal = b.last_login_at ? new Date(b.last_login_at).getTime() : 0;
      }

      if (aVal === undefined || bVal === undefined) return 0;
      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return sorted;
  }, [users, searchQuery, filterStaff, presenceFilter, sortField, sortDirection, isUserOnline]);

  if (!canShow) {
    return (
      <div className="card empty-state">
        <div className="section-heading">Доступ ограничен</div>
        <div className="page-description">Этот раздел доступен только администраторам системы.</div>
      </div>
    );
  }

  return (
    <div className="admin-page px-3 py-3 md:px-0 md:py-0 space-y-3 md:space-y-6">
      <div className="page-header flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="page-eyebrow">Управление системой</p>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Администрирование</h1>
          <p className="page-description">Пользователи, данные и состояние финансовых модулей.</p>
        </div>
        <div className="surface-inset rounded-full px-3 py-2 text-xs text-gray-600 dark:text-gray-400 max-w-full truncate">
          {user?.email}
        </div>
      </div>

      <div className="segmented-control flex max-w-full overflow-x-auto" role="group" aria-label="Раздел администрирования" data-tour="admin-tabs">
        {(
          [
            ['backups', 'Бэкапы'],
            ['users', 'Пользователи'],
            ['investments', 'Инвестиции'],
            ['budget', 'Бюджет'],
            ['obligations', 'Обязательства'],
          ] as const
        ).map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            className="segmented-item whitespace-nowrap shrink-0"
            aria-pressed={activeTab === tab}
            data-active={activeTab === tab}
            onClick={() => setActiveTab(tab)}
          >
            {label}
          </button>
        ))}
      </div>

      <div data-tour="admin-content">
      {activeTab === 'backups' && (
        <div className="card">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-4 gap-3">
            <div className="text-sm md:text-base">
              <div className="text-base md:text-lg font-semibold text-gray-900 dark:text-gray-100">Бэкапы</div>
              <div className="text-xs md:text-sm text-gray-600 dark:text-gray-400 mt-1">
                Управление бэкапами БД.
                <span className="hidden sm:inline ml-1">
                  «Ротация» — удаление старых бэкапов по правилу хранения (например, старше 30 дней).
                </span>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-0 sm:space-x-2">
              <button
                className="btn btn-secondary w-full sm:w-auto text-xs md:text-sm"
                onClick={() => void loadBackups()}
                disabled={loading}
              >
                Обновить
              </button>
              <button
                className="btn btn-secondary w-full sm:w-auto text-xs md:text-sm"
                onClick={onRotate}
                disabled={loading}
                title="Ротация: удалить старые бэкапы по сроку хранения"
              >
                Ротация
              </button>
              <button
                className="btn btn-primary w-full sm:w-auto text-xs md:text-sm"
                onClick={onCreateBackup}
                disabled={loading}
                title="Создать новый бэкап базы данных"
              >
                Создать бэкап
              </button>
            </div>
          </div>

          <div className="surface-inset mb-5 rounded-[20px] border border-dashed border-gray-200 dark:border-gray-700 p-4 md:p-5">
            <div className="text-sm font-medium text-gray-900 dark:text-gray-100">Загрузить бэкап</div>
            <p className="mt-1 text-xs md:text-sm text-gray-600 dark:text-gray-400">
              Файл .sql или .sql.gz. Применение заменит текущие данные базы содержимым этого дампа.
            </p>
            <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                ref={uploadInputRef}
                type="file"
                accept=".sql,.gz,application/gzip,application/sql"
                aria-label="Файл бэкапа"
                className="block w-full text-xs md:text-sm text-gray-700 dark:text-gray-200 file:mr-3 file:rounded file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-xs file:font-medium dark:file:bg-gray-700"
                onChange={(event) => setUploadFile(event.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                className="btn btn-danger w-full sm:w-auto text-xs md:text-sm whitespace-nowrap"
                onClick={onUploadAndApply}
                disabled={loading || uploading || !uploadFile}
              >
                {uploading ? 'Загрузка...' : 'Загрузить и применить'}
              </button>
            </div>
          </div>

          {diskUsage && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4 mb-4">
              <div className="surface-inset rounded-[20px] p-4">
                <div className="text-[11px] md:text-xs text-gray-600 dark:text-gray-400">Бэкапов</div>
                <div className="text-base md:text-lg font-semibold text-gray-900 dark:text-gray-100">
                  {diskUsage.backup_count}
                </div>
              </div>
              <div className="surface-inset rounded-[20px] p-4">
                <div className="text-[11px] md:text-xs text-gray-600 dark:text-gray-400">Размер бэкапов</div>
                <div className="text-base md:text-lg font-semibold text-gray-900 dark:text-gray-100">
                  {diskUsage.backup_total_size_mb} MB
                </div>
              </div>
              <div className="surface-inset rounded-[20px] p-4">
                <div className="text-[11px] md:text-xs text-gray-600 dark:text-gray-400">Диск (used)</div>
                <div className="text-base md:text-lg font-semibold text-gray-900 dark:text-gray-100">
                  {diskUsage.disk_usage_percent}%
                </div>
              </div>
            </div>
          )}

          <div className="admin-table-wrap custom-scrollbar">
            <table className="admin-table">
              <thead className="admin-table-head">
                <tr>
                  <th className="min-w-[200px]">Файл</th>
                  <th className="hidden sm:table-cell whitespace-nowrap">Создан</th>
                  <th className="whitespace-nowrap">Размер</th>
                  <th className="w-20 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="admin-table-body">
                {backups.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="admin-table-empty">
                      {loading ? 'Загрузка резервных копий…' : <div className="empty-state !py-6"><p className="font-medium text-gray-900 dark:text-gray-100">Резервных копий пока нет</p><p className="mt-2 text-sm">Нажмите «Создать бэкап», чтобы сохранить текущую базу данных.</p></div>}
                    </td>
                  </tr>
                ) : (
                  backups.map((b) => (
                    <tr key={b.filename}>
                      <td className="break-all">
                        <div className="font-medium text-gray-900 dark:text-gray-100">{b.filename}</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400 sm:hidden mt-1">
                          {b.created_at ? format(new Date(b.created_at), 'dd.MM.yyyy HH:mm') : '-'} • {b.size_mb} MB
                        </div>
                      </td>
                      <td className="hidden sm:table-cell whitespace-nowrap admin-cell-muted">
                        {b.created_at ? format(new Date(b.created_at), 'dd.MM.yyyy HH:mm') : '-'}
                      </td>
                      <td className="whitespace-nowrap tabular-nums">{b.size_mb} MB</td>
                      <td className="px-2 py-2 relative">
                        <div className="flex justify-end">
                          <button
                            className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400"
                            onClick={() => setBackupMenuOpen(backupMenuOpen === b.filename ? null : b.filename)}
                            title="Действия"
                          >
                            <BootstrapIcon name="three-dots-vertical" size={16} />
                          </button>
                          {backupMenuOpen === b.filename && (
                            <>
                              <div
                                className="fixed inset-0 z-30"
                                onClick={() => setBackupMenuOpen(null)}
                              />
                              <div className="absolute right-0 mt-1 z-40 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 min-w-[160px] py-1">
                                <button
                                  type="button"
                                  className="w-full text-left px-3 py-2 text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center"
                                  onClick={() => {
                                    setBackupMenuOpen(null);
                                    void backupService.download(b.filename);
                                  }}
                                >
                                  <BootstrapIcon name="download" className="mr-2" size={14} />
                                  Скачать
                                </button>
                                <button
                                  className="w-full text-left px-3 py-2 text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center"
                                  onClick={() => {
                                    setBackupMenuOpen(null);
                                    onRestore(b.filename);
                                  }}
                                >
                                  <BootstrapIcon name="arrow-counterclockwise" className="mr-2" size={14} />
                                  Восстановить
                                </button>
                                <div className="border-t border-gray-200 dark:border-gray-700 my-1" />
                                <button
                                  className="w-full text-left px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center"
                                  onClick={() => {
                                    setBackupMenuOpen(null);
                                    onDelete(b.filename);
                                  }}
                                >
                                  <BootstrapIcon name="trash" className="mr-2" size={14} />
                                  Удалить
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="card">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-4 gap-3">
            <div className="text-sm md:text-base">
              <div className="text-base md:text-lg font-semibold text-gray-900 dark:text-gray-100">Пользователи</div>
              <div className="text-xs md:text-sm text-gray-600 dark:text-gray-400 mt-1">
                Управление пользователями системы
                {isConnected && (
                  <span className="ml-2 text-green-600 dark:text-green-400">
                    · онлайн: {onlineUsers.length}
                  </span>
                )}
              </div>
            </div>
            <div className="admin-mobile-stack-actions">
              <button
                className="btn btn-secondary text-xs md:text-sm"
                onClick={() => void loadUsers()}
                disabled={usersLoading}
              >
                Обновить
              </button>
              <button
                className="btn btn-secondary text-xs md:text-sm"
                onClick={() => void adminService.bulkExportUsers(Array.from(selectedUserIds))}
                disabled={usersLoading}
              >
                Экспорт CSV
              </button>
            </div>
          </div>

          <div className="mb-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="search"
                aria-label="Поиск пользователей по email или имени"
                placeholder="Поиск по email или имени..."
                className="input flex-1 sm:!w-auto"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <select
                className="input sm:!w-auto"
                aria-label="Фильтр пользователей по роли"
                value={filterStaff}
                onChange={(e) => setFilterStaff(e.target.value as 'all' | 'staff' | 'regular')}
              >
                <option value="all">Все роли</option>
                <option value="staff">Администраторы</option>
                <option value="regular">Обычные</option>
              </select>
              <select
                className="input sm:!w-auto"
                aria-label="Фильтр пользователей по активности"
                value={presenceFilter}
                onChange={(e) => setPresenceFilter(e.target.value as 'all' | 'online' | 'offline' | 'inactive')}
              >
                <option value="all">Все статусы</option>
                <option value="online">Онлайн</option>
                <option value="offline">Офлайн</option>
                <option value="inactive">Неактивные 30+ дн.</option>
              </select>
            </div>
          </div>

          <div className="admin-table-wrap custom-scrollbar">
            <table className="admin-table">
              <thead className="admin-table-head">
                <tr>
                  <th className="w-10">
                    <button
                      type="button"
                      aria-label="Выбрать все"
                      onClick={() => {
                        const allSelected =
                          filteredAndSortedUsers.length > 0 &&
                          selectedUserIds.size === filteredAndSortedUsers.length;
                        setSelectedUserIds(
                          allSelected ? new Set() : new Set(filteredAndSortedUsers.map((u) => u.id))
                        );
                      }}
                      className={`h-4 w-4 rounded border-2 flex items-center justify-center ${
                        filteredAndSortedUsers.length > 0 &&
                        selectedUserIds.size === filteredAndSortedUsers.length
                          ? 'bg-green-500 border-green-500 text-white'
                          : 'border-gray-300 dark:border-gray-500'
                      }`}
                    >
                      {filteredAndSortedUsers.length > 0 &&
                      selectedUserIds.size === filteredAndSortedUsers.length ? (
                        <Check className="h-2.5 w-2.5" />
                      ) : null}
                    </button>
                  </th>
                  <th className="w-12">ID</th>
                  <th className="w-10 text-center" title="Онлайн сейчас">
                    <span className="sr-only">Онлайн</span>
                    <span className="inline-block w-2 h-2 rounded-full bg-green-500" aria-hidden />
                  </th>
                  <th className="min-w-[150px]">
                    <button
                      type="button"
                      className="hover:text-primary-600 dark:hover:text-primary-400"
                      onClick={() => {
                        if (sortField === 'email') {
                          setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
                        } else {
                          setSortField('email');
                          setSortDirection('asc');
                        }
                      }}
                    >
                      Email {sortField === 'email' && (sortDirection === 'asc' ? '↑' : '↓')}
                    </button>
                  </th>
                  <th className="hidden sm:table-cell min-w-[100px]">Имя</th>
                  <th className="w-24">Роль</th>
                  <th className="hidden md:table-cell whitespace-nowrap">
                    <button
                      type="button"
                      className="hover:text-primary-600 dark:hover:text-primary-400"
                      onClick={() => {
                        if (sortField === 'created_at') {
                          setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
                        } else {
                          setSortField('created_at');
                          setSortDirection('desc');
                        }
                      }}
                    >
                      Регистрация {sortField === 'created_at' && (sortDirection === 'asc' ? '↑' : '↓')}
                    </button>
                  </th>
                  <th className="hidden lg:table-cell whitespace-nowrap">
                    <button
                      type="button"
                      className="hover:text-primary-600 dark:hover:text-primary-400"
                      onClick={() => {
                        if (sortField === 'last_login_at') {
                          setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
                        } else {
                          setSortField('last_login_at');
                          setSortDirection('desc');
                        }
                      }}
                    >
                      Последний вход {sortField === 'last_login_at' && (sortDirection === 'asc' ? '↑' : '↓')}
                    </button>
                  </th>
                  <th className="w-20 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="admin-table-body">
                {usersLoading ? (
                  <tr>
                    <td colSpan={9} className="admin-table-empty">Загрузка...</td>
                  </tr>
                ) : filteredAndSortedUsers.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="admin-table-empty"><div className="empty-state !py-6"><p className="font-medium text-gray-900 dark:text-gray-100">Пользователи не найдены</p><p className="mt-2 text-sm">Попробуйте другой запрос или измените фильтры роли и активности.</p></div></td>
                  </tr>
                ) : (
                  filteredAndSortedUsers.map((u) => (
                    <tr key={u.id} className="cursor-pointer" onClick={() => setSelectedUser(u)}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label={selectedUserIds.has(u.id) ? 'Снять выбор' : 'Выбрать'}
                          onClick={() => {
                            setSelectedUserIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(u.id)) next.delete(u.id);
                              else next.add(u.id);
                              return next;
                            });
                          }}
                          className={`h-4 w-4 rounded border-2 flex items-center justify-center ${
                            selectedUserIds.has(u.id)
                              ? 'bg-green-500 border-green-500 text-white'
                              : 'border-gray-300 dark:border-gray-500'
                          }`}
                        >
                          {selectedUserIds.has(u.id) ? <Check className="h-2.5 w-2.5" /> : null}
                        </button>
                      </td>
                      <td className="admin-cell-muted">{u.id}</td>
                      <td className="text-center">
                        <span
                          className={`inline-block w-2.5 h-2.5 rounded-full ${isUserOnline(u.id) ? 'admin-online-dot' : 'admin-offline-dot'}`}
                          title={isUserOnline(u.id) ? 'Онлайн' : 'Офлайн'}
                        />
                      </td>
                      <td className="admin-cell-email">
                        <div>{u.email}</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400 sm:hidden mt-1 font-normal">
                          {u.tg_username || 'Без имени'} • {format(new Date(u.created_at), 'dd.MM.yyyy')}
                        </div>
                      </td>
                      <td className="hidden sm:table-cell">{u.tg_username || '—'}</td>
                      <td>
                        {u.is_staff ? (
                          <span className="admin-badge admin-badge-ok">Админ</span>
                        ) : (
                          <span className="admin-badge admin-badge-muted">Обыч.</span>
                        )}
                      </td>
                      <td className="hidden md:table-cell whitespace-nowrap admin-cell-muted">
                        {format(new Date(u.created_at), 'dd.MM.yyyy')}
                      </td>
                      <td className="hidden lg:table-cell whitespace-nowrap admin-cell-muted">
                        {u.last_login_at ? format(new Date(u.last_login_at), 'dd.MM.yyyy HH:mm') : 'Никогда'}
                      </td>
                      <td className="px-2 py-2 relative" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end">
                          <button
                            className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400"
                            onClick={() => setUserMenuOpen(userMenuOpen === u.id ? null : u.id)}
                            title="Действия"
                          >
                            <BootstrapIcon name="three-dots-vertical" size={16} />
                          </button>
                          {userMenuOpen === u.id && (
                            <>
                              <div
                                className="fixed inset-0 z-30"
                                onClick={() => setUserMenuOpen(null)}
                              />
                              <div className="absolute right-0 mt-1 z-40 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 min-w-[160px] py-1">
                                <button
                                  className="w-full text-left px-3 py-2 text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center"
                                  onClick={() => {
                                    setSelectedUser(u);
                                    setUserMenuOpen(null);
                                  }}
                                >
                                  <BootstrapIcon name="card-text" className="mr-2" size={14} />
                                  Карточка
                                </button>
                                <button
                                  className="w-full text-left px-3 py-2 text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center"
                                  onClick={() => {
                                    openEditUser(u, 'name');
                                    setUserMenuOpen(null);
                                  }}
                                >
                                  <BootstrapIcon name="person" className="mr-2" size={14} />
                                  Изменить имя
                                </button>
                                <button
                                  className="w-full text-left px-3 py-2 text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center"
                                  onClick={() => {
                                    openEditUser(u, 'email');
                                    setUserMenuOpen(null);
                                  }}
                                >
                                  <BootstrapIcon name="envelope" className="mr-2" size={14} />
                                  Изменить почту
                                </button>
                                <div className="border-t border-gray-200 dark:border-gray-700 my-1" />
                                <button
                                  className={`w-full text-left px-3 py-2 text-xs hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center ${
                                    u.is_staff
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-primary-600 dark:text-primary-400'
                                  }`}
                                  onClick={() => {
                                    setUserMenuOpen(null);
                                    handleToggleStaff(u);
                                  }}
                                >
                                  <BootstrapIcon
                                    name={u.is_staff ? 'shield-x' : 'shield-check'}
                                    className="mr-2"
                                    size={14}
                                  />
                                  {u.is_staff ? 'Снять админ' : 'Сделать админ'}
                                </button>
                                {user?.id !== u.id && (
                                  <>
                                    <div className="border-t border-gray-200 dark:border-gray-700 my-1" />
                                    <button
                                      className="w-full text-left px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center"
                                      onClick={() => {
                                        setDeleteTarget(u);
                                        setUserMenuOpen(null);
                                      }}
                                    >
                                      <BootstrapIcon name="trash" className="mr-2" size={14} />
                                      Удалить
                                    </button>
                                  </>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <AdminAuditLog />
        </div>
      )}

      {activeTab === 'investments' && (
        <div className="card !p-3 md:!p-6">
          <AdminInvestmentsTab />
        </div>
      )}

      {activeTab === 'budget' && (
        <div className="card !p-3 md:!p-6">
          <AdminBudgetTab users={users} />
        </div>
      )}

      {activeTab === 'obligations' && (
        <div className="card !p-3 md:!p-6">
          <AdminObligationsTab users={users} />
        </div>
      )}

      </div>

      <ConfirmDialog
        isOpen={confirm.isOpen}
        title={confirm.title}
        message={confirm.message}
        onCancel={() => setConfirm((c) => ({ ...c, isOpen: false }))}
        onConfirm={confirm.onConfirm}
        confirmText={confirm.confirmText}
        confirmButtonClass={confirm.confirmButtonClass}
      />

      {selectedUser && (
        <AdminUserDrawer
          user={selectedUser}
          currentUserId={user?.id}
          isOnline={isUserOnline(selectedUser.id)}
          onClose={() => setSelectedUser(null)}
          onRequestDelete={() => {
            setDeleteTarget(selectedUser);
            setSelectedUser(null);
          }}
        />
      )}

      {deleteTarget && (
        <DeleteUserDialog
          user={deleteTarget}
          currentUserId={user?.id}
          onClose={() => setDeleteTarget(null)}
          onDeleted={async () => {
            setSelectedUserIds((prev) => {
              const next = new Set(prev);
              next.delete(deleteTarget.id);
              return next;
            });
            await loadUsers();
          }}
        />
      )}

      {editingUser && editField && (
        <Modal isOpen onClose={closeEditUser} busy={savingEdit} title={editField === 'name' ? 'Изменить имя' : 'Изменить почту'} description={editingUser.email} className="max-w-sm !rounded-[20px]">
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {editField === 'name' ? 'Имя' : 'Почта'}
                </label>
                <input
                  aria-label={editField === 'name' ? 'Имя пользователя' : 'Email пользователя'}
                  type={editField === 'email' ? 'email' : 'text'}
                  className="input min-h-[44px]"
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="mobile-sheet-footer !p-0 !border-0">
                <button
                  type="button"
                  className="btn btn-secondary text-sm"
                  onClick={closeEditUser}
                  disabled={savingEdit}
                >
                  Отмена
                </button>
                <button
                  type="button"
                  className="btn btn-primary text-sm"
                  onClick={handleSaveEdit}
                  disabled={savingEdit || !editValue.trim()}
                >
                  {savingEdit ? 'Сохранение...' : 'Сохранить'}
                </button>
              </div>
            </div>
        </Modal>
      )}
    </div>
  );
};

export default AdminPage;

