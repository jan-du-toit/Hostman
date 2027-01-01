import { createInterface } from 'node:readline';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { python, root } from './bridge.mjs';

const cache = new Map();
const inFlight = new Map();
export function hosting(request, notify) {
  // Share expensive polls and serialize actions for each service in this dashboard.
  const {action,id,stats} = request;
  if (!['state','install','start','stop','restart','delete','preferences'].includes(action)) return invoke(request);
  const key = action === 'state' ? 'poll:'+Boolean(stats) : 'service:'+id;
  if (inFlight.has(key)) {
    if (action === 'state') return inFlight.get(key);
    throw new Error('A service action is already in progress.');
  }
  const task = invoke(request, notify).finally(()=>inFlight.delete(key));
  inFlight.set(key,task);
  return task;
}

function invoke(request, notify) {
  const cacheKey = request.action === 'catalog' ? 'catalog' :
    ['details','logo'].includes(request.action) ? request.action+':'+request.id : null;
  const cached = cache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.promise;
  const runtime = python();
  const promise = new Promise((resolve, reject) => {
    const args = [...runtime.args, '-B', join(root, 'python', 'hosting.py')];
    const child = execFile(runtime.exe, args, {timeout:1100000, windowsHide:true, env:{...process.env,PYTHONUTF8:'1'}},
      (error, output, stderr) => {
        try {
          const result = JSON.parse(output.trim().split('\n').at(-1));
          if (error || result.failure) throw new Error(result.failure || 'Hosting command failed.');
          resolve(result);
        } catch (e) {
          if (cacheKey) cache.delete(cacheKey);
          reject(stderr ? new Error(stderr.slice(-500)) : e);
        }
      });
    if (notify) {
      createInterface({input:child.stdout}).on('line',line=>{
        try {
          const {progress}=JSON.parse(line);
          if(progress)notify(progress);
        } catch (error) { reject(error); }
      });
    }
    child.stdin.on('error', reject);
    child.stdin.end(JSON.stringify(request));
  });
  if (cacheKey) cache.set(cacheKey, {promise, expires:Date.now()+300000});
  return promise;
}
