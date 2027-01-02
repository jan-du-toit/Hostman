import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { bridge, root, system } from './bridge.mjs';
export async function uninstall(flags={}){
  if(process.env.HOSTMAN_DATA_DIR||process.env.HOSTMAN_HOSTS_FILE)throw new Error('Uninstall is disabled with test path overrides.');
  if(!flags.yes){
    if(!process.stdin.isTTY)throw new Error('Run sudo hostman uninstall --yes.');
    const {createInterface}=await import('node:readline/promises');const rl=createInterface({input:process.stdin,output:process.stdout});
    try{if(!/^y(es)?$/i.test((await rl.question('Remove Hostman and restore system DNS? Hosts and backups are kept. [y/N] ')).trim()))return;}finally{rl.close();}
  }
  system(['check-admin']);if(flags['remove-hosts'])bridge('clear');
  const r=spawnSync('bash',[join(root,'../scripts/uninstall-linux.sh')],{stdio:'inherit'});
  if(r.error)throw r.error;if(r.status!==0)throw new Error('Uninstall stopped. Check the displayed error before retrying.');
}
