import { describe, it, expect } from "vitest";
import { findDroppedProjects } from "./backupDiff.js";

const proj = (name: string, fingerprint: string, path?: string) => ({
  name,
  fingerprint,
  path,
});

describe("findDroppedProjects", () => {
  it("reports a project whose fingerprint and name are both missing", () => {
    const previous = [proj("a", "fp-a"), proj("b", "fp-b")];
    const next = [proj("a", "fp-a")];
    expect(findDroppedProjects(previous, next).map((p) => p.name)).toEqual([
      "b",
    ]);
  });

  it("keeps a project that matches by fingerprint under a new name", () => {
    const previous = [proj("old-name", "fp-a")];
    const next = [proj("new-name", "fp-a")];
    expect(findDroppedProjects(previous, next)).toEqual([]);
  });

  it("keeps a project that matches by name when the fingerprint differs", () => {
    const previous = [proj("api", "fp-old")];
    const next = [proj("api", "fp-new")];
    expect(findDroppedProjects(previous, next)).toEqual([]);
  });

  it("ignores case when matching names", () => {
    const previous = [proj("My-App", "fp-old")];
    const next = [proj("my-app", "fp-new")];
    expect(findDroppedProjects(previous, next)).toEqual([]);
  });

  it("matches a previous name against the new project's folder name", () => {
    const previous = [proj("my-api", "fp-old")];
    const next = [proj("@acme/api", "fp-new", "/work/My-API")];
    expect(findDroppedProjects(previous, next)).toEqual([]);
  });

  it("reports nothing when nothing is dropped", () => {
    const previous = [proj("a", "fp-a"), proj("b", "fp-b")];
    const next = [proj("b", "fp-b"), proj("a", "fp-a"), proj("c", "fp-c")];
    expect(findDroppedProjects(previous, next)).toEqual([]);
  });

  it("reports nothing when the previous backup is empty", () => {
    expect(findDroppedProjects([], [proj("a", "fp-a")])).toEqual([]);
  });

  it("reports every project when the new backup shares none", () => {
    const previous = [proj("a", "fp-a"), proj("b", "fp-b")];
    const next = [proj("c", "fp-c")];
    expect(findDroppedProjects(previous, next)).toHaveLength(2);
  });

  it("keeps the extra fields of the previous projects", () => {
    const previous = [{ ...proj("b", "fp-b"), envs: [1, 2] }];
    const [dropped] = findDroppedProjects(previous, []);
    expect(dropped.envs).toEqual([1, 2]);
  });
});
