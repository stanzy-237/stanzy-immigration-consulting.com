'use client';

import type { ReactNode } from 'react';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

/**
 * The editor's sheets (Signer, Mise en forme, the AI notice): a bottom sheet on
 * a phone (`… · Mobile` artboards), a centred dialog on a computer.
 */
export function EditorSheet({
  open,
  onOpenChange,
  title,
  hideTitle = false,
  className,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  hideTitle?: boolean;
  className?: string;
  children: ReactNode;
}): ReactNode {
  const mobile = useIsMobile();
  if (mobile)
    return (
      <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle={true}>
        <DrawerContent className={cn('overflow-y-auto rounded-t-3xl bg-white px-5 pt-2', className)} style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
          <DrawerTitle className={hideTitle ? 'sr-only' : 'font-heading text-xl font-bold text-ink'}>{title}</DrawerTitle>
          {children}
        </DrawerContent>
      </Drawer>
    );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn('max-w-md rounded-3xl bg-white p-6 sm:max-w-md', className)}>
        <DialogTitle className={hideTitle ? 'sr-only' : 'font-heading text-2xl font-extrabold tracking-tight text-ink'}>{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}
