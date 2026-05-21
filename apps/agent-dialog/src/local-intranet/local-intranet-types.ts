export type LocalIntranetStatus = "disabled" | "waiting" | "connected" | "expired" | "error";

export interface LocalIntranetAllowlistEntry {
  id: string;
  protocol: "http" | "https";
  host: string;
  port: number;
  pathPrefix: string;
  methods: string[];
  description?: string;
}

export interface LocalIntranetConfig {
  schemaVersion: 1;
  enabled: boolean;
  allowlist: LocalIntranetAllowlistEntry[];
}

export interface LocalIntranetRequestLogItem {
  requestId: string;
  time: string;
  method: string;
  url: string;
  status?: number;
  durationMs?: number;
  source: "ai" | "web-test";
  errorType?: string;
}

export interface LocalIntranetGuideSection {
  title: string;
  description: string;
  steps: string[];
  commands: string[];
}

export interface LocalIntranetGuide {
  schemaVersion: 1;
  source: "skill" | "fallback";
  cliInstall: LocalIntranetGuideSection;
  usage: LocalIntranetGuideSection;
}

export interface LocalIntranetCliDownloadItem {
  platform: string;
  label: string;
  fileName: string;
  url: string;
}

export interface LocalIntranetCliDownloads {
  downloadBaseUrl: string | null;
  downloads: LocalIntranetCliDownloadItem[];
}

export interface LocalIntranetLeaseView {
  pairingCode: string | null;
  webSocketPath: string | null;
  expiresAt: string | null;
}
