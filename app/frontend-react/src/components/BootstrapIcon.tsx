import React from 'react';

// Keep this allowlist limited to icons used by the frontend, including LocalIcons.
const sources = import.meta.glob<string>([
  '../../../../icons/arrow-clockwise.svg',
  '../../../../icons/arrow-counterclockwise.svg',
  '../../../../icons/arrow-down-circle.svg',
  '../../../../icons/arrow-left-right.svg',
  '../../../../icons/arrow-return-left.svg',
  '../../../../icons/arrow-right.svg',
  '../../../../icons/arrow-up-circle.svg',
  '../../../../icons/arrows-move.svg',
  '../../../../icons/bank.svg',
  '../../../../icons/bar-chart.svg',
  '../../../../icons/bar-chart-steps.svg',
  '../../../../icons/bell.svg',
  '../../../../icons/box-arrow-in-right.svg',
  '../../../../icons/box-arrow-right.svg',
  '../../../../icons/brush.svg',
  '../../../../icons/calculator.svg',
  '../../../../icons/calendar.svg',
  '../../../../icons/calendar-check.svg',
  '../../../../icons/calendar-plus.svg',
  '../../../../icons/calendar3.svg',
  '../../../../icons/card-text.svg',
  '../../../../icons/cash-stack.svg',
  '../../../../icons/check-circle.svg',
  '../../../../icons/check-circle-fill.svg',
  '../../../../icons/check-lg.svg',
  '../../../../icons/chevron-down.svg',
  '../../../../icons/chevron-left.svg',
  '../../../../icons/chevron-right.svg',
  '../../../../icons/chevron-up.svg',
  '../../../../icons/credit-card.svg',
  '../../../../icons/download.svg',
  '../../../../icons/easel.svg',
  '../../../../icons/envelope.svg',
  '../../../../icons/eraser.svg',
  '../../../../icons/exclamation-circle.svg',
  '../../../../icons/exclamation-triangle.svg',
  '../../../../icons/eye.svg',
  '../../../../icons/eye-slash.svg',
  '../../../../icons/file-earmark-excel.svg',
  '../../../../icons/file-earmark-plus.svg',
  '../../../../icons/file-earmark-text.svg',
  '../../../../icons/floppy.svg',
  '../../../../icons/folder-plus.svg',
  '../../../../icons/graph-down-arrow.svg',
  '../../../../icons/graph-up.svg',
  '../../../../icons/graph-up-arrow.svg',
  '../../../../icons/grid.svg',
  '../../../../icons/grid-3x3.svg',
  '../../../../icons/house-door.svg',
  '../../../../icons/info-circle.svg',
  '../../../../icons/key.svg',
  '../../../../icons/key-fill.svg',
  '../../../../icons/layers.svg',
  '../../../../icons/list.svg',
  '../../../../icons/lock.svg',
  '../../../../icons/moon.svg',
  '../../../../icons/moon-fill.svg',
  '../../../../icons/pencil.svg',
  '../../../../icons/person.svg',
  '../../../../icons/pie-chart.svg',
  '../../../../icons/pie-chart-fill.svg',
  '../../../../icons/piggy-bank.svg',
  '../../../../icons/plus-lg.svg',
  '../../../../icons/question-circle.svg',
  '../../../../icons/search.svg',
  '../../../../icons/send.svg',
  '../../../../icons/shield-check.svg',
  '../../../../icons/shield-lock.svg',
  '../../../../icons/shield-x.svg',
  '../../../../icons/sun.svg',
  '../../../../icons/sun-fill.svg',
  '../../../../icons/three-dots.svg',
  '../../../../icons/three-dots-vertical.svg',
  '../../../../icons/trash.svg',
  '../../../../icons/unlock.svg',
  '../../../../icons/wallet2.svg',
  '../../../../icons/x.svg',
  '../../../../icons/x-lg.svg',
], { query: '?raw', import: 'default', eager: true });

const icons = new Map(Object.entries(sources).map(([path, source]) => {
  const name = path.slice(path.lastIndexOf('/') + 1, -4);
  const viewBox = source.match(/\bviewBox="([^"]+)"/)?.[1] ?? '0 0 16 16';
  // Only trusted, build-time local SVG contents are inserted, never user input.
  const body = source.replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return [name, { viewBox, body }] as const;
}));

export interface BootstrapIconProps extends Omit<React.SVGProps<SVGSVGElement>, 'name' | 'children' | 'dangerouslySetInnerHTML'> {
  name: string;
  size?: number | string;
}

export const BootstrapIcon = React.forwardRef<SVGSVGElement, BootstrapIconProps>(
  ({ name, className = '', size, style, ...props }, ref) => {
    // Bootstrap Icons has no balance-scale; use the local comparison arrows.
    const localName = name === 'balance-scale' ? 'arrow-left-right' : name;
    const icon = icons.get(localName) ?? icons.get('question-circle')!;
    const dimensions = size === undefined ? {} : { fontSize: size, width: size, height: size };

    return (
      <svg
        {...props}
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={icon.viewBox}
        width={props.width ?? size ?? '1em'}
        height={props.height ?? size ?? '1em'}
        fill="currentColor"
        className={`bi bi-${name} ${className}`}
        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1, ...dimensions, ...style }}
        aria-hidden="true"
        focusable="false"
        dangerouslySetInnerHTML={{ __html: icon.body }}
      />
    );
  },
);
BootstrapIcon.displayName = 'BootstrapIcon';
