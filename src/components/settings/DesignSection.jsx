// @ts-nocheck
/**
 * @file The choice between today's Zephyrly and the one from before the
 * mountain (src/lib/design.js). Both designs show it, each with its own
 * controls, so the way back is where the way there was.
 */
import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { changeDesign, chosenDesign } from "@/lib/design";
import { SettingRow, SettingsSection } from "./parts";

const SAYS = {
  mountain: "“Before the mountain” is Zephyrly as it was until December 2026: the sidebar, the plain pages and their colours. Your tasks and notes are the same in both, and you can change back here any time.",
  earlier: "This is Zephyrly from before the mountain. Your tasks and notes are the same in both, and you can change back here any time.",
};

export default function DesignSection() {
  const [refused, setRefused] = useState(false);
  const design = chosenDesign();
  return (
    <SettingsSection label="Design" footnote={refused ? "This browser won't keep settings for the site, so the design can't be changed here." : SAYS[design]}>
      <div className="ds-list">
        <SettingRow label="Show Zephyrly">
          <Select value={design} onValueChange={(next) => { if (next) setRefused(!changeDesign(next)); }}>
            <SelectTrigger className="w-52" aria-label="Design">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="mountain">With the mountain</SelectItem>
              <SelectItem value="earlier">Before the mountain</SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
      </div>
    </SettingsSection>
  );
}
