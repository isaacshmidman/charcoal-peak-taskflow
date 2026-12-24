/**
 * The design system's own files, written from the code: the colours,
 * sizes and shadows of src/styles/zephyrly.css as tokens, the app's whole
 * stylesheet, the brand book (docs/design-system.md), and a preview of
 * each shared component. Nothing here is a second copy to keep in step:
 * change the code and export again.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const TITLE = "Zephyrly (from the code)";

/** What each component is for, and a preview of it, as React.createElement calls. */
const COMPONENTS = {
  Button: {
    group: "Controls", height: 72,
    about: "The one button. `default` is the red-orange flag in the light and moonlight in the dark; `outline`, `ghost`, `secondary`, `destructive` and `link` are the quieter and louder ones. Sizes: default, sm, lg, icon.",
    props: "variant?: 'default' | 'outline' | 'secondary' | 'ghost' | 'destructive' | 'link'; size?: 'default' | 'sm' | 'lg' | 'icon'; disabled?: boolean; children?: React.ReactNode",
    show: "['default','outline','secondary','ghost','destructive'].map((v) => h(Z.Button, { key: v, variant: v }, v[0].toUpperCase() + v.slice(1)))",
  },
  Checkbox: {
    group: "Controls", height: 64,
    about: "The tick box: a ring that fills with sun. Pass `tone` for a priority-coloured ring.",
    props: "checked?: boolean; onCheckedChange?: (checked: boolean) => void; size?: 'sm' | 'default' | 'task'; tone?: string; disabled?: boolean",
    show: "[h(Z.Checkbox, { key: 1, 'aria-label': 'Open' }), h(Z.Checkbox, { key: 2, checked: true, 'aria-label': 'Done' }), h(Z.Checkbox, { key: 3, checked: true, size: 'sm', 'aria-label': 'Small' })]",
  },
  Switch: {
    group: "Controls", height: 64,
    about: "An on/off switch. Needs a `label`, which is its accessible name.",
    props: "checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean",
    show: "[h(Z.Switch, { key: 1, checked: false, label: 'Off', onChange() {} }), h(Z.Switch, { key: 2, checked: true, label: 'On', onChange() {} })]",
  },
  Input: {
    group: "Forms", height: 72,
    about: "A text box: 16px on phones so iOS doesn't zoom, 14px from tablets up.",
    props: "placeholder?: string; defaultValue?: string; type?: string; disabled?: boolean",
    show: "h(Z.Input, { placeholder: 'Task name', 'aria-label': 'Task name', style: { maxWidth: 320 } })",
  },
  Textarea: {
    group: "Forms", height: 110,
    about: "A text box of several lines.",
    props: "placeholder?: string; defaultValue?: string; rows?: number; disabled?: boolean",
    show: "h(Z.Textarea, { placeholder: 'Add details (optional)', 'aria-label': 'Details', style: { maxWidth: 420 } })",
  },
  Label: {
    group: "Forms", height: 56,
    about: "The name of a field, above or beside it.",
    props: "htmlFor?: string; children?: React.ReactNode",
    show: "h(Z.Label, {}, 'Due date')",
  },
  ClearButton: {
    group: "Controls", height: 56,
    about: "The faint x that empties a box or removes a row.",
    props: "label?: string; onClick: () => void",
    show: "h(Z.ClearButton, { onClick() {} })",
  },
  Badge: {
    group: "Display", height: 56,
    about: "A small label. Rare: dates, tags and counts are plain text.",
    props: "variant?: 'default' | 'secondary' | 'destructive' | 'outline'; children?: React.ReactNode",
    show: "['default','secondary','outline'].map((v) => h(Z.Badge, { key: v, variant: v }, v[0].toUpperCase() + v.slice(1)))",
  },
  Card: {
    group: "Display", height: 150,
    about: "One flat surface with a hairline and an 18px corner. No shadow. Holds CardHeader, CardTitle and CardContent.",
    props: "children?: React.ReactNode",
    show: "h(Z.Card, { style: { width: 340 } }, h(Z.CardHeader, {}, h(Z.CardTitle, {}, 'This week')), h(Z.CardContent, {}, 'Five tasks, two events.'))",
  },
  CompactTaskCard: {
    group: "Tasks", height: 90,
    about: "A task as one line: tick box in the priority's colour, title, date. Goes inside a `.ds-list`.",
    props: "task: object; priorities: object[]; meta?: 'date' | 'time'; late?: boolean; onToggleDone: () => void; onEdit: () => void; onUpdate: () => void",
    show: "h('div', { className: 'ds-list', style: { width: 420 } }, h(Z.CompactTaskCard, { task: { id: 't', title: 'Send the invoice', due_date: '2026-12-18', priority_id: 'high', status: 'todo' }, priorities: [{ id: 'high', name: 'High', color: 'red' }], onToggleDone() {}, onEdit() {}, onUpdate() {} }))",
  },
  PageHeader: {
    group: "Navigation", height: 100,
    about: "The top of every page: title, a line under it, actions at the right.",
    props: "title: string; sub?: React.ReactNode; back?: () => void; below?: React.ReactNode; children?: React.ReactNode",
    show: "h('div', { style: { flex: 1, padding: '0 24px' } }, h(Z.PageHeader, { title: 'Today', sub: '6 tasks' }, h(Z.Button, {}, 'New task')))",
  },
  Logo: {
    group: "Brand", height: 80,
    about: "The mark: an ink Z on a tile of the brand yellow.",
    props: "size?: number; title?: string",
    show: "[24, 40, 56].map((size) => h(Z.Logo, { key: size, size }))",
  },
};

