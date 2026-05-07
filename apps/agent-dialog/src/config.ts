export interface AgentDialogConfig {
  host: string;
  port: number;
  token?: string;
}

export function loadConfig(): AgentDialogConfig {
  return {
    host: process.env.AGENT_DIALOG_HOST ?? "0.0.0.0",
    port: Number(process.env.AGENT_DIALOG_PORT ?? "8787"),
    token: process.env.AGENT_DIALOG_TOKEN || undefined
  };
}
