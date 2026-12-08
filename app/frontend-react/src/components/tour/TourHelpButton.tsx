import { HelpCircle } from '../LocalIcons';
import { useTour } from '../../contexts/TourContext';
import { Tooltip } from '../ui/Tooltip';

interface TourHelpButtonProps {
  className?: string;
}

export function TourHelpButton({ className = '' }: TourHelpButtonProps) {
  const { startTour } = useTour();

  return (
    <Tooltip content="Справка по разделу: запустить пошаговое обучение.">
      <button
        type="button"
        data-tour="tour-help-btn"
        onClick={() => startTour(true)}
        className={`p-2 rounded-lg text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/30 transition-colors ${className}`}
        aria-label="Справка по разделу"
      >
        <HelpCircle className="h-5 w-5" />
      </button>
    </Tooltip>
  );
}
