import type { ButtonHTMLAttributes } from 'react';

type ButtonVariant =
  | 'primary'
  | 'outline'
  | 'cancel'
  | 'ghost'
  | 'muted'
  | 'destructive'
  | 'banner';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: 'default' | 'sm' | 'icon' | 'icon-sm';
};

const variants: Record<ButtonVariant, string> = {
  primary:
    'border border-transparent bg-[#333] text-white hover:bg-[#242424]',
  outline:
    'border border-border/50 bg-white text-foreground hover:bg-muted/60',
  cancel:
    'border border-border/50 bg-white text-foreground hover:bg-muted/60',
  ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground',
  muted: 'bg-muted text-foreground hover:bg-border/70',
  destructive: 'bg-destructive/10 text-destructive hover:bg-destructive/20',
  banner:
    'border border-white/15 bg-white/10 text-white hover:bg-white/15 focus-visible:outline-white',
};

const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
  default: 'h-10 px-4',
  sm: 'h-7 gap-1 rounded-lg px-2.5 text-[0.8rem]',
  icon: 'size-10',
  'icon-sm': 'size-7 rounded-lg',
};

export function Button({
  className = '',
  variant = 'primary',
  size = 'default',
  ...props
}: ButtonProps) {
  return (
    <button
      data-variant={variant}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 ${
        sizes[size]
      } ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
