package it.sirjoe.tv;
import android.app.*;import android.os.*;import android.webkit.*;import android.net.Uri;import android.content.Intent;
public class MainActivity extends Activity{
 WebView w;ValueCallback<Uri[]> cb;
 protected void onCreate(Bundle b){super.onCreate(b);w=new WebView(this);setContentView(w);
  WebSettings s=w.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setDatabaseEnabled(true);s.setAllowFileAccess(true);s.setAllowUniversalAccessFromFileURLs(true);s.setMediaPlaybackRequiresUserGesture(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
  w.setWebChromeClient(new WebChromeClient(){public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> c,FileChooserParams p){cb=c;try{startActivityForResult(p.createIntent(),1);}catch(Exception e){cb=null;return false;}return true;}});
  w.addJavascriptInterface(this,"Android");w.loadUrl("file:///android_asset/index.html");}
 @JavascriptInterface public void play(String json,int i){PlayerActivity.list=json;PlayerActivity.index=i;startActivity(new Intent(this,PlayerActivity.class));}
 protected void onResume(){super.onResume();for(String[] p:PlayerActivity.seen)w.evaluateJavascript("watched("+org.json.JSONObject.quote(p[0])+","+p[1]+","+p[2]+")",null);PlayerActivity.seen.clear();}
 @JavascriptInterface public void download(String u,String n){DownloadManager.Request r=new DownloadManager.Request(Uri.parse(u));r.setDestinationInExternalFilesDir(this,Environment.DIRECTORY_MOVIES,n);r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);((DownloadManager)getSystemService(DOWNLOAD_SERVICE)).enqueue(r);}
 protected void onActivityResult(int q,int r,Intent d){if(cb!=null){cb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r,d));cb=null;}}
 public void onBackPressed(){w.evaluateJavascript("back()",v->{if(!"true".equals(v))finish();});}
}
