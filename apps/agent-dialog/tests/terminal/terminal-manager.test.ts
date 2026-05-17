import { describe, expect, it } from "vitest";
import { buildTerminalEnvironment, buildTerminalShellArgs } from "../../src/terminal/terminal-manager";

describe("terminal manager", () => {
  it("builds a concise workspace prompt environment", () => {
    const env = buildTerminalEnvironment({
      baseEnv: { PATH: "/usr/bin", SHELL: "/bin/bash" },
      workspacePath: "/workspace/projects/ws_e5a4c661c87b"
    });

    expect(env.TERM).toBe("xterm-256color");
    expect(env.COLORTERM).toBe("truecolor");
    expect(env.VIBE_WORK_TERMINAL_WORKSPACE_PATH).toBe("/workspace/projects/ws_e5a4c661c87b");
    expect(env.PS1).toContain("vibe-work");
    expect(env.PS1).toContain("VIBE_WORK_TERMINAL_CWD");
    expect(env.PROMPT_COMMAND).toContain("VIBE_WORK_TERMINAL_WORKSPACE_PATH");
  });

  it("starts bash without user startup files so the terminal prompt stays controlled", () => {
    expect(buildTerminalShellArgs("/bin/bash")).toEqual(["--noprofile", "--norc", "-i"]);
    expect(buildTerminalShellArgs("/usr/local/bin/bash")).toEqual(["--noprofile", "--norc", "-i"]);
    expect(buildTerminalShellArgs("/bin/sh")).toEqual(["-i"]);
  });
});
