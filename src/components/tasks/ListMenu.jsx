// @ts-check
/** @file The list's own small menu, in a task page's header. */
import { ListChecks, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import NavTip from "@/components/nav/NavTip";
import { headerIconButton } from "@/components/PageHeader";

/** @param {{ onChoose: () => void, empty: boolean }} props  `empty`: nothing to choose */
export default function ListMenu({ onChoose, empty }) {
  return (
    <NavTip label="List options" end>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label="List options" className={headerIconButton}>
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={empty} onSelect={onChoose}>
            <ListChecks className="h-4 w-4" aria-hidden="true" />Choose several
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </NavTip>
  );
}
