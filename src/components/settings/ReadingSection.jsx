// @ts-nocheck
/**
 * @file Appearance's small choices about reading and lists, kept on this
 * device (lib/device-prefs.js).
 */
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePref, writePref } from "@/lib/device-prefs";
import Switch from "./SettingsToggle";
import { SettingRow, SettingsSection } from "./parts";

const CHOICES = [
  { pref: "textSize", label: "Text size", options: [["normal", "Normal"], ["large", "Large"], ["larger", "Larger"]] },
  { pref: "rows", label: "Rows", hint: "Close fits more tasks on the screen", options: [["roomy", "Roomy"], ["close", "Close"]] },
  { pref: "weekStart", label: "Week starts on", options: [["0", "Sunday"], ["1", "Monday"], ["6", "Saturday"]] },
];

function Choice({ pref, label, hint, options }) {
  const value = usePref(pref);
  return (
    <SettingRow label={label} hint={hint}>
      <Select value={value} onValueChange={(next) => { if (next) writePref(pref, next); }}>
        <SelectTrigger className="w-36" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
        </SelectContent>
      </Select>
    </SettingRow>
  );
}

export default function ReadingSection() {
  const singleKeys = usePref("singleKeys") === "on";
  return (
    <SettingsSection label="Reading and lists">
      <div className="ds-list">
        {CHOICES.map((choice) => <Choice key={choice.pref} {...choice} />)}
        <SettingRow label="Single-key shortcuts" hint="Off leaves Ctrl or ⌘ shortcuts and Escape">
          <Switch checked={singleKeys} onChange={(on) => writePref("singleKeys", on ? "on" : "off")} label="Single-key shortcuts" />
        </SettingRow>
      </div>
    </SettingsSection>
  );
}
