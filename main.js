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
