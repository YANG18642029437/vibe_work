export interface PiRuntime {
  kind: "headless";
}

export const createHeadlessRuntime = (): PiRuntime => ({
  kind: "headless"
});
