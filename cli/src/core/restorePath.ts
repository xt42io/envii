import * as path from "path";
import { isEnvFile } from "./scanner.js";

/**
 * Resolve where a backed-up env file should be written inside a project.
 *
 * Returns null when the filename from the backup is unsafe or unexpected:
 * absolute, containing "..", ".", empty or drive ("C:") segments, not named
 * like an env file, or resolving outside the project folder. Backups made by
 * `envii backup` never contain such names.
 */
export function resolveRestorePath(
  projectPath: string,
  filename: string,
): string | null {
  if (path.posix.isAbsolute(filename) || path.win32.isAbsolute(filename)) {
    return null;
  }

  // Backups use "/" between folders; also split on "\" so a Windows-style
  // name can't hide a ".." segment on any platform
  const parts = filename.split(/[\\/]/);
  if (
    parts.some(
      (part) => part === "" || part === "." || part === ".." || part.includes(":"),
    )
  ) {
    return null;
  }

  if (!isEnvFile(parts[parts.length - 1])) {
    return null;
  }

  // Backstop: whatever the checks above miss, never leave the project folder
  const root = path.resolve(projectPath);
  const target = path.resolve(root, ...parts);
  const relative = path.relative(root, target);
  if (
    relative === "" ||
    relative.startsWith("..") ||
    path.isAbsolute(relative)
  ) {
    return null;
  }

  return target;
}
