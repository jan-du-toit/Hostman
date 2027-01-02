import { readFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';

export function audit(event, message, error = false) {
  const line = JSON.stringify({
    event,
    message,
    level: error ? 'error' : 'info',
  });
  if (process.env.HOSTMAN_DATA_DIR || process.env.HOSTMAN_HOSTS_FILE) return;
  if (process.env.INVOCATION_ID) console.log(line);
  else
    spawnSync(
      '/usr/bin/logger',
      ['-t', 'hostman-cli', '-p', error ? 'user.err' : 'user.info', '--', line],
      { timeout: 1500 },
    );
}

export function options(args) {
  const flags = new Set();
  for (const arg of args) {
    if (
      !/^--?(full|verbose|error|login|start|stop|restart|json|tail)$/.test(arg)
    )
      throw Error('Unknown log option ' + arg);
    flags.add(arg.replace(/^--?/, ''));
  }
  return flags;
}
export function format(entry, flags) {
  const text = String(entry.MESSAGE ?? '');
  let detail;
  try {
    detail = JSON.parse(text);
  } catch {}
  const message = typeof detail?.message === 'string' ? detail.message : text;
  const time = new Date(
    Number(entry.__REALTIME_TIMESTAMP) / 1000 || Date.now(),
  ).toISOString();
  const unit = entry.UNIT || entry._SYSTEMD_UNIT || entry.SYSLOG_IDENTIFIER;
  const event =
    detail?.event ||
    (/restart/i.test(text)
      ? 'restart'
      : /\b(started|starting|listening)\b/i.test(text)
        ? 'start'
        : /\b(stopped|stopping|deactivated)\b/i.test(text)
          ? 'stop'
          : /login/i.test(text)
            ? 'login'
            : 'info');
  const error =
    Number(entry.PRIORITY) <= 3 ||
    detail?.level === 'error' ||
    /\b(failed|failure|error|denied|exception|refused|unavailable)\b/i.test(
      message,
    );
  const filters = ['error', 'login', 'start', 'stop', 'restart'].filter((k) =>
    flags.has(k),
  );
  if (
    filters.length &&
    !filters.includes(event) &&
    !(error && flags.has('error'))
  )
    return;
  const verbose = flags.has('full') || flags.has('verbose');
  const row = { time, unit, event, level: error ? 'error' : 'info', message };
  if (verbose) row.journal = entry;
  if (flags.has('json')) return JSON.stringify(row);
  return (
    time +
    ' ' +
    unit +
    ' [' +
    (error ? 'error ' : '') +
    event +
    '] ' +
    message +
    (verbose ? ' ' + JSON.stringify(entry) : '')
  ).replace(/[\x00-\x1f\x7f]/g, ' ');
}

export async function logs(args) {
  const flags = options(args);
  const units = [
    'hostman-dns.service',
    'hostman-dashboard.service',
    'hostman-proxy.service',
  ];
  const params = [
    '--no-pager',
    '--output=json',
    '--all',
    'SYSLOG_IDENTIFIER=hostman-cli',
    ...units.flatMap((unit) => [
      '+',
      '_SYSTEMD_UNIT=' + unit,
      '+',
      'UNIT=' + unit,
      '+',
      'OBJECT_SYSTEMD_UNIT=' + unit,
    ]),
  ];
  if (flags.has('tail'))
    params.unshift('--follow', ...(flags.has('full') ? [] : ['--lines=100']));
  let last = '',
    busy = false,
    warned = false;
  async function recentDns() {
    if (busy) return;
    busy = true;
    // DNS names stay in the existing bounded runtime history, never in persistent journal events.
    try {
      const stats = JSON.parse(
        await readFile('/run/hostman/dns-stats.json', 'utf8'),
      );
      const state = JSON.parse(
        await readFile('/var/lib/hostman/state.json', 'utf8'),
      );
      if (state.dns.logging === false) return;
      const cursor = (q) => stats.started + ' ' + JSON.stringify(q);
      const offset = stats.queries.findLastIndex((q) => cursor(q) === last) + 1;
      for (const q of stats.queries.slice(offset)) {
        last = cursor(q);
        const result = format(
          {
            __REALTIME_TIMESTAMP: String(Date.parse(q.time) * 1000),
            _SYSTEMD_UNIT: 'hostman-dns.service',
            PRIORITY: q.source === 'failed' ? '3' : '6',
            MESSAGE: JSON.stringify({
              event: 'dns',
              message:
                q.type +
                ' ' +
                q.name +
                ' ' +
                q.source +
                ' rcode=' +
                q.rcode +
                ' ' +
                q.ms +
                'ms',
            }),
          },
          flags,
        );
        if (result) console.log(result);
      }
    } catch (error) {
      if (error.code !== 'ENOENT' && !warned) {
        warned = true;
        console.error(
          'Cannot read recent DNS activity. Run sudo hostman log for complete access.',
        );
      }
    } finally {
      busy = false;
    }
  }
  const dns =
    flags.has('full') ||
    flags.has('verbose') ||
    flags.has('error') ||
    flags.has('tail');
  if (dns) await recentDns();
  const timer = flags.has('tail') ? setInterval(recentDns, 2000) : null;
  if (flags.has('full')) params.unshift('--no-tail');
  const proc = spawn('journalctl', params, {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, LC_ALL: 'C' },
  });
  const done = new Promise((resolve) => {
    proc.once('error', () => resolve(1));
    proc.once('close', resolve);
  });
  const recent = [];
  for await (const line of createInterface({ input: proc.stdout })) {
    if (!line.trim()) continue;
    const result = format(JSON.parse(line), flags);
    if (!result) continue;
    if (flags.has('full') || flags.has('tail')) console.log(result);
    else {
      recent.push(result);
      if (recent.length > 100) recent.shift();
    }
  }
  clearInterval(timer);
  if (await done)
    throw Error('Cannot read the system journal. Try sudo hostman log.');
  for (const item of recent) console.log(item);
}
