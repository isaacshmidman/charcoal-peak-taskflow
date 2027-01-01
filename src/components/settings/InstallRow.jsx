// @ts-nocheck
/** @file "Put Zephyrly on this device", on Settings itself: only where there is a way to, and never once it is there. */
import { Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { install, useInstall } from "@/lib/install";

export default function InstallRow({ className }) {
  const way = useInstall();
  if (!way) return null;
  return (
    <div className={className}>
      <div className="flex items-center gap-3 bg-surface-card px-4 py-3" data-testid="install-row">
        <Smartphone className="h-5 w-5 shrink-0 text-ink-500 dark:text-ink-400" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink-900 dark:text-ink-100">Put Zephyrly on this device</p>
          <p className="mt-0.5 text-[13px] text-ink-500 dark:text-ink-400">
            {way === "steps" ? "Press the Share button in your browser, then “Add to Home Screen”." : "Opens in its own window, from your home screen or apps."}
          </p>
        </div>
        {way === "button" && <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={install}>Add</Button>}
      </div>
    </div>
  );
}
