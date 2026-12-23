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

/** The first artboard on the canvas has to be called Main. */
const boardName = (prefix, page, screen) => (prefix + page + screen === "HomeDesktop" ? "Main" : `${prefix}${page}${screen}`);

/** Every artboard, light and dark, with its place on the canvas. */
export function layout(boards) {
  const placed = [];
  const tallest = Math.max(...boards.map((board) => board.height));
  for (const set of SETS) {
    let x = 0;
    for (const board of boards) {
      const { page, screen } = board;
      const light = {
        ...board, set: set.id, x, y: 0, dark: false,
        name: boardName(set.prefix, page.name, screen.name),
        title: `${page.name}, ${screen.name.toLowerCase()}`,
      };
      placed.push(light, {
        ...light, y: tallest + GAP * 2, dark: true, of: light.name,
        name: `${set.prefix}${page.name}${screen.name}Dark`, title: `${light.title}, dark`,
      });
      x += screen.width + GAP;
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
  return html.replaceAll(/ href="([^"]*)"/g, (_, href) => {
    const target = boards.find((other) =>
      !other.dark && other.set === board.set && other.screen.name === board.screen.name && other.page.path === href.split(/[?#]/)[0]);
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
      x: board.x, y: board.y, w: board.screen.width, h: board.height, title: board.title, page: board.set,
      ...(board.screen.name === "Desktop" ? { expand: "fill" } : {}),
      ...(board.dark ? {} : { is_interactive: true }),
    };
  }
  const width = Math.max(...placed.map((board) => board.x + board.screen.width));
  return {
    v: 3,
    createdOnFiles: { v: 1, at: new Date().toISOString() },
    title: "Zephyrly",
    launch: { view: "canvas", page: "play" },
    pages: SETS.map(({ id, name }) => ({ id, name })),
    boards,
    order: Object.keys(boards),
    notes: {
      play: { x: 0, y: -320, kind: "title1", maxW: width, page: "play", text: "Play here: change anything" },
      today: { x: 0, y: -320, kind: "title1", maxW: width, page: "today", text: `The site today (${commit}): leave as it is` },
      how: {
        x: -460, y: 0, w: 380, page: "play",
        text: "Edit the light pages. The dark ones follow by themselves.\n\nWhen you like something, tell Claude in the Zephyrly project: \"bring over the new Today page\". It finds what you changed and the code that draws it.",
      },
    },
    designSystems: [{ title: "Zephyrly (from the code)", namespace, artifact: system, version: null, copiedAt: new Date().toISOString() }],
  };
}
