import { Outlet, Link, useLocation } from 'react-router-dom';
import { Suspense, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useTour } from '../contexts/TourContext';
import { BootstrapIcon } from './BootstrapIcon';
import { PaymentReminders } from './PaymentReminders';
import { MonthlyReviewBanner } from './MonthlyReviewBanner';
import { TourHelpButton } from './tour/TourHelpButton';
import { Modal } from './ui/Modal';
import { Tooltip } from './ui/Tooltip';
import { userService } from '../services/userService';
import { authService } from '../lib/auth';
import { triggerAuthTransition } from '../lib/authTransition';

export const Layout: React.FC<{ mobile?: boolean }> = ({ mobile = false }) => {
  const { user, logout, updateUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { startTour } = useTour();
  const location = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const [editField, setEditField] = useState<'name' | 'email' | null>(null);
  const [editValue, setEditValue] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const editRef = useRef<HTMLInputElement>(null);
  const name = user?.full_name || 'Ваш профиль';
  const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const navigation = [
    ...(!mobile ? [{ name: 'Обзор', href: '/', icon: 'house-door', description: 'Вся финансовая картина' }] : []),
    { name: 'Инвестиции', href: mobile ? '/mobile' : '/investments', icon: 'graph-up-arrow', description: 'Портфели и доходность' },
    { name: 'Бюджет', href: mobile ? '/budget_mobile' : '/budget', icon: 'wallet2', description: 'Доходы, расходы и счета' },
    { name: 'Доска', href: mobile ? '/whiteboard_mobile' : '/whiteboard', icon: 'easel', description: 'Планы в свободной форме' },
    { name: 'Обязательства', href: mobile ? '/obligations_mobile' : '/obligations', icon: 'file-earmark-text', description: 'Кредиты и графики платежей' },
    { name: 'Сводка месяца', href: mobile ? '/monthly_report_mobile' : '/monthly-report', icon: 'calendar-check', description: 'Итоги выбранного месяца' },
    ...(user?.is_staff ? [{ name: 'Администрирование', href: mobile ? '/admin_mobile' : '/admin', icon: 'shield-lock', description: 'Пользователи и данные' }] : []),
  ];
  const current = navigation.find((item) => item.href === location.pathname);

  useEffect(() => { setProfileOpen(false); }, [location.pathname]);

  const openEdit = (field: 'name' | 'email') => {
    setProfileOpen(false);
    setEditValue(field === 'name' ? (user?.full_name || '') : (user?.email || ''));
    setCurrentPassword('');
    setEditField(field);
  };
  const closeEdit = () => {
    if (savingProfile) return;
    setEditField(null);
    setEditValue('');
    setCurrentPassword('');
  };
  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (savingProfile || !editField || !user) return;
    const value = editValue.trim();
    if (!value || (editField === 'email' && !currentPassword)) return;
    setSavingProfile(true);
    try {
      if (editField === 'name') {
        const updated = await userService.updateName(value);
        updateUser({ full_name: updated.full_name });
        toast.success('Имя обновлено');
      } else {
        const updated = await userService.updateEmail(value, currentPassword);
        updateUser({ email: updated.email });
        toast.success('Почта обновлена');
      }
      setEditField(null);
      setEditValue('');
      setCurrentPassword('');
    } catch {
      // The API interceptor provides the error message. Keep the form available for correction.
    } finally {
      setSavingProfile(false);
    }
  };
  const signOut = () => {
    setProfileOpen(false);
    triggerAuthTransition();
    setTimeout(() => logout(), 140);
  };

  return (
    <div className={`app-shell ${mobile ? 'app-shell-mobile' : ''}`}>
      <a href="#main-content" className="skip-link">Перейти к содержимому</a>
      <aside className="app-sidebar">
        <Link to={mobile ? '/mobile' : '/'} className="app-brand" aria-label="WealthTracker — главная">
          <span className="brand-symbol"><BootstrapIcon name="wallet2" size={23} /></span>
          <span>WealthTracker<span className="brand-caption">Личное пространство финансов</span></span>
        </Link>
        <div className="sidebar-section-label">Ваши финансы</div>
        <nav className="sidebar-navigation" aria-label="Основная навигация" data-tour="nav-main">
          {navigation.map((item) => (
            <Link key={item.href} to={item.href} aria-current={current === item ? 'page' : undefined} className={`sidebar-link ${current === item ? 'is-active' : ''}`}>
              <BootstrapIcon name={item.icon} size={20} />
              <span>{item.name}</span>
              {current === item && <span className="nav-active-dot" />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <BootstrapIcon name="shield-lock" size={19} />
            <div><strong>Всё под контролем</strong><p>Меньше суеты.<br />Больше ясности в финансах.</p></div>
          </div>
          <button type="button" className="sidebar-profile" onClick={() => setProfileOpen(true)} data-tour="profile-menu" aria-haspopup="dialog">
            <span className="profile-avatar">{initials}</span>
            <span className="min-w-0 flex-1 text-left"><strong className="block truncate">{name}</strong><span className="block truncate text-xs text-[var(--text-secondary)]">{user?.email}</span></span>
            <BootstrapIcon name="chevron-down" size={13} />
          </button>
        </div>
      </aside>

      <div className="app-workspace">
        {authService.isImpersonating() && (
          <div className="impersonation-banner bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100">
            <span className="min-w-0 truncate">Вы вошли как {user?.email}. Изменения сохраняются в этом аккаунте.</span>
            <button type="button" className="shrink-0 font-semibold underline min-h-[44px]" onClick={() => { if (authService.stopImpersonation()) window.location.href = mobile ? '/admin_mobile' : '/admin'; }}>Вернуться</button>
          </div>
        )}
        <header className="app-topbar">
          <div className="topbar-breadcrumb"><span>Рабочее пространство</span><BootstrapIcon name="chevron-right" size={11} /><strong>{current?.name || 'Финансы'}</strong></div>
          <Link to={mobile ? '/mobile' : '/'} className="mobile-brand"><span className="brand-symbol"><BootstrapIcon name="wallet2" size={20} /></span><span>WealthTracker</span></Link>
          <div className="topbar-actions">
            <div className="topbar-help"><TourHelpButton /></div>
            <div data-tour="payment-reminders"><PaymentReminders isMobile={mobile} /></div>
            <Tooltip content={theme === 'dark' ? 'Переключить на светлую тему' : 'Переключить на тёмную тему'} placement="bottom">
              <button type="button" role="switch" aria-checked={theme === 'dark'} aria-label="Тёмная тема" data-tour="theme-toggle" className="theme-switch" onClick={toggleTheme}>
                <BootstrapIcon name="sun-fill" size={13} /><BootstrapIcon name="moon-fill" size={12} /><span className="theme-switch-thumb" />
              </button>
            </Tooltip>
            <button type="button" className="topbar-avatar profile-avatar" aria-label={`Открыть профиль: ${name}`} aria-haspopup="dialog" onClick={() => setProfileOpen(true)}>{initials}</button>
          </div>
        </header>
        <main id="main-content" className={mobile ? 'app-main app-main-legacy-mobile' : 'app-main'} tabIndex={-1}>
          {!location.pathname.includes('monthly') && <MonthlyReviewBanner compact={mobile} />}
          <Suspense fallback={<div role="status" aria-live="polite" className="flex min-h-[40vh] items-center justify-center gap-3 text-[var(--text-secondary)]"><span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)]" aria-hidden="true" />Загружаем раздел…</div>}><Outlet /></Suspense>
          <footer className="workspace-footer"><span>WealthTracker</span><span>Ваши финансы. Ваш ритм.</span></footer>
        </main>
      </div>
      <nav className="mobile-tabbar" aria-label="Разделы приложения" data-tour="mobile-nav">
        {navigation.map((item) => (
          <Link key={item.href} to={item.href} className={current === item ? 'is-active' : ''} aria-current={current === item ? 'page' : undefined}>
            <BootstrapIcon name={item.icon} size={21} /><span>{item.name === 'Администрирование' ? 'Админ' : item.name === 'Сводка месяца' ? 'Сводка' : item.name}</span>
          </Link>
        ))}
      </nav>

      <Modal isOpen={profileOpen} onClose={() => setProfileOpen(false)} title="Ваш профиль" description="Личные данные и настройки аккаунта" className="max-w-md">
        <div className="profile-summary"><span className="profile-avatar !h-14 !w-14 !text-lg">{initials}</span><div className="min-w-0"><p className="font-semibold">{name}</p><p className="text-sm text-[var(--text-secondary)] break-all">{user?.email}</p></div></div>
        <div className="profile-action-list">
          <button type="button" onClick={() => openEdit('name')}><BootstrapIcon name="person" size={19} /><span>Изменить имя</span><BootstrapIcon name="chevron-right" size={13} /></button>
          <button type="button" onClick={() => openEdit('email')}><BootstrapIcon name="envelope" size={19} /><span>Изменить почту</span><BootstrapIcon name="chevron-right" size={13} /></button>
          <button type="button" onClick={toggleTheme}><BootstrapIcon name={theme === 'dark' ? 'sun-fill' : 'moon-fill'} size={19} /><span>{theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}</span><BootstrapIcon name="chevron-right" size={13} /></button>
          <button type="button" onClick={() => { setProfileOpen(false); requestAnimationFrame(() => startTour(true)); }}><BootstrapIcon name="question-circle" size={19} /><span>Справка по разделу</span><BootstrapIcon name="chevron-right" size={13} /></button>
        </div>
        <button type="button" onClick={signOut} className="btn btn-outline w-full mt-5 !text-red-600 dark:!text-red-400"><BootstrapIcon name="box-arrow-right" size={17} />Выйти из аккаунта</button>
      </Modal>
      <Modal isOpen={editField !== null} onClose={closeEdit} busy={savingProfile} title={editField === 'name' ? 'Как к вам обращаться?' : 'Изменить почту'} description={editField === 'name' ? 'Это имя будет отображаться в вашем профиле.' : 'Для безопасности подтвердите изменение текущим паролем.'} initialFocusRef={editRef} className="max-w-md">
        <form onSubmit={handleSaveProfile} className="space-y-5">
          <div><label htmlFor="profile-edit-value" className="field-label">{editField === 'name' ? 'Имя' : 'Электронная почта'}</label><input ref={editRef} id="profile-edit-value" type={editField === 'email' ? 'email' : 'text'} autoComplete={editField === 'email' ? 'email' : 'name'} className="input" minLength={editField === 'name' ? 2 : undefined} maxLength={editField === 'name' ? 80 : 254} value={editValue} onChange={(event) => setEditValue(event.target.value)} required disabled={savingProfile} /></div>
          {editField === 'email' && <div><label htmlFor="profile-current-password" className="field-label">Текущий пароль</label><input id="profile-current-password" type="password" autoComplete="current-password" className="input" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required disabled={savingProfile} /></div>}
          <div className="flex justify-end gap-2 pt-2"><button type="button" className="btn btn-secondary" onClick={closeEdit} disabled={savingProfile}>Отмена</button><button type="submit" className="btn btn-primary" disabled={savingProfile || !editValue.trim() || (editField === 'email' && !currentPassword)}>{savingProfile ? 'Сохраняем…' : 'Сохранить'}</button></div>
        </form>
      </Modal>
    </div>
  );
};
