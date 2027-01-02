import test from 'node:test';
import assert from 'node:assert/strict';
import { options, format } from '../lib/log.mjs';
const entry = {
  __REALTIME_TIMESTAMP: '1730000000000000',
  _SYSTEMD_UNIT: 'hostman-dashboard.service',
  MESSAGE: 'Started Hostman',
  PRIORITY: '6',
};
test('log flags, structured payloads, lifecycle filters and journal errors', () => {
  assert.ok(options(['-full', '-json', '-tail']).has('tail'));
  assert.throws(() => options(['-bad']));
  assert.deepEqual(
    JSON.parse(format(entry, options(['-full', '-json']))).journal,
    entry,
  );
  assert.ok(format(entry, options(['-verbose'])).includes('PRIORITY'));
  assert.ok(format(entry, options(['-start'])));
  assert.equal(format(entry, options(['-stop'])), undefined);
  assert.ok(
    format({ ...entry, MESSAGE: 'Stopped Hostman' }, options(['-stop'])),
  );
  assert.ok(
    format(
      { ...entry, MESSAGE: 'Scheduled restart job' },
      options(['-restart']),
    ),
  );
  assert.ok(format({ ...entry, PRIORITY: '3' }, options(['-error'])));
  const failed = {
    ...entry,
    MESSAGE: JSON.stringify({
      event: 'login',
      message: 'Dashboard login denied',
      level: 'error',
    }),
  };
  for (const f of ['-error', '-login'])
    assert.equal(
      JSON.parse(format(failed, options([f, '-json']))).event,
      'login',
    );
  assert.equal(format(failed, options(['-start', '-stop'])), undefined);
});
