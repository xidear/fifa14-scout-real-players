package com.zcode.jersey;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.TextView;

/** In-window home for the modern-football engine adapted from FIFA14 Replica. */
public final class ModernActivity extends Activity {
    private static final String TAG = "FifaModern";

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xFF0E1512);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(0xDD14532D);
        bar.setPadding(dp(18), dp(6), dp(10), dp(6));

        TextView title = new TextView(this);
        title.setText("FIFA14 现代足球");
        title.setTextColor(Color.WHITE);
        title.setTextSize(17);
        bar.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        TextView back = new TextView(this);
        back.setText("返回游戏");
        back.setTextColor(Color.WHITE);
        back.setTextSize(16);
        back.setGravity(Gravity.CENTER);
        back.setPadding(dp(18), dp(8), dp(18), dp(8));
        android.graphics.drawable.GradientDrawable bg = new android.graphics.drawable.GradientDrawable();
        bg.setColor(0xCC166534);
        bg.setCornerRadius(dp(16));
        bg.setStroke(dp(1), 0xCC86EFAC);
        back.setBackground(bg);
        back.setClickable(true);
        back.setOnClickListener(v -> finish());
        bar.addView(back);

        final WebView web = new WebView(this);
        web.setBackgroundColor(0xFF0E1512);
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
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                Log.i(TAG, m.message() + " @ " + m.sourceId() + ":" + m.lineNumber());
                return true;
            }
        });
        web.loadUrl("file:///android_asset/modern/index.html");
        Log.i(TAG, "ModernActivity opened from FIFA14; loading embedded engine");

        root.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(root);
    }

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density + 0.5f);
    }

    @Override public void onBackPressed() { finish(); }
}
