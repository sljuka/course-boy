import { describe, expect, it } from "vitest";

import { AGENT_CLIENTS, agentSetup } from "./agent-setup";

const connection = { token: "abc_123-XYZ", url: "http://127.0.0.1:47820/mcp" };

describe("agent setup", () => {
  it("gives Claude Code one command", () => {
    expect(agentSetup("claude-code", connection)).toEqual({
      kind: "command",
      selfSetup: true,
      text: 'claude mcp add --transport http matko http://127.0.0.1:47820/mcp --header "Authorization: Bearer abc_123-XYZ"',
    });
  });

  it("gives Codex an entry for its config.toml", () => {
    expect(agentSetup("codex", connection).text).toBe(
      [
        "[mcp_servers.matko]",
        'url = "http://127.0.0.1:47820/mcp"',
        'http_headers = { "Authorization" = "Bearer abc_123-XYZ" }',
      ].join("\n"),
    );
  });

  it("bridges Claude Desktop with mcp-remote, the header through env", () => {
    const { matko } = JSON.parse(agentSetup("claude-desktop", connection).text).mcpServers;

    expect(matko).toEqual({
      args: ["-y", "mcp-remote", connection.url, "--header", "Authorization:${MATKO_AUTHORIZATION}"],
      command: "npx",
      env: { MATKO_AUTHORIZATION: "Bearer abc_123-XYZ" },
    });
  });

  it("gives Cursor and VS Code their own mcp.json shapes", () => {
    expect(JSON.parse(agentSetup("cursor", connection).text)).toEqual({
      mcpServers: { matko: { headers: { Authorization: "Bearer abc_123-XYZ" }, url: connection.url } },
    });
    expect(JSON.parse(agentSetup("vs-code", connection).text)).toEqual({
      servers: { matko: { headers: { Authorization: "Bearer abc_123-XYZ" }, type: "http", url: connection.url } },
    });
  });

  it("carries the address and the access code for every app", () => {
    for (const client of AGENT_CLIENTS) {
      const { text } = agentSetup(client, connection);
      expect(text).toContain(connection.url);
      expect(text).toContain(connection.token);
    }
  });
});
