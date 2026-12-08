import { useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from '../ui/Modal';
import { adminService } from '../../services/adminService';
import { UserListItem } from '../../services/userService';

interface Props {
  user: UserListItem;
  currentUserId?: number;
  onClose: () => void;
  onDeleted: () => void;
}

export const DeleteUserDialog = ({ user, currentUserId, onClose, onDeleted }: Props) => {
  const [confirmEmail, setConfirmEmail] = useState('');
  const [deleting, setDeleting] = useState(false);

  const isSelf = currentUserId != null && user.id === currentUserId;
  const emailMatch = confirmEmail.trim().toLowerCase() === user.email.trim().toLowerCase();

  const onDelete = async () => {
    if (!emailMatch || deleting) return;
    setDeleting(true);
    try {
      const res = await adminService.deleteUser(user.id, confirmEmail.trim());
      toast.success(res.message);
      onDeleted();
      onClose();
    } catch {
      // handled by interceptor
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} busy={deleting} title="Удаление пользователя" description="Действие необратимо. Перед удалением при необходимости экспортируйте данные." className="max-w-md !rounded-[20px]">
        <div className="space-y-4">
          {isSelf ? (
            <p className="text-sm text-red-600 dark:text-red-400">
              Нельзя удалить свой аккаунт. Попросите другого администратора.
            </p>
          ) : (
            <>
              <p className="text-sm text-gray-700 dark:text-gray-300">
                Будут удалены все данные пользователя: портфели, бюджет, доски, обязательства.
              </p>
              <div className="surface-inset rounded-2xl px-4 py-3 text-sm break-all">
                <span className="text-gray-500">Email: </span>
                <span className="font-medium text-gray-900 dark:text-gray-100">{user.email}</span>
              </div>
              <div>
                <label htmlFor="delete-user-email" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Введите email для подтверждения
                </label>
                <input
                  id="delete-user-email"
                  autoComplete="off"
                  type="email"
                  className="input text-sm min-h-[44px]"
                  placeholder={user.email}
                  value={confirmEmail}
                  onChange={(e) => setConfirmEmail(e.target.value)}
                  autoFocus
                />
              </div>
            </>
          )}
        </div>

        <div className="mobile-sheet-footer">
          <button type="button" className="btn btn-secondary text-sm" onClick={onClose} disabled={deleting}>
            Отмена
          </button>
          {!isSelf && (
            <button
              type="button"
              className="btn btn-danger text-sm"
              disabled={!emailMatch || deleting}
              onClick={() => void onDelete()}
            >
              {deleting ? 'Удаление...' : 'Удалить навсегда'}
            </button>
          )}
        </div>
    </Modal>
  );
};
