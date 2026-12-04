import { normalizeGitRemote } from "./gitRemote.js";
import type { Project } from "./scanner.js";

export type MatchType = "fingerprint" | "remote" | "name";

export interface MatchIndexes {
  fingerprintMap: Map<string, string>;
  remoteMap: Map<string, string>;
  nameMap: Map<string, string>;
}

/**
 * Build normalised-remote-to-path map from scanned projects. The first project
 * wins when two local clones share a remote.
 */
export function buildRemoteMap(projects: Project[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const project of projects) {
    const remote = normalizeGitRemote(project.git);
    if (remote && !map.has(remote)) {
      map.set(remote, project.path);
    }
  }
  return map;
}

/**
 * Find the local project for a backed-up project.
 * Order: exact fingerprint, then normalised git remote, then name.
 */
export function matchProject(
  backupProject: { name: string; git?: string | null; fingerprint: string },
  { fingerprintMap, remoteMap, nameMap }: MatchIndexes,
): { localPath: string; matchType: MatchType } | null {
  const byFingerprint = fingerprintMap.get(backupProject.fingerprint);
  if (byFingerprint) {
    return { localPath: byFingerprint, matchType: "fingerprint" };
  }

  const remote = normalizeGitRemote(backupProject.git);
  const byRemote = remote ? remoteMap.get(remote) : undefined;
  if (byRemote) {
    return { localPath: byRemote, matchType: "remote" };
  }

  const byName = nameMap.get(backupProject.name.toLowerCase());
  if (byName) {
    return { localPath: byName, matchType: "name" };
  }

  return null;
}
