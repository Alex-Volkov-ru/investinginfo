import { useState, useEffect } from 'react';
import { Plus, TrendingUp, Search, Key, CheckCircle, Edit2, Trash2, ChevronRight, ChevronDown, RefreshCw } from '../components/LocalIcons';
import { portfolioService } from '../services/portfolioService';
import { userService } from '../services/userService';
import { Portfolio, PositionFull, ResolveItem } from '../types';
import toast from 'react-hot-toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/ui/Modal';
import { Tooltip } from '../components/ui/Tooltip';
import { PortfolioCharts } from '../components/PortfolioCharts';
import { DatePicker } from '../components/DatePicker';
import { format } from 'date-fns';
import { usePortfolioQuotes } from '../hooks/usePortfolioQuotes';
import {
  countMissingQuotes,
  hasLiveQuote,
  missingQuoteLabels,
  positionCurrentPrice,
  positionMarketValue,
  positionPnL,
} from '../lib/portfolioUtils';

const PortfolioPage = () => {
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
  const [purchaseDate, setPurchaseDate] = useState(format(new Date(), 'yyyy-MM-dd'));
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
      // Загружаем позиции
      const positionsData = await portfolioService.getPositionsFull(portfolioId);
      setPositions(positionsData);
    } catch (error) {
      // Ошибка обработана в interceptor
    } finally {
      setLoading(false); // Убираем индикатор загрузки сразу после позиций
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
      // Определяем class_hint на основе выбранного типа или класса инструмента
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
      setPurchaseDate(format(new Date(), 'yyyy-MM-dd'));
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
      // Для обновления используем разницу в количестве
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

  // Группировка позиций по типам
  const groupedPositions = {
    shares: positions.filter((p) => p.instrument?.class === 'share'),
    bonds: positions.filter((p) => p.instrument?.class === 'bond'),
    etfs: positions.filter((p) => p.instrument?.class === 'etf'),
    other: positions.filter((p) => !p.instrument?.class || !['share', 'bond', 'etf'].includes(p.instrument.class)),
  };

  // Расчет сумм по группам
  const calculateGroupValue = (group: PositionFull[]) =>
    group.reduce((sum, pos) => sum + positionMarketValue(pos, quotes[pos.figi]), 0);

  const sharesValue = calculateGroupValue(groupedPositions.shares);
  const bondsValue = calculateGroupValue(groupedPositions.bonds);
  const etfsValue = calculateGroupValue(groupedPositions.etfs);

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    shares: true,
    bonds: true,
    etfs: true,
    other: false,
  });

  const toggleGroup = (group: string) => {
    setExpandedGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  const missingQuotes = countMissingQuotes(positions, quotes);
  const missingTickers = missingQuoteLabels(positions, quotes);

  const closeDialog = () => {
    if (showAddModal) setNewPortfolioTitle('');
    if (showAddPositionModal) {
      setTickerSearch('');
      setSearchResults([]);
      setSelectedInstrument(null);
      setQuantity('');
      setAvgPrice('');
      setPurchaseDate(format(new Date(), 'yyyy-MM-dd'));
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
      className="btn btn-secondary flex items-center"
    >
      <RefreshCw className={`h-5 w-5 mr-2 ${quotesLoading ? 'animate-spin' : ''}`} />
      Обновить
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="page-header flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="page-eyebrow">Капитал</p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Инвестиции</h1>
          <p className="page-description mt-2">Ваш портфель. Структура, стоимость и результат.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Tooltip content={hasTinkoffToken ? 'Токен Тинькофф настроен. Нажмите, чтобы заменить или удалить его.' : 'Подключить токен Тинькофф для актуальных котировок.'}>
            <button
              data-tour="portfolio-token"
              onClick={() => setShowTokenModal(true)}
              className="btn btn-secondary flex items-center"
            >
              {hasTinkoffToken ? (
                <>
                  <CheckCircle className="h-5 w-5 mr-2" />
                  Токен
                </>
              ) : (
                <>
                  <Key className="h-5 w-5 mr-2" />
                  Токен
                </>
              )}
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
            <button
              data-tour="portfolio-add-position"
              onClick={() => setShowAddPositionModal(true)}
              className="btn btn-primary flex items-center"
            >
              <Plus className="h-5 w-5 mr-2" />
              Добавить позицию
            </button>
          )}
          <button
            data-tour="portfolio-new-portfolio"
            onClick={() => setShowAddModal(true)}
            className="btn btn-secondary flex items-center"
          >
            <Plus className="h-5 w-5 mr-2" />
            Новый портфель
          </button>
        </div>
      </div>

      {positions.length > 0 && !hasTinkoffToken && (
        <div className="rounded-lg border border-yellow-300 dark:border-yellow-700 bg-yellow-50 dark:bg-yellow-900/20 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-yellow-900 dark:text-yellow-100">
            Подключите токен Tinkoff для актуальных котировок. Сейчас в расчётах используется средняя цена покупки.
          </p>
          <button type="button" className="btn btn-secondary text-sm shrink-0" onClick={() => setShowTokenModal(true)}>
            Настроить токен
          </button>
        </div>
      )}

      {positions.length > 0 && hasTinkoffToken && (quotesError || missingQuotes > 0) && !quotesLoading && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 px-4 py-3 text-sm text-amber-900 dark:text-amber-100 space-y-1">
          {quotesError ? (
            <p>
              {quotesTokenInvalid
                ? 'Токен Tinkoff недействителен или отозван. Обновите его через кнопку «Токен» — пока используются средние цены (*).'
                : 'Не удалось загрузить котировки. Показаны средние цены покупки (*).'}
            </p>
          ) : (
            <>
              <p>
                Для {missingQuotes === 1 ? 'позиции' : `${missingQuotes} позиций`} нет котировки Tinkoff — используется средняя цена покупки (*).
              </p>
              {missingTickers.length > 0 && (
                <p className="text-xs opacity-90">
                  Без котировки: <strong>{missingTickers.join(', ')}</strong>
                </p>
              )}
              <p className="text-xs opacity-90">
                Это не ошибка токена. Обычно так бывает у инструментов вне биржи Tinkoff или с нестандартным тикером.
              </p>
            </>
          )}
        </div>
      )}

      {positions.length > 0 && hasTinkoffToken && quotesUpdatedAt && (
        <div className="text-xs text-gray-500 dark:text-gray-400">
          Котировки обновлены: {format(quotesUpdatedAt, 'dd.MM.yyyy HH:mm')}
        </div>
      )}

      {portfolios.length === 0 && (
        <div className="card empty-state py-12 text-center">
          <TrendingUp className="h-10 w-10 mx-auto text-primary-500 mb-3" />
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">Создайте первый портфель</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-4 max-w-md mx-auto">
            Добавьте брокерский счёт или кошелёк, чтобы отслеживать акции, ETF и облигации. Подключите токен Tinkoff для автоматических котировок.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => setShowAddModal(true)}>
            <Plus className="h-4 w-4 mr-2 inline" />
            Создать портфель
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

      {/* Summary Cards - Compact Design */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3" data-tour="portfolio-summary">
        {[
          { label: 'Стоимость портфеля', value: totalValue },
          { label: 'Акции', value: sharesValue },
          { label: 'ОФЗ', value: bondsValue },
          { label: 'Фонды', value: etfsValue },
        ].map((metric) => (
          <div key={metric.label} className="card stat-card min-w-0">
            <p className="stat-label">{metric.label}</p>
            <p className="stat-value mt-3 text-xl font-semibold tracking-tight tabular-nums break-words text-gray-900 dark:text-gray-100">
              {metric.value.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 })}
            </p>
          </div>
        ))}
        <div className="card stat-card min-w-0 sm:col-span-2 xl:col-span-1">
          <p className="stat-label">Прибыль / убыток</p>
          <p className={`stat-value mt-3 text-xl font-semibold tracking-tight tabular-nums ${totalPnL >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
            {totalPnL.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 })}
          </p>
          <p className="stat-note mt-1">{totalPnLPercent >= 0 ? '+' : ''}{totalPnLPercent.toFixed(2)}% к стоимости покупки</p>
        </div>
      </div>

      {/* Portfolio Selector */}
      {portfolios.length > 0 && (
        <div className="card" data-tour="portfolio-select">
          <label htmlFor="portfolio-selector" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Выберите портфель
          </label>
          <select
            id="portfolio-selector"
            value={selectedPortfolio?.id || ''}
            onChange={(e) => {
              const portfolio = portfolios.find((p) => p.id === parseInt(e.target.value));
              setSelectedPortfolio(portfolio || null);
            }}
            className="input"
          >
            {portfolios.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Positions by Groups */}
      {selectedPortfolio && (
        <div className="card" data-tour="portfolio-positions">
          <h2 className="section-heading text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">Позиции</h2>
          {loading ? (
            <div className="text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
          ) : positions.length === 0 ? (
            <div className="empty-state rounded-2xl bg-gray-50 dark:bg-white/5 py-10 px-5 text-center">
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">Здесь появятся ваши активы</h3>
              <p className="page-description mt-2 mb-5">Добавьте первую позицию, чтобы увидеть структуру и результат портфеля.</p>
              <button type="button" className="btn btn-primary" onClick={() => setShowAddPositionModal(true)}>Добавить позицию</button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Акции */}
              {groupedPositions.shares.length > 0 && (
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                  <button
                    onClick={() => toggleGroup('shares')}
                    aria-expanded={expandedGroups.shares}
                    className="w-full flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                  >
                    <div className="flex items-center">
                      {expandedGroups.shares ? (
                        <ChevronDown className="h-5 w-5 mr-2 text-gray-600 dark:text-gray-400" />
                      ) : (
                        <ChevronRight className="h-5 w-5 mr-2 text-gray-600 dark:text-gray-400" />
                      )}
                      <span className="font-semibold text-gray-900 dark:text-gray-100">Акции</span>
                    </div>
                    <span className="text-gray-700 dark:text-gray-300">
                      {sharesValue.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                    </span>
                  </button>
                  {expandedGroups.shares && (
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                        <thead className="bg-gray-50 dark:bg-gray-700">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Инструмент</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Кол-во</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Цена ср.</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Тек. цена</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Стоимость</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">P/L</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Действия</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                          {groupedPositions.shares.map((position) => {
                            const quote = quotes[position.figi];
                            const live = hasLiveQuote(quote);
                            const currentPrice = positionCurrentPrice(position, quote);
                            const value = positionMarketValue(position, quote);
                            const { pnl, pnlPercent } = positionPnL(position, quote);
                            return (
                              <tr key={position.id}>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                    {position.instrument?.ticker || position.figi}
                                  </div>
                                  <div className="text-sm text-gray-500 dark:text-gray-400">
                                    {position.instrument?.name || '-'}
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {position.quantity.toLocaleString('ru-RU')}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {position.avg_price.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {live
                                    ? currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })
                                    : (
                                      <span title="Средняя цена покупки">
                                        {currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}*
                                      </span>
                                    )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {value.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                                </td>
                                <td className={`px-6 py-4 whitespace-nowrap text-sm font-medium ${
                                  pnl >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                                }`}>
                                  {pnl.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })} ({pnlPercent.toFixed(2)}%)
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                  <div className="flex items-center space-x-2">
                                    <Tooltip content="Изменить количество и среднюю цену покупки.">
                                      <button onClick={() => handleEditPosition(position)} aria-label={`Редактировать позицию ${position.instrument?.ticker || position.figi}`} className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-200">
                                        <Edit2 className="h-4 w-4" />
                                      </button>
                                    </Tooltip>
                                    <Tooltip content="Удалить позицию из портфеля.">
                                      <button onClick={() => handleDeletePosition(position.id)} aria-label={`Удалить позицию ${position.instrument?.ticker || position.figi}`} className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-200">
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </Tooltip>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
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
                    className="w-full flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                  >
                    <div className="flex items-center">
                      {expandedGroups.bonds ? (
                        <ChevronDown className="h-5 w-5 mr-2 text-gray-600 dark:text-gray-400" />
                      ) : (
                        <ChevronRight className="h-5 w-5 mr-2 text-gray-600 dark:text-gray-400" />
                      )}
                      <span className="font-semibold text-gray-900 dark:text-gray-100">ОФЗ/Облигации</span>
                    </div>
                    <span className="text-gray-700 dark:text-gray-300">
                      {bondsValue.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                    </span>
                  </button>
                  {expandedGroups.bonds && (
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                        <thead className="bg-gray-50 dark:bg-gray-700">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Инструмент</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Кол-во</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Цена ср.</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Тек. цена</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Стоимость</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">P/L</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Действия</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                          {groupedPositions.bonds.map((position) => {
                            const quote = quotes[position.figi];
                            const live = hasLiveQuote(quote);
                            const currentPrice = positionCurrentPrice(position, quote);
                            const value = positionMarketValue(position, quote);
                            const { pnl, pnlPercent } = positionPnL(position, quote);
                            return (
                              <tr key={position.id}>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                    {position.instrument?.ticker || position.figi}
                                  </div>
                                  <div className="text-sm text-gray-500 dark:text-gray-400">
                                    {position.instrument?.name || '-'}
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {position.quantity.toLocaleString('ru-RU')}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {position.avg_price.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {live
                                    ? currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })
                                    : (
                                      <span title="Средняя цена покупки">
                                        {currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}*
                                      </span>
                                    )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {value.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                                </td>
                                <td className={`px-6 py-4 whitespace-nowrap text-sm font-medium ${
                                  pnl >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                                }`}>
                                  {pnl.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })} ({pnlPercent.toFixed(2)}%)
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                  <div className="flex items-center space-x-2">
                                    <Tooltip content="Изменить количество и среднюю цену покупки.">
                                      <button onClick={() => handleEditPosition(position)} aria-label={`Редактировать позицию ${position.instrument?.ticker || position.figi}`} className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-200">
                                        <Edit2 className="h-4 w-4" />
                                      </button>
                                    </Tooltip>
                                    <Tooltip content="Удалить позицию из портфеля.">
                                      <button onClick={() => handleDeletePosition(position.id)} aria-label={`Удалить позицию ${position.instrument?.ticker || position.figi}`} className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-200">
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </Tooltip>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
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
                    className="w-full flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                  >
                    <div className="flex items-center">
                      {expandedGroups.etfs ? (
                        <ChevronDown className="h-5 w-5 mr-2 text-gray-600 dark:text-gray-400" />
                      ) : (
                        <ChevronRight className="h-5 w-5 mr-2 text-gray-600 dark:text-gray-400" />
                      )}
                      <span className="font-semibold text-gray-900 dark:text-gray-100">Фонды/ETF</span>
                    </div>
                    <span className="text-gray-700 dark:text-gray-300">
                      {etfsValue.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                    </span>
                  </button>
                  {expandedGroups.etfs && (
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                        <thead className="bg-gray-50 dark:bg-gray-700">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Инструмент</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Кол-во</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Цена ср.</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Тек. цена</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Стоимость</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">P/L</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Действия</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                          {groupedPositions.etfs.map((position) => {
                            const quote = quotes[position.figi];
                            const live = hasLiveQuote(quote);
                            const currentPrice = positionCurrentPrice(position, quote);
                            const value = positionMarketValue(position, quote);
                            const { pnl, pnlPercent } = positionPnL(position, quote);
                            return (
                              <tr key={position.id}>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                    {position.instrument?.ticker || position.figi}
                                  </div>
                                  <div className="text-sm text-gray-500 dark:text-gray-400">
                                    {position.instrument?.name || '-'}
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {position.quantity.toLocaleString('ru-RU')}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {position.avg_price.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {live
                                    ? currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })
                                    : (
                                      <span title="Средняя цена покупки">
                                        {currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}*
                                      </span>
                                    )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {value.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                                </td>
                                <td className={`px-6 py-4 whitespace-nowrap text-sm font-medium ${
                                  pnl >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                                }`}>
                                  {pnl.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })} ({pnlPercent.toFixed(2)}%)
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                  <div className="flex items-center space-x-2">
                                    <Tooltip content="Изменить количество и среднюю цену покупки.">
                                      <button onClick={() => handleEditPosition(position)} aria-label={`Редактировать позицию ${position.instrument?.ticker || position.figi}`} className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-200">
                                        <Edit2 className="h-4 w-4" />
                                      </button>
                                    </Tooltip>
                                    <Tooltip content="Удалить позицию из портфеля.">
                                      <button onClick={() => handleDeletePosition(position.id)} aria-label={`Удалить позицию ${position.instrument?.ticker || position.figi}`} className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-200">
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </Tooltip>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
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
                    className="w-full flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                  >
                    <div className="flex items-center">
                      {expandedGroups.other ? (
                        <ChevronDown className="h-5 w-5 mr-2 text-gray-600 dark:text-gray-400" />
                      ) : (
                        <ChevronRight className="h-5 w-5 mr-2 text-gray-600 dark:text-gray-400" />
                      )}
                      <span className="font-semibold text-gray-900 dark:text-gray-100">Другое</span>
                    </div>
                    <span className="text-gray-700 dark:text-gray-300">
                      {calculateGroupValue(groupedPositions.other).toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                    </span>
                  </button>
                  {expandedGroups.other && (
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                        <thead className="bg-gray-50 dark:bg-gray-700">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Инструмент</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Кол-во</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Цена ср.</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Тек. цена</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Стоимость</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">P/L</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Действия</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                          {groupedPositions.other.map((position) => {
                            const quote = quotes[position.figi];
                            const live = hasLiveQuote(quote);
                            const currentPrice = positionCurrentPrice(position, quote);
                            const value = positionMarketValue(position, quote);
                            const { pnl, pnlPercent } = positionPnL(position, quote);
                            return (
                              <tr key={position.id}>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                    {position.instrument?.ticker || position.figi}
                                  </div>
                                  <div className="text-sm text-gray-500 dark:text-gray-400">
                                    {position.instrument?.name || '-'}
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {position.quantity.toLocaleString('ru-RU')}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {position.avg_price.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {live
                                    ? currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })
                                    : (
                                      <span title="Средняя цена покупки">
                                        {currentPrice.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}*
                                      </span>
                                    )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                  {value.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                                </td>
                                <td className={`px-6 py-4 whitespace-nowrap text-sm font-medium ${
                                  pnl >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                                }`}>
                                  {pnl.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })} ({pnlPercent.toFixed(2)}%)
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                  <div className="flex items-center space-x-2">
                                    <Tooltip content="Изменить количество и среднюю цену покупки.">
                                      <button onClick={() => handleEditPosition(position)} aria-label={`Редактировать позицию ${position.instrument?.ticker || position.figi}`} className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-200">
                                        <Edit2 className="h-4 w-4" />
                                      </button>
                                    </Tooltip>
                                    <Tooltip content="Удалить позицию из портфеля.">
                                      <button onClick={() => handleDeletePosition(position.id)} aria-label={`Удалить позицию ${position.instrument?.ticker || position.figi}`} className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-200">
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </Tooltip>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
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
          className={showAddPositionModal ? 'max-w-2xl' : 'max-w-md'}
        >
          <div className="space-y-5">
            <label htmlFor="portfolio-title" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Название портфеля</label>
            <p className="page-description mb-5">Дайте название брокерскому счёту или инвестиционной цели.</p>
            <input
              id="portfolio-title"
              type="text"
              placeholder="Например, Долгосрочные инвестиции"
              value={newPortfolioTitle}
              onChange={(e) => setNewPortfolioTitle(e.target.value)}
              className="input mb-4"
              autoFocus
            />
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setNewPortfolioTitle('');
                }}
                className="btn btn-secondary"
              >
                Отмена
              </button>
              <button onClick={handleCreatePortfolio} className="btn btn-primary">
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
          className={showAddPositionModal ? 'max-w-2xl' : 'max-w-md'}
        >
          <div className="space-y-5">

            {/* Ticker Search */}
            <div className="mb-4">
              <label htmlFor="portfolio-ticker" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Тикер (например, SBER, GAZP)
              </label>
              <div className="flex gap-2">
                <input
                  id="portfolio-ticker"
                  type="text"
                  placeholder="Введите тикер"
                  value={tickerSearch}
                  onChange={(e) => setTickerSearch(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSearchTicker()}
                  className="input flex-1"
                  autoFocus
                />
                <button
                  onClick={handleSearchTicker}
                  disabled={searching}
                  className="btn btn-primary flex items-center"
                >
                  <Search className="h-4 w-4 mr-2" />
                  {searching ? 'Поиск...' : 'Найти'}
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
                          : 'border-gray-300 dark:border-gray-600 hover:border-primary-300 dark:hover:border-primary-700'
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
                  <label htmlFor="portfolio-instrument-type" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Тип инструмента
                  </label>
                  <select
                    id="portfolio-instrument-type"
                    value={instrumentType}
                    onChange={(e) => setInstrumentType(e.target.value as 'share' | 'bond' | 'etf' | 'other')}
                    className="input"
                  >
                    <option value="share">Акции</option>
                    <option value="bond">Облигации</option>
                    <option value="etf">Фонды/ETF</option>
                    <option value="other">Другое</option>
                  </select>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Выберите категорию для правильной группировки в портфеле
                  </p>
                </div>
                <div>
                  <label htmlFor="portfolio-quantity" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Количество
                  </label>
                  <input
                    id="portfolio-quantity"
                    type="number"
                    step="0.01"
                    placeholder="0"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="input"
                  />
                </div>
                <div>
                  <label htmlFor="portfolio-avg-price" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Средняя цена покупки
                  </label>
                  <input
                    id="portfolio-avg-price"
                    type="number"
                    step="0.01"
                    placeholder="0"
                    value={avgPrice}
                    onChange={(e) => setAvgPrice(e.target.value)}
                    className="input"
                  />
                </div>
                <div>
                  <label htmlFor="portfolio-purchase-date" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Дата покупки
                  </label>
                  <DatePicker
                    id="portfolio-purchase-date"
                    label="Дата покупки"
                    value={purchaseDate}
                    onChange={(value) => setPurchaseDate(value)}
                    placeholder="дд.мм.гггг"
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
                      setPurchaseDate(format(new Date(), 'yyyy-MM-dd'));
                      setInstrumentType('share');
                    }}
                    className="btn btn-secondary"
                  >
                    Отмена
                  </button>
                  <button onClick={handleAddPosition} className="btn btn-primary">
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
          className={showAddPositionModal ? 'max-w-2xl' : 'max-w-md'}
        >
          <div className="space-y-5">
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
                <label htmlFor="portfolio-edit-quantity" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Количество
                </label>
                <input
                  id="portfolio-edit-quantity"
                  type="number"
                  step="0.01"
                  value={editQuantity}
                  onChange={(e) => setEditQuantity(e.target.value)}
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="portfolio-edit-price" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Средняя цена покупки
                </label>
                <input
                  id="portfolio-edit-price"
                  type="number"
                  step="0.01"
                  value={editAvgPrice}
                  onChange={(e) => setEditAvgPrice(e.target.value)}
                  className="input"
                />
              </div>
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  onClick={() => {
                    setShowEditModal(false);
                    setEditingPosition(null);
                  }}
                  className="btn btn-secondary"
                >
                  Отмена
                </button>
                <button onClick={handleUpdatePosition} className="btn btn-primary">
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
          className={showAddPositionModal ? 'max-w-2xl' : 'max-w-md'}
        >
          <div className="space-y-5">

            {hasTinkoffToken ? (
              <div className="space-y-4">
                <div className="flex items-center space-x-2 text-green-600 dark:text-green-400">
                  <CheckCircle className="h-5 w-5" />
                  <span className="text-sm font-medium">Токен настроен</span>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Токен Тинькофф уже настроен. Вы можете обновить его или удалить.
                </p>
                <div>
                  <label htmlFor="portfolio-replacement-token" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Новый токен (оставьте пустым, чтобы удалить текущий)
                  </label>
                  <input
                    id="portfolio-replacement-token"
                    type="password"
                    autoComplete="off"
                    placeholder="t.xxxxxx"
                    value={tinkoffToken}
                    onChange={(e) => setTinkoffToken(e.target.value)}
                    className="input"
                  />
                </div>
                <div className="flex justify-end space-x-3">
                  <button
                    onClick={() => {
                      setShowTokenModal(false);
                      setTinkoffToken('');
                    }}
                    className="btn btn-secondary"
                  >
                    Отмена
                  </button>
                  {tinkoffToken.trim() ? (
                    <button
                      onClick={handleSaveToken}
                      disabled={loadingToken}
                      className="btn btn-primary"
                    >
                      {loadingToken ? 'Сохранение...' : 'Обновить'}
                    </button>
                  ) : (
                    <button
                      onClick={handleRemoveToken}
                      disabled={loadingToken}
                      className="btn btn-danger"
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
                  <label htmlFor="portfolio-token" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Токен Тинькофф
                  </label>
                  <input
                    id="portfolio-token"
                    type="password"
                    autoComplete="off"
                    placeholder="t.xxxxxx"
                    value={tinkoffToken}
                    onChange={(e) => setTinkoffToken(e.target.value)}
                    className="input"
                    autoFocus
                  />
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Можно ввести позже в личном кабинете.
                  </p>
                </div>
                <div className="flex justify-end space-x-3">
                  <button
                    onClick={() => {
                      setShowTokenModal(false);
                      setTinkoffToken('');
                    }}
                    className="btn btn-secondary"
                  >
                    Отмена
                  </button>
                  <button
                    onClick={handleSaveToken}
                    disabled={loadingToken || !tinkoffToken.trim()}
                    className="btn btn-primary"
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

export default PortfolioPage;

