package games.finalarc.flight;
import android.content.Intent;
import android.net.Uri;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.view.WindowInsets;
import android.graphics.Insets;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.webkit.WebSettings;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.os.Build;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.database.Cursor;
import android.os.ParcelFileDescriptor;
import android.content.Context;
import org.robolectric.RuntimeEnvironment;
import java.util.Collections;
import java.util.Map;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=36)
public class HostChecks {
    private final String[] codes={"carrier","crosswind","storm","drop","turn","glide","scan","energy","qualify","emergency","gear","engine","brakes","flaps","reserve","reject","tower","wave"};
    private Intent link(String code){
        return new Intent(Intent.ACTION_VIEW,Uri.parse("finalarcflight://mission/"+code)).addCategory(Intent.CATEGORY_BROWSABLE);
    }
    private ActivityController<GameActivity> open(String code){
        return Robolectric.buildActivity(GameActivity.class,link(code)).setup();
    }
    private WebView web(GameActivity activity){
        ViewGroup content=activity.findViewById(android.R.id.content);
        FrameLayout panel=(FrameLayout)content.getChildAt(0);
        return (WebView)panel.getChildAt(0);
    }
    @Test public void earlyWarmIntentDeliveredAfterPageFinishes(){
        try(ActivityController<GameActivity> c=open("storm")){
            WebView w=web(c.get());
            assertEquals(GameActivity.ROOT+"#storm",shadowOf(w).getLastLoadedUrl());
            c.get().onNewIntent(link("qualify"));
            w.getWebViewClient().onPageFinished(w,GameActivity.ROOT);
            assertTrue(shadowOf(w).getLastEvaluatedJavascript().contains("qualify"));
        }
    }
    @Test public void manifestResolvesOnlyKnownOperations(){
        Context ctx=RuntimeEnvironment.getApplication();
        PackageManager pm=ctx.getPackageManager();
        assertEquals("games.finalarc.flight",ctx.getPackageName());
        assertEquals(36,Build.VERSION.SDK_INT);
        assertEquals(36,ctx.getApplicationInfo().targetSdkVersion);
        for(String code:codes){
            ResolveInfo r=pm.resolveActivity(link(code),PackageManager.MATCH_DEFAULT_ONLY);
            assertNotNull(code,r);
            assertEquals(GameActivity.class.getName(),r.activityInfo.name);
        }
        assertNull(pm.resolveActivity(link("unknown"),PackageManager.MATCH_DEFAULT_ONLY));
    }
    @Test public void allColdAndWarmLinks(){
        for(String code:codes)try(ActivityController<GameActivity> c=open(code)){
            WebView w=web(c.get());
            assertEquals(GameActivity.ROOT+"#"+code,shadowOf(w).getLastLoadedUrl());
            w.getWebViewClient().onPageFinished(w,GameActivity.ROOT);
            c.get().onNewIntent(link(code));
            assertEquals("window.arcMission && window.arcMission(\""+code+"\")",shadowOf(w).getLastEvaluatedJavascript());
        }
    }
    @Test public void unknownPathOrParametersDoNotReachGame(){
        try(ActivityController<GameActivity> c=open("carrier?score=1000")){
            WebView w=web(c.get());
            assertEquals(GameActivity.ROOT,shadowOf(w).getLastLoadedUrl());
            w.getWebViewClient().onPageFinished(w,GameActivity.ROOT);
            String previous=shadowOf(w).getLastEvaluatedJavascript();
            for(String code:new String[]{"unknown","carrier?test=1","energy#foo","wave/extra","/glide","flaps?score=1000","reserve#gear","reserve/extra","reject?points=1","tower/extra"}){
                c.get().onNewIntent(link(code));
                assertEquals(previous,shadowOf(w).getLastEvaluatedJavascript());
            }
        }
    }
    @Test public void insetsAndKeyboardUpdateTheParentViewport(){
        try(ActivityController<GameActivity> c=open("carrier")){
            WebView w=web(c.get());
            FrameLayout panel=(FrameLayout)w.getParent();
            WindowInsets bars=new WindowInsets.Builder()
               .setInsets(WindowInsets.Type.systemBars(),Insets.of(0,32,0,40))
               .setInsets(WindowInsets.Type.displayCutout(),Insets.of(68,0,0,0))
               .build();
            panel.dispatchApplyWindowInsets(bars);
            assertEquals(68,panel.getPaddingLeft());
            assertEquals(32,panel.getPaddingTop());
            assertEquals(40,panel.getPaddingBottom());
            panel.dispatchApplyWindowInsets(new WindowInsets.Builder(bars)
               .setInsets(WindowInsets.Type.ime(),Insets.of(0,0,0,380)).build());
            assertEquals(380,panel.getPaddingBottom());
            panel.dispatchApplyWindowInsets(bars);
            assertEquals(40,panel.getPaddingBottom());
        }
    }
    private WebResourceResponse load(WebView web,String url){
        return web.getWebViewClient().shouldInterceptRequest(web,new WebResourceRequest(){
            public Uri getUrl(){return Uri.parse(url);}
            public boolean isForMainFrame(){return false;}
            public boolean isRedirect(){return false;}
            public boolean hasGesture(){return false;}
            public String getMethod(){return "GET";}
            public Map<String,String> getRequestHeaders(){return Collections.emptyMap();}
        });
    }
    @Test public void bundledAssetsReadableThroughTheNativeLoader() throws Exception {
        try(ActivityController<GameActivity> c=open("wave")){
            WebView w=web(c.get());
            for(String asset:new String[]{"","native.js","carrier.js","district28.webp","app.js"}){
                WebResourceResponse r=load(w,GameActivity.ROOT+asset);
                assertEquals(asset,200,r.getStatusCode());
                try(java.io.InputStream stream=r.getData()){
                    byte[] b=stream.readAllBytes();
                    assertTrue(asset,b.length>500);
                    if(asset.equals("app.js")){
                        String v=c.get().getPackageManager().getPackageInfo("games.finalarc.flight",0).versionName;
                        assertTrue("Browser bundle version must match APK "+v,new String(b,StandardCharsets.UTF_8).contains("V"+v));
                    }
                }
            }
        }
    }
    @Test public void webSettingsAndAssetIsolation(){
        try(ActivityController<GameActivity> c=open("energy")){
            WebView w=web(c.get());
            assertTrue(w.getSettings().getDomStorageEnabled());
            assertTrue(w.getSettings().getJavaScriptEnabled());
            assertFalse(w.getSettings().getAllowFileAccess());
            assertFalse(w.getSettings().getAllowContentAccess());
            assertEquals(WebSettings.MIXED_CONTENT_NEVER_ALLOW,w.getSettings().getMixedContentMode());
            assertNotNull(shadowOf(w).getJavascriptInterface("FinalArcHost"));
            for(String target:new String[]{GameActivity.ROOT+"unknown.txt",GameActivity.ROOT+"foo/bar","https://example.org","http://example.org"}){
                assertEquals(target,404,load(w,target).getStatusCode());
            }
        }
    }
    @Test public void backgroundingPausesGameAndBackUsesPageHandler(){
        try(ActivityController<GameActivity> c=open("storm")){
            WebView w=web(c.get());
            c.pause();
            assertTrue(shadowOf(w).getLastEvaluatedJavascript().contains("blur"));
            c.resume();
            c.get().onBackPressed();
            assertTrue(shadowOf(w).getLastEvaluatedJavascript().contains("window.arcBack()"));
        }
    }
    @Test public void normalDestroyRemovesWebView(){
        WebView w;
        try(ActivityController<GameActivity> c=open("glide")){
            w=web(c.get());
        }
        assertNull(w.getParent());
        assertTrue(shadowOf(w).wasDestroyCalled());
    }
    @Test public void invalidExportNamesAreRejected(){
        assertFalse(ScoreProvider.valid("score.png"));
        assertFalse(ScoreProvider.valid("FinalArc-"+UUID.randomUUID()+".apk"));
        assertTrue(ScoreProvider.valid("FinalArc-"+UUID.randomUUID()+".png"));
        assertTrue(ScoreProvider.valid("FinalArc-"+UUID.randomUUID()+".json"));
    }
}
