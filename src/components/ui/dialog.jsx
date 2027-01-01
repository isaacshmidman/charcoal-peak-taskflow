"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"

import { useBackCloses } from "@/hooks/useBackCloses"
import { cn } from "@/lib/utils"

/**
 * Radix's Root, with the browser's Back closing it (hooks/useBackCloses.js).
 * @param {import("react").ComponentPropsWithoutRef<typeof DialogPrimitive.Root>} props
 */
function Dialog({ open, defaultOpen = false, onOpenChange, ...props }) {
  const [own, setOwn] = React.useState(defaultOpen)
  const isOpen = open ?? own
  const change = (next) => {
    setOwn(next)
    onOpenChange?.(next)
  }
  useBackCloses(isOpen, () => change(false))
  return <DialogPrimitive.Root {...props} open={isOpen} onOpenChange={change} />
}

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

/**
 * @typedef {import("react").ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>} DialogOverlayProps
 * @typedef {import("react").ElementRef<typeof DialogPrimitive.Overlay>} DialogOverlayElement
 * @typedef {import("react").ComponentPropsWithoutRef<typeof DialogPrimitive.Content>} DialogContentProps
 * @typedef {import("react").ElementRef<typeof DialogPrimitive.Content>} DialogContentElement
 * @typedef {import("react").HTMLAttributes<HTMLDivElement>} DialogHeaderProps
 * @typedef {import("react").HTMLAttributes<HTMLDivElement>} DialogFooterProps
 * @typedef {import("react").ComponentPropsWithoutRef<typeof DialogPrimitive.Title>} DialogTitleProps
 * @typedef {import("react").ElementRef<typeof DialogPrimitive.Title>} DialogTitleElement
 * @typedef {import("react").ComponentPropsWithoutRef<typeof DialogPrimitive.Description>} DialogDescriptionProps
 * @typedef {import("react").ElementRef<typeof DialogPrimitive.Description>} DialogDescriptionElement
 */

/** @type {import("react").ForwardRefExoticComponent<DialogOverlayProps & import("react").RefAttributes<DialogOverlayElement>>} */
const DialogOverlay = React.forwardRef(function DialogOverlay({ className, ...props }, ref) {
  return (
    <DialogPrimitive.Overlay
      ref={ref}
      className={cn(
        "fixed inset-0 z-50 bg-[rgb(3_27_33/0.38)] dark:bg-[rgb(2_10_14/0.66)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
        className
      )}
      {...props} />
  );
})
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

/** @type {import("react").ForwardRefExoticComponent<DialogContentProps & import("react").RefAttributes<DialogContentElement>>} */
const DialogContent = React.forwardRef(function DialogContent({ className, children, ...props }, ref) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          "fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border border-border-hairline bg-surface-card text-ink-900 dark:text-ink-100 p-6 shadow-pop outline-none duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-[1.75rem]",
          className
        )}
        {...props}>
        {children}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
})
DialogContent.displayName = DialogPrimitive.Content.displayName

/** @param {DialogHeaderProps} props */
const DialogHeader = ({
  className,
  ...props
}) => (
  <div
    className={cn("flex flex-col space-y-1.5 text-center sm:text-left", className)}
    {...props} />
)
DialogHeader.displayName = "DialogHeader"

/** @param {DialogFooterProps} props */
const DialogFooter = ({
  className,
  ...props
}) => (
  <div
    className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)}
    {...props} />
)
DialogFooter.displayName = "DialogFooter"

/** @type {import("react").ForwardRefExoticComponent<DialogTitleProps & import("react").RefAttributes<DialogTitleElement>>} */
const DialogTitle = React.forwardRef(function DialogTitle({ className, ...props }, ref) {
  return (
    <DialogPrimitive.Title
      ref={ref}
      className={cn("text-xl font-semibold leading-tight tracking-[-0.02em]", className)}
      {...props} />
  );
})
DialogTitle.displayName = DialogPrimitive.Title.displayName

/** @type {import("react").ForwardRefExoticComponent<DialogDescriptionProps & import("react").RefAttributes<DialogDescriptionElement>>} */
const DialogDescription = React.forwardRef(function DialogDescription({ className, ...props }, ref) {
  return (
    <DialogPrimitive.Description
      ref={ref}
      className={cn("text-sm text-muted-foreground", className)}
      {...props} />
  );
})
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
