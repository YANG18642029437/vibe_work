export type TerminalProcessStatus = "running" | "exited" | "killed" | "failed";

export type TerminalConnectionStatus = "connecting" | "connected" | "reconnecting" | "closed" | "failed";

export interface CreateTerminalRequest {
  cwd?: string;
  cols?: number;
  rows?: number;
  shell?: "default";
}

export interface CreateTerminalResponse {
  terminalId: string;
  cwd: string;
  status: TerminalProcessStatus;
  webSocketUrl: string;
}

export type TerminalClientFrame =
  | { type: "input"; data: string }
  | { type: "resize"; cols: number; rows: number }
  | { type: "clear" }
  | { type: "close" };

export type TerminalServerFrame =
  | { type: "ready"; terminalId: string; cwd: string; cols: number; rows: number }
  | { type: "data"; data: string }
  | { type: "status"; status: TerminalProcessStatus; exitCode?: number; signal?: string }
  | { type: "error"; message: string }
  | { type: "closed" };

export interface TerminalSnapshot {
  terminalId: string;
  sessionId: string;
  cwd: string;
  status: TerminalProcessStatus;
  exitCode?: number;
  signal?: string;
  buffer: string;
}
