// @ts-check
/**
 * @file How to plug a Zephyrly token into each AI app that takes one by
 * hand. Every app here speaks MCP over HTTP; they differ only in where
 * the address and the "Authorization: Bearer …" header go.
 */

/**
 * @typedef {{ id: string, label: string, where: string, text: string }} SetupSnippet
 */

/**
 * Apps that sign in with a Zephyrly account (OAuth) instead of a token:
 * where the server address goes in each. Menu names as of December 2026;
 * they move around (docs/ai-access.md).
 * @returns {{ id: string, label: string, steps: string[] }[]}
 */
export function signInApps() {
  return [
    {
      id: "claude",
      label: "Claude",
      steps: [
        "On claude.ai, open Customize → Connectors, choose Add, then Add custom connector.",
        "Paste the server address, name it Zephyrly, keep the sign-in option marked Detected, and choose Add.",
        "Choose Connect, then allow it on the Zephyrly page that opens. It works in the Claude apps on your phone too.",
      ],
    },
    {
      id: "chatgpt",
      label: "ChatGPT",
      steps: [
        "In ChatGPT (Plus, Pro or Business), open Settings → Apps & Connectors → Advanced and turn on Developer mode.",
        "Create a connector named Zephyrly with the server address, and OAuth as the authentication.",
        "Allow it on the Zephyrly page that opens.",
      ],
    },
    {
      id: "gemini",
      label: "Gemini",
      steps: [
        "In Gemini, open Connected apps and add a custom MCP server with the server address.",
        "Allow it on the Zephyrly page that opens.",
      ],
    },
  ];
}

/**
 * @param {string} mcpUrl
 * @param {string} token
 * @returns {SetupSnippet[]}
 */
export function setupSnippets(mcpUrl, token) {
  const bearer = `Bearer ${token}`;
  const json = (/** @type {unknown} */ value) => JSON.stringify(value, null, 2);
  const urlAndHeader = { url: mcpUrl, headers: { Authorization: bearer } };
  return [
    {
      id: "claude-code",
      label: "Claude Code",
      where: "Run in a terminal:",
      text: `claude mcp add --transport http zephyrly ${mcpUrl} --header "Authorization: ${bearer}"`,
    },
    {
      id: "claude-desktop",
      label: "Claude Desktop",
      where: "Add to claude_desktop_config.json (Settings → Developer → Edit config), then restart Claude:",
      // mcp-remote bridges a remote server into Desktop's local config.
      // The header goes through an env var: a space inside args breaks on Windows.
      text: json({
        mcpServers: {
          zephyrly: {
            command: "npx",
            args: ["-y", "mcp-remote", mcpUrl, "--header", "Authorization:${AUTH_HEADER}"],
            env: { AUTH_HEADER: bearer },
          },
        },
      }),
    },
    {
      id: "cursor",
      label: "Cursor",
      where: "Add to ~/.cursor/mcp.json:",
      text: json({ mcpServers: { zephyrly: urlAndHeader } }),
    },
    {
      id: "lm-studio",
      label: "LM Studio",
      where: "Program → Install → Edit mcp.json, and add:",
      text: json({ mcpServers: { zephyrly: urlAndHeader } }),
    },
    {
      id: "gemini-cli",
      label: "Gemini CLI",
      where: "Add to ~/.gemini/settings.json:",
      text: json({ mcpServers: { zephyrly: { httpUrl: mcpUrl, headers: { Authorization: bearer } } } }),
    },
    {
      id: "open-webui",
      label: "Open WebUI",
      where: "Admin panel → Settings → External tools → add a server of type MCP (Streamable HTTP):",
      text: `URL: ${mcpUrl}\nAuth: Bearer\nKey: ${token}`,
    },
    {
      id: "http",
      label: "Scripts (HTTP)",
      // The same tools without MCP: POST JSON arguments, get { ok, text, data }.
      where: "Call any tool over plain HTTP (the full list is at /api/v1/openapi.json):",
      text: `curl -X POST ${mcpUrl.replace(/\/api\/mcp$/, "")}/api/v1/tools/get_agenda \\\n  -H "Authorization: ${bearer}" \\\n  -H "Content-Type: application/json" -d '{}'`,
    },
  ];
}

/**
 * What a Siri shortcut needs: Shortcuts' "Get Contents of URL" calls the
 * plain HTTP tools (/api/v1) and reads the answer's "spoken" sentence.
 *
 * @param {string} mcpUrl
 * @param {string} token
 */
export function siriSetup(mcpUrl, token) {
  const origin = mcpUrl.replace(/\/api\/mcp$/, "");
  return {
    agendaUrl: `${origin}/api/v1/tools/get_agenda`,
    addUrl: `${origin}/api/v1/tools/create_task`,
    authorization: `Bearer ${token}`,
  };
}
