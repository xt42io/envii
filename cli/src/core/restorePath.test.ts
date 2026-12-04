import * as os from "os";
import * as path from "path";
import { describe, expect, it } from "vitest";
import { resolveRestorePath } from "./restorePath.js";

const project = path.join(os.tmpdir(), "projects", "my-api");

describe("resolveRestorePath", () => {
  it.each([
    [".env", [".env"]],
    [".env.production.local", [".env.production.local"]],
    ["config/.env.test", ["config", ".env.test"]],
    ["apps/web/.env.local", ["apps", "web", ".env.local"]],
  ])("resolves %s inside the project", (filename, parts) => {
    expect(resolveRestorePath(project, filename)).toBe(
      path.join(project, ...parts),
    );
  });

  it.each([
    ["a parent folder", "../.env"],
    ["a parent folder further up", "../../.bashrc/.env"],
    ["a parent folder in the middle", "config/../../other/.env"],
    ["a Windows parent folder", "..\\other\\.env"],
    ["an absolute POSIX path", "/etc/.env"],
    ["an absolute Windows path", "C:\\Users\\me\\.env"],
    ["a Windows drive-relative path", "C:other/.env"],
    ["a UNC path", "\\\\server\\share\\.env"],
    ["a current-folder segment", "./.env"],
    ["an empty segment", "config//.env"],
    ["an empty name", ""],
    ["a file that isn't an env file", ".bashrc"],
    ["a nested file that isn't an env file", "config/settings.json"],
    ["a name that only starts like an env file", ".envrc"],
    ["a folder named like an env file", ".env/"],
  ])("refuses %s (%s)", (_case, filename) => {
    expect(resolveRestorePath(project, filename)).toBeNull();
  });
});
