import { createConnection } from 'node:net';
import { lookup } from 'node:dns/promises';
import { readFile } from 'node:fs/promises';
import { domainToASCII } from 'node:url';
import { makeQuery, exchange, answerAddresses, ipBytes } from './dns.mjs';

export async function checkHost(
  host,
  expected,
  server = '127.0.0.1',
  resolve = lookup,
) {
  const name = domainToASCII(host.replace(/\.$/, '')).toLowerCase();
  const packet = makeQuery(name, expected?.includes(':') ? 28 : 1);
  const direct = exchange(packet, server, 2000).then((reply) => {
    if (reply[3] & 15) throw Error('rcode ' + (reply[3] & 15));
    return answerAddresses(reply).map((x) => x.address);
  });
  const app = resolve(name, { all: true }).then((rows) =>
    rows.map((x) => x.address),
  );
  const results = await Promise.allSettled([direct, app]);
  const [dns, apps] = results.map((result) => result.value || []);
  const match = (list, target) =>
    list.some((ip) => ipBytes(ip).equals(ipBytes(target)));
  const ok = expected
    ? match(dns, expected) && match(apps, expected)
    : dns.some((ip) => match(apps, ip));
  const [local, system] = results.map(
    (result) =>
      result.reason?.message || result.value.join(', ') || 'no addresses',
  );
  return { name, expected, local, system, ok };
}

export function checkPort(host, port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port });
    const timer = setTimeout(() => finish('timeout'), 3500);
    function finish(status) {
      clearTimeout(timer);
      socket.destroy();
      resolve({ port, status });
    }
    socket.once('connect', () => finish('connected'));
    socket.once('error', (error) => finish(error.code || 'failed'));
  });
}

export async function diagnose(state, host, port) {
  if (
    port !== undefined &&
    (!host || !Number.isInteger(+port) || +port < 1 || +port > 65535)
  )
    throw Error('Use hostman doctor HOST --port 1-65535');
  const { data } = state;
  const records = data.entries.filter((e) => e.enabled && data.groups[e.group]);
  const servers = (await readFile('/etc/resolv.conf', 'utf8').catch(() => ''))
    .split('\n')
    .map((line) => line.match(/^\s*nameserver\s+(\S+)/)?.[1])
    .filter(Boolean);
  const checks = [];
  if (host) {
    const name = domainToASCII(host.replace(/\.$/, '')).toLowerCase();
    checks.push(
      await checkHost(name, records.find((e) => e.host === name)?.ip),
    );
  } else {
    checks.push(await checkHost('check.hostman.internal', '127.0.0.1'));
    if (records.length)
      checks.push(await checkHost(records[0].host, records[0].ip));
  }
  const lines = [
    'System nameservers: ' + (servers.join(', ') || 'missing or unreadable'),
  ];
  for (const c of checks) {
    lines.push(
      c.name +
        (c.expected ? ' (expected ' + c.expected + ')' : '') +
        ' · ' +
        (c.ok ? 'match' : 'check failed'),
      '  Direct Hostman: ' + c.local,
      '  Linux apps: ' + c.system,
    );
    const route = data.proxy.routes.find((r) => r.host === c.name);
    if (route)
      lines.push(
        '  HTTP proxy: ' +
          (route.enabled && data.proxy.enabled ? 'configured' : 'disabled') +
          ' · http://' +
          c.name +
          (data.proxy.port === 80 ? '' : ':' + data.proxy.port) +
          '/',
      );
    if (host && (port !== undefined || route)) {
      c.tcp = await checkPort(c.name, Number(port ?? data.proxy.port));
      lines.push('  TCP ' + c.tcp.port + ' · ' + c.tcp.status);
    }
    if (c.name.endsWith('.local'))
      lines.push('  .local is reserved for mDNS. Prefer a .test hostname.');
  }
  if (servers.join() !== '127.0.0.1')
    lines.push(
      'System DNS priority is not exclusive. To opt in or repair it, run sudo hostman dns enable.',
    );
  lines.push(
    'If Linux resolves the name, check the service port, HTTP vs HTTPS, Chrome Secure DNS and proxy settings.',
  );
  return { lines, checks, servers };
}
