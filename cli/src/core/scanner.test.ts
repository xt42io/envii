import * as os from "os";
import * as path from "path";
import { describe, expect, it } from "vitest";
import { buildNameMap, Project } from "./scanner.js";

function project(name: string, projectPath: string): Project {
  return {
    id: name,
    name,
    path: projectPath,
    git: null,
    fingerprint: "",
    fingerprintSource: "folder",
    fingerprintValue: name,
    envs: [],
  };
}

describe("buildNameMap", () => {
  it("maps both the project name and the folder name to the path", () => {
    // Built with this OS's separators, as scanDirectory returns it.
    const projectPath = path.join(os.tmpdir(), "projects", "My-Api");

    const map = buildNameMap([project("@acme/api", projectPath)]);

    expect([...map.keys()].sort()).toEqual(["@acme/api", "my-api"]);
    expect(map.get("my-api")).toBe(projectPath);
  });

  it("does not let a folder name replace another project's name", () => {
    // "api" is already the first project's name when the second project,
    // whose folder is also called "api", is added.
    const first = path.join(os.tmpdir(), "projects", "server");
    const second = path.join(os.tmpdir(), "projects", "api");

    const map = buildNameMap([project("api", first), project("web", second)]);

    expect(map.get("api")).toBe(first);
    expect(map.get("web")).toBe(second);
  });
});
