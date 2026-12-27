package it.sirjoe.tv;
import android.app.Activity;import android.os.*;import android.view.*;import android.widget.*;
import androidx.media3.common.*;import androidx.media3.exoplayer.ExoPlayer;import androidx.media3.ui.PlayerView;
import org.json.*;import java.io.*;import java.net.*;import java.util.*;
public class PlayerActivity extends Activity{
 static String list;static int index;static final List<String[]> seen=new ArrayList<>();static volatile Thread rec;
 ExoPlayer p;PlayerView v;JSONArray a;Button b;
 protected void onCreate(Bundle s){super.onCreate(s);getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  try{a=new JSONArray(list);}catch(Exception e){finish();return;}
  FrameLayout f=new FrameLayout(this);v=new PlayerView(this);p=new ExoPlayer.Builder(this).build();v.setPlayer(p);v.setShowSubtitleButton(true);f.addView(v);
  b=new Button(this);f.addView(b,new FrameLayout.LayoutParams(-2,-2,Gravity.TOP|Gravity.END));setContentView(f);
  b.setOnClickListener(x->record());v.setControllerVisibilityListener((PlayerView.ControllerVisibilityListener)vis->b.setVisibility(vis==0&&item().optBoolean("live")?View.VISIBLE:View.GONE));
  p.addListener(new Player.Listener(){public void onPlayerError(PlaybackException e){Toast.makeText(PlayerActivity.this,"Flusso non riproducibile",Toast.LENGTH_LONG).show();}});open();}
 JSONObject item(){return a.optJSONObject(index);}
 void open(){JSONObject o=item();p.setMediaItem(MediaItem.fromUri(o.optString("u")));if(!o.optBoolean("live"))p.seekTo((long)(o.optDouble("p",0)*1000));p.prepare();p.play();b.setText(rec==null?"Registra":"Ferma registrazione");Toast.makeText(this,o.optString("n"),Toast.LENGTH_LONG).show();}
 void save(){JSONObject o=item();long d=p.getDuration(),t=p.getCurrentPosition();try{if(!o.optBoolean("live"))o.put("p",t/1000.0);}catch(Exception e){}
  seen.add(new String[]{o.optString("u"),""+t/1000,""+(o.optBoolean("live")||d<0?0:d/1000)});}
 public boolean dispatchKeyEvent(KeyEvent e){int k=e.getKeyCode(),step=0;boolean hidden=!v.isControllerFullyVisible();
  if(k==KeyEvent.KEYCODE_CHANNEL_UP||hidden&&k==KeyEvent.KEYCODE_DPAD_UP)step=1;if(k==KeyEvent.KEYCODE_CHANNEL_DOWN||hidden&&k==KeyEvent.KEYCODE_DPAD_DOWN)step=-1;
  if(step!=0){if(e.getAction()==KeyEvent.ACTION_DOWN){save();index=(index+step+a.length())%a.length();open();}return true;}
  if(k!=KeyEvent.KEYCODE_BACK&&hidden){if(e.getAction()==KeyEvent.ACTION_DOWN)v.showController();return true;}
  return super.dispatchKeyEvent(e);}
 void record(){if(rec!=null){rec.interrupt();rec=null;b.setText("Registra");return;}
  String u=item().optString("u");File file=new File(getExternalFilesDir(Environment.DIRECTORY_MOVIES),"rec_"+System.currentTimeMillis()+".ts");
  rec=new Thread(()->capture(u,file));rec.start();b.setText("Ferma registrazione");Toast.makeText(this,file.getPath(),Toast.LENGTH_LONG).show();}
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
 protected void onStop(){super.onStop();if(p!=null){save();p.pause();finish();}}
 protected void onDestroy(){super.onDestroy();if(p!=null)p.release();}
}
