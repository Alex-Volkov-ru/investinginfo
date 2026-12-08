import { BOARD_TEMPLATES } from '../../lib/whiteboardTemplates';
import { Modal } from '../ui/Modal';

interface TemplatePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (templateId: string) => void;
}

export function TemplatePickerModal({ isOpen, onClose, onSelect }: TemplatePickerModalProps) {
  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Шаблон доски" description="Готовый план для начала работы. Применение заменит текущие карточки, бюджет и зоны; действие можно отменить." className="max-w-lg !rounded-[20px]">
        <div className="space-y-3">
          {BOARD_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelect(t.id)}
              className="w-full text-left rounded-[20px] border border-gray-200 dark:border-gray-700 hover:border-blue-400 dark:hover:border-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 p-5 transition-colors bg-gray-50/60 dark:bg-gray-900/40"
            >
              <div className="font-semibold text-gray-900 dark:text-gray-100">{t.name}</div>
              <div className="text-sm text-gray-600 dark:text-gray-400 mt-1">{t.description}</div>
              <div className="text-xs text-gray-500 dark:text-gray-500 mt-2">
                Бюджет: {t.budget.toLocaleString('ru-RU')} ₽ · карточек: {t.items.length}
              </div>
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} className="btn btn-secondary w-full mt-4">
          Отмена
        </button>
    </Modal>
  );
}