/** "255 200 74", the three numbers a colour of a scale is kept as (`--sun-400-c`), as "#ffc84a". */
const hexOf = (numbers) => `#${numbers.split(" ").map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`;

/** `--name: value; / * comment * /` lines of a stylesheet's blocks for one selector, taken together. */
function variables(css, selector) {
  const block = css.split(`\n${selector} {`).slice(1).map((rest) => rest.slice(0, rest.indexOf("\n}"))).join("\n");
  return [...block.matchAll(/--([\w-]+):\s*([^;]+);[ \t]*(?:\/\*\s*(.*?)\s*\*\/)?/g)]
    .map(([, name, value, note]) => ({ name, value: value.replaceAll(/\s+/g, " ").trim(), note }))
    .map((entry) => (/-c$/.test(entry.name) && /^\d+ \d+ \d+$/.test(entry.value)
      ? { name: entry.name.slice(0, -2), value: hexOf(entry.value), note: entry.note?.replace(/^#\w+\s*/, "") }
      : entry));
}

const isColour = (value) => /^(#[0-9a-f]{3,8}|rgba?\([^)]*\))$/i.test(value);

/** src/styles/zephyrly.css as the design system's tokens. Exported for its test. */
export function tokensFrom(css) {
  const light = variables(css, ":root");
  const dark = new Map([...variables(css, "html.dark"), ...variables(css, ".dark")]
    .filter(({ value }) => isColour(value) || /^var\(--[\w-]+\)$/.test(value))
    .map(({ name, value }) => [name, value]));
  const alias = (value) => value.replace(/^var\(--([\w-]+)\)$/, "{$1}");
  const known = new Set();
  const colours = [];
  for (const { name, value, note } of light) {
    const target = /^\{(.+)\}$/.exec(alias(value))?.[1];
    if (known.has(name) || (!isColour(value) && !known.has(target))) continue;
    known.add(name);
    const inDark = dark.get(name);
    colours.push({
      name,
      value: { light: alias(value), ...(inDark ? { dark: alias(inDark) } : {}) },
      usage: note || `var(--${name})`,
    });
  }
  const pick = (test) => light.filter(({ name }) => test.test(name)).map(({ name, value, note }) => ({ name, value, usage: note || `var(--${name})` }));
  return {
    name: TITLE,
    version: 1,
    color: { themes: [{ id: "light", name: "Light" }, { id: "dark", name: "Dark" }], tokens: colours },
    type: {
      fonts: [
        { family: "Jost", file: "fonts/jost-latin.woff2", weight: "100 900" },
      ],
      families: { sans: '"Jost", ui-sans-serif, system-ui, sans-serif' },
      // Named after the classes the app itself uses, so a style picked on
      // the canvas is a class that exists in the code.
      groups: [{
        name: "Text", family: "sans",
        styles: [
          { name: "ds-page-title", fontSize: "2.75rem", lineHeight: 1.08, fontWeight: 600, letterSpacing: "-0.035em", usage: "The title of a page." },
          { name: "ds-page-sub", fontSize: "0.9375rem", lineHeight: 1.5, fontWeight: 400, usage: "The line under a page's title." },
          { name: "text-sm", fontSize: "14px", lineHeight: "20px", fontWeight: 400, usage: "Body text and task titles." },
          { name: "text-xs", fontSize: "12px", lineHeight: "16px", fontWeight: 400, usage: "Dates, tags, counts." },
        ],
      }],
    },
    spacing: { tokens: [1, 2, 3, 4, 6, 8].map((step) => ({ name: `space-${step}`, value: `${step * 4}px`, usage: `Tailwind's ${step}: p-${step}, gap-${step}.` })) },
    radius: { tokens: [{ name: "radius", value: "8px", usage: "Controls: rounded-lg." }, ...pick(/^radius-/)] },
    shadow: {
      tokens: pick(/^shadow-/).map(({ name, value, usage }) => ({
        name, usage, value: { light: value, ...(dark.has(name) ? { dark: dark.get(name) } : {}) },
      })),
    },
  };
}

function tokensCss(tokens) {
  const css = (value) => value.replace(/^\{(.+)\}$/, "var(--$1)");
  const themed = [...tokens.color.tokens, ...tokens.shadow.tokens];
  const line = ({ name }, value) => `  --${name}: ${css(value)};`;
  return [
    `/* ${TITLE} — generated from tokens.json */`,
    `:root, [data-theme="light"] {`, ...themed.map((token) => line(token, token.value.light)), "}",
    `[data-theme="dark"], .dark {`,
    // Every alias again, so it follows the dark value of what it names.
    ...themed.filter(({ value }) => value.dark || value.light.startsWith("{")).map((token) => line(token, token.value.dark || token.value.light)), "}",
    ":root {",
    ...[...tokens.spacing.tokens, ...tokens.radius.tokens].map((token) => line(token, token.value)),
    `  --font-sans: ${tokens.type.families.sans};`,
    "}",
    ...tokens.type.fonts.map((font) => `@font-face { font-family: "${font.family}"; src: url("fonts/${path.basename(font.file)}") format("woff2"); font-weight: ${font.weight}; font-display: swap; }`),
    "",
  ].join("\n");
}

const preview = ({ group, height, show }) => `<!-- @dsCard group="${group}" height=${height} -->
<!doctype html>
<html><body>
<div id="root" class="bg-surface-page text-foreground" style="padding:16px;display:flex;flex-wrap:wrap;gap:12px;align-items:center"></div>
<script>
const h = React.createElement, Z = window.Zephyrly;
ReactDOM.createRoot(document.getElementById("root")).render(h(React.Fragment, null, ${show}));
</script>
</body></html>
`;

/* Blocks: sun-400, ink-900, sun-200, ink-200. Arrangement: slabs cut on the
   slant of the logo's Z, bleeding off the right. Pattern: that same slant,
   "a letter leaning into the wind". Scales: radius-xl, 48px pitch. */
const cover = `<!-- @dsCard height=288 -->
<!doctype html>
<html><head><style>
.cover{position:relative;width:960px;height:288px;overflow:hidden;background:var(--surface-page);color:var(--text-body)}
.sun{fill:var(--sun-400)}.pale{fill:var(--sun-200)}.ink{fill:var(--text-body)}.quiet{fill:var(--border-hairline)}.cut{fill:var(--surface-page)}
.name{position:absolute;left:40px;bottom:58px;font:700 72px/.95 var(--font-sans);letter-spacing:-.03em}
.line{position:absolute;left:44px;bottom:32px;font:400 14px/1.3 var(--font-sans);color:var(--text-secondary)}
</style></head><body><div class="cover">
<svg width="960" height="288" aria-hidden="true" style="position:absolute;inset:0">
<path class="sun" d="M600 0H820L748 288H528Z"/><path class="ink" d="M836 0H908L836 288H764Z"/><path class="pale" d="M924 0H960V200L938 288H852Z"/><path class="quiet" d="M540 0H584L536 192H492Z"/>
<path class="cut" d="M616 72H760L757 84H613ZM604 120H748L745 132H601ZM592 168H736L733 180H589Z"/>
</svg><div class="name">Zephyrly</div><div class="line">Paper, ink, and a little sun.</div></div></body></html>
`;

/** The React the previews run on: the app's own, so nothing is fetched from elsewhere. */
const LIBRARIES = [["react", "React"], ["react-dom", "ReactDOM"]].map(([name, global]) => ({
  name, global, version: createRequire(import.meta.url)(`${name}/package.json`).version, file: `components/lib/${name}.js`,
}));

export function designSystemFiles({ root, css, commit }) {
  const read = (file) => readFileSync(path.join(root, file), "utf8");
  const tokens = tokensFrom(read("src/styles/zephyrly.css"));
  const names = Object.keys(COMPONENTS);
  const files = {
    "tokens.json": JSON.stringify(tokens, null, 2),
    "tokens.css": tokensCss(tokens),
    // The page that shows this system resolves a stylesheet's addresses
    // against itself, so the fonts come from tokens.json and tokens.css.
    "components/bundle.css": css.replaceAll(/@font-face\s*\{[^}]*\}\s*/g, ""),
    "components/index.d.ts": names.map((name) => `export interface ${name}Props { ${COMPONENTS[name].props} }\nexport declare const ${name}: React.FC<${name}Props>;`).join("\n\n"),
    "components/Cover/preview.html": cover,
    ...Object.fromEntries(LIBRARIES.map(({ name, file }) => [file, read(`node_modules/${name}/umd/${name}.production.min.js`)])),
    "README.md": `# ${TITLE}

Made from the app's code at \`${commit}\` by \`npm run design:export\`. It is not edited here: change the code and export again.

## Using it on a design canvas

- Copy \`project/tokens.json\`, \`project/tokens.css\`, \`project/components/bundle.css\`, \`project/components/bundle.js\` and \`project/fonts/\` to the same paths under the canvas's \`project/ds/zephyrly/\`.
- Load \`tokens.css\`, for the font, and then \`components/bundle.css\`, the app's whole stylesheet with every variable, after \`support.js\`.
- Load \`components/bundle.js\` only on an artboard that uses a component from it. It defines \`window.Zephyrly\`: \`<x-import component-from-global-scope="Zephyrly.Button" variant="outline">Save</x-import>\`. Components: ${names.join(", ")}, with CardHeader, CardTitle and CardContent.
- **Dark mode** is a \`dark\` class on an element around the page.
- On a page exported from the app, every element says which line of code drew it (\`data-src\`, and \`data-used\` for a shared component). **Keep both attributes** when you move or restyle an element, and copy them when you duplicate one: they are how a design gets back into the code.
- Style with the variables (\`var(--ink-500)\`) and the classes the app already has. A Tailwind class the app doesn't use yet isn't in the stylesheet: write that value inline.

${read("docs/design-system.md").replace(/^# .*\n/, "").replaceAll(/^(#+) /gm, "$1 ")}`,
    "design-system.json": JSON.stringify({
      v: 3, layout: "files", editing: "code",
      createdOnFiles: { v: 1, at: new Date().toISOString() },
      title: TITLE, namespace: "Zephyrly",
      libraries: LIBRARIES,
      sections: {}, groups: [], assetGroups: {}, blobs: {}, docs: { sections: [] },
      lastChange: { by: "Claude", via: "npm run design:export", at: new Date().toISOString(), note: `From ${commit}` },
    }, null, 2),
  };
  for (const name of names) {
    files[`components/${name}/preview.html`] = preview(COMPONENTS[name]);
    files[`components/${name}/README.md`] = `# ${name}\n\n${COMPONENTS[name].about}\n`;
  }
  return files;
}
