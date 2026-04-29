import { mkdir, appendFile } from "node:fs/promises";
import path from "node:path";
import type { PlanningBuildResponse } from "../planning/planning-schema.js";

interface TranscriptRecord {
  timestamp: string;
  sessionKey: string;
  prompt: string;
  mode: PlanningBuildResponse["mode"];
  strategy: string;
  command: string;
  codeReferences: PlanningBuildResponse["codeReferences"];
}

const SESSION_FILE_PATTERN = /[^a-zA-Z0-9._-]+/g;

const toSessionFileName = (sessionKey: string): string => sessionKey.replace(SESSION_FILE_PATTERN, "_");

export class TranscriptStore {
  constructor(private readonly transcriptDir: string) {}

  async appendPlanning(sessionKey: string, prompt: string, planning: PlanningBuildResponse): Promise<void> {
    const record: TranscriptRecord = {
      timestamp: new Date().toISOString(),
      sessionKey,
      prompt,
      mode: planning.mode,
      strategy: planning.strategy,
      command: planning.command,
      codeReferences: planning.codeReferences
    };
    await mkdir(this.transcriptDir, { recursive: true });
    const transcriptPath = path.join(this.transcriptDir, `${toSessionFileName(sessionKey)}.jsonl`);
    await appendFile(transcriptPath, `${JSON.stringify(record)}\n`, "utf8");
  }
}
