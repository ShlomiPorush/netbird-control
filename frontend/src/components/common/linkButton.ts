import { buttonVariants } from '@nb/components/Button';
import { cn } from '@/lib/cn';

const LINK_STATES = {
  primary: 'bg-netbird text-white hover:bg-netbird-500 focus:ring-netbird-400/50 dark:bg-netbird dark:text-gray-100 dark:hover:bg-netbird-500/80 dark:hover:text-white',
  secondary: 'hover:bg-neutral-50',
};

export const linkButtonClass = (variant: 'primary' | 'secondary') =>
  cn(buttonVariants({ variant, size: 'sm', rounded: true, border: 1 }), LINK_STATES[variant]);
