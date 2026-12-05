import * as path from "path";

interface PreviousProject {
  name: string;
  fingerprint: string;
}

interface NewProject {
  name: string;
  fingerprint: string;
  path?: string;
}

/**
 * Find projects in the previous backup that the new backup will not contain.
 *
 * A previous project is kept when restore would find it in the new backup:
 * same fingerprint, or same name (case-insensitive). Like restore, a new
 * project also answers to its folder name.
 */
export function findDroppedProjects<T extends PreviousProject>(
  previous: T[],
  next: NewProject[],
): T[] {
  const fingerprints = new Set<string>();
  const names = new Set<string>();

  for (const project of next) {
    fingerprints.add(project.fingerprint);
    names.add(project.name.toLowerCase());
    if (project.path) {
      names.add(path.basename(project.path).toLowerCase());
    }
  }

  return previous.filter(
    (project) =>
      !fingerprints.has(project.fingerprint) &&
      !names.has(project.name.toLowerCase()),
  );
}
