package com.zcode.jersey;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/** Launcher: one button to start the floating panel, plus a short status line. */
public class MainActivity extends Activity {

    private static final int REQ_OVERLAY = 1001;
    private static final int REQ_STORAGE = 1002;
    private static final int REQ_RULES = 1003;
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
        findViewById(R.id.number_rules).setOnClickListener(v -> {
            Log.i("button: number rules");
            if (Build.VERSION.SDK_INT >= 23 && !hasStoragePermission()) {
                requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE,
                        Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_RULES);
            } else {
                showRulesDialog();
            }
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
        if (request == REQ_RULES) {
            if (hasStoragePermission()) showRulesDialog();
            else Toast.makeText(this, "存储权限用于读写 FIFA14 存档；未授权时无法应用规则", Toast.LENGTH_LONG).show();
        }
    }

    /** Edits the per-team protected-number lines, persists them, then applies them to the newest save. */
    private void showRulesDialog() {
        SharedPreferences sp = getSharedPreferences(NumberRules.PREFS, MODE_PRIVATE);
        String text = sp.getString(NumberRules.KEY, null);
        if (text == null) text = NumberRules.initialText(this);
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        input.setSingleLine(false);
        input.setMinLines(5);
        input.setGravity(Gravity.TOP | Gravity.START);
        input.setText(text);
        input.setTextSize(15);
        int pad = Math.round(16 * getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(pad, pad / 2, pad, 0);
        TextView help = new TextView(this);
        help.setText("每行：队号|保留空号|号码=球员ID\n例：47|3,6|2=206058 → 保留 3、6；#2 仍给 206058\n保存并应用后回 FIFA14「读取选项」。转会 / 球探签约后请再点一次。");
        help.setTextSize(13);
        box.addView(help);
        box.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        new AlertDialog.Builder(this)
                .setTitle("号码保护规则")
                .setView(box)
                .setPositiveButton("保存并应用", (d, w) -> {
                    String t = input.getText().toString();
                    sp.edit().putString(NumberRules.KEY, t).apply();
                    String msg = NumberRules.apply(this, t);
                    new AlertDialog.Builder(this).setTitle("号码保护").setMessage(msg)
                            .setPositiveButton("好", null).show();
                })
                .setNegativeButton("取消", null)
                .show();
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
