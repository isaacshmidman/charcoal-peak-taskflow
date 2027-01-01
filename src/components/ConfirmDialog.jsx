// @ts-check
/** @file A question before something bigger than one press: what will happen, then yes or no. */
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * @param {{ open: boolean, onOpenChange: (open: boolean) => void, title: string,
 *   children: import("react").ReactNode, confirm: string, danger?: boolean, onConfirm: () => void }} props
 */
export default function ConfirmDialog({ open, onOpenChange, title, children, confirm, danger = false, onConfirm }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{children}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 pt-2">
          <Button
            type="button"
            className={cn("h-12 w-full rounded-xl", danger && "bg-red-500 text-white hover:bg-red-600")}
            onClick={() => { onOpenChange(false); onConfirm(); }}
          >
            {confirm}
          </Button>
          <Button type="button" variant="secondary" className="h-12 w-full rounded-xl" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
