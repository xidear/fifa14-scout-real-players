package com.zcode.attr;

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
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

public class PanelService extends Service {

    public static final String ACTION_SHOW = "com.zcode.attr.SHOW";
    public static final String ACTION_START = "com.zcode.attr.START";
    public static final String ACTION_TOGGLE = "com.zcode.attr.TOGGLE";
    public static final String ACTION_REMOVE = "com.zcode.attr.REMOVE";
    public static final String ACTION_STOP = "com.zcode.attr.STOP";

    private static final String CHANNEL = "attr_panel";
    private static final int NOTIFICATION_ID = 4712;
    private static final String PREFS = "attr";
    private static final int FAB_DP = 46;
    private static final String NL = String.valueOf((char) 10);

    private static volatile boolean running = false;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private Button fab;
    private LinearLayout panelRoot;
    private WindowManager.LayoutParams fabLp;
    private WindowManager.LayoutParams panelLp;
    private boolean open = false;

    private TextView statusView;
    private LinearLayout listView;
    private ScrollView listScroll;
    private EditText searchBox;
    private String query = "";

    private AttrBackend.Database mainDb;
    private AttrBackend.Database newDb;
    private boolean loading = false;
    private int pendingWrites = 0;

    public static boolean isRunning() {
        return running;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        Log.init(this);
        Log.i("PanelService.onCreate");
        running = true;
        startForegroundCompat();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        makeFab();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        Log.i("PanelService.onStartCommand action=" + action);
        if (ACTION_REMOVE.equals(action)) {
            removeFab();
        } else if (ACTION_STOP.equals(action)) {
            stopSelf();
        } else if (ACTION_START.equals(action)) {
            if (fab == null) makeFab();
        } else if (ACTION_SHOW.equals(action) || ACTION_TOGGLE.equals(action)) {
            if (fab == null) makeFab();
            if (!open) showPanel();
            else if (ACTION_TOGGLE.equals(action)) hidePanel();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        Log.i("PanelService.onDestroy");
        running = false;
        try {
            if (panelRoot != null) wm.removeView(panelRoot);
        } catch (Exception ignored) {
        }
        try {
            if (fab != null) wm.removeView(fab);
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }

    private void startForegroundCompat() {
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "改能力面板",
                    NotificationManager.IMPORTANCE_LOW));
        }
        int pendingFlag = Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0;
        PendingIntent toggle = PendingIntent.getService(this, 1,
                new Intent(this, PanelService.class).setAction(ACTION_TOGGLE),
                PendingIntent.FLAG_UPDATE_CURRENT | pendingFlag);
        PendingIntent stop = PendingIntent.getService(this, 2,
                new Intent(this, PanelService.class).setAction(ACTION_STOP),
                PendingIntent.FLAG_UPDATE_CURRENT | pendingFlag);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        builder.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("改能力面板")
                .setContentText("点这里显示/隐藏面板")
                .setOngoing(true)
                .setContentIntent(toggle)
                .addAction(new Notification.Action.Builder(null, "显示/隐藏", toggle).build())
                .addAction(new Notification.Action.Builder(null, "退出", stop).build());
        startForeground(NOTIFICATION_ID, builder.build());
    }

    private WindowManager.LayoutParams overlayParams() {
        int type = Build.VERSION.SDK_INT >= 26
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT, type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT);
        params.gravity = Gravity.TOP | Gravity.START;
        return params;
    }

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    private void makeFab() {
        fab = new Button(this);
        fab.setText("能");
        fab.setTextSize(15);
        fab.setTextColor(Color.WHITE);
        GradientDrawable background = new GradientDrawable();
        background.setColor(0xB31A1A1A);
        background.setCornerRadius(dp(FAB_DP / 2f));
        background.setStroke(dp(2), 0xFF4CAF50);
        fab.setBackground(background);
        fabLp = overlayParams();
        fabLp.width = dp(FAB_DP);
        fabLp.height = dp(FAB_DP);
        fab.setPadding(0, 0, 0, 0);
        fab.setGravity(Gravity.CENTER);
        fabLp.x = prefs().getInt("fab_x", dp(6));
        fabLp.y = prefs().getInt("fab_y", dp(300));
        fab.setOnClickListener(v -> {
            if (open) hidePanel();
            else showPanel();
        });
        fab.setOnTouchListener(new View.OnTouchListener() {
            float downX;
            float downY;
            int startX;
            int startY;
            int locatedX;
            int locatedY;
            int viewWidth;
            int viewHeight;
            int screenWidth;
            int screenHeight;
            boolean dragging;
            final boolean[] longFired = new boolean[1];
            final Runnable longPress = () -> {
                longFired[0] = true;
                fabMenu();
            };

            @Override
            public boolean onTouch(View v, android.view.MotionEvent event) {
                switch (event.getActionMasked()) {
                    case android.view.MotionEvent.ACTION_DOWN:
                        float centerX = v.getWidth() / 2f;
                        float centerY = v.getHeight() / 2f;
                        float radius = Math.min(centerX, centerY) + dp(2);
                        if (Math.hypot(event.getX() - centerX, event.getY() - centerY) > radius) {
                            return false;
                        }
                        downX = event.getRawX();
                        downY = event.getRawY();
                        startX = fabLp.x;
                        startY = fabLp.y;
                        int[] located = new int[2];
                        fab.getLocationOnScreen(located);
                        locatedX = located[0];
                        locatedY = located[1];
                        viewWidth = fab.getWidth();
                        viewHeight = fab.getHeight();
                        android.graphics.Point size = new android.graphics.Point();
                        wm.getDefaultDisplay().getSize(size);
                        screenWidth = size.x;
                        screenHeight = size.y;
                        dragging = false;
                        longFired[0] = false;
                        ui.postDelayed(longPress, 650);
                        return true;
                    case android.view.MotionEvent.ACTION_MOVE:
                        float deltaX = event.getRawX() - downX;
                        float deltaY = event.getRawY() - downY;
                        if (!dragging && (Math.abs(deltaX) > dp(4) || Math.abs(deltaY) > dp(4))) {
                            dragging = true;
                            ui.removeCallbacks(longPress);
                        }
                        if (dragging) {
                            int viewX = Math.max(0, Math.min(screenWidth - viewWidth,
                                    locatedX + (int) deltaX));
                            int viewY = Math.max(0, Math.min(screenHeight - viewHeight,
                                    locatedY + (int) deltaY));
                            fabLp.x = startX + (viewX - locatedX);
                            fabLp.y = startY + (viewY - locatedY);
                            try {
                                wm.updateViewLayout(fab, fabLp);
                            } catch (Exception ignored) {
                            }
                        }
                        return true;
                    case android.view.MotionEvent.ACTION_UP:
                        ui.removeCallbacks(longPress);
                        if (dragging) {
                            prefs().edit().putInt("fab_x", fabLp.x)
                                    .putInt("fab_y", fabLp.y).apply();
                        } else if (!longFired[0]) {
                            v.performClick();
                        }
                        return true;
                }
                return false;
            }
        });
        try {
            wm.addView(fab, fabLp);
        } catch (Exception e) {
            Log.e("fab addView failed: " + e, e);
            toast("浮窗被拒绝: " + e);
        }
        fab.post(() -> {
            try {
                int[] located = new int[2];
                fab.getLocationOnScreen(located);
                android.graphics.Point size = new android.graphics.Point();
                wm.getDefaultDisplay().getSize(size);
                int viewX = Math.max(0, Math.min(size.x - fab.getWidth(), located[0]));
                int viewY = Math.max(0, Math.min(size.y - fab.getHeight(), located[1]));
                if (viewX != located[0] || viewY != located[1]) {
                    fabLp.x += viewX - located[0];
                    fabLp.y += viewY - located[1];
                    wm.updateViewLayout(fab, fabLp);
                    prefs().edit().putInt("fab_x", fabLp.x)
                            .putInt("fab_y", fabLp.y).apply();
                }
            } catch (Exception ignored) {
            }
        });
    }

    private void fabMenu() {
        Log.i("fab long-press menu shown");
        LinearLayout box = newModalBox();
        TextView title = new TextView(this);
        title.setText("改能力按钮");
        title.setTextColor(Color.WHITE);
        title.setTextSize(15);
        title.setPadding(dp(4), 0, 0, dp(8));
        box.addView(title);
        box.addView(button("移除按钮（通知里可恢复）", v -> {
            closeModal();
            removeFab();
        }));
        box.addView(button("从备份恢复两个数据库", v -> {
            closeModal();
            confirmRestore();
        }));
        box.addView(button("退出面板", v -> {
            closeModal();
            stopSelf();
        }));
        box.addView(button("取消", v -> closeModal()));
        showModal(box);
    }

    private void removeFab() {
        Log.i("fab removed by user");
        hidePanel();
        if (fab != null) {
            try {
                wm.removeView(fab);
            } catch (Exception ignored) {
            }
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
        loadDatabases();
    }

    private void hidePanel() {
        Log.i("panel hide");
        closeModal();
        open = false;
        if (panelRoot != null) {
            try {
                wm.removeView(panelRoot);
            } catch (Exception ignored) {
            }
            panelRoot = null;
        }
        if (fab != null) fab.setAlpha(1f);
    }

    private EditText edit(boolean numeric) {
        EditText field = new EditText(this);
        field.setTextColor(Color.WHITE);
        field.setHintTextColor(0xFF9E9E9E);
        field.setBackgroundColor(0xFF333333);
        field.setPadding(dp(8), dp(6), dp(8), dp(6));
        if (numeric) field.setInputType(InputType.TYPE_CLASS_NUMBER);
        return field;
    }

    private Button button(String text, View.OnClickListener listener) {
        Button item = new Button(this);
        item.setText(text);
        item.setTextSize(11);
        item.setOnClickListener(listener);
        return item;
    }

    private void buildPanel() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable background = new GradientDrawable();
        background.setColor(0xF0191919);
        background.setCornerRadius(dp(10));
        background.setStroke(dp(1), 0xFF4CAF50);
        root.setBackground(background);
        root.setPadding(dp(10), dp(8), dp(10), dp(8));

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = new TextView(this);
        title.setText("改能力");
        title.setTextColor(Color.WHITE);
        title.setTextSize(16);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        title.setPadding(dp(4), 0, dp(8), 0);
        head.addView(title);
        head.addView(button("刷新", v -> loadDatabases()));
        head.addView(button("收起", v -> hidePanel()));
        root.addView(head);

        statusView = new TextView(this);
        statusView.setTextColor(0xFFB0BEC5);
        statusView.setTextSize(11);
        statusView.setPadding(dp(4), dp(2), dp(4), dp(4));
        root.addView(statusView);

        searchBox = edit(false);
        searchBox.setHint("搜索球员（模糊，如 neuer）");
        searchBox.setSingleLine(true);
        searchBox.setTextSize(12);
        searchBox.setText(query);
        searchBox.addTextChangedListener(new android.text.TextWatcher() {
            public void beforeTextChanged(CharSequence text, int a, int b, int c) {
            }

            public void onTextChanged(CharSequence text, int a, int b, int c) {
            }

            public void afterTextChanged(android.text.Editable text) {
                query = text.toString();
                renderList();
            }
        });
        root.addView(searchBox, new LinearLayout.LayoutParams(dp(320),
                LinearLayout.LayoutParams.WRAP_CONTENT));

        ScrollView scroll = new ScrollView(this);
        listView = new LinearLayout(this);
        listView.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(listView);
        root.addView(scroll, new LinearLayout.LayoutParams(dp(320), dp(430)));
        listScroll = scroll;

        panelLp = overlayParams();
        panelLp.width = WindowManager.LayoutParams.WRAP_CONTENT;
        panelLp.flags = WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL;
        panelLp.x = dp(56);
        panelLp.y = dp(96);
        panelRoot = root;
        try {
            wm.addView(panelRoot, panelLp);
        } catch (Exception e) {
            toast("面板显示失败: " + e);
            panelRoot = null;
        }
        if (panelRoot != null) {
            root.addOnLayoutChangeListener((v, left, top, right, bottom, oldLeft, oldTop,
                                            oldRight, oldBottom) -> fitPanel());
        }
    }

    private void fitPanel() {
        if (panelRoot == null || listScroll == null || panelLp == null) return;
        ViewGroup.LayoutParams params = listScroll.getLayoutParams();
        if (!(params instanceof LinearLayout.LayoutParams)) return;
        android.graphics.Point screen = new android.graphics.Point();
        wm.getDefaultDisplay().getRealSize(screen);
        int available = screen.y - panelLp.y - dp(12);
        int chrome = panelRoot.getHeight() - listScroll.getHeight();
        int target = Math.max(dp(140), Math.min(dp(430), available - chrome));
        if (target != params.height) {
            params.height = target;
            listScroll.setLayoutParams(params);
        }
    }

    private void loadDatabases() {
        if (loading) return;
        loading = true;
        if (statusView != null) statusView.setText("读取两个数据库…");
        new Thread(() -> {
            long started = System.currentTimeMillis();
            AttrBackend.Database mainLoaded = AttrBackend.open(this, AttrBackend.MAIN);
            AttrBackend.Database newLoaded = AttrBackend.open(this, AttrBackend.NEWDB);
            long elapsed = System.currentTimeMillis() - started;
            Log.i("databases loaded main=" + (mainLoaded != null)
                    + " new=" + (newLoaded != null) + " in " + elapsed + "ms");
            ui.post(() -> {
                loading = false;
                mainDb = mainLoaded;
                newDb = newLoaded;
                renderList();
            });
        }).start();
    }

    private void renderList() {
        if (listView == null || statusView == null) return;
        listView.removeAllViews();
        if (mainDb == null) {
            statusView.setText("读取失败：请授予存储权限，并确认游戏至少启动过一次");
            return;
        }
        String needle = query.trim();
        statusView.setText("主库 " + mainDb.recordCount + " 人 / New DB "
                + (newDb == null ? "未读到" : newDb.recordCount + " 人")
                + "｜已写入 " + pendingWrites + " 处");
        if (needle.isEmpty()) {
            TextView hint = new TextView(this);
            hint.setText("输入球员名开始搜索。" + NL + "搜索范围是主库全部球员。");
            hint.setTextColor(0xFF9E9E9E);
            hint.setTextSize(12);
            hint.setPadding(dp(4), dp(8), dp(4), dp(8));
            listView.addView(hint);
            return;
        }
        List<Integer> matches = mainDb.searchByName(needle, 40);
        Log.i("search '" + needle + "' -> " + matches.size() + " hits");
        if (matches.isEmpty()) {
            TextView none = new TextView(this);
            none.setText("没有匹配的球员");
            none.setTextColor(0xFF9E9E9E);
            none.setTextSize(12);
            none.setPadding(dp(4), dp(8), dp(4), dp(8));
            listView.addView(none);
            return;
        }
        for (Integer playerId : matches) {
            String name = mainDb.name(playerId);
            int position = mainDb.position(playerId);
            Button row = button((name == null ? ("pid " + playerId) : name)
                    + " · " + AttrBackend.positionName(position)
                    + " · 潜力 " + mainDb.potential(playerId), v -> openEditor(playerId));
            row.setTextSize(12);
            row.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
            listView.addView(row);
        }
    }

    private void openEditor(int playerId) {
        if (mainDb == null) return;
        int position = mainDb.position(playerId);
        String name = mainDb.name(playerId);
        Log.i("open editor pid=" + playerId + " name=" + name + " position=" + position);

        LinearLayout box = newModalBox();
        TextView title = new TextView(this);
        title.setText((name == null ? ("pid " + playerId) : name)
                + "　潜力 " + mainDb.potential(playerId)
                + "　位置 " + AttrBackend.positionName(position));
        title.setTextColor(Color.WHITE);
        title.setTextSize(14);
        title.setPadding(dp(4), 0, dp(4), dp(8));
        box.addView(title);

        LinearLayout positionRow = new LinearLayout(this);
        positionRow.setOrientation(LinearLayout.HORIZONTAL);
        positionRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView positionLabel = new TextView(this);
        positionLabel.setText("位置");
        positionLabel.setTextColor(Color.WHITE);
        positionLabel.setTextSize(13);
        positionRow.addView(positionLabel, new LinearLayout.LayoutParams(dp(110),
                LinearLayout.LayoutParams.WRAP_CONTENT));
        Spinner positionChoice = new Spinner(this);
        ArrayAdapter<String> positionAdapter = new ArrayAdapter<>(this,
                android.R.layout.simple_spinner_item, AttrBackend.POSITION_NAMES);
        positionAdapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        positionChoice.setAdapter(positionAdapter);
        int originalPositionIndex = 0;
        for (int i = 0; i < AttrBackend.POSITION_CODES.length; i++) {
            if (AttrBackend.POSITION_CODES[i] == position) originalPositionIndex = i;
        }
        positionChoice.setSelection(originalPositionIndex);
        positionRow.addView(positionChoice, new LinearLayout.LayoutParams(0,
                LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        box.addView(positionRow);

        final List<EditText> inputs = new ArrayList<>();
        final List<AttrBackend.Field> fields = new ArrayList<>();
        LinearLayout fieldList = new LinearLayout(this);
        fieldList.setOrientation(LinearLayout.VERTICAL);
        for (AttrBackend.Field field : AttrBackend.ATTRIBUTES) {
            LinearLayout line = new LinearLayout(this);
            line.setOrientation(LinearLayout.HORIZONTAL);
            line.setGravity(Gravity.CENTER_VERTICAL);
            TextView label = new TextView(this);
            label.setText(field.label);
            label.setTextColor(Color.WHITE);
            label.setTextSize(13);
            label.setPadding(dp(4), 0, dp(8), 0);
            line.addView(label, new LinearLayout.LayoutParams(dp(110),
                    LinearLayout.LayoutParams.WRAP_CONTENT));
            EditText input = edit(true);
            input.setTextSize(13);
            input.setText(String.valueOf(mainDb.field(playerId, field.bit)));
            line.addView(input, new LinearLayout.LayoutParams(0,
                    LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            fieldList.addView(line);
            inputs.add(input);
            fields.add(field);
        }
        ScrollView attributeScroll = new ScrollView(this);
        attributeScroll.addView(fieldList);
        box.addView(attributeScroll, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(350)));

        LinearLayout targetRow = new LinearLayout(this);
        targetRow.setOrientation(LinearLayout.HORIZONTAL);
        targetRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView targetLabel = new TextView(this);
        targetLabel.setText("目标值");
        targetLabel.setTextColor(Color.WHITE);
        targetLabel.setTextSize(13);
        targetRow.addView(targetLabel, new LinearLayout.LayoutParams(dp(110),
                LinearLayout.LayoutParams.WRAP_CONTENT));
        EditText targetInput = edit(true);
        targetInput.setText("80");
        targetInput.setTextSize(13);
        targetRow.addView(targetInput, new LinearLayout.LayoutParams(dp(62),
                LinearLayout.LayoutParams.WRAP_CONTENT));
        targetRow.addView(button("全部补到目标值", v -> {
            int target;
            try {
                target = Integer.parseInt(targetInput.getText().toString().trim());
            } catch (Exception e) {
                toast("目标值不是数字");
                return;
            }
            if (target < 1 || target > 99) {
                toast("目标值必须在 1-99");
                return;
            }
            int changed = 0;
            for (int i = 0; i < inputs.size(); i++) {
                int current;
                try {
                    current = Integer.parseInt(inputs.get(i).getText().toString().trim());
                } catch (Exception e) {
                    current = mainDb.field(playerId, fields.get(i).bit);
                }
                if (current < target) {
                    inputs.get(i).setText(String.valueOf(target));
                    changed++;
                }
            }
            toast("已把 " + changed + " 项补到 " + target + "，点保存写入");
        }));
        box.addView(targetRow);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.addView(button("保存", v -> {
            List<Integer> values = new ArrayList<>();
            for (int i = 0; i < fields.size(); i++) {
                AttrBackend.Field field = fields.get(i);
                String typed = inputs.get(i).getText().toString().trim();
                int value;
                try {
                    value = Integer.parseInt(typed);
                } catch (Exception e) {
                    toast(field.label + " 不是数字");
                    return;
                }
                if (value < 1 || value > 99) {
                    toast(field.label + " 必须在 1-99");
                    return;
                }
                values.add(value);
            }
            int selected = positionChoice.getSelectedItemPosition();
            int chosenPosition = AttrBackend.POSITION_CODES[selected];
            boolean positionKnown = false;
            for (int code : AttrBackend.POSITION_CODES) {
                if (code == position) positionKnown = true;
            }
            if (!positionKnown && selected == 0) chosenPosition = position;
            closeModal();
            saveFields(playerId, fields, values, chosenPosition);
        }));
        bar.addView(button("取消", v -> closeModal()));
        box.addView(bar);

        showModal(box);
    }

    private void saveFields(int playerId, List<AttrBackend.Field> fields, List<Integer> values,
                            int newPosition) {
        if (statusView != null) statusView.setText("正在写入…");
        new Thread(() -> {
            boolean running = AttrBackend.gameRunning();
            boolean rooted = RootUtil.hasRoot();
            Log.i("save start pid=" + playerId + " gameRunning=" + running + " root=" + rooted);
            if (running && rooted) {
                AttrBackend.forceStop();
                Log.i("save: game stopped before write");
            }

            AttrBackend.Database mainReloaded = AttrBackend.open(this, AttrBackend.MAIN);
            AttrBackend.Database newReloaded = AttrBackend.open(this, AttrBackend.NEWDB);
            if (mainReloaded == null || newReloaded == null) {
                String message = mainReloaded == null ? "主库读取失败" : "New DB 读取失败";
                ui.post(() -> {
                    toast(message);
                    if (statusView != null) statusView.setText(message);
                });
                return;
            }

            List<String> failures = new ArrayList<>();
            for (int i = 0; i < fields.size(); i++) {
                AttrBackend.Field field = fields.get(i);
                int value = values.get(i);
                if (!mainReloaded.setField(playerId, field.bit, value)) {
                    failures.add("主库 " + field.label);
                }
                if (!newReloaded.setField(playerId, field.bit, value)) {
                    failures.add("New DB " + field.label);
                }
            }
            if (newPosition != mainReloaded.position(playerId)) {
                if (!mainReloaded.setPosition(playerId, newPosition)) failures.add("主库 位置");
                if (!newReloaded.setPosition(playerId, newPosition)) failures.add("New DB 位置");
            }
            if (!failures.isEmpty()) {
                String message = "回读不一致: " + failures;
                Log.e(message);
                ui.post(() -> {
                    toast(message);
                    if (statusView != null) statusView.setText(message);
                });
                return;
            }

            AttrBackend.SaveResult mainResult = AttrBackend.writeFile(
                    this, AttrBackend.MAIN.path, mainReloaded.data, ".bak_attr");
            AttrBackend.SaveResult newResult = AttrBackend.writeFile(
                    this, AttrBackend.NEWDB.path, newReloaded.data, ".bak_attr");
            Log.i("save write main=" + mainResult.ok + (mainResult.ok ? "" : " " + mainResult.error)
                    + " new=" + newResult.ok + (newResult.ok ? "" : " " + newResult.error));

            ui.post(() -> {
                if (!mainResult.ok) {
                    toast("主库写入失败：" + mainResult.error);
                    if (statusView != null) statusView.setText("主库写入失败：" + mainResult.error);
                    return;
                }
                if (!newResult.ok) {
                    toast("主库已写入，New DB 失败：" + newResult.error);
                    if (statusView != null) statusView.setText("New DB 写入失败：" + newResult.error);
                } else {
                    pendingWrites++;
                    toast("已写入并校验（" + mainResult.method + "）。冷启动 FIFA14 后生效。");
                }
                loadDatabases();
            });
        }).start();
    }

    private void confirmRestore() {
        LinearLayout box = newModalBox();
        TextView title = new TextView(this);
        title.setText("把主库与 New DB 恢复成 .bak_attr。" + NL + NL
                + "恢复前请关闭 FIFA14。");
        title.setTextColor(Color.WHITE);
        title.setTextSize(14);
        title.setPadding(dp(4), 0, dp(4), dp(8));
        box.addView(title);
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.addView(button("恢复", v -> {
            closeModal();
            new Thread(() -> {
                if (AttrBackend.gameRunning() && RootUtil.hasRoot()) AttrBackend.forceStop();
                boolean main = AttrBackend.restoreBackup(this, AttrBackend.MAIN, ".bak_attr");
                boolean newDb = AttrBackend.restoreBackup(this, AttrBackend.NEWDB, ".bak_attr");
                Log.i("restore main=" + main + " new=" + newDb);
                ui.post(() -> {
                    toast("主库 " + (main ? "已恢复" : "无备份或失败")
                            + " / New DB " + (newDb ? "已恢复" : "无备份或失败"));
                    loadDatabases();
                });
            }).start();
        }));
        bar.addView(button("取消", v -> closeModal()));
        box.addView(bar);
        showModal(box);
    }

    private LinearLayout modal;

    private LinearLayout newModalBox() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable background = new GradientDrawable();
        background.setColor(0xFF202020);
        background.setCornerRadius(dp(10));
        background.setStroke(dp(1), 0xFF4CAF50);
        box.setBackground(background);
        box.setPadding(dp(12), dp(10), dp(12), dp(10));
        return box;
    }

    private void closeModal() {
        if (modal != null) {
            try {
                wm.removeView(modal);
            } catch (Exception ignored) {
            }
            modal = null;
        }
    }

    private void showModal(LinearLayout box) {
        showModal(box, false);
    }

    private void showModalIme(LinearLayout box) {
        showModal(box, true);
    }

    private void showModal(LinearLayout box, boolean withKeyboard) {
        closeModal();
        WindowManager.LayoutParams params = overlayParams();
        params.width = dp(340);
        params.height = WindowManager.LayoutParams.WRAP_CONTENT;
        params.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        params.y = dp(56);
        params.flags = WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN;
        params.softInputMode = withKeyboard
                ? WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE
                : WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN;
        modal = box;
        try {
            wm.addView(modal, params);
        } catch (Exception e) {
            toast("弹窗失败: " + e);
            modal = null;
        }
    }

    private void toast(String message) {
        ui.post(() -> Toast.makeText(this, message, Toast.LENGTH_SHORT).show());
    }
}
