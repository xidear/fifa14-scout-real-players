package com.zcode.jersey;

import android.app.AlertDialog;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Floating jersey editor that edits the career save file (SAVECAREER.*).
 *
 * The save is read/written directly when the storage permission allows it, with root
 * as fallback; the number lives in the flags byte of the 16-byte roster row. The floating button can be hidden or removed entirely so nothing
 * stays on screen during a match.
 */
public class PanelService extends Service {

    public static final String ACTION_SHOW = "com.zcode.jersey.SHOW";
    public static final String ACTION_START = "com.zcode.jersey.START";
    public static final String ACTION_TOGGLE = "com.zcode.jersey.TOGGLE";
    public static final String ACTION_REMOVE = "com.zcode.jersey.REMOVE";
    public static final String ACTION_STOP = "com.zcode.jersey.STOP";
    private static final String CH = "jersey_panel";
    private static final int NOTI = 4711;
    private static final String PREFS = "jersey";
    private static final String KEY_TEAM = "team_id";

    private static volatile boolean running = false;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private Button fab;
    private LinearLayout panelRoot;
    private WindowManager.LayoutParams fabLp, panelLp;
    private boolean open = false;

    private TextView statusView;
    private LinearLayout listView;
    private ScrollView listScroll;
    private List<SaveBackend.Block> blocks = new ArrayList<>();
    private SaveBackend.Block teamBlock;
    private byte[] saveData;
    private String savePath;
    private boolean saveChecksumOk;
    private EditText searchBox;
    private String query = "";
    private int pending;              // jersey changes written since the last game restart
    private Button doneBtn;

    private static final int FAB_DP = 46;
    private static final String NL = String.valueOf((char) 10);

