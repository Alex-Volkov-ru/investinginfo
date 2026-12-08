import { useRef } from 'react';
import { Modal } from './ui/Modal';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmText?: string;
  cancelText?: string;
  confirmButtonClass?: string;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen, title, message, onConfirm, onCancel,
  confirmText = 'Удалить', cancelText = 'Отмена', confirmButtonClass = 'btn-danger',
}) => {
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Modal
      isOpen={isOpen}
      title={title}
      description={message}
      onClose={onCancel}
      initialFocusRef={cancelRef}
      className="max-w-md"
      contentClassName="hidden"
      footer={
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button ref={cancelRef} type="button" onClick={onCancel} className="btn btn-secondary min-h-[44px]">
            {cancelText}
          </button>
          <button type="button" onClick={onConfirm} className={`btn min-h-[44px] ${confirmButtonClass}`}>
            {confirmText}
          </button>
        </div>
      }
    >
      {null}
    </Modal>
  );
};
