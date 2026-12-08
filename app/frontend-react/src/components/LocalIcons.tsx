import React from 'react';
import { BootstrapIcon, BootstrapIconProps } from './BootstrapIcon';

export interface LocalIconProps extends Omit<BootstrapIconProps, 'name'> {
  // Accepted for Lucide compatibility; supplied Bootstrap SVGs use filled paths.
  strokeWidth?: number | string;
  absoluteStrokeWidth?: boolean;
}

function localIcon(displayName: string, name: string) {
  const Icon = React.forwardRef<SVGSVGElement, LocalIconProps>(
    ({ size = 24, strokeWidth, absoluteStrokeWidth, ...props }, ref) => {
      void strokeWidth;
      void absoluteStrokeWidth;
      return <BootstrapIcon {...props} ref={ref} name={name} width={props.width ?? size} height={props.height ?? size} />;
    },
  );
  Icon.displayName = displayName;
  return Icon;
}

export const AlertCircle = localIcon('AlertCircle', 'exclamation-circle');
export const ArrowDownCircle = localIcon('ArrowDownCircle', 'arrow-down-circle');
export const ArrowRight = localIcon('ArrowRight', 'arrow-right');
export const ArrowUpCircle = localIcon('ArrowUpCircle', 'arrow-up-circle');
export const BarChart3 = localIcon('BarChart3', 'bar-chart');
export const Bell = localIcon('Bell', 'bell');
export const Calculator = localIcon('Calculator', 'calculator');
export const Calendar = localIcon('Calendar', 'calendar');
export const CalendarDays = localIcon('CalendarDays', 'calendar3');
export const CalendarPlus = localIcon('CalendarPlus', 'calendar-plus');
export const Check = localIcon('Check', 'check-lg');
export const CheckCircle = localIcon('CheckCircle', 'check-circle');
export const ChevronDown = localIcon('ChevronDown', 'chevron-down');
export const ChevronLeft = localIcon('ChevronLeft', 'chevron-left');
export const ChevronRight = localIcon('ChevronRight', 'chevron-right');
export const ChevronUp = localIcon('ChevronUp', 'chevron-up');
export const CreditCard = localIcon('CreditCard', 'credit-card');
export const Download = localIcon('Download', 'download');
export const Edit2 = localIcon('Edit2', 'pencil');
export const Eraser = localIcon('Eraser', 'eraser');
export const Eye = localIcon('Eye', 'eye');
export const EyeOff = localIcon('EyeOff', 'eye-slash');
export const FilePlus = localIcon('FilePlus', 'file-earmark-plus');
export const FileText = localIcon('FileText', 'file-earmark-text');
export const Grid3x3 = localIcon('Grid3x3', 'grid-3x3');
export const HelpCircle = localIcon('HelpCircle', 'question-circle');
export const Key = localIcon('Key', 'key');
export const Landmark = localIcon('Landmark', 'bank');
export const Layers = localIcon('Layers', 'layers');
export const LayoutGrid = localIcon('LayoutGrid', 'grid');
export const List = localIcon('List', 'list');
export const Lock = localIcon('Lock', 'lock');
export const Moon = localIcon('Moon', 'moon');
export const MoreHorizontal = localIcon('MoreHorizontal', 'three-dots');
export const Move = localIcon('Move', 'arrows-move');
export const Paintbrush = localIcon('Paintbrush', 'brush');
export const Pencil = localIcon('Pencil', 'pencil');
export const Plus = localIcon('Plus', 'plus-lg');
export const RefreshCw = localIcon('RefreshCw', 'arrow-clockwise');
export const Save = localIcon('Save', 'floppy');
export const Search = localIcon('Search', 'search');
export const Send = localIcon('Send', 'send');
export const Sun = localIcon('Sun', 'sun');
export const Trash2 = localIcon('Trash2', 'trash');
export const TrendingDown = localIcon('TrendingDown', 'graph-down-arrow');
export const TrendingUp = localIcon('TrendingUp', 'graph-up-arrow');
export const Undo2 = localIcon('Undo2', 'arrow-return-left');
export const Unlock = localIcon('Unlock', 'unlock');
export const Wallet = localIcon('Wallet', 'wallet2');
export const X = localIcon('X', 'x-lg');
