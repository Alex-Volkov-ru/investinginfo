import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import {
  ChevronDown,
  Download,
  Grid3x3,
  HelpCircle,
  LayoutGrid,
  Layers,
  MoreHorizontal,
  Move,
  Paintbrush,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  FilePlus,
  Undo2,
  TrendingUp,
  Check,
  X,
} from '../LocalIcons';
import { useEffect, useState } from 'react';
import { WhiteboardListItem } from '../../types';
import { Tooltip } from '../ui/Tooltip';

interface BoardToolbarProps {
  boardName: string;
  boardList: WhiteboardListItem[];
  currentBoardId: number | null;
  saving: boolean;
  isDirty: boolean;
  gridMode: boolean;
  drawingEnabled: boolean;
  zonesVisible: boolean;
  canUndo: boolean;
  showBoardPicker: boolean;
  isMobile?: boolean;
  onToggleBoardPicker: () => void;
  onSelectBoard: (id: number) => void;
  onSave: () => void;
  onNewBoard: () => void;
  onAddExpense: () => void;
  onAddIncome: () => void;
  onExport: () => void;
  onTemplate: () => void;
  onUndo: () => void;
  onToggleZones: () => void;
  onToggleGrid: () => void;
  onToggleDrawing: () => void;
  onOpenHelp: () => void;
  onBoardNameChange?: (name: string) => void;
}

