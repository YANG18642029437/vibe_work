import { EventEmitter } from "node:events";
import type { TerminalProcessStatus, TerminalServerFrame, TerminalSnapshot } from "./terminal-types";

export interface PtyProcess {
  pid: number;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(signal?: string): void;
  onData(listener: (data: string) => void): void;
  onExit(listener: (event: { exitCode: number; signal?: string }) => void): void;
}

export interface TerminalSessionOptions {
  terminalId: string;
  sessionId: string;
  cwd: string;
  cols: number;
  rows: number;
  maxBufferBytes: number;
  pty: PtyProcess;
}

export class TerminalSession extends EventEmitter {
  private status: TerminalProcessStatus = "running";
  private exitCode: number | undefined;
  private signal: string | undefined;
  private buffer = "";
  private cols: number;
  private rows: number;

  constructor(private readonly options: TerminalSessionOptions) {
    super();
    this.cols = options.cols;
    this.rows = options.rows;
    options.pty.onData((data) => this.handleData(data));
    options.pty.onExit((event) => this.handleExit(event));
  }

  readyFrame(): TerminalServerFrame {
    return {
      type: "ready",
      terminalId: this.options.terminalId,
      cwd: this.options.cwd,
      cols: this.cols,
      rows: this.rows
    };
  }

  write(data: string) {
    if (this.status !== "running") {
      return;
    }
    this.options.pty.write(data);
  }

  resize(cols: number, rows: number) {
    if (this.status !== "running") {
      return;
    }
    this.cols = cols;
    this.rows = rows;
    this.options.pty.resize(cols, rows);
  }

  clearBuffer() {
    this.buffer = "";
  }

  close(signal = "SIGTERM") {
    if (this.status !== "running") {
      return;
    }
    this.status = "killed";
    this.options.pty.kill(signal);
    this.emitFrame({ type: "status", status: this.status, signal });
    this.emitFrame({ type: "closed" });
  }

  snapshot(): TerminalSnapshot {
    return {
      terminalId: this.options.terminalId,
      sessionId: this.options.sessionId,
      cwd: this.options.cwd,
      status: this.status,
      exitCode: this.exitCode,
      signal: this.signal,
      buffer: this.buffer
    };
  }

  private handleData(data: string) {
    this.buffer = trimBuffer(this.buffer + data, this.options.maxBufferBytes);
    this.emitFrame({ type: "data", data });
  }

  private handleExit(event: { exitCode: number; signal?: string }) {
    this.status = this.status === "killed" ? "killed" : "exited";
    this.exitCode = event.exitCode;
    this.signal = event.signal;
    this.emitFrame({ type: "status", status: this.status, exitCode: this.exitCode, signal: this.signal });
    this.emitFrame({ type: "closed" });
  }

  private emitFrame(frame: TerminalServerFrame) {
    this.emit("frame", frame);
  }
}

function trimBuffer(value: string, maxBytes: number) {
  const bytes = Buffer.byteLength(value, "utf8");
  if (bytes <= maxBytes) {
    return value;
  }
  return Buffer.from(value, "utf8").subarray(bytes - maxBytes).toString("utf8");
}
