package com.zcode.jersey;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.List;
import java.util.Locale;

/** In-window home for the modern-football engine adapted from FIFA14 Replica. */
public final class ModernActivity extends Activity {
    private static final String TAG = "FifaModern";
    public static final String EXTRA_OPEN = "open";
    public static final String OPEN_NUMBERS = "numbers";
    public static final String OPEN_TRAINING = "training";

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xFF081A25);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(0xFFE4EEF5);
        bar.setPadding(dp(18), dp(6), dp(10), dp(6));

        TextView title = new TextView(this);
        title.setText("FIFA14 PLUS · 原版增强");
        title.setTextColor(0xFF102C3D);
        title.setTextSize(17);
        bar.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        TextView back = new TextView(this);
        back.setText("返回游戏");
        back.setTextColor(Color.WHITE);
        back.setTextSize(16);
        back.setGravity(Gravity.CENTER);
        back.setPadding(dp(18), dp(8), dp(18), dp(8));
        android.graphics.drawable.GradientDrawable bg = new android.graphics.drawable.GradientDrawable();
        bg.setColor(0xFF1C96CE);
        bg.setCornerRadius(dp(16));
        bg.setStroke(dp(1), 0xFFBEE4F6);
        back.setBackground(bg);
        back.setClickable(true);
        back.setOnClickListener(v -> finish());
        bar.addView(back);

        final WebView web = new WebView(this);
        web.setBackgroundColor(0xFF081A25);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setAllowContentAccess(true);
        ws.setAllowFileAccessFromFileURLs(true);
        ws.setAllowUniversalAccessFromFileURLs(true);
        ws.setDatabaseEnabled(true);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        ws.setBuiltInZoomControls(false);
        ws.setDisplayZoomControls(false);
        final String openMode = getIntent().getStringExtra(EXTRA_OPEN);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                String call = OPEN_NUMBERS.equals(openMode) ? "__openPlusNumbers" : (OPEN_TRAINING.equals(openMode) ? "__openPlusTraining" : "__openPlusHome");
                view.evaluateJavascript("window." + call + " ? window." + call + "() : false", null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                Log.i(TAG, m.message() + " @ " + m.sourceId() + ":" + m.lineNumber());
                return true;
            }
        });
        web.addJavascriptInterface(new NativeBridge(this), "FifaNative");
        web.loadUrl("file:///android_asset/modern/index.html");
        Log.i(TAG, "ModernActivity opened from FIFA14; loading embedded engine");

        root.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(root);
    }

    /** Read-only view of the original FIFA14 career save for the embedded modern engine. */
    static final class NativeBridge {
        private final android.content.Context ctx;
        NativeBridge(android.content.Context c) { ctx = c; }

        private static String fail(String message) {
            try { return new JSONObject().put("ok", false).put("error", message).toString(); }
            catch (Exception e) { return "{\"ok\":false,\"error\":\"native bridge error\"}"; }
        }

        @JavascriptInterface
        public String context() {
            try {
                String path = SaveBackend.newestPath();
                if (path == null) return fail("找不到原版 SAVECAREER 存档");
                byte[] data = SaveBackend.read(ctx, path);
                if (data == null) return fail("原版 SAVECAREER 读取失败");
                int team = SaveBackend.headerTeam(data);
                if (team <= 0) return fail("原生存档缺球队头");
                int[] d = NumberWindow.date(data);
                long funds = data.length >= 20
                        ? ((long) (data[16] & 255)) | (((long) (data[17] & 255)) << 8)
                        | (((long) (data[18] & 255)) << 16) | (((long) (data[19] & 255)) << 24) : 0L;
                List<SaveBackend.Block> blocks = SaveBackend.parse(data);
                SaveBackend.Block teamBlock = SaveBackend.teamBlock(blocks, team);
                JSONArray roster = new JSONArray();
                if (teamBlock != null) {
                    for (SaveBackend.Row row : teamBlock.list) {
                        roster.put(new JSONObject().put("pid", row.pid).put("number", row.jersey()));
                    }
                }
                JSONObject out = new JSONObject();
                out.put("ok", true);
                out.put("path", path);
                out.put("file", new File(path).getName());
                out.put("teamId", team);
                out.put("funds", funds);
                out.put("date", d == null ? "" : String.format(Locale.US, "%04d-%02d-%02d", d[0], d[1], d[2]));
                out.put("roster", roster);
                out.put("rosterCount", teamBlock == null ? 0 : teamBlock.rows);
                Log.i(TAG, "FifaNative context team=" + team + " funds=" + funds + " roster=" + roster.length());
                return out.toString();
            } catch (Throwable e) {
                Log.e(TAG, "FifaNative context failed", e);
                return fail("原生存档读取失败：" + e.getMessage());
            }
        }

        @JavascriptInterface
        public void log(String msg) { Log.i(TAG, "native: " + msg); }

        @JavascriptInterface
        public void openJersey() {
            final Activity a = (Activity) ctx;
            a.runOnUiThread(new Runnable() { @Override public void run() {
                a.startActivity(new Intent(a, JerseyActivity.class));
            }});
        }

        @JavascriptInterface
        public void protectNumbers() {
            final Activity a = (Activity) ctx;
            a.runOnUiThread(new Runnable() { @Override public void run() {
                GameEntry.showPermanentProtect(a);
            }});
        }

        @JavascriptInterface
        public void leave() {
            final Activity a = (Activity) ctx;
            a.runOnUiThread(new Runnable() { @Override public void run() { a.finish(); }});
        }
    }

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density + 0.5f);
    }

    @Override public void onBackPressed() { finish(); }
}
