// How each agent app is set up to reach Matko's MCP server (SLJ-68, SLJ-246):
// Settings → Agents shows one tab per app, with what to run or where to put
// it. Each takes the address and the access code its own way:
//
// - Claude Code: one command (`claude mcp add`).
// - Codex (OpenAI's agent): an entry in ~/.codex/config.toml.
// - Claude Desktop: its settings file only starts programs (stdio), so the
//   `mcp-remote` bridge (from npm, needs Node.js) connects it to the address.
//   The header goes through `env` because some systems split an argument with
//   a space in it.
// - Cursor and VS Code: an entry in their mcp.json, each with its own top-level
//   key (`mcpServers` / `servers`).
//
// The ones that can run commands or edit files themselves (Claude Code and
// Codex) also get a message to paste to them: they set themselves up.

export const AGENT_CLIENTS = ["claude-code", "codex", "claude-desktop", "cursor", "vs-code"] as const;

export type AgentClient = (typeof AGENT_CLIENTS)[number];

export type AgentConnection = { token: string; url: string };

export type AgentSetup = {
  // A command to run (one line) or a settings entry to add (several lines).
  kind: "command" | "settings";
  text: string;
  // Can the agent set itself up from a pasted message?
  selfSetup: boolean;
};

const json = (value: unknown) => JSON.stringify(value, null, 2);

// TOML basic strings take the same escapes as JSON's for what can appear here.
const tomlString = (value: string) => JSON.stringify(value);

export function agentSetup(client: AgentClient, { token, url }: AgentConnection): AgentSetup {
  const authorization = `Bearer ${token}`;
  switch (client) {
    case "claude-code":
      return {
        kind: "command",
        selfSetup: true,
        text: `claude mcp add --transport http matko ${url} --header "Authorization: ${authorization}"`,
      };
    case "codex":
      return {
        kind: "settings",
        selfSetup: true,
        text: [
          "[mcp_servers.matko]",
          `url = ${tomlString(url)}`,
          `http_headers = { "Authorization" = ${tomlString(authorization)} }`,
        ].join("\n"),
      };
    case "claude-desktop":
      return {
        kind: "settings",
        selfSetup: false,
        text: json({
          mcpServers: {
            matko: {
              args: ["-y", "mcp-remote", url, "--header", "Authorization:${MATKO_AUTHORIZATION}"],
              command: "npx",
              env: { MATKO_AUTHORIZATION: authorization },
            },
          },
        }),
      };
    case "cursor":
      return {
        kind: "settings",
        selfSetup: false,
        text: json({ mcpServers: { matko: { headers: { Authorization: authorization }, url } } }),
      };
    case "vs-code":
      return {
        kind: "settings",
        selfSetup: false,
        text: json({ servers: { matko: { headers: { Authorization: authorization }, type: "http", url } } }),
      };
  }
}
