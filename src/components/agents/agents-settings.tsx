import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";

import { CopyableCode } from "@/components/copyable-code";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AGENT_CLIENTS, type AgentClient, type AgentConnection, agentSetup } from "@/lib/agent-setup";
import { useMcpStatusQuery, useRegenerateMcpTokenMutation, useSetMcpEnabledMutation } from "@/lib/mcp-queries";

// Settings → Agents (SLJ-68): let an agent on this computer (Claude Code,
// Claude Desktop, …) make courses and programs through Znamo's MCP server.
// Off until turned on; then the address, the access code, and a tab per agent
// app with how to set it up (src/lib/agent-setup.ts). An app that can set
// itself up also gets a message to paste to it instead: it does the setup and,
// once restarted, shows the teacher Znamo's welcome (`get_started`).

const CLIENT_KEYS: Record<AgentClient, "claudeCode" | "codex" | "claudeDesktop" | "cursor" | "vsCode"> = {
  "claude-code": "claudeCode",
  "claude-desktop": "claudeDesktop",
  codex: "codex",
  cursor: "cursor",
  "vs-code": "vsCode",
};

// Where a self-setting-up app keeps the entry its message asks it to add.
const SETTINGS_FILES: Partial<Record<AgentClient, string>> = { codex: "~/.codex/config.toml" };

function AgentClientSetup({ client, connection }: { client: AgentClient; connection: AgentConnection }) {
  const { t } = useTranslation();
  const key = CLIENT_KEYS[client];
  const setup = agentSetup(client, connection);
  const message =
    setup.kind === "command"
      ? t("agents.pasteToAgentMessage", { interpolation: { escapeValue: false }, setup: setup.text })
      : t("agents.pasteToAgentSettings", { file: SETTINGS_FILES[client], interpolation: { escapeValue: false }, setup: setup.text });

  return (
    <div className="flex flex-col gap-4" data-testid={`settings-agents-setup-${client}`}>
      <FieldDescription>
        {t(`agents.how.${key}`)} {setup.kind === "settings" && t("agents.otherServers")} {t("agents.afterSetup")}
      </FieldDescription>
      <CopyableCode
        label={t(setup.kind === "command" ? "agents.commandLabel" : "agents.settingsLabel")}
        multiline={setup.kind === "settings"}
        testId={setup.kind === "command" ? "settings-agents-command" : `settings-agents-entry-${client}`}
        value={setup.text}
      />
      {setup.selfSetup && (
        <CopyableCode
          label={t("agents.pasteToAgent", { client: t(`agents.clients.${key}`) })}
          multiline
          testId={`settings-agents-message-${client}`}
          value={message}
        />
      )}
    </div>
  );
}

export function AgentsSettings() {
  const { t } = useTranslation();
  const { data: status } = useMcpStatusQuery();
  const setEnabled = useSetMcpEnabledMutation();
  const regenerateToken = useRegenerateMcpTokenMutation();
  if (!status) return null;

  const connection = status.url && status.token ? { token: status.token, url: status.url } : null;

  return (
    <div className="flex flex-col gap-4">
      <FieldLabel htmlFor="settings-agents-enabled">
        <Field orientation="horizontal">
          <Checkbox
            checked={status.enabled}
            data-testid="settings-agents-enabled"
            disabled={setEnabled.isPending}
            id="settings-agents-enabled"
            onCheckedChange={(checked) => setEnabled.mutate(checked === true)}
          />
          <FieldContent>
            <FieldTitle>{t("agents.enable")}</FieldTitle>
            <FieldDescription>{t("agents.enableHint")}</FieldDescription>
          </FieldContent>
        </Field>
      </FieldLabel>
      {status.enabled && status.error && <FieldError>{t("agents.notRunning", { error: status.error })}</FieldError>}
      {status.enabled && status.url && status.token && connection && (
        <div className="flex flex-col gap-4" data-testid="settings-agents-connection">
          <CopyableCode label={t("agents.address")} testId="settings-agents-url" value={status.url} />
          <CopyableCode label={t("agents.accessCode")} testId="settings-agents-token" value={status.token} />
          <Field>
            <FieldTitle>{t("agents.setupTitle")}</FieldTitle>
            <Tabs defaultValue="claude-code">
              <TabsList aria-label={t("agents.clientsLabel")} className="flex-wrap">
                {AGENT_CLIENTS.map((client) => (
                  <TabsTrigger data-testid={`settings-agents-client-${client}`} key={client} value={client}>
                    {t(`agents.clients.${CLIENT_KEYS[client]}`)}
                  </TabsTrigger>
                ))}
              </TabsList>
              {AGENT_CLIENTS.map((client) => (
                <TabsContent key={client} value={client}>
                  <AgentClientSetup client={client} connection={connection} />
                </TabsContent>
              ))}
            </Tabs>
          </Field>
          <Field className="gap-8 has-[>[data-slot=field-content]]:items-center" orientation="horizontal">
            <FieldContent>
              <FieldTitle>{t("agents.newAccessCode")}</FieldTitle>
              <FieldDescription>{t("agents.newAccessCodeHint")}</FieldDescription>
            </FieldContent>
            <Button
              data-testid="settings-agents-new-token"
              disabled={regenerateToken.isPending}
              onClick={() => regenerateToken.mutate()}
              variant="outline"
            >
              <RefreshCw aria-hidden="true" />
              {t("agents.newAccessCodeAction")}
            </Button>
          </Field>
        </div>
      )}
    </div>
  );
}
