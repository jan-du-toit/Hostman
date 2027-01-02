import test from 'node:test';
import assert from 'node:assert/strict';
import {compareVersions} from '../lib/update.mjs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {root,python} from '../lib/bridge.mjs';
test('version comparison rejects malformed release versions',()=>{
  assert.equal(compareVersions('2.0.0','1.2.0'),1);assert.equal(compareVersions('v2.0.0','2.0.0'),0);assert.equal(compareVersions('2.0.0','2.1.0'),-1);assert.throws(()=>compareVersions('2.foo.0','2.0.0'),/x.y.z/);
});
test('release extraction, Linux branch selection and installation rollback',()=>{
  const py=python();const r=spawnSync(py.exe,[...py.args,join(root,'test/release_test.py')],{encoding:'utf8',maxBuffer:4*1024*1024});assert.equal(r.status,0,r.stdout+'\n'+r.stderr);
});
