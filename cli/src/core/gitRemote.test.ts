import { describe, it, expect } from 'vitest';
import { normalizeGitRemote } from './gitRemote.js';

describe('normalizeGitRemote', () => {
  const expected = 'github.com/acme/app';

  it.each([
    'https://github.com/acme/app.git',
    'https://github.com/acme/app',
    'https://github.com/acme/app/',
    'https://github.com/acme/app.git/',
    'http://github.com/acme/app.git',
    'git@github.com:acme/app.git',
    'git@github.com:acme/app',
    'github.com:acme/app.git',
    'git@github.com:/acme/app.git',
    'ssh://git@github.com/acme/app.git',
    'ssh://git@github.com/acme/app',
    'ssh://git@github.com:22/acme/app.git',
    'git+ssh://git@github.com/acme/app.git',
    'git://github.com/acme/app.git',
    'https://github.com:443/acme/app.git',
    'https://user:token@github.com/acme/app.git',
    'https://x-access-token:abc123@github.com/acme/app',
    'HTTPS://GitHub.com/Acme/App.GIT',
    'git@GitHub.com:ACME/App.git',
    '  https://github.com/acme/app.git\n',
  ])('normalises %j', (url) => {
    expect(normalizeGitRemote(url)).toBe(expected);
  });

  it('keeps nested groups (GitLab subgroups)', () => {
    expect(normalizeGitRemote('git@gitlab.com:group/sub/app.git')).toBe(
      'gitlab.com/group/sub/app',
    );
    expect(normalizeGitRemote('https://gitlab.com/group/sub/app')).toBe(
      'gitlab.com/group/sub/app',
    );
  });

  it('keeps a non-default port as part of the host', () => {
    expect(normalizeGitRemote('ssh://git@git.example.com:2222/acme/app.git')).toBe(
      'git.example.com:2222/acme/app',
    );
    expect(normalizeGitRemote('https://git.example.com:8443/acme/app.git')).toBe(
      'git.example.com:8443/acme/app',
    );
  });

  it('only strips a trailing .git, not one inside the name', () => {
    expect(normalizeGitRemote('https://github.com/acme/app.github.io.git')).toBe(
      'github.com/acme/app.github.io',
    );
    expect(normalizeGitRemote('https://github.com/acme/.github')).toBe(
      'github.com/acme/.github',
    );
  });

  it('gives different results for different hosts, owners and repos', () => {
    const base = normalizeGitRemote('https://github.com/acme/app.git');
    expect(normalizeGitRemote('https://gitlab.com/acme/app.git')).not.toBe(base);
    expect(normalizeGitRemote('git@gitlab.com:acme/app.git')).not.toBe(base);
    expect(normalizeGitRemote('https://github.com/other/app.git')).not.toBe(base);
    expect(normalizeGitRemote('https://github.com/acme/app2.git')).not.toBe(base);
    expect(normalizeGitRemote('https://github.com/acme/ap.git')).not.toBe(base);
    expect(normalizeGitRemote('https://github.com.evil.io/acme/app.git')).not.toBe(
      base,
    );
    expect(normalizeGitRemote('https://git.example.com:2222/acme/app')).not.toBe(
      normalizeGitRemote('https://git.example.com/acme/app'),
    );
  });

  it.each([
    '',
    '   ',
    'not a url',
    '/srv/git/app.git',
    './app',
    '../app.git',
    'C:\\repos\\app.git',
    'C:/repos/app.git',
    'file:///srv/git/app.git',
    'https://github.com',
    'https://github.com/',
    'git@github.com:',
    'ssh://git@github.com',
  ])('returns null for %j (nothing to compare)', (url) => {
    expect(normalizeGitRemote(url)).toBeNull();
  });

  it('returns null for null and undefined', () => {
    expect(normalizeGitRemote(null)).toBeNull();
    expect(normalizeGitRemote(undefined)).toBeNull();
  });
});
