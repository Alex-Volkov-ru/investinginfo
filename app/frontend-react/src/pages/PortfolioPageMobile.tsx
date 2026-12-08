import { useState, useEffect } from 'react';
import { BootstrapIcon } from '../components/BootstrapIcon';
import { format } from 'date-fns';
import { portfolioService } from '../services/portfolioService';
import { userService } from '../services/userService';
import { Portfolio, PositionFull, ResolveItem } from '../types';
import toast from 'react-hot-toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/ui/Modal';
import { Tooltip } from '../components/ui/Tooltip';
import { PortfolioCharts } from '../components/PortfolioCharts';
import { usePortfolioQuotes } from '../hooks/usePortfolioQuotes';
import {
  countMissingQuotes,
  missingQuoteLabels,
  hasLiveQuote,
  positionCurrentPrice,
  positionMarketValue,
  positionPnL,
} from '../lib/portfolioUtils';

const PortfolioPageMobile = () => {
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [selectedPortfolio, setSelectedPortfolio] = useState<Portfolio | null>(null);
  const [positions, setPositions] = useState<PositionFull[]>([]);
  const { quotes, quotesLoading, quotesError, quotesTokenInvalid, quotesUpdatedAt, refreshQuotes } = usePortfolioQuotes(positions);
  const [loading, setLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newPortfolioTitle, setNewPortfolioTitle] = useState('');
  const [showAddPositionModal, setShowAddPositionModal] = useState(false);
  const [tickerSearch, setTickerSearch] = useState('');
  const [searchResults, setSearchResults] = useState<ResolveItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedInstrument, setSelectedInstrument] = useState<ResolveItem | null>(null);
  const [quantity, setQuantity] = useState('');
  const [avgPrice, setAvgPrice] = useState('');
  const [instrumentType, setInstrumentType] = useState<'share' | 'bond' | 'etf' | 'other'>('share');
  const [showTokenModal, setShowTokenModal] = useState(false);
  const [tinkoffToken, setTinkoffToken] = useState('');
  const [hasTinkoffToken, setHasTinkoffToken] = useState(false);
  const [loadingToken, setLoadingToken] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingPosition, setEditingPosition] = useState<PositionFull | null>(null);
  const [editQuantity, setEditQuantity] = useState('');
  const [editAvgPrice, setEditAvgPrice] = useState('');
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    shares: true,
    bonds: true,
    etfs: true,
    other: false,
  });

  useEffect(() => {
    loadPortfolios();
    checkTinkoffToken();
  }, []);

  const checkTinkoffToken = async () => {
    try {
      const userInfo = await userService.getMe();
      setHasTinkoffToken(userInfo.has_tinkoff);
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  useEffect(() => {
    if (selectedPortfolio) {
      loadPositions(selectedPortfolio.id);
    }
  }, [selectedPortfolio]);

  const loadPortfolios = async () => {
    try {
      const data = await portfolioService.getPortfolios();
      setPortfolios(data);
      if (data.length > 0 && !selectedPortfolio) {
        setSelectedPortfolio(data[0]);
      }
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const loadPositions = async (portfolioId: number) => {
    setLoading(true);
    try {
      const positionsData = await portfolioService.getPositionsFull(portfolioId);
      setPositions(positionsData);
    } catch (error) {
      // Ошибка обработана в interceptor
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePortfolio = async () => {
    if (!newPortfolioTitle.trim()) {
      toast.error('Введите название портфеля');
      return;
    }

    try {
      const portfolio = await portfolioService.createPortfolio({
        title: newPortfolioTitle,
      });
      setPortfolios([...portfolios, portfolio]);
      setSelectedPortfolio(portfolio);
      setNewPortfolioTitle('');
      setShowAddModal(false);
      toast.success('Портфель создан');
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const handleSearchTicker = async () => {
    if (!tickerSearch.trim()) {
      toast.error('Введите тикер');
      return;
    }

    setSearching(true);
    try {
      const result = await portfolioService.resolveTicker(tickerSearch.trim());
      setSearchResults(result.results);
      if (result.results.length === 0) {
        toast.error('Инструмент не найден');
      }
    } catch (error) {
      toast.error('Ошибка поиска инструмента');
    } finally {
      setSearching(false);
    }
  };

  const handleAddPosition = async () => {
    if (!selectedPortfolio) {
      toast.error('Выберите портфель');
      return;
    }
    if (!selectedInstrument) {
      toast.error('Выберите инструмент');
      return;
    }
    if (!quantity || parseFloat(quantity) <= 0) {
      toast.error('Введите количество');
      return;
    }
    if (!avgPrice || parseFloat(avgPrice) <= 0) {
      toast.error('Введите среднюю цену');
      return;
    }

    try {
      let classHint = instrumentType;
      if (instrumentType === 'other' && selectedInstrument.class) {
        classHint = selectedInstrument.class as 'share' | 'bond' | 'etf' | 'other';
      }

      await portfolioService.upsertPosition({
        portfolio_id: selectedPortfolio.id,
        ticker: tickerSearch.trim().toUpperCase(),
        figi: selectedInstrument.figi,
        class_hint: classHint,
        quantity: parseFloat(quantity),
        avg_price: parseFloat(avgPrice),
        name: selectedInstrument.name,
        currency: selectedInstrument.currency,
        nominal: selectedInstrument.nominal,
      });
      toast.success('Позиция добавлена');
      setShowAddPositionModal(false);
      setTickerSearch('');
      setSearchResults([]);
      setSelectedInstrument(null);
      setQuantity('');
      setAvgPrice('');
      setInstrumentType('share');
      if (selectedPortfolio) {
        loadPositions(selectedPortfolio.id);
      }
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const handleSaveToken = async () => {
    if (!tinkoffToken.trim()) {
      toast.error('Введите токен');
      return;
    }

    setLoadingToken(true);
    try {
      await userService.updateTinkoffToken(tinkoffToken.trim());
      setHasTinkoffToken(true);
      setShowTokenModal(false);
      setTinkoffToken('');
      toast.success('Токен сохранен');
    } catch (error) {
      // Ошибка обработана в interceptor
    } finally {
      setLoadingToken(false);
    }
  };

  const handleRemoveToken = async () => {
    setLoadingToken(true);
    try {
      await userService.removeTinkoffToken();
      setHasTinkoffToken(false);
      toast.success('Токен удален');
    } catch (error) {
      // Ошибка обработана в interceptor
    } finally {
      setLoadingToken(false);
    }
  };

  const handleEditPosition = (position: PositionFull) => {
    setEditingPosition(position);
    setEditQuantity(position.quantity.toString());
    setEditAvgPrice(position.avg_price.toString());
    setShowEditModal(true);
  };

  const handleUpdatePosition = async () => {
    if (!editingPosition || !selectedPortfolio) {
      return;
    }
    if (!editQuantity || parseFloat(editQuantity) <= 0) {
      toast.error('Введите количество');
      return;
    }
    if (!editAvgPrice || parseFloat(editAvgPrice) <= 0) {
      toast.error('Введите среднюю цену');
      return;
    }

    try {
      const deltaQty = parseFloat(editQuantity) - editingPosition.quantity;
      await portfolioService.upsertPosition({
        portfolio_id: selectedPortfolio.id,
        ticker: editingPosition.instrument?.ticker || '',
        figi: editingPosition.figi,
        class_hint: editingPosition.instrument?.class || 'other',
        quantity: deltaQty,
        avg_price: parseFloat(editAvgPrice),
        name: editingPosition.instrument?.name,
        currency: editingPosition.instrument?.currency,
        nominal: editingPosition.instrument?.nominal,
      });
      toast.success('Позиция обновлена');
      setShowEditModal(false);
      setEditingPosition(null);
      if (selectedPortfolio) {
        loadPositions(selectedPortfolio.id);
      }
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const handleDeletePosition = (positionId: number) => {
    setConfirmAction(() => async () => {
      try {
        await portfolioService.deletePosition(positionId);
        toast.success('Позиция удалена');
        if (selectedPortfolio) {
          loadPositions(selectedPortfolio.id);
        }
      } catch (error) {
        // Ошибка обработана в interceptor
      } finally {
        setShowConfirmDialog(false);
      }
    });
    setShowConfirmDialog(true);
  };

  const calculateTotalValue = () =>
    positions.reduce((sum, pos) => sum + positionMarketValue(pos, quotes[pos.figi]), 0);

  const calculateTotalCost = () =>
    positions.reduce((sum, pos) => sum + pos.quantity * pos.avg_price, 0);

  const totalValue = calculateTotalValue();
  const totalCost = calculateTotalCost();
  const totalPnL = totalValue - totalCost;
  const totalPnLPercent = totalCost > 0 ? (totalPnL / totalCost) * 100 : 0;

  const groupedPositions = {
    shares: positions.filter((p) => p.instrument?.class === 'share'),
    bonds: positions.filter((p) => p.instrument?.class === 'bond'),
    etfs: positions.filter((p) => p.instrument?.class === 'etf'),
    other: positions.filter((p) => !p.instrument?.class || !['share', 'bond', 'etf'].includes(p.instrument.class)),
  };

  const calculateGroupValue = (group: PositionFull[]) =>
    group.reduce((sum, pos) => sum + positionMarketValue(pos, quotes[pos.figi]), 0);

  const missingQuotes = countMissingQuotes(positions, quotes);
  const missingTickers = missingQuoteLabels(positions, quotes);

  const sharesValue = calculateGroupValue(groupedPositions.shares);
  const bondsValue = calculateGroupValue(groupedPositions.bonds);
  const etfsValue = calculateGroupValue(groupedPositions.etfs);

  const toggleGroup = (group: string) => {
    setExpandedGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  const closeDialog = () => {
    if (showAddModal) setNewPortfolioTitle('');
    if (showAddPositionModal) {
      setTickerSearch('');
      setSearchResults([]);
      setSelectedInstrument(null);
      setQuantity('');
      setAvgPrice('');
      setInstrumentType('share');
    }
    if (showEditModal) setEditingPosition(null);
    if (showTokenModal) setTinkoffToken('');
    setShowAddModal(false);
    setShowAddPositionModal(false);
    setShowEditModal(false);
    setShowTokenModal(false);
  };

  const refreshQuotesButton = (
    <button
      type="button"
      onClick={() => void refreshQuotes()}
      disabled={quotesLoading}
      className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg active:bg-gray-300 dark:active:bg-gray-600 disabled:opacity-50"
      aria-label="Обновить котировки"
    >
      <BootstrapIcon name="arrow-clockwise" size={20} className={quotesLoading ? 'animate-spin' : ''} />
    </button>
  );

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Header with Actions */}
      <div className="page-header space-y-4">
        <div>
          <p className="page-eyebrow">Капитал</p>
          <h1 className="text-3xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Инвестиции</h1>
          <p className="page-description mt-2">Ваш портфель в деталях.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Tooltip content={hasTinkoffToken ? 'Токен Тинькофф настроен. Нажмите, чтобы заменить или удалить его.' : 'Подключить токен Тинькофф для актуальных котировок.'}>
            <button
              data-tour="portfolio-token"
              aria-label="Настроить токен Тинькофф"
              onClick={() => setShowTokenModal(true)}
              className="btn btn-secondary min-w-[44px] min-h-[44px] flex items-center justify-center"
            >
              <BootstrapIcon name={hasTinkoffToken ? 'check-circle-fill' : 'key-fill'} size={20} />
            </button>
          </Tooltip>
          {positions.length > 0 && hasTinkoffToken && (
            quotesLoading ? refreshQuotesButton : (
              <Tooltip content="Загрузить актуальные котировки для позиций портфеля.">
                {refreshQuotesButton}
              </Tooltip>
            )
          )}
          {selectedPortfolio && (
            <Tooltip content="Добавить инструмент в выбранный портфель.">
              <button
                data-tour="portfolio-add-position"
                onClick={() => setShowAddPositionModal(true)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-primary-600 text-white rounded-lg active:bg-primary-700"
                aria-label="Добавить позицию"
              >
                <BootstrapIcon name="plus-lg" size={20} />
              </button>
            </Tooltip>
          )}
          <Tooltip content="Создать отдельный инвестиционный портфель.">
            <button
              data-tour="portfolio-new-portfolio"
              onClick={() => setShowAddModal(true)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg active:bg-gray-300 dark:active:bg-gray-600"
              aria-label="Создать портфель"
            >
              <BootstrapIcon name="folder-plus" size={20} />
            </button>
          </Tooltip>
        </div>
      </div>

      {positions.length > 0 && !hasTinkoffToken && (
        <div className="mx-3 mb-3 rounded-lg border border-yellow-300 dark:border-yellow-700 bg-yellow-50 dark:bg-yellow-900/20 px-3 py-2 text-xs text-yellow-900 dark:text-yellow-100">
          Подключите токен Tinkoff для котировок. Сейчас — средняя цена покупки.{' '}
          <button type="button" className="underline font-medium" onClick={() => setShowTokenModal(true)}>
            Настроить
          </button>
        </div>
      )}

      {positions.length > 0 && hasTinkoffToken && (quotesError || missingQuotes > 0) && !quotesLoading && (
        <div className="mx-3 mb-3 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-xs text-amber-900 dark:text-amber-100 space-y-1">
          {quotesError ? (
            <p>
              {quotesTokenInvalid
                ? 'Токен Tinkoff недействителен. Обновите в настройках — пока средняя цена (*).'
                : 'Котировки недоступны — показана средняя цена (*).'}
            </p>
          ) : (
            <>
              <p>Нет котировки для {missingQuotes} поз. — средняя цена (*).</p>
              {missingTickers.length > 0 && (
                <p><strong>{missingTickers.join(', ')}</strong></p>
              )}
            </>
          )}
        </div>
      )}

      {positions.length > 0 && hasTinkoffToken && quotesUpdatedAt && (
        <div className="mx-3 mb-2 text-[11px] text-gray-500 dark:text-gray-400">
          Котировки обновлены: {format(quotesUpdatedAt, 'dd.MM.yyyy HH:mm')}
        </div>
      )}

      {portfolios.length === 0 && (
        <div className="card empty-state py-10 text-center">
          <BootstrapIcon name="graph-up-arrow" size={32} className="text-primary-500 mx-auto mb-2" />
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-2">Создайте портфель</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
            Отслеживайте акции, ETF и облигации в одном месте.
          </p>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="btn btn-primary min-h-[44px]"
          >
            <BootstrapIcon name="plus-lg" size={16} className="mr-2" />
            Новый портфель
          </button>
        </div>
      )}

      {/* Charts */}
      {selectedPortfolio && positions.length > 0 && (
        <div data-tour="portfolio-charts">
        <PortfolioCharts
          positions={positions}
          quotes={quotes}
          totalValue={totalValue}
          totalPnL={totalPnL}
          totalPnLPercent={totalPnLPercent}
        />
        </div>
      )}

      {/* Summary Cards */}
      {selectedPortfolio && positions.length > 0 && (
        <div className="grid grid-cols-2 gap-3" data-tour="portfolio-summary">
          {[
            { label: 'Стоимость портфеля', value: totalValue },
            { label: 'Акции', value: sharesValue },
            { label: 'ОФЗ', value: bondsValue },
            { label: 'Фонды', value: etfsValue },
          ].map((metric) => (
            <div key={metric.label} className="card stat-card min-w-0 p-4">
              <p className="stat-label text-xs">{metric.label}</p>
              <p className="stat-value mt-2 text-lg font-semibold tracking-tight tabular-nums break-words text-gray-900 dark:text-gray-100">
                {metric.value.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 })}
              </p>
            </div>
          ))}
          <div className="card stat-card col-span-2 p-4">
            <p className="stat-label">Прибыль / убыток</p>
            <p className={`stat-value mt-2 text-2xl font-semibold tracking-tight tabular-nums ${totalPnL >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
              {totalPnL.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 })}
            </p>
            <p className="stat-note mt-1">{totalPnLPercent >= 0 ? '+' : ''}{totalPnLPercent.toFixed(2)}% к стоимости покупки</p>
          </div>
        </div>
      )}

      {/* Portfolio Selector */}
      {portfolios.length > 0 && (
        <div className="card p-4" data-tour="portfolio-select">
          <label htmlFor="portfolio-mobile-selector" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Выберите портфель
          </label>
          <select
            id="portfolio-mobile-selector"
            value={selectedPortfolio?.id || ''}
            onChange={(e) => {
              const portfolio = portfolios.find((p) => p.id === parseInt(e.target.value));
              setSelectedPortfolio(portfolio || null);
            }}
            className="input min-h-[44px]"
          >
            {portfolios.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Positions */}
      {selectedPortfolio && (
        <div className="card overflow-hidden p-0" data-tour="portfolio-positions">
          <h2 className="section-heading text-lg font-semibold p-4 text-gray-900 dark:text-gray-100 border-b border-gray-200 dark:border-gray-700">Позиции</h2>
          {loading ? (
            <div className="text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
          ) : positions.length === 0 ? (
            <div className="empty-state px-5 py-10 text-center">
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">Здесь появятся ваши активы</h3>
              <p className="page-description mt-2 mb-5">Добавьте первую позицию в портфель.</p>
              <button type="button" className="btn btn-primary min-h-[44px]" onClick={() => setShowAddPositionModal(true)}>Добавить позицию</button>
            </div>
          ) : (
            <div className="space-y-2 p-2">
              {/* Акции */}
              {groupedPositions.shares.length > 0 && (
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                  <button
                    onClick={() => toggleGroup('shares')}
                    aria-expanded={expandedGroups.shares}
                    className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 active:bg-gray-100 dark:active:bg-gray-600"
                  >
                    <div className="flex items-center">
                      <BootstrapIcon name={expandedGroups.shares ? 'chevron-down' : 'chevron-right'} size={16} className="mr-2 text-gray-600 dark:text-gray-400" />
                      <span className="font-semibold text-gray-900 dark:text-gray-100">Акции</span>
                    </div>
                    <span className="text-sm text-gray-700 dark:text-gray-300">
                      {sharesValue.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                    </span>
                  </button>
                  {expandedGroups.shares && (
                    <div className="divide-y divide-gray-200 dark:divide-gray-700">
                      {groupedPositions.shares.map((position) => {
                        const quote = quotes[position.figi];
                        const live = hasLiveQuote(quote);
                        const currentPrice = positionCurrentPrice(position, quote);
                        const value = positionMarketValue(position, quote);
                        const { pnl, pnlPercent } = positionPnL(position, quote);
                        return (
                          <div key={position.id} className="p-3">
                            <div className="flex justify-between items-start mb-2">
                              <div className="flex-1">
                                <div className="font-medium text-gray-900 dark:text-gray-100">
                                  {position.instrument?.ticker || position.figi}
                                </div>
                                <div className="text-xs text-gray-500 dark:text-gray-400">
                                  {position.instrument?.name || '-'}
                                </div>
                              </div>
                              <div className="flex space-x-2">
                                <Tooltip content="Изменить количество и среднюю цену покупки.">
                                  <button
                                    onClick={() => handleEditPosition(position)}
                                    aria-label={`Редактировать позицию ${position.instrument?.ticker || position.figi}`}
                                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-blue-600 dark:text-blue-400 active:bg-blue-50 dark:active:bg-blue-900/20 rounded"
                                  >
                                    <BootstrapIcon name="pencil" size={16} />
                                  </button>
                                </Tooltip>
                                <Tooltip content="Удалить позицию из портфеля.">
                                  <button
                                    onClick={() => handleDeletePosition(position.id)}
                                    aria-label={`Удалить позицию ${position.instrument?.ticker || position.figi}`}
                                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-900/20 rounded"
                                  >
                                    <BootstrapIcon name="trash" size={16} />
                                  </button>
                                </Tooltip>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Кол-во:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">{position.quantity.toLocaleString('ru-RU')}</span>
                              </div>
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Цена ср.:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">{position.avg_price.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}</span>
                              </div>
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Тек. цена:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">
                                  {live
                                    ? currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })
                                    : `${currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}*`}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Стоимость:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">{value.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}</span>
                              </div>
                              <div className="col-span-2">
                                <span className="text-gray-500 dark:text-gray-400">P/L:</span>{' '}
                                <span className={`font-medium ${pnl >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                                  {pnl.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })} ({pnlPercent.toFixed(2)}%)
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ОФЗ/Облигации */}
              {groupedPositions.bonds.length > 0 && (
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                  <button
                    onClick={() => toggleGroup('bonds')}
                    aria-expanded={expandedGroups.bonds}
                    className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 active:bg-gray-100 dark:active:bg-gray-600"
                  >
                    <div className="flex items-center">
                      <BootstrapIcon name={expandedGroups.bonds ? 'chevron-down' : 'chevron-right'} size={16} className="mr-2 text-gray-600 dark:text-gray-400" />
                      <span className="font-semibold text-gray-900 dark:text-gray-100">ОФЗ/Облигации</span>
                    </div>
                    <span className="text-sm text-gray-700 dark:text-gray-300">
                      {bondsValue.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                    </span>
                  </button>
                  {expandedGroups.bonds && (
                    <div className="divide-y divide-gray-200 dark:divide-gray-700">
                      {groupedPositions.bonds.map((position) => {
                        const quote = quotes[position.figi];
                        const live = hasLiveQuote(quote);
                        const currentPrice = positionCurrentPrice(position, quote);
                        const value = positionMarketValue(position, quote);
                        const { pnl, pnlPercent } = positionPnL(position, quote);
                        return (
                          <div key={position.id} className="p-3">
                            <div className="flex justify-between items-start mb-2">
                              <div className="flex-1">
                                <div className="font-medium text-gray-900 dark:text-gray-100">
                                  {position.instrument?.ticker || position.figi}
                                </div>
                                <div className="text-xs text-gray-500 dark:text-gray-400">
                                  {position.instrument?.name || '-'}
                                </div>
                              </div>
                              <div className="flex space-x-2">
                                <Tooltip content="Изменить количество и среднюю цену покупки.">
                                  <button
                                    onClick={() => handleEditPosition(position)}
                                    aria-label={`Редактировать позицию ${position.instrument?.ticker || position.figi}`}
                                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-blue-600 dark:text-blue-400 active:bg-blue-50 dark:active:bg-blue-900/20 rounded"
                                  >
                                    <BootstrapIcon name="pencil" size={16} />
                                  </button>
                                </Tooltip>
                                <Tooltip content="Удалить позицию из портфеля.">
                                  <button
                                    onClick={() => handleDeletePosition(position.id)}
                                    aria-label={`Удалить позицию ${position.instrument?.ticker || position.figi}`}
                                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-900/20 rounded"
                                  >
                                    <BootstrapIcon name="trash" size={16} />
                                  </button>
                                </Tooltip>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Кол-во:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">{position.quantity.toLocaleString('ru-RU')}</span>
                              </div>
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Цена ср.:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">{position.avg_price.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}</span>
                              </div>
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Тек. цена:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">
                                  {live
                                    ? currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })
                                    : `${currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}*`}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Стоимость:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">{value.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}</span>
                              </div>
                              <div className="col-span-2">
                                <span className="text-gray-500 dark:text-gray-400">P/L:</span>{' '}
                                <span className={`font-medium ${pnl >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                                  {pnl.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })} ({pnlPercent.toFixed(2)}%)
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Фонды/ETF */}
              {groupedPositions.etfs.length > 0 && (
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                  <button
                    onClick={() => toggleGroup('etfs')}
                    aria-expanded={expandedGroups.etfs}
                    className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 active:bg-gray-100 dark:active:bg-gray-600"
                  >
                    <div className="flex items-center">
                      <BootstrapIcon name={expandedGroups.etfs ? 'chevron-down' : 'chevron-right'} size={16} className="mr-2 text-gray-600 dark:text-gray-400" />
                      <span className="font-semibold text-gray-900 dark:text-gray-100">Фонды/ETF</span>
                    </div>
                    <span className="text-sm text-gray-700 dark:text-gray-300">
                      {etfsValue.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                    </span>
                  </button>
                  {expandedGroups.etfs && (
                    <div className="divide-y divide-gray-200 dark:divide-gray-700">
                      {groupedPositions.etfs.map((position) => {
                        const quote = quotes[position.figi];
                        const live = hasLiveQuote(quote);
                        const currentPrice = positionCurrentPrice(position, quote);
                        const value = positionMarketValue(position, quote);
                        const { pnl, pnlPercent } = positionPnL(position, quote);
                        return (
                          <div key={position.id} className="p-3">
                            <div className="flex justify-between items-start mb-2">
                              <div className="flex-1">
                                <div className="font-medium text-gray-900 dark:text-gray-100">
                                  {position.instrument?.ticker || position.figi}
                                </div>
                                <div className="text-xs text-gray-500 dark:text-gray-400">
                                  {position.instrument?.name || '-'}
                                </div>
                              </div>
                              <div className="flex space-x-2">
                                <Tooltip content="Изменить количество и среднюю цену покупки.">
                                  <button
                                    onClick={() => handleEditPosition(position)}
                                    aria-label={`Редактировать позицию ${position.instrument?.ticker || position.figi}`}
                                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-blue-600 dark:text-blue-400 active:bg-blue-50 dark:active:bg-blue-900/20 rounded"
                                  >
                                    <BootstrapIcon name="pencil" size={16} />
                                  </button>
                                </Tooltip>
                                <Tooltip content="Удалить позицию из портфеля.">
                                  <button
                                    onClick={() => handleDeletePosition(position.id)}
                                    aria-label={`Удалить позицию ${position.instrument?.ticker || position.figi}`}
                                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-900/20 rounded"
                                  >
                                    <BootstrapIcon name="trash" size={16} />
                                  </button>
                                </Tooltip>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Кол-во:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">{position.quantity.toLocaleString('ru-RU')}</span>
                              </div>
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Цена ср.:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">{position.avg_price.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}</span>
                              </div>
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Тек. цена:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">
                                  {live
                                    ? currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })
                                    : `${currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}*`}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Стоимость:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">{value.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}</span>
                              </div>
                              <div className="col-span-2">
                                <span className="text-gray-500 dark:text-gray-400">P/L:</span>{' '}
                                <span className={`font-medium ${pnl >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                                  {pnl.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })} ({pnlPercent.toFixed(2)}%)
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Другое */}
              {groupedPositions.other.length > 0 && (
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                  <button
                    onClick={() => toggleGroup('other')}
                    aria-expanded={expandedGroups.other}
                    className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 active:bg-gray-100 dark:active:bg-gray-600"
                  >
                    <div className="flex items-center">
                      <BootstrapIcon name={expandedGroups.other ? 'chevron-down' : 'chevron-right'} size={16} className="mr-2 text-gray-600 dark:text-gray-400" />
                      <span className="font-semibold text-gray-900 dark:text-gray-100">Другое</span>
                    </div>
                    <span className="text-sm text-gray-700 dark:text-gray-300">
                      {calculateGroupValue(groupedPositions.other).toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                    </span>
                  </button>
                  {expandedGroups.other && (
                    <div className="divide-y divide-gray-200 dark:divide-gray-700">
                      {groupedPositions.other.map((position) => {
                        const quote = quotes[position.figi];
                        const live = hasLiveQuote(quote);
                        const currentPrice = positionCurrentPrice(position, quote);
                        const value = positionMarketValue(position, quote);
                        const { pnl, pnlPercent } = positionPnL(position, quote);
                        return (
                          <div key={position.id} className="p-3">
                            <div className="flex justify-between items-start mb-2">
                              <div className="flex-1">
                                <div className="font-medium text-gray-900 dark:text-gray-100">
                                  {position.instrument?.ticker || position.figi}
                                </div>
                                <div className="text-xs text-gray-500 dark:text-gray-400">
                                  {position.instrument?.name || '-'}
                                </div>
                              </div>
                              <div className="flex space-x-2">
                                <Tooltip content="Изменить количество и среднюю цену покупки.">
                                  <button
                                    onClick={() => handleEditPosition(position)}
                                    aria-label={`Редактировать позицию ${position.instrument?.ticker || position.figi}`}
                                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-blue-600 dark:text-blue-400 active:bg-blue-50 dark:active:bg-blue-900/20 rounded"
                                  >
                                    <BootstrapIcon name="pencil" size={16} />
                                  </button>
                                </Tooltip>
                                <Tooltip content="Удалить позицию из портфеля.">
                                  <button
                                    onClick={() => handleDeletePosition(position.id)}
                                    aria-label={`Удалить позицию ${position.instrument?.ticker || position.figi}`}
                                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-900/20 rounded"
                                  >
                                    <BootstrapIcon name="trash" size={16} />
                                  </button>
                                </Tooltip>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Кол-во:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">{position.quantity.toLocaleString('ru-RU')}</span>
                              </div>
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Цена ср.:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">{position.avg_price.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}</span>
                              </div>
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Тек. цена:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">
                                  {live
                                    ? currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })
                                    : `${currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}*`}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-500 dark:text-gray-400">Стоимость:</span>{' '}
                                <span className="text-gray-900 dark:text-gray-100">{value.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}</span>
                              </div>
                              <div className="col-span-2">
                                <span className="text-gray-500 dark:text-gray-400">P/L:</span>{' '}
                                <span className={`font-medium ${pnl >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                                  {pnl.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })} ({pnlPercent.toFixed(2)}%)
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Add Portfolio Modal */}
      {showAddModal && (
        <Modal
          isOpen
          onClose={closeDialog}
          title={showAddModal ? 'Создать портфель' : showAddPositionModal ? 'Добавить позицию' : showEditModal ? 'Редактировать позицию' : 'Токен Тинькофф'}
          className="max-w-md"
        >
          <div className="space-y-5 pb-safe-bottom">
            <label htmlFor="portfolio-mobile-title" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Название портфеля</label>
            <p className="page-description mb-5">Брокерский счёт или инвестиционная цель.</p>
            <input
              id="portfolio-mobile-title"
              type="text"
              placeholder="Например, Долгосрочные инвестиции"
              value={newPortfolioTitle}
              onChange={(e) => setNewPortfolioTitle(e.target.value)}
              className="input min-h-[44px] mb-4"
              autoFocus
            />
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setNewPortfolioTitle('');
                }}
                className="btn btn-secondary min-h-[44px]"
              >
                Отмена
              </button>
              <button
                onClick={handleCreatePortfolio}
                className="btn btn-primary min-h-[44px]"
              >
                Создать
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Add Position Modal */}
      {showAddPositionModal && (
        <Modal
          isOpen
          onClose={closeDialog}
          title={showAddModal ? 'Создать портфель' : showAddPositionModal ? 'Добавить позицию' : showEditModal ? 'Редактировать позицию' : 'Токен Тинькофф'}
          className="max-w-md"
        >
          <div className="space-y-5 pb-safe-bottom">

            {/* Ticker Search */}
            <div className="mb-4">
              <label htmlFor="portfolio-mobile-ticker" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Тикер (например, SBER, GAZP)
              </label>
              <div className="flex gap-2">
                <input
                  id="portfolio-mobile-ticker"
                  type="text"
                  placeholder="Введите тикер"
                  value={tickerSearch}
                  onChange={(e) => setTickerSearch(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSearchTicker()}
                  className="input min-w-0 flex-1 min-h-[44px]"
                  autoFocus
                />
                <button
                  onClick={handleSearchTicker}
                  aria-label={searching ? 'Поиск инструмента' : 'Найти инструмент'}
                  disabled={searching}
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg active:bg-primary-700 min-h-[44px] disabled:opacity-50"
                >
                  <BootstrapIcon name="search" size={20} />
                </button>
              </div>
            </div>

            {/* Search Results */}
            {searchResults.length > 0 && (
              <div className="mb-4">
                <p className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Выберите инструмент:
                </p>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {searchResults.map((item) => (
                    <button
                      key={item.figi}
                      onClick={() => setSelectedInstrument(item)}
                      aria-pressed={selectedInstrument?.figi === item.figi}
                      className={`w-full text-left p-3 rounded-lg border transition-colors ${
                        selectedInstrument?.figi === item.figi
                          ? 'border-primary-500 bg-primary-50 dark:bg-primary-900'
                          : 'border-gray-300 dark:border-gray-600 active:border-primary-300 dark:active:border-primary-700'
                      }`}
                    >
                      <div className="font-medium text-gray-900 dark:text-gray-100">{item.name}</div>
                      <div className="text-sm text-gray-500 dark:text-gray-400">
                        {item.class} • {item.currency || 'RUB'} • FIGI: {item.figi}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Position Details */}
            {selectedInstrument && (
              <div className="space-y-4">
                <div>
                  <label htmlFor="portfolio-mobile-instrument-type" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Тип инструмента
                  </label>
                  <select
                    id="portfolio-mobile-instrument-type"
                    value={instrumentType}
                    onChange={(e) => setInstrumentType(e.target.value as 'share' | 'bond' | 'etf' | 'other')}
                    className="input min-h-[44px]"
                  >
                    <option value="share">Акции</option>
                    <option value="bond">Облигации</option>
                    <option value="etf">Фонды/ETF</option>
                    <option value="other">Другое</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="portfolio-mobile-quantity" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Количество
                  </label>
                  <input
                    id="portfolio-mobile-quantity"
                    type="number"
                    step="0.01"
                    placeholder="0"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="input min-h-[44px]"
                  />
                </div>
                <div>
                  <label htmlFor="portfolio-mobile-avg-price" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Средняя цена покупки
                  </label>
                  <input
                    id="portfolio-mobile-avg-price"
                    type="number"
                    step="0.01"
                    placeholder="0"
                    value={avgPrice}
                    onChange={(e) => setAvgPrice(e.target.value)}
                    className="input min-h-[44px]"
                  />
                </div>
                <div className="flex justify-end space-x-3 pt-4">
                  <button
                    onClick={() => {
                      setShowAddPositionModal(false);
                      setTickerSearch('');
                      setSearchResults([]);
      setSelectedInstrument(null);
      setQuantity('');
      setAvgPrice('');
      setInstrumentType('share');
                    }}
                    className="btn btn-secondary min-h-[44px]"
                  >
                    Отмена
                  </button>
                  <button
                    onClick={handleAddPosition}
                    className="btn btn-primary min-h-[44px]"
                  >
                    Добавить
                  </button>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Edit Position Modal */}
      {showEditModal && editingPosition && (
        <Modal
          isOpen
          onClose={closeDialog}
          title={showAddModal ? 'Создать портфель' : showAddPositionModal ? 'Добавить позицию' : showEditModal ? 'Редактировать позицию' : 'Токен Тинькофф'}
          className="max-w-md"
        >
          <div className="space-y-5 pb-safe-bottom">
            <div className="space-y-4">
              <div>
                <p className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Инструмент
                </p>
                <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                  <div className="font-medium text-gray-900 dark:text-gray-100">
                    {editingPosition.instrument?.ticker || editingPosition.figi}
                  </div>
                  <div className="text-sm text-gray-500 dark:text-gray-400">
                    {editingPosition.instrument?.name || '-'}
                  </div>
                </div>
              </div>
              <div>
                <label htmlFor="portfolio-mobile-edit-quantity" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Количество
                </label>
                <input
                  id="portfolio-mobile-edit-quantity"
                  type="number"
                  step="0.01"
                  value={editQuantity}
                  onChange={(e) => setEditQuantity(e.target.value)}
                  className="input min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="portfolio-mobile-edit-price" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Средняя цена покупки
                </label>
                <input
                  id="portfolio-mobile-edit-price"
                  type="number"
                  step="0.01"
                  value={editAvgPrice}
                  onChange={(e) => setEditAvgPrice(e.target.value)}
                  className="input min-h-[44px]"
                />
              </div>
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  onClick={() => {
                    setShowEditModal(false);
                    setEditingPosition(null);
                  }}
                  className="btn btn-secondary min-h-[44px]"
                >
                  Отмена
                </button>
                <button
                  onClick={handleUpdatePosition}
                  className="btn btn-primary min-h-[44px]"
                >
                  Сохранить
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Tinkoff Token Modal */}
      {showTokenModal && (
        <Modal
          isOpen
          onClose={closeDialog}
          title={showAddModal ? 'Создать портфель' : showAddPositionModal ? 'Добавить позицию' : showEditModal ? 'Редактировать позицию' : 'Токен Тинькофф'}
          className="max-w-md"
        >
          <div className="space-y-5 pb-safe-bottom">

            {hasTinkoffToken ? (
              <div className="space-y-4">
                <div className="flex items-center space-x-2 text-green-600 dark:text-green-400">
                  <BootstrapIcon name="check-circle-fill" size={20} />
                  <span className="text-sm font-medium">Токен настроен</span>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Токен Тинькофф уже настроен. Вы можете обновить его или удалить.
                </p>
                <div>
                  <label htmlFor="portfolio-mobile-replacement-token" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Новый токен (оставьте пустым, чтобы удалить текущий)
                  </label>
                  <input
                    id="portfolio-mobile-replacement-token"
                    type="password"
                    autoComplete="off"
                    placeholder="t.xxxxxx"
                    value={tinkoffToken}
                    onChange={(e) => setTinkoffToken(e.target.value)}
                    className="input min-h-[44px]"
                  />
                </div>
                <div className="flex justify-end space-x-3">
                  <button
                    onClick={() => {
                      setShowTokenModal(false);
                      setTinkoffToken('');
                    }}
                    className="btn btn-secondary min-h-[44px]"
                  >
                    Отмена
                  </button>
                  {tinkoffToken.trim() ? (
                    <button
                      onClick={handleSaveToken}
                      disabled={loadingToken}
                      className="px-4 py-2 bg-primary-600 text-white rounded-lg active:bg-primary-700 min-h-[44px] disabled:opacity-50"
                    >
                      {loadingToken ? 'Сохранение...' : 'Обновить'}
                    </button>
                  ) : (
                    <button
                      onClick={handleRemoveToken}
                      disabled={loadingToken}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg active:bg-red-700 min-h-[44px] disabled:opacity-50"
                    >
                      {loadingToken ? 'Удаление...' : 'Удалить токен'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Для работы с котировками и инструментами необходимо указать токен Тинькофф API.
                  Токен можно получить в личном кабинете Тинькофф Инвестиций.
                </p>
                <div>
                  <label htmlFor="portfolio-mobile-token" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Токен Тинькофф
                  </label>
                  <input
                    id="portfolio-mobile-token"
                    type="password"
                    autoComplete="off"
                    placeholder="t.xxxxxx"
                    value={tinkoffToken}
                    onChange={(e) => setTinkoffToken(e.target.value)}
                    className="input min-h-[44px]"
                    autoFocus
                  />
                </div>
                <div className="flex justify-end space-x-3">
                  <button
                    onClick={() => {
                      setShowTokenModal(false);
                      setTinkoffToken('');
                    }}
                    className="btn btn-secondary min-h-[44px]"
                  >
                    Отмена
                  </button>
                  <button
                    onClick={handleSaveToken}
                    disabled={loadingToken || !tinkoffToken.trim()}
                    className="px-4 py-2 bg-primary-600 text-white rounded-lg active:bg-primary-700 min-h-[44px] disabled:opacity-50"
                  >
                    {loadingToken ? 'Сохранение...' : 'Сохранить'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        isOpen={showConfirmDialog}
        onCancel={() => setShowConfirmDialog(false)}
        onConfirm={() => {
          if (confirmAction) {
            confirmAction();
          }
        }}
        title="Удаление позиции"
        message="Вы уверены, что хотите удалить эту позицию?"
        confirmText="Удалить"
        cancelText="Отмена"
      />
    </div>
  );
};

export default PortfolioPageMobile;