    public static boolean isRunning() { return running; }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        Log.init(this);
        Log.i("PanelService.onCreate");
        running = true;
        startForegroundCompat();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        makeFab();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent == null ? null : intent.getAction();
        Log.i("PanelService.onStartCommand action=" + a);
        if (ACTION_REMOVE.equals(a)) {
            removeFab();
        } else if (ACTION_STOP.equals(a)) {
            stopSelf();
        } else if (ACTION_START.equals(a)) {
            if (fab == null) makeFab();
        } else if (ACTION_SHOW.equals(a) || ACTION_TOGGLE.equals(a)) {
            if (fab == null) makeFab();
            if (!open) showPanel(); else if (ACTION_TOGGLE.equals(a)) hidePanel();
        }
        return START_STICKY;
    }

    @Override public void onDestroy() {
        Log.i("PanelService.onDestroy");
        running = false;
        try { if (panelRoot != null) wm.removeView(panelRoot); } catch (Exception ignored) {}
        try { if (fab != null) wm.removeView(fab); } catch (Exception ignored) {}
        super.onDestroy();
    }

    // ------------------------------------------------------------ notification
    private void startForegroundCompat() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CH, "改号面板",
                    NotificationManager.IMPORTANCE_LOW));
        }
        int pf = Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0;
        PendingIntent toggle = PendingIntent.getService(this, 1,
                new Intent(this, PanelService.class).setAction(ACTION_TOGGLE),
                PendingIntent.FLAG_UPDATE_CURRENT | pf);
        PendingIntent stop = PendingIntent.getService(this, 2,
                new Intent(this, PanelService.class).setAction(ACTION_STOP),
                PendingIntent.FLAG_UPDATE_CURRENT | pf);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("改号面板")
                .setContentText("点这里显示/隐藏面板")
                .setOngoing(true)
                .setContentIntent(toggle)
                .addAction(new Notification.Action.Builder(null, "显示/隐藏", toggle).build())
                .addAction(new Notification.Action.Builder(null, "退出", stop).build());
        startForeground(NOTI, b.build());
    }

    // ------------------------------------------------------------ floating button
    private WindowManager.LayoutParams overlayLp() {
        int type = Build.VERSION.SDK_INT >= 26
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT, type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        return lp;
    }

    private int dp(float v) {
        return (int) (v * getResources().getDisplayMetrics().density + 0.5f);
    }

    private void makeFab() {
        fab = new Button(this);
        fab.setText("改");
        fab.setTextSize(15);
        fab.setTextColor(Color.WHITE);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xB31A1A1A);
        bg.setCornerRadius(dp(FAB_DP / 2f));
        bg.setStroke(dp(2), 0xFF4CAF50);
        fab.setBackground(bg);
        fabLp = overlayLp();
        fabLp.width = dp(FAB_DP);
        fabLp.height = dp(FAB_DP);
        fab.setPadding(0, 0, 0, 0);
        fab.setGravity(Gravity.CENTER);
        fabLp.x = prefs().getInt("fab_x", dp(6));
        fabLp.y = prefs().getInt("fab_y", dp(300));
        // Touch only counts inside the drawn circle: the Button's measured box is wider than
        // the round background, and touches outside it must fall through to the game.
        fab.setOnClickListener(v -> { if (open) hidePanel(); else showPanel(); });
        fab.setOnTouchListener(new View.OnTouchListener() {
            float downX, downY;
            int startX, startY, locX, locY, viewW, viewH, screenW, screenH;
            boolean dragging;
            final boolean[] longFired = new boolean[1];
            final Runnable longPress = () -> { longFired[0] = true; fabMenu(); };

            @Override public boolean onTouch(View v, android.view.MotionEvent e) {
                switch (e.getActionMasked()) {
                    case android.view.MotionEvent.ACTION_DOWN:
                        Log.i("fab touch down x=" + fabLp.x + " y=" + fabLp.y);
                        float cx = v.getWidth() / 2f;
                        float cy = v.getHeight() / 2f;
                        float rad = Math.min(cx, cy) + dp(2);
                        if (Math.hypot(e.getX() - cx, e.getY() - cy) > rad) return false;
                        downX = e.getRawX();
                        downY = e.getRawY();
                        startX = fabLp.x;
                        startY = fabLp.y;
                        int[] loc = new int[2];
                        fab.getLocationOnScreen(loc);
                        locX = loc[0];
                        locY = loc[1];
                        viewW = fab.getWidth();
                        viewH = fab.getHeight();
                        android.graphics.Point sz = new android.graphics.Point();
                        wm.getDefaultDisplay().getSize(sz);   // size in current rotation
                        screenW = sz.x;
                        screenH = sz.y;
                        dragging = false;
                        longFired[0] = false;
                        ui.postDelayed(longPress, 650);
                        return true;
                    case android.view.MotionEvent.ACTION_MOVE:
                        float dx = e.getRawX() - downX;
                        float dy = e.getRawY() - downY;
                        if (!dragging && (Math.abs(dx) > dp(4) || Math.abs(dy) > dp(4))) {
                            dragging = true;
                            ui.removeCallbacks(longPress);
                        }
                        if (dragging) {
                            // Clamp in real screen coordinates, then convert back to window coords.
                            int vx = Math.max(0, Math.min(screenW - viewW, locX + (int) dx));
                            int vy = Math.max(0, Math.min(screenH - viewH, locY + (int) dy));
                            fabLp.x = startX + (vx - locX);
                            fabLp.y = startY + (vy - locY);
                            try { wm.updateViewLayout(fab, fabLp); } catch (Exception ignored) {}
                        }
                        return true;
                    case android.view.MotionEvent.ACTION_UP:
                        ui.removeCallbacks(longPress);
                        if (dragging) {
                            Log.i("fab drag end x=" + fabLp.x + " y=" + fabLp.y);
                            prefs().edit().putInt("fab_x", fabLp.x)
                                    .putInt("fab_y", fabLp.y).apply();
                        } else if (!longFired[0]) {
                            Log.i("fab click");
                            v.performClick();
                        }
                        return true;
                }
                return false;
            }
        });
        Log.i("fab created at x=" + fabLp.x + " y=" + fabLp.y);
        try { wm.addView(fab, fabLp); } catch (Exception e) {
            Log.e("fab addView failed: " + e, e);
            toast("浮窗被拒绝: " + e);
        }
        // Keep the button on screen when the saved position was taken in another rotation.
        fab.post(() -> {
            try {
                int[] loc = new int[2];
                fab.getLocationOnScreen(loc);
                android.graphics.Point sz = new android.graphics.Point();
                wm.getDefaultDisplay().getSize(sz);
                int vx = Math.max(0, Math.min(sz.x - fab.getWidth(), loc[0]));
                int vy = Math.max(0, Math.min(sz.y - fab.getHeight(), loc[1]));
                if (vx != loc[0] || vy != loc[1]) {
                    fabLp.x += vx - loc[0];
                    fabLp.y += vy - loc[1];
                    wm.updateViewLayout(fab, fabLp);
                    prefs().edit().putInt("fab_x", fabLp.x)
                            .putInt("fab_y", fabLp.y).apply();
                }
            } catch (Exception ignored) {}
        });
    }

    private void fabMenu() {
        Log.i("fab long-press menu shown");
        LinearLayout box = newModalBox();
        TextView t = new TextView(this);
        t.setText("改号按钮");
        t.setTextColor(Color.WHITE);
        t.setTextSize(15);
        t.setPadding(dp(4), 0, 0, dp(8));
        box.addView(t);
        box.addView(btn("移除按钮（通知里可恢复）", v -> { closeModal(); removeFab(); }));
        box.addView(btn("恢复改号前的备份", v -> {
            closeModal();
            new Thread(() -> {
                String p = SaveBackend.newestPath();
                boolean ok = p != null && SaveBackend.restoreBackup(p);
                Log.i("restore backup path=" + p + " ok=" + ok);
                ui.post(() -> {
                    toast(ok ? "已恢复备份；重新读档后生效" : "没有找到备份");
                    if (ok) loadSave();
                });
            }).start();
        }));
        box.addView(btn(RootUtil.hasRoot() ? "强退游戏（改完号再重进）" : "改完号怎么生效（非 root）",
                v -> { closeModal(); confirmForceStop(); }));
        box.addView(btn("退出面板", v -> { closeModal(); stopSelf(); }));
        box.addView(btn("取消", v -> closeModal()));
        showModal(box);
    }

    private void updateDone() {
        if (doneBtn == null) return;
        doneBtn.setText(RootUtil.hasRoot()
                ? "完成并强退游戏（已改 " + pending + " 处）"
                : "已写入 " + pending + " 处 · 回游戏「读取选项」读档");
        doneBtn.setVisibility(pending > 0 ? View.VISIBLE : View.GONE);
        // the button appearing/disappearing changes the panel height -> re-fit
        if (panelRoot != null) panelRoot.post(this::fitPanel);
    }

    /** The running game rewrites the save on exit, so ask before killing it. */
    private void confirmForceStop() {
        Log.i("confirm force-stop shown, pending=" + pending);
        LinearLayout box = newModalBox();
        TextView t = new TextView(this);
        t.setTextColor(Color.WHITE);
        t.setTextSize(14);
        t.setPadding(dp(4), 0, dp(4), dp(8));
        if (!RootUtil.hasRoot()) {
            t.setText("已写入并校验（本次 " + pending + " 处）。" + NL + NL
                    + "非 root 模式不能强退游戏。" + NL
                    + "请回到 FIFA14 的「读取选项」重新载入生涯，" + NL
                    + "或手动关闭 FIFA14 后再打开。");
            box.addView(t);
            box.addView(btn("好", v -> closeModal()));
            showModal(box);
            return;
        }
        t.setText("改号已写入并校验（本次 " + pending + " 处）。" + NL + NL
                + "确定现在强退游戏吗？" + NL
                + "未保存的比赛进度会丢失，" + NL + "但号码修改会保留。");
        box.addView(t);
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.addView(btn("强退游戏", v -> { closeModal(); forceStopGame(); }));
        bar.addView(btn("取消", v -> closeModal()));
        box.addView(bar);
        showModal(box);
    }

    private void forceStopGame() {
        Log.i("user action: force-stop game");
        String out = RootUtil.shRead("am force-stop com.ea.game.fifa14_row && echo KILLED", 2).trim();
        Log.i("force-stop result=" + out);
        if (out.contains("KILLED")) {
            pending = 0;
            updateDone();
            toast("已强退游戏；重新打开并读取生涯即可");
        } else {
            toast("强退失败: " + out);
        }
    }

    private void removeFab() {
        Log.i("fab removed by user");
        hidePanel();
        if (fab != null) {
            try { wm.removeView(fab); } catch (Exception ignored) {}
            fab = null;
        }
        toast("按钮已移除；通知栏可随时恢复");
    }

    private void showPanel() {
        Log.i("panel open");
        if (panelRoot == null) buildPanel();
        open = true;
        panelRoot.setVisibility(View.VISIBLE);
        if (fab != null) fab.setAlpha(0.15f);
        loadSave();
    }

    private void hidePanel() {
        Log.i("panel hide");
        closeModal();
        open = false;
        if (panelRoot != null) {
            try { wm.removeView(panelRoot); } catch (Exception ignored) {}
            panelRoot = null;
        }
        if (fab != null) fab.setAlpha(1f);
    }

    /** All text inputs share a dark background so white text stays readable. */
    private EditText edit(boolean numeric) {
        EditText e = new EditText(this);
        e.setTextColor(Color.WHITE);
        e.setHintTextColor(0xFF9E9E9E);
        e.setBackgroundColor(0xFF333333);
        e.setPadding(dp(8), dp(6), dp(8), dp(6));
        if (numeric) e.setInputType(InputType.TYPE_CLASS_NUMBER);
        return e;
    }

    private Button btn(String text, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextSize(11);
        b.setOnClickListener(l);
        return b;
    }

    private void buildPanel() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xF0191919);
        bg.setCornerRadius(dp(10));
        bg.setStroke(dp(1), 0xFF4CAF50);
        root.setBackground(bg);
        root.setPadding(dp(10), dp(8), dp(10), dp(8));

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = new TextView(this);
        title.setText("改号");
        title.setTextColor(Color.WHITE);
        title.setTextSize(16);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        title.setPadding(dp(4), 0, dp(8), 0);
        head.addView(title);
        head.addView(btn("球队", v -> pickTeam()));
        head.addView(btn("刷新", v -> loadSave()));
        head.addView(btn("收起", v -> hidePanel()));
        root.addView(head);

        statusView = new TextView(this);
        statusView.setTextColor(0xFFB0BEC5);
        statusView.setTextSize(11);
        statusView.setPadding(dp(4), dp(2), dp(4), dp(4));
        root.addView(statusView);

        searchBox = edit(false);
        searchBox.setHint("搜索球员（模糊，如 raya）");
        searchBox.setSingleLine(true);
        searchBox.setTextSize(12);
        searchBox.setText(query);
        searchBox.addTextChangedListener(new android.text.TextWatcher() {
            public void beforeTextChanged(CharSequence c, int a, int b, int d) {}
            public void onTextChanged(CharSequence c, int a, int b, int d) {}
            public void afterTextChanged(android.text.Editable e) {
                query = e.toString();
                render();
            }
        });
        root.addView(searchBox, new LinearLayout.LayoutParams(dp(320),
                LinearLayout.LayoutParams.WRAP_CONTENT));

        ScrollView sc = new ScrollView(this);
        listView = new LinearLayout(this);
        listView.setOrientation(LinearLayout.VERTICAL);
        sc.addView(listView);
        root.addView(sc, new LinearLayout.LayoutParams(dp(320), dp(430)));
        listScroll = sc;

        doneBtn = btn("完成并强退游戏", v -> confirmForceStop());
        doneBtn.setVisibility(pending > 0 ? View.VISIBLE : View.GONE);
        root.addView(doneBtn);

        panelLp = overlayLp();
        panelLp.width = WindowManager.LayoutParams.WRAP_CONTENT;
        panelLp.flags = WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL;
        panelLp.x = dp(56);
        panelLp.y = dp(96);
        panelRoot = root;
        try { wm.addView(panelRoot, panelLp); }
        catch (Exception e) { toast("面板显示失败: " + e); panelRoot = null; }
        if (panelRoot != null) {
            android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
            Log.i("panel build: metrics=" + dm.widthPixels + "x" + dm.heightPixels + " density=" + dm.density
                    + " dp1=" + dp(1) + " dp430=" + dp(430) + " y=" + panelLp.y + " x=" + panelLp.x);
            // fit only after a real layout pass - getHeight() is meaningless before it
            root.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
                Log.i("panel layout: " + v.getWidth() + "x" + v.getHeight()
                        + " list=" + (listScroll == null ? -1 : listScroll.getHeight()));
                fitPanel();
            });
        }
    }

    /**
     * Keep the whole panel — including the bottom "done" button — inside the screen.
     * The old fixed 430dp list made the panel taller than a 1200px-tall landscape screen,
     * so the force-stop button was clipped off the bottom edge.
     */
    private void fitPanel() {
        if (panelRoot == null || listScroll == null || panelLp == null) return;
        ViewGroup.LayoutParams sp = listScroll.getLayoutParams();
        if (sp == null || !(sp instanceof LinearLayout.LayoutParams)) return;
        android.graphics.Point scr = new android.graphics.Point();
        wm.getDefaultDisplay().getRealSize(scr);
        int avail = scr.y - panelLp.y - dp(12);
        int chrome = panelRoot.getHeight() - listScroll.getHeight();
        int target = Math.max(dp(140), Math.min(dp(430), avail - chrome));
        Log.i("panel fit: rot=" + wm.getDefaultDisplay().getRotation() + " real=" + scr.x + "x" + scr.y
                + " density=" + getResources().getDisplayMetrics().density
                + " y=" + panelLp.y + " panelH=" + panelRoot.getHeight()
                + " listH=" + listScroll.getHeight() + " chrome=" + chrome
                + " avail=" + avail + " -> list=" + target);
        if (target != sp.height) {
            sp.height = target;
            listScroll.setLayoutParams(sp);
            Log.i("panel fit: screen=" + scr.x + "x" + scr.y + " chrome=" + chrome
                    + " list=" + target);
        }
    }

    // ------------------------------------------------------------ data
    private SharedPreferences prefs() { return getSharedPreferences(PREFS, MODE_PRIVATE); }

    private void loadSave() {
        if (statusView != null) statusView.setText("读取存档…");
        final int team = prefs().getInt(KEY_TEAM, -1);
        new Thread(() -> {
            String path = SaveBackend.newestPath();
            if (path == null) {
                Log.e("no SAVECAREER file in " + SaveBackend.DIR);
                ui.post(() -> statusView.setText("找不到 SAVECAREER 存档"));
                return;
            }
            Log.i("save load start path=" + path);
            byte[] data = SaveBackend.read(this, path);
            if (data == null) {
                Log.e("save read failed path=" + path);
                ui.post(() -> statusView.setText("读取失败：请确认已授予存储权限（或 root）"));
                return;
            }
            PlayerIndex liveIndex = PlayerIndex.get(this);
            if (liveIndex != null) liveIndex.setSaveNames(data);
            List<SaveBackend.Block> bs = SaveBackend.parse(data);
            int header = SaveBackend.headerTeam(data);
            int useTeam = team;
            if (header > 0 && SaveBackend.teamBlock(bs, header) != null) {
                useTeam = header;                       // the club this career manages
            } else if (useTeam <= 0) {
                useTeam = detectCareerTeam(bs);
            }
            if (useTeam > 0) prefs().edit().putInt(KEY_TEAM, useTeam).apply();
            SaveBackend.Block tb = SaveBackend.teamBlock(bs, useTeam);
            boolean okSum = SaveBackend.checksumOk(data);
            Log.i("save loaded size=" + data.length + " md5=" + md5(data)
                    + " headerTeam=" + header + " useTeam=" + useTeam
                    + " blocks=" + bs.size() + " rows=" + (tb == null ? 0 : tb.rows)
                    + " checksum=" + okSum);
            ui.post(() -> {
                savePath = path;
                saveData = data;
                saveChecksumOk = okSum;
                blocks = bs;
                teamBlock = tb;
                render();
            });
        }).start();
    }

    /**
     * The career roster is the biggest block in the save (the club the user manages plus
     * CPU squads). No team is hardcoded: the largest block wins, and the user can still
     * change it from the team picker.
     */
    private static int detectCareerTeam(List<SaveBackend.Block> blocks) {
        SaveBackend.Block best = null;
        for (SaveBackend.Block b : blocks) {
            if (best == null || b.rows > best.rows
                    || (b.rows == best.rows && b.team < best.team)) best = b;
        }
        return best == null ? -1 : best.team;
    }

    private void pickTeam() {
        Log.i("team picker opened");
        PlayerIndex ix = PlayerIndex.get(this);
        if (ix == null) { toast("索引未加载"); return; }
        final int current = prefs().getInt(KEY_TEAM, 10);

        LinearLayout box = newModalBox();
        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = new TextView(this);
        title.setText("选择球队（当前 id " + current + "）");
        title.setTextColor(Color.WHITE);
        title.setTextSize(15);
        title.setPadding(dp(4), 0, dp(4), dp(6));
        head.addView(title, new LinearLayout.LayoutParams(0,
                LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        head.addView(btn("关闭", v -> closeModal()));
        box.addView(head);

        EditText filter = edit(false);
        filter.setHint("筛选，例如 Manchester");
        filter.setSingleLine(true);
        box.addView(filter);

        ScrollView sc = new ScrollView(this);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        sc.addView(list);
        box.addView(sc, new LinearLayout.LayoutParams(dp(320), dp(420)));

        final List<PlayerIndex.Team> all = new ArrayList<>(ix.teams());
        all.sort((a, b) -> a.name.compareToIgnoreCase(b.name));
        Runnable fill = () -> {
            list.removeAllViews();
            String q = filter.getText().toString().trim().toLowerCase();
            String[] tokens = q.isEmpty() ? new String[0] : q.split("[ ]+");
            int shown = 0;
            for (PlayerIndex.Team t : all) {
                if (!PlayerIndex.teamMatches(t.name, tokens)) continue;
                Button b = btn(t.name + "  #" + t.id, v -> {
                    Log.i("team selected id=" + t.id + " name=" + t.name);
                    // The search box only ever holds text the user typed; picking a team
                    // must not write (or wipe) anything into it.
                    prefs().edit().putInt(KEY_TEAM, t.id).apply();
                    closeModal();
                    toast("已选 " + t.name + " (id " + t.id + ")");
                    loadSave();
                });
                if (t.id == current) b.setText("▶ " + t.name + "  #" + t.id);
                list.addView(b);
                if (++shown >= 40) break;
            }
            if (shown == 0) {
                TextView none = new TextView(this);
                none.setText("没有匹配的球队");
                none.setTextColor(0xFFB0BEC5);
                none.setPadding(dp(6), dp(8), 0, 0);
                list.addView(none);
            }
        };
        filter.addTextChangedListener(new android.text.TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            public void onTextChanged(CharSequence s, int a, int b, int c) {}
            public void afterTextChanged(android.text.Editable s) { fill.run(); }
        });
        fill.run();

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.addView(btn("关闭", v -> closeModal()));
        box.addView(bar);
        showModal(box);
        filter.requestFocus();
    }

    private void render() {
        if (listView == null) return;
        listView.removeAllViews();
        PlayerIndex ix = PlayerIndex.get(this);
        if (ix == null) {
            if (statusView != null) statusView.setText("球员库读取失败：请确认 FIFA14 的两个 fifa.db 可读");
            return;
        }
        String q = query == null ? "" : query.trim();
        if (!q.isEmpty()) { renderSearch(ix, q); return; }
        if (teamBlock == null) {
            if (statusView != null) {
                statusView.setText("存档里有 " + blocks.size()
                        + " 段名单，但没有球队 " + prefs().getInt(KEY_TEAM, -1) + "；点“球队”选择");
            }
            return;
        }
        List<SaveBackend.Row> rows = new ArrayList<>(teamBlock.list);
        rows.sort(Comparator.comparingInt(SaveBackend.Row::jersey));
        if (statusView != null) {
            statusView.setText("队 " + teamBlock.team + " · " + rows.size() + " 人 · "
                    + (savePath == null ? "" : new java.io.File(savePath).getName())
                    + (saveChecksumOk ? " · 校验✓" : " · 校验✗(写入时修复)"));
        }
        for (SaveBackend.Row r : rows) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            TextView tv = new TextView(this);
            tv.setText(String.format("#%-3d %s", r.jersey(), ix.name(r.pid)));
            tv.setTextColor(Color.WHITE);
            tv.setTextSize(13);
            tv.setPadding(dp(4), dp(9), dp(4), dp(9));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0,
                    LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            row.addView(tv, lp);
            row.addView(btn("改", v -> askNumber(r)));
            listView.addView(row);
        }
    }

    private static String md5(byte[] d) {
        try {
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("MD5");
            byte[] h = md.digest(d);
            StringBuilder b = new StringBuilder();
            for (byte x : h) b.append(String.format("%02x", x));
            return b.toString();
        } catch (Exception e) {
            return "?";
        }
    }

    /** Fuzzy search across every roster block; results show the club name. */
    private void renderSearch(PlayerIndex ix, String q) {
        String[] tokens = q.toLowerCase().split("[ ]+");
        int shown = 0;
        for (SaveBackend.Block b : blocks) {
            PlayerIndex.Team team = ix.team(b.team);
            String teamName = team == null ? ("team " + b.team) : team.name;
            for (SaveBackend.Row r : b.list) {
                String nm = ix.name(r.pid);
                if (!PlayerIndex.nameMatches(nm, tokens)) continue;
                LinearLayout row = new LinearLayout(this);
                row.setOrientation(LinearLayout.HORIZONTAL);
                row.setGravity(Gravity.CENTER_VERTICAL);
                TextView tv = new TextView(this);
                tv.setText(String.format("#%-3d %s · %s", r.jersey(), nm, teamName));
                tv.setTextColor(Color.WHITE);
                tv.setTextSize(12);
                tv.setPadding(dp(4), dp(9), dp(4), dp(9));
                row.addView(tv, new LinearLayout.LayoutParams(0,
                        LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
                row.addView(btn("改", v -> askNumber(r)));
                listView.addView(row);
                if (++shown >= 300) break;
            }
            if (shown >= 300) break;
        }
        Log.i("player search q=\"" + q + "\" results=" + shown);
        if (statusView != null) {
            statusView.setText(shown == 0 ? ("没有匹配 “" + q + "” 的球员")
                    : ("搜索 “" + q + "”：" + shown + " 人（全存档）"));
        }
    }

    private void askNumber(SaveBackend.Row row) {
        PlayerIndex ix0 = PlayerIndex.get(this);
        String nm0 = ix0 == null ? ("pid " + row.pid) : ix0.name(row.pid);
        Log.i("number dialog: " + nm0 + " pid=" + row.pid + " current=#" + row.jersey()
                + " offset=0x" + Integer.toHexString(row.offset));
        // Never touch the search box here: it holds only what the user typed. A search
        // started by the user stays after picking a player; without a search it stays empty.

        LinearLayout box = newModalBox();
        TextView title = new TextView(this);
        title.setText("新号码 · " + nm0 + "（当前 #" + row.jersey() + "）");
        title.setTextColor(Color.WHITE);
        title.setTextSize(15);
        title.setPadding(dp(4), 0, 0, dp(6));
        box.addView(title);

        EditText et = edit(true);
        et.setText(String.valueOf(row.jersey()));
        et.selectAll();
        et.setTextSize(22);
        box.addView(et);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.addView(btn("取消", v -> closeModal()));
        bar.addView(btn("确定", v -> {
            int want;
            String typed = et.getText().toString().trim();
            try { want = Integer.parseInt(typed); }
            catch (Exception e) { Log.i("number confirm: invalid text='" + typed + "'"); toast("号码无效"); return; }
            if (want < 1 || want > 99) { Log.i("number confirm: out of range " + want); toast("号码 1-99"); return; }
            Log.i("number confirm: " + nm0 + " typed='" + typed + "' want=" + want
                    + " current=" + row.jersey());
            if (want == row.jersey()) { toast("号码没变，仍是 #" + want); closeModal(); return; }
            closeModal();
            apply(row, want);
        }));
        box.addView(bar);

        showModalIme(box);
        et.requestFocus();
        et.postDelayed(() -> {
            InputMethodManager im = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (im != null) im.showSoftInput(et, InputMethodManager.SHOW_IMPLICIT);
        }, 250);
    }

    private void apply(SaveBackend.Row row, int want) {
        if (row.jersey() == want) return;
        SaveBackend.Block block = SaveBackend.blockContaining(blocks, row.offset);
        if (block == null) block = teamBlock;
        SaveBackend.Row found = null;
        if (block != null) for (SaveBackend.Row r : block.list) if (r.jersey() == want) found = r;
        final SaveBackend.Row owner = found;
        final int old = row.jersey();
        PlayerIndex ix = PlayerIndex.get(this);
        final String ownerName = owner == null ? "" : (ix == null ? ("pid " + owner.pid) : ix.name(owner.pid));
        final String playerName = ix == null ? ("pid " + row.pid) : ix.name(row.pid);

        // Work on a copy: if the write fails the on-screen data must not pretend it succeeded.
        final byte[] data = saveData.clone();
        SaveBackend.setJersey(data, row.offset, want);
        if (owner != null) SaveBackend.setJersey(data, owner.offset, old);
        if (statusView != null) statusView.setText("正在写入存档…");

        Log.i("apply start: " + playerName + " pid=" + row.pid + " #" + old + " -> #" + want
                + (owner != null ? " swapWith=" + ownerName + "/" + owner.pid : "")
                + " path=" + savePath);
        final long t0 = System.currentTimeMillis();
        new Thread(() -> {
            SaveBackend.WriteResult wr = SaveBackend.write(this, savePath, data);
            Log.i("apply done in " + (System.currentTimeMillis() - t0) + "ms ok=" + wr.ok
                    + (wr.ok ? "" : " err=" + wr.error));
            Log.write(this, "apply " + playerName + " #" + old + " -> #" + want
                    + (owner != null ? " (swap with " + ownerName + ")" : "")
                    + " ok=" + wr.ok + (wr.ok ? "" : " err=" + wr.error));
            ui.post(() -> {
                if (!wr.ok) {
                    toast("写入失败：" + wr.error);
                    if (statusView != null) statusView.setText("写入失败：" + wr.error);
                    loadSave();           // reload the real file so the list shows the truth
                    return;
                }
                String msg = owner != null
                        ? ("已与 " + ownerName + " 交换 " + old + "↔" + want)
                        : ("#" + want + " 已写入存档");
                toast(msg + "（已校验写入）");
                loadSave();
                pending++;
                updateDone();
                if (statusView != null) {
                    statusView.setText(RootUtil.hasRoot()
                            ? "已写入 " + pending + " 处；全部改完后点「完成并强退游戏」"
                            : "已写入 " + pending + " 处；请回游戏「读取选项」重新读档");
                }
            });
        }).start();
    }

    // ------------------------------------------------------------ overlay dialogs
    private LinearLayout modal;

    /** Service context cannot show an AlertDialog, so every dialog is an overlay view. */
    private LinearLayout newModalBox() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xFF202020);
        bg.setCornerRadius(dp(10));
        bg.setStroke(dp(1), 0xFF4CAF50);
        box.setBackground(bg);
        box.setPadding(dp(12), dp(10), dp(12), dp(10));
        return box;
    }

    private void closeModal() {
        if (modal != null) {
            try { wm.removeView(modal); } catch (Exception ignored) {}
            modal = null;
        }
    }

    private void showModal(LinearLayout box) { showModal(box, false); }

    private void showModalIme(LinearLayout box) { showModal(box, true); }

    private void showModal(LinearLayout box, boolean withKeyboard) {
        closeModal();
        WindowManager.LayoutParams lp = overlayLp();
        lp.width = dp(340);
        lp.height = WindowManager.LayoutParams.WRAP_CONTENT;
        lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        lp.y = dp(56);
        lp.flags = WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN;
        lp.softInputMode = withKeyboard
                ? WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE
                : WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN;
        modal = box;
        try { wm.addView(modal, lp); }
        catch (Exception e) { toast("弹窗失败: " + e); modal = null; }
    }

    private void toast(String s) {
        ui.post(() -> Toast.makeText(this, s, Toast.LENGTH_SHORT).show());
    }
}