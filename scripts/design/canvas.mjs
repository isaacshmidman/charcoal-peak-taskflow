/**
 * The canvas: where each exported page sits, and the file Claude Design
 * reads it from. Two pages. "Play" is the one to change. "Site today" is
 * the same export left alone: what an edit is compared with, by eye and by
 * scripts/design/changes.mjs.
 *
 * A dark artboard holds no page of its own. It shows the light one beside
 * it in dark, so an edit is made once and both follow.
 */
const GAP = 80;
const SETS = [{ id: "play", name: "Play", prefix: "" }, { id: "today", name: "Site today", prefix: "Now" }];
/** Each set is a few pages of the canvas, so none is too big to move around in. */
const AREAS = [{ id: "", name: "" }, { id: "climb", name: "The mountain" }, { id: "settings", name: "Settings" }, { id: "outside", name: "Signed out and other" }];
const PAGES = SETS.flatMap((set) => AREAS.map((area) => ({
  id: area.id ? `${set.id}-${area.id}` : set.id, name: area.id ? `${set.name}: ${area.name}` : set.name, set, area: area.id,
})));

/** The first artboard on the canvas has to be called Main. */
const boardName = (prefix, page, screen) => (prefix + page + screen === "HomeDesktop" ? "Main" : `${prefix}${page}${screen}`);

/**
 * Every artboard, light and dark, with its place on the canvas: a column
 * for each page of the app, and in it, downwards, the computer in light
 * and in dark, then the phone in light and in dark.
 */
export function layout(boards) {
  const placed = [];
  for (const { id, set, area } of PAGES) {
    const here = boards.filter(({ page }) => (page.area ?? "") === area);
    const screens = [...new Set(here.map(({ screen }) => screen))];
    const names = [...new Set(here.map(({ page }) => page.name))];
    let x = 0;
    for (const name of names) {
      const column = here.filter(({ page }) => page.name === name);
      let y = 0;
      for (const screen of screens) {
        const tallest = Math.max(...here.filter((board) => board.screen === screen).map((board) => board.height));
        const board = column.find((one) => one.screen === screen);
        if (board) {
          const light = {
            ...board, set: set.id, canvasPage: id, x, y, dark: false,
            name: boardName(set.prefix, name, screen.name),
            title: `${board.page.title ?? name}, ${screen.name.toLowerCase()}`,
          };
          placed.push(light, {
            ...light, y: y + tallest + GAP * 2, dark: true, of: light.name,
            name: `${set.prefix}${name}${screen.name}Dark`, title: `${light.title}, dark`,
          });
        }
        y += (tallest + GAP * 2) * 2;
      }
      x += Math.max(...column.map(({ screen }) => screen.width)) + GAP;
    }
  }
  return placed;
}

const shell = ({ title, head, helmet, body, props, script }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
${head}
</head>
<body>
<x-dc>
<helmet>
<style>
body{margin:0}
${helmet}</style>
</helmet>
${body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='${JSON.stringify(props)}'>
class Component extends DCLogic {
renderVals() {
${script}
}
}
</script>
</body>
</html>
`;

/** Links between exported pages work when the canvas is played; the rest go nowhere. */
function links(html, board, boards) {
  const near = boards.filter((other) => !other.dark && other.set === board.set && other.screen.name === board.screen.name);
  return html.replaceAll(/ href="([^"]*)"/g, (_, href) => {
    const to = href.replaceAll("&amp;", "&");
    const target = near.find((other) => other.page.path === to) ?? near.find((other) => other.page.path === to.split(/[?#]/)[0]);
    return ` href="${target ? `${target.name}.dc.html` : "#"}"`;
  });
}

const preview = (board) => ({ width: board.screen.width, height: board.height });

export function artboard(board, { namespace, boards }) {
  const markup = links(board.html, board, boards).replaceAll("{{", "{\u200b{");
  return shell({
    title: board.title,
    head: `<link rel="stylesheet" href="ds/${namespace}/components/bundle.css">`,
    helmet: board.rules,
    body: `<div class="{{mode}}">\n<div class="text-foreground" style="min-height: 100vh; background: var(--surface-page)">${markup}</div>\n</div>`,
    props: { dark: { editor: "boolean", default: false }, $preview: preview(board) },
    script: "return { mode: this.props.dark ? 'dark' : 'light' };",
  });
}

export function darkArtboard(board, { namespace }) {
  return shell({
    title: board.title,
    head: `<link rel="stylesheet" href="ds/${namespace}/components/bundle.css">`,
    helmet: board.rules,
    body: `<dc-import name="${board.of}" dark="{{on}}" hint-size="${board.screen.width}px,${board.height}px"></dc-import>`,
    props: { $preview: preview(board) },
    script: "return { on: true };",
  });
}

export function canvasIndex(placed, { commit, system, namespace }) {
  const boards = {};
  for (const board of placed) {
    boards[`${board.name}.dc.html`] = {
      x: board.x, y: board.y, w: board.screen.width, h: board.height, title: board.title, page: board.canvasPage,
      ...(board.screen.name === "Desktop" ? { expand: "fill" } : {}),
      ...(board.dark ? {} : { is_interactive: true }),
    };
  }
  const titles = Object.fromEntries(PAGES.map(({ id, set }) => [id, {
    x: 0, y: -320, kind: "title1", page: id,
    maxW: Math.max(0, ...placed.filter((board) => board.canvasPage === id).map((board) => board.x + board.screen.width)),
    text: set.id === "play" ? "Play here: change anything" : `The site today (${commit}): leave as it is`,
  }]));
  return {
    v: 3,
    createdOnFiles: { v: 1, at: new Date().toISOString() },
    title: "Zephyrly",
    launch: { view: "canvas", page: "play" },
    pages: PAGES.map(({ id, name }) => ({ id, name })),
    boards,
    order: Object.keys(boards),
    notes: {
      ...titles,
      how: {
        x: -460, y: 0, w: 380, page: "play",
        text: "Edit the light pages. The dark ones follow by themselves.\n\nWhen you like something, tell Claude in the Zephyrly project: \"bring over the new Today page\". It finds what you changed and the code that draws it.",
      },
    },
    designSystems: [{ title: "Zephyrly (from the code)", namespace, artifact: system, version: null, copiedAt: new Date().toISOString() }],
  };
}