export function BoardToolbar({
  boardName,
  boardList,
  currentBoardId,
  saving,
  isDirty,
  gridMode,
  drawingEnabled,
  zonesVisible,
  canUndo,
  showBoardPicker,
  isMobile = false,
  onToggleBoardPicker,
  onSelectBoard,
  onSave,
  onNewBoard,
  onAddExpense,
  onAddIncome,
  onExport,
  onTemplate,
  onUndo,
  onToggleZones,
  onToggleGrid,
  onToggleDrawing,
  onOpenHelp,
  onBoardNameChange,
}: BoardToolbarProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(boardName);

  useEffect(() => {
    if (!editingName) setNameDraft(boardName);
  }, [boardName, editingName]);

  const commitName = () => {
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== boardName) {
      onBoardNameChange?.(trimmed);
    }
    setEditingName(false);
  };

  const iconBtn = (active = false) =>
    `btn text-sm min-h-[44px] min-w-[44px] p-2 flex items-center justify-center ${active ? 'btn-primary' : 'btn-secondary'}`;

  const undoButton = (
    <button type="button" onClick={onUndo} aria-label="Отменить последнее действие" disabled={!canUndo} className={iconBtn()}>
      <Undo2 className="h-4 w-4" />
    </button>
  );
  const exportButton = (
    <button type="button" onClick={onExport} aria-label="Экспортировать карточки в бюджет" disabled={!currentBoardId} className={iconBtn()}>
      <Download className="h-4 w-4" />
    </button>
  );

  const secondaryActions = (
    <>
      {canUndo ? (
        <Tooltip content="Отменить последнее изменение доски — Cmd+Z на Mac или Ctrl+Z на Windows/Linux.">
          {undoButton}
        </Tooltip>
      ) : undoButton}
      {currentBoardId ? (
        <Tooltip content="Перенести карточки сохранённой доски в бюджет. Каждый экспорт создаёт новые операции — повторный перенос может создать дубликаты.">
          {exportButton}
        </Tooltip>
      ) : exportButton}
      <Tooltip content="Выбрать шаблон: он заменит текущее содержимое доски.">
        <button type="button" onClick={onTemplate} aria-label="Выбрать шаблон доски" className={iconBtn()}>
          <FilePlus className="h-4 w-4" />
        </button>
      </Tooltip>
      <Tooltip content="Создать новую доску для отдельного финансового плана.">
        <button type="button" onClick={onNewBoard} aria-label="Новая доска" className={iconBtn()}>
          <Plus className="h-4 w-4" />
        </button>
      </Tooltip>
      {!isMobile && (
        <>
          <Tooltip content={zonesVisible ? 'Скрыть зоны приоритетов на доске.' : 'Показать зоны, чтобы распределить карточки по приоритетам.'}>
            <button type="button" onClick={onToggleZones} aria-label="Показать зоны приоритетов" aria-pressed={zonesVisible} className={iconBtn(zonesVisible)}>
              <Layers className="h-4 w-4" />
            </button>
          </Tooltip>
          <Tooltip content={drawingEnabled ? 'Выйти из рисования и вернуться к работе с карточками.' : 'Включить рисование поверх доски: кисть, ластик и очистка рисунка.'}>
            <button type="button" onClick={onToggleDrawing} aria-label="Режим рисования" aria-pressed={drawingEnabled} className={iconBtn(drawingEnabled)}>
              <Paintbrush className="h-4 w-4" />
            </button>
          </Tooltip>
        </>
      )}
      {!isMobile && (
        <div className="segmented-control" role="group" aria-label="Режим доски">
          <button type="button" onClick={() => gridMode && onToggleGrid()} className="segmented-item gap-1.5 inline-flex items-center" aria-pressed={!gridMode} data-active={!gridMode}><Move className="h-4 w-4" /> Свободно</button>
          <button type="button" onClick={() => !gridMode && onToggleGrid()} className="segmented-item gap-1.5 inline-flex items-center" aria-pressed={gridMode} data-active={gridMode}><Grid3x3 className="h-4 w-4" /> Сетка</button>
        </div>
      )}
      <Tooltip content="Запустить пошаговое обучение работе с доской.">
        <button type="button" onClick={onOpenHelp} aria-label="Запустить обучение работе с доской" className={iconBtn()}>
          <HelpCircle className="h-4 w-4" />
        </button>
      </Tooltip>
    </>
  );

  return (
    <div className="card !p-4 flex flex-col gap-4" data-tour="whiteboard-toolbar">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
          {editingName ? (
            <div className="flex items-center gap-1 min-w-0 flex-1">
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitName();
                  if (e.key === 'Escape') {
                    setNameDraft(boardName);
                    setEditingName(false);
                  }
                }}
                onBlur={commitName}
                autoFocus
                className="input py-1.5 text-base sm:text-lg font-bold min-w-0 flex-1"
                aria-label="Название доски"
              />
              <Tooltip content="Сохранить название доски. Можно также нажать Enter.">
                <button type="button" onClick={commitName} className={iconBtn()} aria-label="Сохранить название">
                  <Check className="h-4 w-4" />
                </button>
              </Tooltip>
              <Tooltip content="Отменить переименование. Можно также нажать Escape.">
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(boardName);
                    setEditingName(false);
                  }}
                  className={iconBtn()}
                  aria-label="Отменить переименование"
                >
                  <X className="h-4 w-4" />
                </button>
              </Tooltip>
            </div>
          ) : (
            <div className="flex items-center gap-1 min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100 truncate">{boardName}</h2>
              {onBoardNameChange && (
                <Tooltip content="Переименовать доску." className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700 shrink-0"
                    aria-label="Переименовать доску"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </Tooltip>
              )}
            </div>
          )}
          {isDirty && !saving && (
            <span className="text-[10px] sm:text-xs text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
              не сохранено
            </span>
          )}
          {saving && (
            <span className="text-[10px] sm:text-xs text-gray-500 flex items-center gap-1 shrink-0">
              <RefreshCw className="h-3 w-3 animate-spin" />
              …
            </span>
          )}
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleBoardPicker();
            }}
            aria-label="Выбрать сохранённую доску"
            aria-expanded={showBoardPicker}
            className="btn btn-secondary text-sm min-h-[44px] flex items-center gap-1 px-3"
          >
            <LayoutGrid className="h-4 w-4" />
            <span className="hidden sm:inline">Доски</span>
            <ChevronDown className="h-4 w-4" />
          </button>
          {showBoardPicker && (
            <div
              className="absolute right-0 mt-2 w-[min(18rem,calc(100vw-2rem))] max-h-64 overflow-y-auto custom-scrollbar rounded-[20px] bg-white dark:bg-gray-800 border border-gray-200/70 dark:border-white/10 shadow-xl z-50 p-2"
              onClick={(e) => e.stopPropagation()}
            >
              {boardList.length === 0 ? (
                <p className="px-3 py-2 text-sm text-gray-500">Нет сохранённых досок</p>
              ) : (
                boardList.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onSelectBoard(b.id)}
                    className={`w-full text-left px-3 py-2.5 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 ${
                      b.id === currentBoardId ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300' : ''
                    }`}
                  >
                    <div className="font-medium truncate">{b.name}</div>
                    <div className="text-xs text-gray-500">
                      {format(new Date(b.updated_at), 'd MMM yyyy, HH:mm', { locale: ru })}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onAddExpense} className="btn btn-primary text-sm min-h-[44px] flex-1 sm:flex-none flex items-center justify-center gap-1.5">
          <Plus className="h-4 w-4" />
          Расход
        </button>
        <button type="button" onClick={onAddIncome} className="btn btn-secondary text-sm min-h-[44px] flex-1 sm:flex-none flex items-center justify-center gap-1.5">
          <TrendingUp className="h-4 w-4" />
          Доход
        </button>
        <button type="button" onClick={onSave} disabled={saving} className="btn btn-secondary text-sm min-h-[44px] flex items-center gap-1.5 px-3">
          <Save className="h-4 w-4" />
          <span className="sr-only sm:not-sr-only">Сохранить</span>
        </button>

        {isMobile ? (
          <div className="relative">
            <button type="button" className={iconBtn()} onClick={() => setMoreOpen((v) => !v)} aria-label="Дополнительные инструменты доски" aria-expanded={moreOpen}>
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {moreOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMoreOpen(false)} />
                <div className="absolute right-0 mt-2 z-50 flex flex-wrap gap-2 p-3 rounded-[20px] bg-white dark:bg-gray-800 border border-gray-200/70 dark:border-white/10 shadow-xl w-52">
                  {secondaryActions}
                </div>
              </>
            )}
          </div>
        ) : (
          secondaryActions
        )}
      </div>

      {isMobile && (
        <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-snug">
          На телефоне карточки в сетке — удобнее листать и редактировать. Нажмите карандаш на карточке.
        </p>
      )}
    </div>
  );
}
