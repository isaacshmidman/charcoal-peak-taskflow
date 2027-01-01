// @ts-nocheck
/**
 * @file Appearance's small choices about reading, lists, sound and
 * movement, kept on this device (lib/device-prefs.js).
 */
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { is24Hour } from "@/lib/clock";
import { usePref, writePref } from "@/lib/device-prefs";
import { playDone } from "@/lib/done-feel";
import Switch from "./SettingsToggle";
import { SettingRow, SettingsSection } from "./parts";

const CHOICES = [
  { id: "set-text-size", pref: "textSize", label: "Text size", options: [["normal", "Normal"], ["large", "Large"], ["larger", "Larger"]] },
  { id: "set-rows", pref: "rows", label: "Rows", hint: "Close fits more on the screen", options: [["roomy", "Roomy"], ["close", "Close"]] },
  // Until one is chosen the clock is the device's own, and the box shows which that is.
  { id: "set-clock", pref: "clock", label: "Clock", options: [["12", "2:00 PM"], ["24", "14:00"]], shown: () => (is24Hour() ? "24" : "12") },
  { id: "set-week", pref: "weekStart", label: "Week starts on", options: [["0", "Sunday"], ["1", "Monday"], ["6", "Saturday"]] },
];

const SWITCHES = {
  singleKeys: { id: "set-keys", label: "Single-key shortcuts", hint: "Off keeps Ctrl or ⌘ shortcuts and Escape", on: "on", off: "off" },
  // The first one is heard as it is turned on, so they know what they chose.
  doneSound: { id: "set-sound", label: "A soft sound when something's done", on: "on", off: "off", turnedOn: playDone },
  motion: { id: "set-motion", label: "Move less", hint: "Still scenery and no small movements", on: "less", off: "full" },
  barNumbers: { id: "set-numbers", label: "Numbers in the bar", hint: "How many are waiting, beside Today and Tasks", on: "on", off: "off" },
};

function Choice({ id, pref, label, hint, options, shown }) {
  const stored = usePref(pref);
  const value = shown ? shown() : stored;
  return (
    <SettingRow id={id} label={label} hint={hint}>
      <Select value={value} onValueChange={(next) => { if (next) writePref(pref, next); }}>
        <SelectTrigger className="w-36" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([option, name]) => <SelectItem key={option} value={option}>{name}</SelectItem>)}
        </SelectContent>
      </Select>
    </SettingRow>
  );
}

function Toggle({ pref }) {
  const { id, label, hint, on, off, turnedOn } = SWITCHES[pref];
  const checked = usePref(pref) === on;
  return (
    <SettingRow id={id} label={label} hint={hint}>
      <Switch
        checked={checked}
        onChange={(next) => { writePref(pref, next ? on : off); if (next) turnedOn?.(); }}
        label={label}
      />
    </SettingRow>
  );
}

export default function ReadingSection() {
  return (
    <>
      <SettingsSection label="Reading and lists">
        <div className="ds-list">
          {CHOICES.map((choice) => <Choice key={choice.pref} {...choice} />)}
          <Toggle pref="singleKeys" />
        </div>
      </SettingsSection>
      <SettingsSection label="Sound and movement">
        <div className="ds-list">
          <Toggle pref="doneSound" />
          <Toggle pref="motion" />
          <Toggle pref="barNumbers" />
        </div>
      </SettingsSection>
    </>
  );
}
