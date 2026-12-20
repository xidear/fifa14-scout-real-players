package com.zcode.attr;

import android.app.Activity;
import android.app.AlertDialog;
import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.widget.Button;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {

    private static final int REQ_OVERLAY = 1001;
    private static final int REQ_STORAGE = 1002;
    private TextView status;
    private Button start;

    @Override
    protected void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        Log.init(this);
        Log.i("MainActivity.onCreate");
        setContentView(R.layout.activity_main);
        status = findViewById(R.id.status);
        start = findViewById(R.id.start);
        start.setOnClickListener(v -> openPanel());
        findViewById(R.id.remove).setOnClickListener(v -> {
            startService(new Intent(this, PanelService.class).setAction(PanelService.ACTION_REMOVE));
            status.postDelayed(this::refreshStatus, 300);
            Log.i("button: remove fab clicked");
            Toast.makeText(this, "已从屏幕移除按钮（通知栏仍可恢复）", Toast.LENGTH_SHORT).show();
        });
        findViewById(R.id.restore).setOnClickListener(v -> restoreDatabases());
        if (Build.VERSION.SDK_INT >= 23 && !hasStoragePermission()) {
            requestPermissions(new String[]{
                    Manifest.permission.READ_EXTERNAL_STORAGE,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORAGE);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        refreshStatus();
    }

    private void refreshStatus() {
        boolean root = RootUtil.hasRoot();
        boolean storage = hasStoragePermission();
        boolean running = AttrBackend.gameRunning();
        Log.i("refreshStatus root=" + root + " gameRunning=" + running
                + " panel=" + PanelService.isRunning());
        if (Build.VERSION.SDK_INT >= 26 && !Settings.canDrawOverlays(this)) {
            try {
                startActivityForResult(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName())), REQ_OVERLAY);
            } catch (Exception ignored) {
            }
        }
        boolean mainBackup = AttrBackend.hasBackup(AttrBackend.MAIN, ".bak_attr");
        boolean newBackup = AttrBackend.hasBackup(AttrBackend.NEWDB, ".bak_attr");
        StringBuilder text = new StringBuilder();
        text.append(storage ? "存储权限: 已授权（可免 root 直写）\n" : "存储权限: 未授权\n");
        text.append(root ? "root: 已授权（可选，用于自动强退）\n" : "root: 未授权（免 root 模式）\n");
        text.append(running ? "FIFA: 运行中\n" : "FIFA: 未运行\n");
        text.append(PanelService.isRunning() ? "面板: 已开启\n" : "面板: 未开启\n");
        text.append("备份: 主库 ").append(mainBackup ? "有" : "无")
                .append(" / New DB ").append(newBackup ? "有" : "无");
        text.append("\n日志: ").append(Log.path());
        status.setText(text.toString());
        start.setText(PanelService.isRunning() ? "面板已开启（点此重新打开）" : "开启改能力面板");
    }

    private void openPanel() {
        Log.i("button: start panel clicked");
        if (!hasStoragePermission()) {
            Toast.makeText(this, "请授予存储权限", Toast.LENGTH_LONG).show();
            requestPermissions(new String[]{
                    Manifest.permission.READ_EXTERNAL_STORAGE,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORAGE);
            return;
        }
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
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == REQ_OVERLAY) openPanel();
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == REQ_STORAGE) {
            refreshStatus();
            if (hasStoragePermission()) openPanel();
        }
    }

    private boolean hasStoragePermission() {
        if (Build.VERSION.SDK_INT < 23) return true;
        return checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                == PackageManager.PERMISSION_GRANTED;
    }

    private void startPanel() {
        try {
            Intent service = new Intent(this, PanelService.class).setAction(PanelService.ACTION_SHOW);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(service);
            else startService(service);
            Toast.makeText(this, "面板已开启：屏幕上会出现「能」按钮", Toast.LENGTH_LONG).show();
            refreshStatus();
            status.postDelayed(this::refreshStatus, 800);
        } catch (Exception e) {
            Log.e("startPanel failed: " + e, e);
            Toast.makeText(this, "启动失败: " + e, Toast.LENGTH_LONG).show();
        }
    }

    private void restoreDatabases() {
        new AlertDialog.Builder(this)
                .setTitle("从备份恢复")
                .setMessage("把主库与 New DB 恢复成 .bak_attr 里的版本。恢复前请先关闭 FIFA14。")
                .setPositiveButton("恢复", (dialog, which) -> {
                    new Thread(() -> {
                        if (AttrBackend.gameRunning() && RootUtil.hasRoot()) {
                            AttrBackend.forceStop();
                        }
                        boolean main = AttrBackend.restoreBackup(this, AttrBackend.MAIN, ".bak_attr");
                        boolean newDb = AttrBackend.restoreBackup(this, AttrBackend.NEWDB, ".bak_attr");
                        Log.i("restore main=" + main + " new=" + newDb);
                        runOnUiThread(() -> {
                            Toast.makeText(this, "主库 " + (main ? "已恢复" : "无备份或失败")
                                    + " / New DB " + (newDb ? "已恢复" : "无备份或失败"),
                                    Toast.LENGTH_LONG).show();
                            refreshStatus();
                        });
                    }).start();
                })
                .setNegativeButton("取消", null)
                .show();
    }
}
