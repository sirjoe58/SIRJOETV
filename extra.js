let hidden=S('hidden',[]),dur=S('dur',{}),unlocked=false,marking=false,epg={};
const head=document.createElement('header');document.querySelector('main').before(head);
const field=(ph,type)=>{const i=document.createElement('input');i.placeholder=ph;i.type=type||'text';head.append(i);return i};
const lists=document.createElement('select');head.append(lists);
function fill(){const l=S('lists',[]);lists.innerHTML='';lists.add(new Option('Liste salvate',''));l.forEach(u=>lists.add(new Option(u.replace(/^https?:\/\//,'').split(/[/?]/)[0]+' ('+(lists.length)+')',u)))}
lists.onchange=()=>{if(lists.value){$('url').value=lists.value;load(lists.value)}};
const load1=load;load=async u=>{await load1(u);if(S('url','')==u){W('lists',[...new Set([...S('lists',[]),u])]);fill()}};
const guide=field('Indirizzo guida TV (XMLTV)');guide.value=S('epg','');
async function loadEpg(){const u=guide.value.trim();if(!u)return;try{const r=await fetch(u);let t=/\.gz(\?|$)/.test(u)?await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text():await r.text();
const time=s=>Date.parse(s.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\s*([+-]\d\d)?(\d\d)?.*/,(m,y,M,d,h,n,x,z,w)=>`${y}-${M}-${d}T${h}:${n}:${x}${z?z+':'+w:'Z'}`));
epg={};for(const p of new DOMParser().parseFromString(t,'text/xml').querySelectorAll('programme'))(epg[p.getAttribute('channel')]??=[]).push([time(p.getAttribute('start')),time(p.getAttribute('stop')),p.querySelector('title')?.textContent||'']);W('epg',u);draw(1)}catch(e){$('msg').textContent='Guida TV non caricata. Controlla l’indirizzo.'}}
function onAir(c){const l=epg[c.id]||[],t=Date.now(),i=l.findIndex(p=>p[0]<=t&&t<p[1]);return i<0?'':'Ora: '+l[i][2]+(l[i+1]?' / Dopo: '+l[i+1][2]:'')}
btn(head,'Carica guida',loadEpg);
const pin=field('PIN','password');
function okPin(){if(!pin.value){$('msg').textContent='Scrivi prima il PIN.';return false}if(!S('pin',''))W('pin',pin.value);if(pin.value!=S('pin','')){$('msg').textContent='PIN errato.';return false}pin.value='';return true}
btn(head,'Nascondi / mostra gruppo',()=>{if(!group){$('msg').textContent='Scegli prima un gruppo.'}else if(okPin()){hidden=hidden.includes(group)?hidden.filter(g=>g!=group):[...hidden,group];W('hidden',hidden);group='';draw()}});
btn(head,'Sblocca / blocca',()=>{if(unlocked||okPin()){unlocked=!unlocked;group='';draw()}});
const mk=btn(head,'Segna preferiti',()=>{marking=!marking;mk.className=marking?'on':''});
function extra(b,s,c){const g=onAir(c);if(fav.includes(c.url))s.textContent='★ '+s.textContent;if(g){b.title=g;s.textContent+=' | '+g.split(' / ')[0]}if(pos[c.url]&&dur[c.url]){const p=document.createElement('progress');p.max=dur[c.url];p.value=pos[c.url];p.style.width='100%';b.append(p)}}
window.watched=(u,p,d)=>{rec=[u,...rec.filter(x=>x!=u)].slice(0,30);W('rec',rec);if(d>0){if(p>d*.95)delete pos[u];else pos[u]=p;dur[u]=d;W('pos',pos);W('dur',dur)}draw(1)};
const play1=play,bar1=bar;
play=i=>{if(!window.Android)return play1(i);const n=list.length;i=(i+n)%n;const from=Math.max(0,i-100);
Android.play(JSON.stringify(list.slice(from,i+100).map(c=>({u:c.url,n:c.name+(onAir(c)?' | '+onAir(c):''),live:c.type=='Diretta',p:pos[c.url]||0}))),i-from)};
let recording=false;
bar=()=>{bar1();const c=list[cur],b=$('bar');b.querySelector('span').textContent=c.name+' '+onAir(c);if(!window.desk)return;
if(c.type=='Diretta')btn(b,recording?'Ferma registrazione':'Registra',async()=>{recording=await desk.record(recording?'':c.url,c.name);bar()},recording);
btn(b,'Apri in VLC',async()=>{if(await desk.vlc(c.url))stop();else note('VLC non trovato: installalo e riprova.')})};
$('v').addEventListener('timeupdate',()=>{const c=list[cur],d=$('v').duration;if(c&&c.type!='Diretta'&&isFinite(d))dur[c.url]=d,W('dur',dur)});
addEventListener('keydown',e=>{if($('pl').style.display=='flex'&&(e.key=='PageUp'||e.key=='PageDown')){e.preventDefault();play(cur+(e.key=='PageUp'?1:-1))}});
fill();loadEpg();

// Trasmetti alla TV (solo Windows)
let tvOn=-1,tvNames=[];
const bar2=bar;
bar=()=>{bar2();if(!window.desk)return;const b=$('bar'),c=list[cur];
btn(b,'Trasmetti alla TV',async()=>{note('Cerco le TV in rete…');const r=await desk.scan(S('tvip',''));tvNames=r.names;bar();if(!tvNames.length)note('Nessuna TV trovata (risposte dalla rete: '+r.answers+').')});
tvNames.forEach((n,i)=>btn(b,n,async()=>{stop();note('Invio a '+n+'…');const r=await desk.cast(i,c.url);if(r.ok){tvOn=i;bar();note('In riproduzione su '+n)}else note(n+' non ha accettato: '+r.err)},i==tvOn));
if(tvOn>=0)btn(b,'Ferma sulla TV',async()=>{await desk.cast(tvOn,'');tvOn=-1;play(cur)})};
const play2=play;
play=i=>{play2(i);if(window.desk&&tvOn>=0){const c=list[cur];stop();desk.cast(tvOn,c.url).then(r=>note(r.ok?c.name+' sulla TV':'La TV non ha accettato: '+r.err))}};
if(window.desk){const ip=field('IP della TV (facoltativo)');ip.value=S('tvip','');ip.oninput=()=>W('tvip',ip.value.trim())}

// FFmpeg su Windows: subentra quando il motore normale non ce la fa
if(window.desk){let mode=0,start=0,timer,job=0;
async function viaFF(m){clearTimeout(timer);const c=list[cur],v=$('v'),n=++job;mode=m;v.onerror=null;stop();start=c.type=='Diretta'?0:Math.floor(pos[c.url]||0);
const u=await desk.ff(c.url,m,start);if(n!=job||!u||$('pl').style.display!='flex')return;
ts=mpegts.createPlayer({type:'mpegts',isLive:true,url:u});ts.attachMediaElement(v);ts.load();v.play().catch(()=>{});bar();note('Motore FFmpeg'+(m==2?' (conversione)':''));watch()}
function watch(){clearTimeout(timer);const n=job;timer=setTimeout(()=>{const v=$('v');if(n!=job||$('pl').style.display!='flex')return;
if(v.readyState<2||!v.videoWidth){if(mode<2)viaFF(mode+1);else note('Questo canale non si apre: può essere spento o protetto.')}},mode?15000:10000)}
const play3=play;play=i=>{job++;mode=0;start=0;play3(i);if(tvOn>=0)return;const c=list[cur];
if(!/^https?:/i.test(c.url))return viaFF(1);$('v').onerror=()=>viaFF(1);watch()};
const bar3=bar;bar=()=>{bar3();btn($('bar'),'Converti (FFmpeg)',()=>viaFF(2))};
const close1=close;close=()=>{job++;clearTimeout(timer);close1()};
setInterval(()=>{const c=list[cur],v=$('v');if(mode&&start&&c&&c.type!='Diretta'&&v.currentTime>10){pos[c.url]=start+v.currentTime;W('pos',pos)}},5000)}
