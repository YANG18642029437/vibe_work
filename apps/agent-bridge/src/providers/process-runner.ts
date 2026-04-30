import { spawn } from "node:child_process";
import type { ChildProcess, SpawnOptions as NodeSpawnOptions } from "node:child_process";
import type { Readable } from "node:stream";

export interface SpawnOptions extends NodeSpawnOptions {
  cwd: string;
}

export interface ChildProcessLike {
  readonly stdout: Readable;
  readonly stderr: Readable;
  kill(signal?: NodeJS.Signals | number): boolean;
  on(event: "close", listener: (code: number | null, signal: NodeJS.Signals | null) => void): this;
  on(event: "error", listener: (error: Error) => void): this;
}

export interface ProcessRunner {
  spawn(command: string, args: string[], options: SpawnOptions): ChildProcessLike;
}

export class NodeProcessRunner implements ProcessRunner {
  spawn(command: string, args: string[], options: SpawnOptions): ChildProcessLike {
    return spawn(command, args, options) as ChildProcess & ChildProcessLike;
  }
}
