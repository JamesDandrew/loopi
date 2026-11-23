"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

function Dialog(props: React.ComponentProps<typeof DialogPrimitive.Root>) { return <DialogPrimitive.Root data-slot="dialog" {...props} />; }
function DialogTrigger(props: React.ComponentProps<typeof DialogPrimitive.Trigger>) { return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />; }
function DialogPortal(props: React.ComponentProps<typeof DialogPrimitive.Portal>) { return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />; }
function DialogClose(props: React.ComponentProps<typeof DialogPrimitive.Close>) { return <DialogPrimitive.Close data-slot="dialog-close" {...props} />; }
function DialogOverlay({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return <DialogPrimitive.Overlay data-slot="dialog-overlay" className={cn("fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm", className)} {...props} />;
}
function DialogContent({ className, children, showCloseButton = true, onOpenAutoFocus, onCloseAutoFocus, ...props }: React.ComponentProps<typeof DialogPrimitive.Content> & { showCloseButton?: boolean }) {
  const opener = React.useRef<HTMLElement | null>(null);

  const rememberOpener: NonNullable<React.ComponentProps<typeof DialogPrimitive.Content>["onOpenAutoFocus"]> = (event) => {
    // Controlled dialogs can be opened without a Radix trigger; retain their actual opening control.
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    onOpenAutoFocus?.(event);
  };
  const restoreOpener: NonNullable<React.ComponentProps<typeof DialogPrimitive.Content>["onCloseAutoFocus"]> = (event) => {
    onCloseAutoFocus?.(event);
    if (event.defaultPrevented) return;

    // A detail dialog can open the setup dialog in the same render. Never move focus out of its successor.
    const anotherDialogIsOpen = Array.from(document.querySelectorAll('[role="dialog"][data-state="open"]'))
      .some((dialog) => dialog !== event.target);
    if (anotherDialogIsOpen) {
      event.preventDefault();
      return;
    }

    const control = opener.current;
    if (control?.isConnected && !control.matches(":disabled") && !control.closest("[inert]")) {
      event.preventDefault();
      control.focus({ preventScroll: true });
    }
  };

  return <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content data-slot="dialog-content" className={cn("fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-5 overflow-y-auto rounded-2xl border border-border bg-background p-6 shadow-2xl outline-none sm:p-7", className)} onOpenAutoFocus={rememberOpener} onCloseAutoFocus={restoreOpener} {...props}>
      {children}
      {showCloseButton && <DialogPrimitive.Close className="absolute right-3 top-3 inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/25 disabled:pointer-events-none"><X className="size-4" aria-hidden="true" /><span className="sr-only">Đóng</span></DialogPrimitive.Close>}
    </DialogPrimitive.Content>
  </DialogPortal>;
}
function DialogHeader({ className, ...props }: React.ComponentProps<"div">) { return <div data-slot="dialog-header" className={cn("flex flex-col gap-2 pr-6", className)} {...props} />; }
function DialogFooter({ className, ...props }: React.ComponentProps<"div">) { return <div data-slot="dialog-footer" className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)} {...props} />; }
function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) { return <DialogPrimitive.Title data-slot="dialog-title" className={cn("text-xl font-semibold leading-tight", className)} {...props} />; }
function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) { return <DialogPrimitive.Description data-slot="dialog-description" className={cn("text-sm leading-relaxed text-muted-foreground", className)} {...props} />; }
export { Dialog, DialogTrigger, DialogPortal, DialogClose, DialogOverlay, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription };
