import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { root, python } from './bridge.mjs';
export function compareVersions(a,b){
  const parse=v=>{if(!/^v?\d+\.\d+\.\d+$/.test(v))throw new Error('Version must be x.y.z.');return v.replace(/^v/,'').split('.').map(Number);};
  const aa=parse(a),bb=parse(b);for(let i=0;i<3;i++)if(aa[i]!==bb[i])return Math.sign(aa[i]-bb[i]);return 0;
}
export async function latestRelease(){
  const p=python();const r=spawnSync(p.exe,[...p.args,join(root,'../installer/linux-installer.run'),'--release-info'],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  if(r.error)throw r.error;const result=JSON.parse(r.stdout.trim());if(r.status!==0)throw new Error(result.text||r.stderr||'Release lookup failed.');return result;
}
export async function update(flags={}){
  if(flags.ref)throw new Error('Updates use the latest stable release on the linux branch.');
  if(process.env.HOSTMAN_DATA_DIR||process.env.HOSTMAN_HOSTS_FILE)throw new Error('Run the Linux installer first; updates are disabled with test path overrides.');
  const {readFile,realpath}=await import('node:fs/promises');const source=await realpath(root);
  if(!flags.check&&!source.startsWith('/opt/hostman/releases/'))throw new Error('Run the Linux installer first. Source checkouts are never overwritten.');
  const installed=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
  console.log('Checking releases on the linux branch…');const {release,asset}=await latestRelease();
  console.log('Installed: '+installed.version+'\nLatest Linux release: '+release.tag_name+'\nPackage: '+asset.name);
  if(flags.check)return;
  if(compareVersions(release.tag_name,installed.version)<=0){console.log('Hostman is up to date.');return;}
  if(!flags.yes){
    const p=python();const r=spawnSync(p.exe,[...p.args,join(root,'../installer/linux-installer.run')],{stdio:'inherit'});
    if(r.error)throw r.error;if(r.status!==0)throw new Error('Installer did not complete.');return;
  }
  if(process.getuid()!==0)throw new Error('Run sudo hostman update --yes, or open the graphical installer.');
  const {mkdtemp,copyFile,rm}=await import('node:fs/promises');const {tmpdir}=await import('node:os');
  const dir=await mkdtemp(join(tmpdir(),'hostman-update-'));
  try{const script=join(dir,'linux-installer.run');await copyFile(join(root,'../installer/linux-installer.run'),script);const p=python();const r=spawnSync(p.exe,[...p.args,script,'--headless'],{stdio:'inherit'});if(r.error)throw r.error;if(r.status!==0)throw new Error('Update did not complete.');}
  finally{await rm(dir,{force:true,recursive:true});}
}
