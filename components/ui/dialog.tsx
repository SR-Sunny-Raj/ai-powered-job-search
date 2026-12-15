'use client';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import type { ComponentProps } from 'react';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;

export function DialogContent({
  className = '',
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & { showCloseButton?: boolean }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className="fixed inset-0 isolate z-50 bg-black/10 backdrop-blur-xs transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <DialogPrimitive.Popup
        className={`fixed left-1/2 top-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-white p-6 text-sm text-foreground shadow-lg ring-1 ring-foreground/5 outline-none transition duration-100 sm:max-w-lg data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 ${className}`}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close className="absolute right-4 top-4 z-20 inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            <X className="size-4" aria-hidden="true" />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({
  className = '',
  ...props
}: ComponentProps<'div'>) {
  return (
    <div className={`flex flex-col gap-2 lg:pr-10 ${className}`} {...props} />
  );
}

export function DialogFooter({
  className = '',
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={`-mx-6 -mb-6 flex flex-col-reverse gap-2 rounded-b-xl border-t border-border/50 bg-muted/50 p-6 sm:flex-row sm:justify-end [&>button]:h-8 [&>button]:rounded-lg [&>button]:px-2.5 [&>button]:text-sm [&>button]:font-medium ${className}`}
      {...props}
    />
  );
}

export function DialogTitle({
  className = '',
  ...props
}: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      className={`text-base font-medium leading-none ${className}`}
      {...props}
    />
  );
}

export function DialogDescription({
  className = '',
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      className={`text-sm text-muted-foreground ${className}`}
      {...props}
    />
  );
}
