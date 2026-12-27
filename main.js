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
const r=await fetch(t.control,{method:'POST',headers:{'Content-Type':'text/xml; charset="utf-8"',SOAPACTION:`"${type}#${action}"`},body,signal:AbortSignal.timeout(15000)});
if(!r.ok)throw new Error('errore '+(tag(await r.text(),'errorCode')||r.status)+' su '+action)}
// Il PC fa da ponte fra il fornitore e la TV
const http=require('http'),{Readable}=require('stream');let source='',token='',server,asked=0;
const hls=u=>/\.m3u8/i.test(u);
const mime=u=>/\.mp4(\?|$)/i.test(u)?'video/mp4':/\.mkv(\?|$)/i.test(u)?'video/x-matroska':/\.avi(\?|$)/i.test(u)?'video/avi':'video/mpeg';
const features='DLNA.ORG_OP=01;DLNA.ORG_FLAGS=01700000000000000000000000000000';
async function serve(q,res){if(q.url!=='/'+token){res.writeHead(404);return res.end()}asked++;
const c=new AbortController();res.on('close',()=>c.abort());res.on('error',()=>{});
const head={'Content-Type':mime(source),'transferMode.dlna.org':'Streaming','contentFeatures.dlna.org':features};
try{if(hls(source)){res.writeHead(200,head);if(q.method!=='HEAD')await record(source,res,c.signal);return res.end()}
const r=await fetch(source,{headers:q.headers.range?{Range:q.headers.range}:{},signal:c.signal});
for(const h of['content-length','content-range','accept-ranges']){const v=r.headers.get(h);if(v)head[h]=v}
res.writeHead(r.status,head);if(q.method==='HEAD'){c.abort();return res.end()}
const body=Readable.fromWeb(r.body);body.on('error',()=>res.destroy());body.pipe(res)}catch{res.destroy()}}
async function bridge(u,tvHost){source=u;token=Math.random().toString(36).slice(2)+(mime(u)==='video/mp4'?'.mp4':mime(u)==='video/mpeg'?'.ts':'.mkv');
if(!server){server=http.createServer(serve);await new Promise(z=>server.listen(0,'0.0.0.0',z))}
const ip=await new Promise((ok,no)=>{const s=dgram.createSocket('udp4');s.on('error',no);s.connect(1900,tvHost,()=>{ok(s.address().address);s.close()})});
return `http://${ip}:${server.address().port}/${token}`}
ipcMain.handle('cast',async(_,i,u)=>{const t=tvs[i];if(!t)return{ok:false,err:'TV non trovata'};
try{await soap(t,'Stop','').catch(()=>{});if(!u){source=token='';return{ok:true}}
if(!/^https?:/i.test(u))return{ok:false,err:'indirizzo non http'};asked=0;
const local=await bridge(u,new URL(t.control).hostname);
const didl=`<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"><item id="0" parentID="-1" restricted="1"><dc:title>SirJoe TV</dc:title><upnp:class>object.item.videoItem</upnp:class><res protocolInfo="http-get:*:${mime(u)}:${features}">${local}</res></item></DIDL-Lite>`;
await soap(t,'SetAVTransportURI',`<CurrentURI>${local}</CurrentURI><CurrentURIMetaData>${xml(didl)}</CurrentURIMetaData>`);
await soap(t,'Play','<Speed>1</Speed>');return{ok:true}}
catch(e){return{ok:false,err:e.message+', richieste della TV al PC: '+asked}}});
