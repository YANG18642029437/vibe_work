export interface SkillCategorySummary {
  categoryCode: string;
  displayName: string;
}

export type SkillSourceType = "official" | "community";

export type SkillInstallStatus = "not_installed" | "installed" | "update_available" | "degraded";

export interface InstalledSkillRecord {
  skillCode: string;
  displayName: string;
  description: string;
  sourceType: SkillSourceType;
  category: SkillCategorySummary;
  versionName: string;
  artifactId: number;
  sha256: string;
  installPath: string;
  entryPath: string;
  source: "control_plane";
  installedAt: string;
}

export interface SkillRegistryIndex {
  schemaVersion: 1;
  skills: InstalledSkillRecord[];
}

export interface ControlPlaneSkillCatalogItem {
  skillCode: string;
  displayName: string;
  description: string;
  sourceType: SkillSourceType;
  category: SkillCategorySummary;
  latestVersionName: string;
  artifactId: number;
  sha256: string;
  updatedAt?: string;
}

export interface AgentSkillSummary extends ControlPlaneSkillCatalogItem {
  installed: boolean;
  installedVersionName?: string;
  updateAvailable: boolean;
  installStatus: SkillInstallStatus;
}
