package com.zcode.jersey;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.widget.Button;
import android.widget.TextView;
import android.widget.Toast;

/** Launcher: one button to start the floating panel, plus a short status line. */
public class MainActivity extends Activity {

    private static final int REQ_OVERLAY = 1001;
    private static final int REQ_STORAGE = 1002;
    private TextView status;
    private Button start;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Log.init(this);
        Log.i("MainActivity.onCreate");
        setContentView(R.layout.activity_main);
        status = findViewById(R.id.status);
        start = findViewById(R.id.start);
        start.setOnClickListener(v -> go());
        findViewById(R.id.attr_editor).setOnClickListener(v -> {
            Log.i("button: open attribute editor");
            startActivity(new Intent(this, AttrEditorActivity.class));
        });
        findViewById(R.id.remove).setOnClickListener(v -> {
            startService(new Intent(this, PanelService.class).setAction(PanelService.ACTION_REMOVE));
            status.postDelayed(this::refreshStatus, 300);
            Log.i("button: remove fab clicked");
            Toast.makeText(this, "已从屏幕移除按钮（通知栏仍可恢复）", Toast.LENGTH_SHORT).show();
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        refreshStatus();
    }

    private void refreshStatus() {
        boolean root = RootUtil.hasRoot();
        Log.i("refreshStatus root=" + root + " fifaPid=" + RootUtil.fifaPid()
                + " panel=" + PanelService.isRunning());
        if (Build.VERSION.SDK_INT >= 26 && !Settings.canDrawOverlays(this)) {
            try {
                startActivityForResult(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName())), REQ_OVERLAY);
            } catch (Exception ignored) {}
        }
        int pid = RootUtil.fifaPid();
        StringBuilder sb = new StringBuilder();
        sb.append(root ? "root: 已授权（可强退游戏）\n" : "root: 未授权 — 非 root 模式可用：改号 / 改能力（不能强退游戏）\n");
        sb.append(pid > 0 ? ("FIFA: 运行中 (pid " + pid + ")\n") : "FIFA: 未运行\n");
        sb.append(PanelService.isRunning() ? "面板: 已开启" : "面板: 未开启");
        sb.append("\n日志: ").append(Log.path());
        status.setText(sb.toString());
        start.setText(PanelService.isRunning() ? "面板已开启（点此重新打开）" : "开启改号面板");
    }

    private void go() {
        Log.i("button: start panel clicked");
        if (Build.VERSION.SDK_INT >= 23 && !hasStoragePermission()) {
            requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORAGE);
            return;
        }
        ensureOverlayThenStart();
    }

    private boolean hasStoragePermission() {
        if (Build.VERSION.SDK_INT < 23) return true;
        return checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                == PackageManager.PERMISSION_GRANTED;
    }

    private void ensureOverlayThenStart() {
        if (Build.VERSION.SDK_INT >= 26 && !Settings.canDrawOverlays(this)) {
            try {
                startActivityForResult(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName())), REQ_OVERLAY);
            } catch (Exception e) {
                startPanel();
            }
            return;
        }
        startPanel();
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == REQ_STORAGE) {
            if (hasStoragePermission()) ensureOverlayThenStart();
            else Toast.makeText(this, "存储权限用于读写 FIFA14 存档；未授权时无法改号", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_OVERLAY) startPanel();
    }

    private void startPanel() {
        try {
            Intent s = new Intent(this, PanelService.class).setAction(PanelService.ACTION_SHOW);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(s); else startService(s);
            Toast.makeText(this, "面板已开启：回到游戏，左侧会出现“改”按钮", Toast.LENGTH_LONG).show();
            refreshStatus();
            status.postDelayed(this::refreshStatus, 800);
        } catch (Exception e) {
            Toast.makeText(this, "启动失败: " + e, Toast.LENGTH_LONG).show();
        }
    }
}
