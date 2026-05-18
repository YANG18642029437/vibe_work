export const releaseServices = [
  "control-plane",
  "web",
  "agent-dialog",
] as const;

export type ReleaseService = (typeof releaseServices)[number];

const allowedServicesText = "control-plane, web, agent-dialog, all";

export function parseServices(input?: string): ReleaseService[] {
  if (input === undefined || input.trim() === "" || input.trim() === "all") {
    return [...releaseServices];
  }

  const seen = new Set<ReleaseService>();
  const selected: ReleaseService[] = [];

  for (const rawService of input.split(",")) {
    const service = rawService.trim();
    if (!isReleaseService(service)) {
      throw new Error(
        `Unknown service "${service}". Allowed values: ${allowedServicesText}`,
      );
    }
    if (!seen.has(service)) {
      seen.add(service);
      selected.push(service);
    }
  }

  return selected;
}

export function isReleaseService(value: string): value is ReleaseService {
  return (releaseServices as readonly string[]).includes(value);
}

export function shortShaTag(gitSha: string): string {
  const normalized = gitSha.trim();
  if (normalized.length < 7) {
    throw new Error("gitSha must contain at least 7 characters");
  }
  return `local-k8s-${normalized.slice(0, 7)}`;
}

export function imageRef(
  registry: string,
  namespace: string,
  repository: string,
  tag: string,
): string {
  return `${trimSlashes(registry)}/${trimSlashes(namespace)}/${repository}:${tag}`;
}

export function repositoryForService(service: ReleaseService): string {
  return service;
}

export function shouldRelease(
  service: ReleaseService,
  selectedServices: ReleaseService[],
): boolean {
  return selectedServices.includes(service);
}

function trimSlashes(value: string): string {
  return value.replace(/^\/+|\/+$/g, "");
}
