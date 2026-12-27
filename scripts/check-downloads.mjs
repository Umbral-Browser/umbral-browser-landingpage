import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code = fs.readFileSync('public/download.js', 'utf8');
const root = 'https://github.com/Umbral-Browser/umbral-browser/releases/';
const asset = (tag, name) => ({state:'uploaded', name, browser_download_url:root+'download/'+tag+'/'+name});
async function click(platform, release, opts={}) {
  let handler, calls=0, destination, busy=false;
  const anchor = {dataset:{umbralDownload:platform},getAttribute:()=>busy?'true':null,setAttribute:()=>{busy=true},removeAttribute:()=>{busy=false}};
  vm.runInNewContext(code, {
    document:{addEventListener:(type,fn)=>{assert.equal(type,'click');handler=fn;}},
    window:{location:{assign:url=>{ destination=url; }}},AbortSignal,
    fetch:async(url, init)=>{calls++;assert.equal(url,'https://api.github.com/repos/Umbral-Browser/umbral-browser/releases/latest');assert.equal(init.credentials,'omit');assert.equal(init.referrerPolicy,'no-referrer');if(opts.fail) throw new Error('offline');return {ok:!opts.badStatus,json:async()=>release};}
  });
  assert.equal(calls,0,'no network on page load');
  await handler({target:{closest:()=>anchor},button:0,preventDefault(){},...opts.event});
  assert.equal(busy,false);
  return {calls,destination};
}
const tag='v1.0.4';
const assets=[asset(tag,'Umbral-1.0.4-linux-x86_64.flatpak'),asset(tag,'Umbral-1.0.4-windows-x86_64.exe')];
const release={tag_name:tag,assets,draft:false,prerelease:false};
for (const [platform,index] of [['linux-flatpak',0],['windows-exe',1]]) assert.deepEqual(await click(platform,release),{calls:1,destination:assets[index].browser_download_url});
const future=asset('v1.2.3','Umbral-1.2.3-linux-x86_64.flatpak');
assert.equal((await click('linux-flatpak',{...release,tag_name:'v1.2.3',assets:[future]})).destination,future.browser_download_url);
const legacy=asset(tag,'umbral-windows-x86_64-installer.exe');
assert.equal((await click('windows-exe',{...release,assets:[legacy]})).destination,legacy.browser_download_url);
for (const [r,opts] of [[release,{fail:true}],[release,{badStatus:true}],[{...release,assets:[]},{}],[{...release,prerelease:true},{}],[{...release,assets:[{...assets[0],browser_download_url:'https://example.com/file'}]},{}],[{...release,assets:[assets[0],assets[0]]},{}]]) assert.equal((await click('linux-flatpak',r,opts)).destination,root+'latest');
assert.deepEqual(await click('linux-flatpak',release,{event:{ctrlKey:true}}),{calls:0,destination:undefined});
console.log('Download resolver: current and future assets, legacy filename, fallback, untrusted URL and no automatic network requests verified.');
