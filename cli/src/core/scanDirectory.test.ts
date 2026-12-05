import { execFileSync } from "child_process";
import * as fs from "fs/promises";
import * as os from "os";
import * as path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sha256 } from "./crypto.js";
import {
  buildFingerprintMap,
  scanDirectory,
  type Project,
  type ScanResult,
} from "./scanner.js";

const GIT_REMOTE = "https://github.com/acme/web.git";

let root: string;
let scan: ScanResult;

async function writeFile(relativePath: string, content = ""): Promise<void> {
  const filePath = path.join(root, ...relativePath.split("/"));
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content);
}

function git(cwd: string, ...args: string[]): void {
  execFileSync("git", args, { cwd, stdio: "ignore" });
}

function envNames(project: Project): string[] {
  return project.envs.map((env) => env.filename).sort();
}

function projectAt(projects: Project[], relativePath: string): Project {
  const projectPath = path.join(root, ...relativePath.split("/"));
  const project = projects.find((p) => p.path === projectPath);
  if (!project) {
    throw new Error(`No project found at ${relativePath}`);
  }
  return project;
}

beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "envii-scan-"));

  // Node project: nested env files, plus folders and files that must be skipped
  await writeFile("api/package.json", JSON.stringify({ name: "@acme/api" }));
  await writeFile("api/.env", "API_KEY=1\n");
  await writeFile("api/.env.production", "API_KEY=2\n");
  await writeFile("api/config/.env.test", "API_KEY=3\n");
  await writeFile("api/node_modules/dep/.env", "SKIP=1\n");
  await writeFile("api/dist/.env", "SKIP=1\n");
  await writeFile("api/build/.env", "SKIP=1\n");
  await writeFile("api/.cache/.env", "SKIP=1\n");
  await writeFile("api/.envrc", "not an env file\n");
  await writeFile("api/env.example", "not an env file\n");

  // Project two levels down, identified by folder name only
  await writeFile("tools/py-svc/pyproject.toml");
  await writeFile("tools/py-svc/.env", "PY=1\n");

  // Git project with a package nested inside it
  await writeFile("web/.env.local", "WEB=1\n");
  await writeFile("web/packages/ui/package.json", JSON.stringify({ name: "ui" }));
  await writeFile("web/packages/ui/.env", "UI=1\n");
  const webPath = path.join(root, "web");
  git(webPath, "init", "-q");
  git(webPath, "remote", "add", "origin", GIT_REMOTE);

  // Not projects: no marker, a skipped folder and a dot folder below the root
  await writeFile("notes/.env", "SKIP=1\n");
  await writeFile("node_modules/pkg/package.json", "{}");
  await writeFile("node_modules/pkg/.env", "SKIP=1\n");
  await writeFile("archive/.old/proj/package.json", "{}");
  await writeFile("archive/.old/proj/.env", "SKIP=1\n");

  scan = await scanDirectory(root);
});

afterAll(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe("scanDirectory", () => {
  it("finds every project root below the scanned folder", () => {
    const { projects, totalEnvFiles } = scan;
    const found = projects.map((p) => path.relative(root, p.path)).sort();

    expect(found).toEqual(
      ["api", path.join("tools", "py-svc"), "web"].sort(),
    );
    expect(totalEnvFiles).toBe(
      projects.reduce((sum, p) => sum + p.envs.length, 0),
    );
    expect(totalEnvFiles).toBe(6);
  });

  it("collects .env and .env.* files and skips build and dot folders", () => {
    const { projects } = scan;
    const api = projectAt(projects, "api");

    expect(envNames(api)).toEqual([
      ".env",
      ".env.production",
      "config/.env.test",
    ]);
  });

  it("stores each file's content and its checksum", () => {
    const { projects } = scan;
    const env = projectAt(projects, "api").envs.find(
      (e) => e.filename === "config/.env.test",
    );

    expect(env?.content).toBe("API_KEY=3\n");
    expect(env?.checksum).toBe(sha256("API_KEY=3\n"));
  });

  it("treats nested packages as part of the enclosing project", () => {
    const { projects } = scan;

    expect(envNames(projectAt(projects, "web"))).toEqual([
      ".env.local",
      "packages/ui/.env",
    ]);
  });

  it("fingerprints by git remote, then package name, then folder name", () => {
    const { projects } = scan;
    const web = projectAt(projects, "web");
    const api = projectAt(projects, "api");
    const py = projectAt(projects, "tools/py-svc");

    expect(web).toMatchObject({
      name: "web",
      git: GIT_REMOTE,
      fingerprintSource: "git",
      fingerprintValue: GIT_REMOTE,
      fingerprint: sha256(GIT_REMOTE),
    });
    expect(api).toMatchObject({
      name: "@acme/api",
      git: null,
      fingerprintSource: "package",
      fingerprint: sha256("@acme/api"),
    });
    expect(py).toMatchObject({
      name: "py-svc",
      git: null,
      fingerprintSource: "folder",
      fingerprint: sha256("py-svc"),
    });
  });

  it("returns the scanned folder itself when it is a project", async () => {
    const apiPath = path.join(root, "api");
    const { projects, totalEnvFiles } = await scanDirectory(apiPath);

    expect(projects.map((p) => p.path)).toEqual([apiPath]);
    expect(totalEnvFiles).toBe(3);
  });

  it("returns nothing for a folder without projects", async () => {
    const result = await scanDirectory(path.join(root, "notes"));

    expect(result).toEqual({ projects: [], totalEnvFiles: 0 });
  });
});

describe("buildFingerprintMap", () => {
  it("maps each project's fingerprint to its path", () => {
    const { projects } = scan;
    const map = buildFingerprintMap(projects);

    expect(map.get(sha256(GIT_REMOTE))).toBe(path.join(root, "web"));
    expect(map.size).toBe(projects.length);
  });
});
