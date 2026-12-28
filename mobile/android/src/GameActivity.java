package games.finalarc.flight;

import android.app.Activity;
import android.os.Bundle;
import android.os.Build;
import android.webkit.*;
import android.net.Uri;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Network;
import android.content.Intent;
import android.content.ClipData;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.HapticFeedbackConstants;
import android.widget.Toast;
import android.widget.FrameLayout;
import android.util.Base64;
import org.json.JSONObject;
import java.util.Map;
import java.util.HashMap;
import java.io.File;
import java.io.FileOutputStream;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

public final class GameActivity extends Activity {
    static final String WEB_HOST = "appassets.androidplatform.net";
    static final String ROOT = "https://"+WEB_HOST+"/";
    private WebView web;
    private boolean loaded;
    private String nextMission="";
    private ConnectivityManager network;
    private final ConnectivityManager.NetworkCallback observer = new ConnectivityManager.NetworkCallback(){
        @Override public void onLost(Network n){ refreshNetwork(); }
        @Override public void onAvailable(Network n){ refreshNetwork(); }
    };
    private void refreshNetwork(){
        runOnUiThread(()->{
            NetworkCapabilities cap=network.getNetworkCapabilities(network.getActiveNetwork());
            if (web != null) web.setNetworkAvailable(cap!=null && cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET));
        });
    }
    private static boolean own(Uri uri) {
        return uri!=null && "https".equals(uri.getScheme()) && WEB_HOST.equals(uri.getAuthority());
    }
    static String mime(String name) {
        if (name.endsWith(".js")) return "application/javascript";
        if (name.endsWith(".woff2")) return "font/woff2";
        if (name.endsWith(".webp")) return "image/webp";
        if (name.endsWith(".json")) return "application/json";
        String m=MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(name));
        return m==null ? "application/octet-stream" : m;
    }
    private static WebResourceResponse refused() {
        return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
    }
    private void outside(Uri uri){
        if(uri==null || !("https".equals(uri.getScheme())||"mailto".equals(uri.getScheme())))return;
        try {
            startActivity(new Intent("mailto".equals(uri.getScheme())?Intent.ACTION_SENDTO:Intent.ACTION_VIEW,uri));
        } catch(Exception ex){ notice("Could not open this link."); }
    }
    private void notice(String text){
        runOnUiThread(()->Toast.makeText(this,text,Toast.LENGTH_SHORT).show());
    }
    private class LocalClient extends WebViewClient {
        @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
            if (view==web) loaded=false;
        }
        @Override public void onPageFinished(WebView view, String url) {
            if (view!=web || !own(Uri.parse(url))) return;
            loaded=true;
            deliverMission();
        }
        @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest request){
            if(!request.isForMainFrame())return true;
            if(own(request.getUrl()))return false;
            if(request.hasGesture())outside(request.getUrl());
            return true;
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest request){
            Uri u=request.getUrl();
            if(!own(u)){
                String host=u.getAuthority();
                boolean online="https".equals(u.getScheme()) &&
                    ("final-arc-landing-7f3a.ravi-dypcoe.workers.dev".equals(host) ||
                     "api.open-meteo.com".equals(host));
                return online && !request.isForMainFrame() ? null : refused();
            }
            String path=u.getPath();
            if(path==null || !path.startsWith("/"))return refused();
            String name=path.equals("/")?"index.html":path.substring(1);
            if(!name.matches("[A-Za-z0-9_.-]+") || name.startsWith("."))return refused();
            try {
                String m=mime(name);
                boolean text=m.startsWith("text/")||m.equals("application/javascript")||m.equals("application/json");
                Map<String,String> headers=new HashMap<>();
                headers.put("X-Content-Type-Options","nosniff");
                headers.put("Referrer-Policy","no-referrer");
                headers.put("Content-Security-Policy","frame-src 'none'; object-src 'none'; base-uri 'none'; script-src 'self' 'unsafe-inline' blob:; connect-src 'self' blob: data: https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev https://api.open-meteo.com");
                return new WebResourceResponse(m,text?"UTF-8":null,200,"OK",headers,getAssets().open("game/"+name));
            } catch(Exception ex) { return refused(); }
        }
        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail reason) {
            // A lost renderer must never receive subsequent pause, JS or network calls.
            if (view==web) {
                releaseBrowser();
                if (!isFinishing() && !isDestroyed()) recreate();
            }
            return true;
        }
    }
    public final class Host {
        @JavascriptInterface public void post(String body) {
            if(body==null || body.length()>7_000_000)return;
            try{
                JSONObject json=new JSONObject(body);
                String type=json.getString("type"),value=json.getString("value");
                if("haptic".equals(type)){
                    runOnUiThread(()->{
                        if(web!=null) web.performHapticFeedback("crash".equals(value)?HapticFeedbackConstants.LONG_PRESS:
                                    "warning".equals(value)?HapticFeedbackConstants.KEYBOARD_TAP:HapticFeedbackConstants.CONTEXT_CLICK);
                    });
                    return;
                }
                if("external".equals(type)){
                    if(value.length()<4096)runOnUiThread(()->outside(Uri.parse(value)));
                    return;
                }
                Intent intent = new Intent(Intent.ACTION_SEND);
                if("text".equals(type) && value.length()<=4096){
                    intent.setType("text/plain").putExtra(Intent.EXTRA_TEXT,value);
                } else if("card".equals(type) || "log".equals(type)){
                    boolean card="card".equals(type);
                    String filename="FinalArc-"+UUID.randomUUID()+(card?".png":".json");
                    File file=new File(getCacheDir(),filename);
                    byte[] bytes=card?Base64.decode(value,Base64.DEFAULT):value.getBytes(StandardCharsets.UTF_8);
                    if(card && (bytes.length<8 || bytes[0]!=(byte)0x89 || bytes[1]!=80 || bytes[2]!=78 || bytes[3]!=71))return;
                    try(FileOutputStream stream=new FileOutputStream(file)){stream.write(bytes);}
                    Uri uri=new Uri.Builder().scheme("content").authority(getPackageName()+".share").appendPath(filename).build();
                    intent.setType(card?"image/png":"application/json").putExtra(Intent.EXTRA_STREAM,uri);
                    intent.setClipData(ClipData.newRawUri("Final Arc",uri));
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } else return;
                runOnUiThread(()->{
                    try {startActivity(Intent.createChooser(intent,"Share Final Arc"));}
                    catch(Exception e){notice("No sharing app available.");}
                });
            } catch(Exception e){notice("Could not prepare the share sheet.");}
        }
    }
    // No arbitrary paths, parameters, web navigation or score data can come from a deep link.
    private static String mission(Intent intent) {
        if(intent==null || !Intent.ACTION_VIEW.equals(intent.getAction())) return "";
        String target=intent.getDataString();
        if(target==null || !target.matches("finalarcflight://mission/(carrier|crosswind|storm|wave|drop|turn|scan|glide|energy|qualify|emergency|gear|engine|brakes|flaps|reserve|reject|tower)")) return "";
        return target.substring(target.lastIndexOf('/')+1);
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String op=mission(intent);
        if(web!=null && !op.isEmpty()) {
            // During cold start native.js may not yet be registered. Keep the
            // latest validated request until module startup has completed.
            nextMission=op;
            deliverMission();
        }
    }
    private void deliverMission(){
        if(!loaded || nextMission.isEmpty() || web==null) return;
        String op=nextMission;
        nextMission="";
        web.evaluateJavascript("window.arcMission && window.arcMission("+JSONObject.quote(op)+")", null);
    }
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        web=new WebView(this);
        // Size the WebView's viewport to the usable area. Padding the WebView
        // itself leaves fixed-position controls under cutouts on some devices.
        FrameLayout surface=new FrameLayout(this);
        surface.setBackgroundColor(0xff091523);
        surface.addView(web,new FrameLayout.LayoutParams(-1,-1));
        setContentView(surface);
        web.setBackgroundColor(0xff091523);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            surface.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars()|
                    WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(i.left,i.top,i.right,i.bottom);
                return WindowInsets.CONSUMED;
            });
            surface.requestApplyInsets();
        }
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new LocalClient());
        web.addJavascriptInterface(new Host(),"FinalArcHost");
        network=getSystemService(ConnectivityManager.class);
        network.registerDefaultNetworkCallback(observer);
        refreshNetwork();
        if(Build.VERSION.SDK_INT>=33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::onBackPressed);
        String id=saved==null?mission(getIntent()):"";
        web.loadUrl(id.isEmpty()?ROOT:ROOT+"#"+id);
        File[] old=getCacheDir().listFiles();
        if(old!=null)for(File f:old)if(ScoreProvider.valid(f.getName()) && f.lastModified()<System.currentTimeMillis()-86400000L)f.delete();
    }
    @Override public void onBackPressed(){
        WebView current=web;
        if(current==null)return;
        current.evaluateJavascript("typeof window.arcBack==='function' && window.arcBack()",handled->{
            if(web!=current)return;
            if("true".equals(handled))return;
            if(web.canGoBack()) web.goBack();
            else moveTaskToBack(true);
        });
    }
    @Override protected void onPause() {
        if(web!=null){web.evaluateJavascript("window.dispatchEvent(new Event('blur'))",null);web.onPause();}
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if(web!=null)web.onResume();
    }
    @Override protected void onDestroy(){
        network.unregisterNetworkCallback(observer);
        releaseBrowser();
        super.onDestroy();
    }
    private void releaseBrowser(){
        WebView current=web;
        if(current==null)return;
        web=null;
        loaded=false;
        if(current.getParent() instanceof ViewGroup)
            ((ViewGroup)current.getParent()).removeView(current);
        current.destroy();
    }
}
