import { spawn } from 'node:child_process';

/** Opens a URL in the system default browser unless NO_BROWSER=1 is set. */
export function openBrowser(url: string): void {
  if (process.env.NO_BROWSER === '1') {
    return;
  }

  let command: string;
  let args: string[];

  if (process.platform === 'win32') {
    command = 'cmd';
    args = ['/c', 'start', '', url];
  } else if (process.platform === 'darwin') {
    command = 'open';
    args = [url];
  } else {
    command = 'xdg-open';
    args = [url];
  }

  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' });
    child.on('error', () => {
      // Browser launch is best-effort; the server keeps running.
    });
    child.unref();
  } catch {
    // Ignore launch failures so headless environments still work.
  }
}

/** Returns true when a PrepStream instance already answers on the given port. */
export async function probePrepStream(port: number): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) {
      return false;
    }
    const payload = (await response.json()) as { status?: unknown; version?: unknown };
    return payload.status === 'ok' && typeof payload.version === 'string';
  } catch {
    return false;
  }
}
