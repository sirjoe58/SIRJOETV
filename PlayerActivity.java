package it.sirjoe.tv;
import android.app.*;import android.os.*;import android.view.*;import android.widget.*;import android.net.Uri;
import org.videolan.libvlc.*;import org.videolan.libvlc.util.VLCVideoLayout;
import org.json.*;import java.io.*;import java.net.*;import java.util.*;
public class PlayerActivity extends Activity{
 static String list;static int index;static final List<String[]> seen=new ArrayList<>();static volatile Thread rec;
 LibVLC vlc;MediaPlayer p;JSONArray a;int shape;
 protected void onCreate(Bundle s){super.onCreate(s);getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  try{a=new JSONArray(list);}catch(Exception e){finish();return;}
  VLCVideoLayout v=new VLCVideoLayout(this);setContentView(v);
  vlc=new LibVLC(this,new ArrayList<>(Arrays.asList("--network-caching=2000","--http-reconnect")));p=new MediaPlayer(vlc);p.attachViews(v,null,true,false);
  p.setEventListener(e->{if(e.type==MediaPlayer.Event.EncounteredError)say("Flusso non riproducibile");});
  v.setOnClickListener(x->menu());open();}
 JSONObject item(){return a.optJSONObject(index);}
 void say(String t){Toast.makeText(this,t,Toast.LENGTH_LONG).show();}
 void open(){JSONObject o=item();p.stop();Media m=new Media(vlc,Uri.parse(o.optString("u")));m.setHWDecoderEnabled(true,false);
  if(!o.optBoolean("live")&&o.optDouble("p",0)>0)m.addOption(":start-time="+(long)o.optDouble("p",0));p.setMedia(m);m.release();p.play();say(o.optString("n"));}
 void save(){JSONObject o=item();boolean live=o.optBoolean("live");long t=p.getTime()/1000,d=p.getLength()/1000;if(!live&&t<=0)return;try{if(!live)o.put("p",t);}catch(Exception e){}
  seen.add(new String[]{o.optString("u"),""+Math.max(t,0),""+(live||d<0?0:d)});}
 public boolean dispatchKeyEvent(KeyEvent e){int k=e.getKeyCode();boolean down=e.getAction()==KeyEvent.ACTION_DOWN;
  if(k==KeyEvent.KEYCODE_BACK||k==KeyEvent.KEYCODE_VOLUME_UP||k==KeyEvent.KEYCODE_VOLUME_DOWN)return super.dispatchKeyEvent(e);
  if(!down)return true;
  if(k==KeyEvent.KEYCODE_DPAD_CENTER||k==KeyEvent.KEYCODE_ENTER||k==KeyEvent.KEYCODE_MENU)menu();
  else if(k==KeyEvent.KEYCODE_DPAD_UP||k==KeyEvent.KEYCODE_CHANNEL_UP)zap(1);
  else if(k==KeyEvent.KEYCODE_DPAD_DOWN||k==KeyEvent.KEYCODE_CHANNEL_DOWN)zap(-1);
  else if(k==KeyEvent.KEYCODE_DPAD_RIGHT||k==KeyEvent.KEYCODE_MEDIA_FAST_FORWARD)p.setTime(p.getTime()+30000);
  else if(k==KeyEvent.KEYCODE_DPAD_LEFT||k==KeyEvent.KEYCODE_MEDIA_REWIND)p.setTime(Math.max(0,p.getTime()-30000));
  else if(k==KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)pause();
  return true;}
 void zap(int step){save();index=(index+step+a.length())%a.length();open();}
 void pause(){if(p.isPlaying())p.pause();else p.play();}
 void menu(){String[] m={"Pausa / Riprendi","Audio","Sottotitoli","Formato immagine",rec==null?"Registra":"Ferma registrazione"};
  new AlertDialog.Builder(this).setTitle(item().optString("n")).setItems(m,(d,i)->{
   if(i==0)pause();else if(i==1)tracks(true);else if(i==2)tracks(false);
   else if(i==3){shape=(shape+1)%3;p.setAspectRatio(new String[]{null,"16:9","4:3"}[shape]);}else record();}).show();}
 void tracks(boolean audio){MediaPlayer.TrackDescription[] t=audio?p.getAudioTracks():p.getSpuTracks();if(t==null){say("Nessuna traccia disponibile");return;}
  String[] n=new String[t.length];for(int i=0;i<t.length;i++)n[i]=t[i].name;
  new AlertDialog.Builder(this).setItems(n,(d,i)->{if(audio)p.setAudioTrack(t[i].id);else p.setSpuTrack(t[i].id);}).show();}
 void record(){if(rec!=null){rec.interrupt();rec=null;return;}
  String u=item().optString("u");File file=new File(getExternalFilesDir(Environment.DIRECTORY_MOVIES),"rec_"+System.currentTimeMillis()+".ts");
  rec=new Thread(()->capture(u,file));rec.start();say(file.getPath());}
 static void capture(String u,File file){Thread me=Thread.currentThread();Set<String> done=new HashSet<>();
  try(OutputStream out=new FileOutputStream(file)){
   if(!u.contains(".m3u8")){copy(u,out);return;}
   while(!me.isInterrupted()){ByteArrayOutputStream m=new ByteArrayOutputStream();copy(u,m);String t=m.toString("UTF-8");if(t.matches("(?s).*#EXT-X-KEY:METHOD=(?!NONE).*"))return;
    boolean master=t.contains("#EXT-X-STREAM-INF");
    for(String l:t.split("\n")){l=l.trim();if(l.isEmpty()||l.startsWith("#"))continue;String s=new URL(new URL(u),l).toString();if(master){u=s;break;}if(done.add(s))copy(s,out);}
    if(t.contains("#EXT-X-ENDLIST"))return;if(!master)Thread.sleep(3000);}
  }catch(Exception e){}}
 static void copy(String u,OutputStream out)throws IOException{URLConnection c=new URL(u).openConnection();c.setConnectTimeout(15000);c.setReadTimeout(15000);
  try(InputStream in=c.getInputStream()){byte[] buf=new byte[65536];for(int n;!Thread.currentThread().isInterrupted()&&(n=in.read(buf))>0;)out.write(buf,0,n);}}
 protected void onStop(){super.onStop();if(p!=null){save();p.stop();finish();}}
 protected void onDestroy(){super.onDestroy();if(p!=null){p.detachViews();p.release();vlc.release();}}
}
