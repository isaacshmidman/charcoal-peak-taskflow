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
  mountain: "“Before the mountain” is the older look, with the same tasks.",
  earlier: "Your tasks and notes are the same in both.",
};

export default function DesignSection() {
  const [refused, setRefused] = useState(false);
  const design = chosenDesign();
  return (
    <SettingsSection id="set-design" label="Design" footnote={refused ? "This browser won't keep settings, so the design can't change." : SAYS[design]}>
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
