import { describe, it, expect } from "vitest";
import { buildRemoteMap, matchProject } from "./match.js";
import { buildFingerprintMap, buildNameMap, Project } from "./scanner.js";
import { sha256 } from "./crypto.js";

function localProject(name: string, dir: string, git: string | null): Project {
  return {
    id: name,
    name,
    path: dir,
    git,
    fingerprint: sha256(git ?? name),
    fingerprintSource: git ? "git" : "package",
    fingerprintValue: git ?? name,
    envs: [],
  };
}

function indexes(projects: Project[]) {
  return {
    fingerprintMap: buildFingerprintMap(projects),
    remoteMap: buildRemoteMap(projects),
    nameMap: buildNameMap(projects),
  };
}

function backupProject(name: string, git: string | null) {
  return { name, git, fingerprint: sha256(git ?? name) };
}

describe("matchProject", () => {
  const local = [
    localProject("api", "/work/api", "git@github.com:acme/api.git"),
    localProject("web", "/work/web", "git@github.com:acme/web.git"),
  ];

  it("matches by fingerprint when the remote URL is identical", () => {
    const result = matchProject(
      backupProject("api", "git@github.com:acme/api.git"),
      indexes(local),
    );
    expect(result).toEqual({ localPath: "/work/api", matchType: "fingerprint" });
  });

  it("matches by normalised remote when only the URL form differs", () => {
    const result = matchProject(
      backupProject("something-else", "https://github.com/Acme/web.git"),
      indexes(local),
    );
    expect(result).toEqual({ localPath: "/work/web", matchType: "remote" });
  });

  it("picks the right project among several with different remote forms", () => {
    const backup = backupProject("x", "ssh://git@github.com/acme/api");
    expect(matchProject(backup, indexes(local))?.localPath).toBe("/work/api");
  });

  it("prefers the remote match over a name match", () => {
    // The backup is named "web" but its remote is the api repository.
    const result = matchProject(
      backupProject("web", "https://github.com/acme/api"),
      indexes(local),
    );
    expect(result).toEqual({ localPath: "/work/api", matchType: "remote" });
  });

  it("falls back to the name when the remotes are different repositories", () => {
    const result = matchProject(
      backupProject("web", "https://github.com/someone-else/web.git"),
      indexes(local),
    );
    expect(result).toEqual({ localPath: "/work/web", matchType: "name" });
  });

  it("falls back to the name when the backup has no remote", () => {
    const result = matchProject(backupProject("API", null), indexes(local));
    expect(result).toEqual({ localPath: "/work/api", matchType: "name" });
  });

  it("returns null when nothing matches", () => {
    const result = matchProject(
      backupProject("other", "https://gitlab.com/acme/api.git"),
      indexes(local),
    );
    expect(result).toBeNull();
  });

  it("works with backups that predate the git field", () => {
    const old = { name: "ghost", fingerprint: sha256("ghost") };
    expect(matchProject(old, indexes(local))).toBeNull();
  });
});

describe("buildRemoteMap", () => {
  it("skips projects without a usable remote", () => {
    const map = buildRemoteMap([
      localProject("a", "/a", null),
      localProject("b", "/b", "/srv/git/b.git"),
    ]);
    expect(map.size).toBe(0);
  });

  it("keeps the first project when two share a remote", () => {
    const map = buildRemoteMap([
      localProject("one", "/one", "https://github.com/acme/app.git"),
      localProject("two", "/two", "git@github.com:acme/app.git"),
    ]);
    expect(map.get("github.com/acme/app")).toBe("/one");
  });
});
