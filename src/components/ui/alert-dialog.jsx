import * as React from "react"
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog"

import { useBackCloses } from "@/hooks/useBackCloses"
import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"

/**
 * Radix's Root, with the browser's Back closing it (hooks/useBackCloses.js).
 * @param {import("react").ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Root>} props
 */
function AlertDialog({ open, defaultOpen = false, onOpenChange, ...props }) {
  const [own, setOwn] = React.useState(defaultOpen)
  const isOpen = open ?? own
  const change = (next) => {
    setOwn(next)
    onOpenChange?.(next)
  }
  useBackCloses(isOpen, () => change(false))
  return <AlertDialogPrimitive.Root {...props} open={isOpen} onOpenChange={change} />
}

const AlertDialogTrigger = AlertDialogPrimitive.Trigger

const AlertDialogPortal = AlertDialogPrimitive.Portal

/**
 * @typedef {import("react").ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Overlay>} AlertDialogOverlayProps
 * @typedef {import("react").ElementRef<typeof AlertDialogPrimitive.Overlay>} AlertDialogOverlayElement
 * @typedef {import("react").ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Content>} AlertDialogContentProps
 * @typedef {import("react").ElementRef<typeof AlertDialogPrimitive.Content>} AlertDialogContentElement
 * @typedef {import("react").HTMLAttributes<HTMLDivElement>} AlertDialogHeaderProps
 * @typedef {import("react").HTMLAttributes<HTMLDivElement>} AlertDialogFooterProps
 * @typedef {import("react").ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Title>} AlertDialogTitleProps
 * @typedef {import("react").ElementRef<typeof AlertDialogPrimitive.Title>} AlertDialogTitleElement
 * @typedef {import("react").ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Description>} AlertDialogDescriptionProps
 * @typedef {import("react").ElementRef<typeof AlertDialogPrimitive.Description>} AlertDialogDescriptionElement
 * @typedef {import("react").ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Action>} AlertDialogActionProps
 * @typedef {import("react").ElementRef<typeof AlertDialogPrimitive.Action>} AlertDialogActionElement
 * @typedef {import("react").ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Cancel>} AlertDialogCancelProps
 * @typedef {import("react").ElementRef<typeof AlertDialogPrimitive.Cancel>} AlertDialogCancelElement
 */

/** @type {import("react").ForwardRefExoticComponent<AlertDialogOverlayProps & import("react").RefAttributes<AlertDialogOverlayElement>>} */
const AlertDialogOverlay = React.forwardRef(function AlertDialogOverlay({ className, ...props }, ref) {
  return (
    <AlertDialogPrimitive.Overlay
      className={cn(
        "fixed inset-0 z-50 bg-[rgb(3_27_33/0.38)] dark:bg-[rgb(2_10_14/0.66)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
        className
      )}
      {...props}
      ref={ref} />
  );
})
AlertDialogOverlay.displayName = AlertDialogPrimitive.Overlay.displayName

/** @type {import("react").ForwardRefExoticComponent<AlertDialogContentProps & import("react").RefAttributes<AlertDialogContentElement>>} */
const AlertDialogContent = React.forwardRef(function AlertDialogContent({ className, ...props }, ref) {
  return (
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogPrimitive.Content
        ref={ref}
        className={cn(
          "fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border border-border-hairline bg-surface-card text-ink-900 dark:text-ink-100 p-6 shadow-pop outline-none duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-[1.75rem]",
          className
        )}
        {...props} />
    </AlertDialogPortal>
  );
})
AlertDialogContent.displayName = AlertDialogPrimitive.Content.displayName

/** @param {AlertDialogHeaderProps} props */
const AlertDialogHeader = ({
  className,
  ...props
}) => (
  <div
    className={cn("flex flex-col space-y-2 text-center sm:text-left", className)}
    {...props} />
)
AlertDialogHeader.displayName = "AlertDialogHeader"

/** @param {AlertDialogFooterProps} props */
const AlertDialogFooter = ({
  className,
  ...props
}) => (
  <div
    className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)}
    {...props} />
)
AlertDialogFooter.displayName = "AlertDialogFooter"

/** @type {import("react").ForwardRefExoticComponent<AlertDialogTitleProps & import("react").RefAttributes<AlertDialogTitleElement>>} */
const AlertDialogTitle = React.forwardRef(function AlertDialogTitle({ className, ...props }, ref) {
  return (
    <AlertDialogPrimitive.Title ref={ref} className={cn("text-xl font-semibold leading-tight tracking-[-0.02em]", className)} {...props} />
  );
})
AlertDialogTitle.displayName = AlertDialogPrimitive.Title.displayName

/** @type {import("react").ForwardRefExoticComponent<AlertDialogDescriptionProps & import("react").RefAttributes<AlertDialogDescriptionElement>>} */
const AlertDialogDescription = React.forwardRef(function AlertDialogDescription({ className, ...props }, ref) {
  return (
    <AlertDialogPrimitive.Description
      ref={ref}
      className={cn("text-sm text-muted-foreground", className)}
      {...props} />
  );
})
AlertDialogDescription.displayName =
  AlertDialogPrimitive.Description.displayName

/** @type {import("react").ForwardRefExoticComponent<AlertDialogActionProps & import("react").RefAttributes<AlertDialogActionElement>>} */
const AlertDialogAction = React.forwardRef(function AlertDialogAction({ className, ...props }, ref) {
  return (
    <AlertDialogPrimitive.Action ref={ref} className={cn(buttonVariants(), className)} {...props} />
  );
})
AlertDialogAction.displayName = AlertDialogPrimitive.Action.displayName

/** @type {import("react").ForwardRefExoticComponent<AlertDialogCancelProps & import("react").RefAttributes<AlertDialogCancelElement>>} */
const AlertDialogCancel = React.forwardRef(function AlertDialogCancel({ className, ...props }, ref) {
  return (
    <AlertDialogPrimitive.Cancel
      ref={ref}
      className={cn(buttonVariants({ variant: "outline" }), "mt-2 sm:mt-0", className)}
      {...props} />
  );
})
AlertDialogCancel.displayName = AlertDialogPrimitive.Cancel.displayName

export {
  AlertDialog,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
}
