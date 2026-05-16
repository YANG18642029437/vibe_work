export interface ControlPlaneCallbackConfig {
  callbackUrl?: string;
  callbackToken?: string;
  timeoutMs: number;
}

export class ControlPlaneCallbackClient {
  constructor(private readonly config: ControlPlaneCallbackConfig) {}

  enabled() {
    return Boolean(this.config.callbackUrl && this.config.callbackToken);
  }

  async send(events: unknown) {
    if (!this.enabled()) {
      return { accepted: false, disabled: true };
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const response = await fetch(this.config.callbackUrl!, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.config.callbackToken}`
        },
        body: JSON.stringify(events),
        signal: controller.signal
      });
      if (!response.ok) {
        return { accepted: false, status: response.status, message: await response.text() };
      }
      return await response.json();
    } catch (error) {
      const message = error instanceof Error ? error.message : "callback failed";
      return { accepted: false, message };
    } finally {
      clearTimeout(timeout);
    }
  }
}
