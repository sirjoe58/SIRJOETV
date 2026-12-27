const{app,BrowserWindow,ipcMain}=require('electron'),path=require('path');
app.whenReady().then(()=>{const w=new BrowserWindow({width:1280,height:800,autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.js'),webSecurity:false}});
w.loadFile(path.join(__dirname,'web/index.html'));ipcMain.on('dl',(_,u,n)=>{w.webContents.session.once('will-download',(e,i)=>i.setSaveDialogOptions({defaultPath:n}));w.webContents.downloadURL(u)})});
app.on('window-all-closed',()=>app.quit());
const fs=require('fs'),{spawn}=require('child_process');let stopper;
ipcMain.handle('vlc',(_,u)=>{const exe=['ProgramFiles','ProgramFiles(x86)'].map(k=>path.join(process.env[k]||'','VideoLAN/VLC/vlc.exe')).find(fs.existsSync);if(!exe||!/^(https?|rtsp|rtmp|udp):/i.test(u))return false;spawn(exe,[u],{detached:true,stdio:'ignore'}).unref();return true});
ipcMain.handle('rec',(_,u,n)=>{stopper?.abort();stopper=null;if(!u)return false;const c=stopper=new AbortController();
const file=path.join(app.getPath('videos'),n.replace(/[^\w .-]/g,'_')+'_'+Date.now()+'.ts'),out=fs.createWriteStream(file);
record(u,out,c.signal).catch(()=>{}).finally(()=>out.end());return true});
async function record(u,out,signal){const get=async x=>{const r=await fetch(x,{signal});if(!r.ok)throw r.status;return r};
if(!/\.m3u8/i.test(u)){for await(const d of (await get(u)).body)out.write(d);return}
const done=new Set();while(!signal.aborted){const r=await get(u),t=await r.text(),L=t.split('\n').map(x=>x.trim()).filter(x=>x),urls=L.filter(x=>x[0]!='#').map(x=>new URL(x,r.url).href);
if(t.includes('#EXT-X-STREAM-INF')){u=urls[0];continue}if(/#EXT-X-KEY:METHOD=(?!NONE)/.test(t))return;
for(const s of urls)if(!done.has(s)){done.add(s);out.write(Buffer.from(await(await get(s)).arrayBuffer()))}
if(t.includes('#EXT-X-ENDLIST'))return;await new Promise(z=>setTimeout(z,3000))}}

// Trasmissione alla TV (DLNA)
const dgram=require('dgram'),os=require('os');let tvs=[];
const xml=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const tag=(s,t)=>(s.match(new RegExp('<'+t+'>\\s*([^<]*?)\\s*</'+t+'>'))||[])[1];
ipcMain.handle('scan',async(_,ip)=>{ip=/^(\d{1,3}\.){3}\d{1,3}$/.test(ip||'')?ip:'';const found=new Set(),socks=[];
const msgs=['urn:schemas-upnp-org:service:AVTransport:1','urn:schemas-upnp-org:device:MediaRenderer:1','ssdp:all'].map(st=>Buffer.from('M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: '+st+'\r\n\r\n'));
for(const n of Object.values(os.networkInterfaces()).flat())if(n.family==='IPv4'&&!n.internal){const s=dgram.createSocket('udp4');socks.push(s);s.on('error',()=>{});
s.on('message',m=>{const l=String(m).match(/^location:\s*(\S+)/im);if(l)found.add(l[1])});s.bind(0,n.address,()=>{try{s.setMulticastInterface(n.address);s.setMulticastTTL(4)}catch{}const send=()=>msgs.forEach(x=>{s.send(x,1900,'239.255.255.250',()=>{});if(ip)s.send(x,1900,ip,()=>{})});send();setTimeout(()=>{try{send()}catch{}},1000)})}
await new Promise(r=>setTimeout(r,5000));socks.forEach(s=>s.close());
const answers=found.size;if(ip)found.add('http://'+ip+':55000/dmr/ddd.xml');
const list=await Promise.all([...found].map(async u=>{try{const d=await(await fetch(u,{signal:AbortSignal.timeout(3000)})).text();
const sv=(d.match(/<service>[\s\S]*?<\/service>/g)||[]).find(x=>x.includes(':AVTransport:'));if(!sv)return null;
return{name:tag(d,'friendlyName')||'TV',control:new URL(tag(sv,'controlURL'),tag(d,'URLBase')||u).href}}catch{return null}}));
tvs=[...new Map(list.filter(x=>x).map(t=>[t.control,t])).values()];return{names:tvs.map(t=>t.name),answers}});
async function soap(t,action,args){const type='urn:schemas-upnp-org:service:AVTransport:1';
const body=`<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="${type}"><InstanceID>0</InstanceID>${args}</u:${action}></s:Body></s:Envelope>`;
const r=await fetch(t.control,{method:'POST',headers:{'Content-Type':'text/xml; charset="utf-8"',SOAPACTION:`"${type}#${action}"`},body,signal:AbortSignal.timeout(8000)});if(!r.ok)throw r.status}
ipcMain.handle('cast',async(_,i,u)=>{const t=tvs[i];if(!t)return false;try{await soap(t,'Stop','').catch(()=>{});
if(u){await soap(t,'SetAVTransportURI',`<CurrentURI>${xml(u)}</CurrentURI><CurrentURIMetaData></CurrentURIMetaData>`);await soap(t,'Play','<Speed>1</Speed>')}return true}catch{return false}});
