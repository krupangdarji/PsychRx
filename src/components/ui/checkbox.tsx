import * as React from 'react';
import { Check, Minus } from 'lucide-react';
import { cn } from '@/src/lib/utils';

export interface CheckboxProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  checked?: boolean;
  indeterminate?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}

export const Checkbox = React.forwardRef<HTMLButtonElement, CheckboxProps>(
  ({ checked = false, indeterminate = false, onCheckedChange, className, disabled, ...props }, ref) => {
    const ariaChecked: boolean | 'mixed' = indeterminate ? 'mixed' : checked;

    return (
      <button
        ref={ref}
        type="button"
        role="checkbox"
        aria-checked={ariaChecked}
        disabled={disabled}
        onClick={() => onCheckedChange?.(!checked)}
        className={cn(
          'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
          checked || indeterminate
            ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
            : 'border-input bg-background hover:border-teal-600/60',
          className
        )}
        {...props}
      >
        {indeterminate ? (
          <Minus className="h-3 w-3 stroke-[2.5]" />
        ) : checked ? (
          <Check className="h-3 w-3 stroke-[2.5]" />
        ) : null}
      </button>
    );
  }
);

Checkbox.displayName = 'Checkbox';
