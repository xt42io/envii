const DEFAULT_PORTS: Record<string, string> = {
  'ssh:': '22',
  'git+ssh:': '22',
  'ssh+git:': '22',
  'http:': '80',
  'https:': '443',
  'git:': '9418',
};

// scp-style: [user@]host:path (a colon before any slash, and no "://")
const SCP_LIKE = /^(?:[^@/\\\s]+@)?([^@:/\\\s]+):(?!\/\/)(.*)$/;

/**
 * Reduce a git remote URL to `host/owner/repo` so the same repository matches
 * whichever way it was cloned. The result is lowercase, without credentials,
 * default ports, a trailing `.git` or a trailing slash. A non-default port is
 * kept (`host:2222/owner/repo`).
 *
 * https, http, git, ssh://, git+ssh:// and scp-style (`git@host:owner/repo`)
 * remotes are treated as equivalent. Returns null for anything that can't be
 * compared across machines: empty values, local paths, `file://` URLs, or a
 * URL with no repository path.
 */
export function normalizeGitRemote(url: string | null | undefined): string | null {
  const value = url?.trim();
  if (!value) {
    return null;
  }

  let host: string;
  let port = '';
  let repoPath: string;

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      return null;
    }
    const protocol = parsed.protocol.toLowerCase();
    if (!(protocol in DEFAULT_PORTS)) {
      return null;
    }
    host = parsed.hostname;
    port = parsed.port === DEFAULT_PORTS[protocol] ? '' : parsed.port;
    repoPath = parsed.pathname;
  } else {
    const scp = SCP_LIKE.exec(value);
    // A single letter before the colon is a Windows drive (C:\repo), not a host
    if (!scp || scp[1].length < 2) {
      return null;
    }
    host = scp[1];
    repoPath = scp[2];
  }

  const cleanPath = repoPath
    .replace(/[\\/]+$/, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase();

  host = host.toLowerCase();
  if (!host || !cleanPath) {
    return null;
  }

  return `${host}${port ? `:${port}` : ''}/${cleanPath}`;
}
