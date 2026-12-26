package com.zcode.jersey;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.util.TypedValue;
import android.graphics.Rect;
import android.view.Gravity;
import android.view.PixelCopy;
import android.view.SurfaceView;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * In-game entry controls and permanent shirt-number protection, drawn inside
 * Fifa14Activity's own window (same process/task; no separate launcher entry).
 */
public final class GameEntry {
    private static final String TAG = "zcode_jersey_entry";
    private static final String TAG_PLUS = "zcode_jersey_plus_entry";
    private static final String TAG_TRAINING = "zcode_jersey_training_entry";
    private static final String TAG_LINEUP = "zcode_jersey_lineup_entry";
    private static final String TAG_CAREER_PLUS = "zcode_jersey_career_plus_tab";
    private static final String PREFS = "jersey";
    private static final String KEY_TEAM = "team_id";
    private static long lastEnforce;
    private static final Handler WATCH_HANDLER = new Handler(Looper.getMainLooper());
    private static WeakReference<Activity> watchActivity;
    private static WeakReference<View> watchTile;
    private static WeakReference<View> watchTrainingTile;
    private static WeakReference<View> watchLineupTile;
    private static WeakReference<View> watchCareerTab;
    private static boolean watchRunning;
    private static boolean lastSettingsVisible;
    private static boolean lastTrainingVisible;
    private static boolean lastLineupVisible;
    private static boolean lastCareerVisible;
    private static int[] trainingTemplate;
    private static int[] lineupTemplate;
    private static final Runnable SETTINGS_WATCH = new Runnable() {
        @Override public void run() { pollSettingsPage(); }
    };

    private GameEntry() {}

    public static void install(final Activity activity) {
        try {
            int sw0 = activity.getResources().getDisplayMetrics().widthPixels;
            int sh0 = activity.getResources().getDisplayMetrics().heightPixels;
            View old = activity.getWindow().getDecorView().findViewWithTag(TAG_PLUS);
            if (old == null) {
                TextView gTab = new TextView(activity);
                gTab.setTag(TAG_PLUS);
                gTab.setText("全游戏 PLUS");
                gTab.setTextColor(0xFF0B2B40);
                gTab.setTextSize(22);
                gTab.setTypeface(null, android.graphics.Typeface.BOLD);
                gTab.setGravity(Gravity.CENTER);
                gTab.setSingleLine(true);
                gTab.setContentDescription("FIFA14 PLUS 全游戏增强");
                gTab.setClickable(true);
                gTab.setFocusable(true);
                gTab.setVisibility(View.GONE);
                gTab.setOnClickListener(v -> showGlobalPlusDialog(activity));
                FrameLayout.LayoutParams glp = new FrameLayout.LayoutParams(
                        Math.round(250f * sw0 / 1920f), Math.round(92f * sh0 / 1200f),
                        Gravity.TOP | Gravity.END);
                glp.topMargin = Math.round(183f * sh0 / 1200f);
                glp.rightMargin = Math.round(18f * sw0 / 1920f);
                activity.addContentView(gTab, glp);
                old = gTab;
            } else {
                old.bringToFront();
            }

            View oldCareer = activity.getWindow().getDecorView().findViewWithTag(TAG_CAREER_PLUS);
            if (oldCareer == null) {
                TextView cTab = new TextView(activity);
                cTab.setTag(TAG_CAREER_PLUS);
                cTab.setText("PLUS");
                cTab.setTextColor(0xFF0B2B40);
                cTab.setTextSize(20);
                cTab.setTypeface(null, android.graphics.Typeface.BOLD);
                cTab.setGravity(Gravity.CENTER);
                cTab.setSingleLine(true);
                cTab.setContentDescription("FIFA14 PLUS 当前生涯增强");
                cTab.setClickable(true);
                cTab.setFocusable(true);
                cTab.setVisibility(View.GONE);
                cTab.setOnClickListener(v -> showCareerPlusDialog(activity));
                FrameLayout.LayoutParams clp = new FrameLayout.LayoutParams(
                        Math.round(82f * sw0 / 1920f), Math.round(89f * sh0 / 1200f),
                        Gravity.TOP | Gravity.START);
                clp.topMargin = Math.round(184f * sh0 / 1200f);
                clp.leftMargin = Math.round(164f * sw0 / 1920f);
                activity.addContentView(cTab, clp);
                oldCareer = cTab;
            } else {
                oldCareer.bringToFront();
            }
            View oldTraining = activity.getWindow().getDecorView().findViewWithTag(TAG_TRAINING);
            if (oldTraining == null) {
                ImageView trainTile = new ImageView(activity);
                trainTile.setTag(TAG_TRAINING);
                trainTile.setScaleType(ImageView.ScaleType.FIT_XY);
                trainTile.setImageBitmap(loadTrainingTile(activity));
                trainTile.setContentDescription("FIFA14 PLUS：训练增强，每周训练专项与强度");
                trainTile.setClickable(true);
                trainTile.setFocusable(true);
                trainTile.setVisibility(View.GONE);
                trainTile.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        showTrainingPlusDialog(activity);
                    }
                });
                int sw = activity.getResources().getDisplayMetrics().widthPixels;
                int sh = activity.getResources().getDisplayMetrics().heightPixels;
                FrameLayout.LayoutParams tlp = new FrameLayout.LayoutParams(
                        Math.round(800f * sw / 1920f), Math.round(128f * sh / 1200f),
                        Gravity.TOP | Gravity.END);
                tlp.topMargin = Math.round(946f * sh / 1200f);
                tlp.rightMargin = Math.round(24f * sw / 1920f);
                activity.addContentView(trainTile, tlp);
                oldTraining = trainTile;
            } else {
                oldTraining.bringToFront();
            }
            View oldLineup = activity.getWindow().getDecorView().findViewWithTag(TAG_LINEUP);
            if (oldLineup == null) {
                ImageView lineupTile = new ImageView(activity);
                lineupTile.setTag(TAG_LINEUP);
                lineupTile.setScaleType(ImageView.ScaleType.FIT_XY);
                lineupTile.setImageBitmap(loadLineupTile(activity));
                lineupTile.setContentDescription("FIFA14 PLUS：球衣号码增强，号码设置、永久空缺与全队号码");
                lineupTile.setClickable(true);
                lineupTile.setFocusable(true);
                lineupTile.setVisibility(View.GONE);
                lineupTile.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        activity.startActivity(new Intent(activity, JerseyActivity.class));
                    }
                });
                int sw = activity.getResources().getDisplayMetrics().widthPixels;
                int sh = activity.getResources().getDisplayMetrics().heightPixels;
                FrameLayout.LayoutParams llp = new FrameLayout.LayoutParams(
                        Math.round(460f * sw / 1920f), Math.round(68f * sh / 1200f),
                        Gravity.TOP | Gravity.END);
                llp.topMargin = Math.round(26f * sh / 1200f);
                llp.rightMargin = Math.round(44f * sw / 1920f);
                activity.addContentView(lineupTile, llp);
                oldLineup = lineupTile;
            } else {
                oldLineup.bringToFront();
            }
            watchActivity = new WeakReference<Activity>(activity);
            watchTile = new WeakReference<View>(old);
            watchTrainingTile = new WeakReference<View>(oldTraining);
            watchLineupTile = new WeakReference<View>(oldLineup);
            watchCareerTab = new WeakReference<View>(oldCareer);
            if (Build.VERSION.SDK_INT < 26) {
                old.setVisibility(View.VISIBLE);
            } else if (!watchRunning) {
                watchRunning = true;
                WATCH_HANDLER.postDelayed(SETTINGS_WATCH, 300);
            }
            // Re-apply stored protections after returning to the game, so a
            // number the game has just assigned is again kept vacant.
            enforceRules(activity);
        } catch (Throwable ignored) {
            // Never let the optional entry button stop the actual game from starting.
        }
    }

    private static Bitmap loadTrainingTile(Activity activity) throws Exception {
        return BitmapFactory.decodeStream(activity.getAssets().open("plus/plus_training_tile.png"));
    }

    private static Bitmap loadLineupTile(Activity activity) throws Exception {
        return BitmapFactory.decodeStream(activity.getAssets().open("plus/plus_lineup_numbers.png"));
    }

    /** Poll the GL-rendered top tabs at a tiny scale; show the entry only on Settings. */
    private static void pollSettingsPage() {
        Activity a = watchActivity == null ? null : watchActivity.get();
        View tile = watchTile == null ? null : watchTile.get();
        if (a == null || tile == null || a.isFinishing() || a.isDestroyed()) {
            watchRunning = false;
            return;
        }
        if (!a.hasWindowFocus()) {
            WATCH_HANDLER.postDelayed(SETTINGS_WATCH, 500);
            return;
        }
        final Activity activity = a;
        final View entry = tile;
        final int sw = activity.getResources().getDisplayMetrics().widthPixels;
        final int sh = activity.getResources().getDisplayMetrics().heightPixels;
        final int bw = 384;
        final int bh = Math.max(1, Math.round(384f * sh / sw));
        final Bitmap shot = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888);
        try {
            // FIFA14 draws its menus in a GL SurfaceView; a Window PixelCopy sees only
            // the black decor background, so copy that Surface directly.
            SurfaceView surface = findSurfaceView(activity.getWindow().getDecorView());
            if (surface == null) throw new IllegalStateException("no SurfaceView under FIFA14 window");
            PixelCopy.request(surface, new Rect(0, 0, sw, sh), shot,
                    new PixelCopy.OnPixelCopyFinishedListener() {
                        @Override public void onPixelCopyFinished(int result) {
                            boolean careerBar = result == PixelCopy.SUCCESS && isCareerTopBar(shot);
                            boolean visible = result == PixelCopy.SUCCESS && isSettingsTab(shot) && !careerBar;
                            boolean training = result == PixelCopy.SUCCESS && isTrainingScreen(activity, shot);
                            boolean lineup = result == PixelCopy.SUCCESS && isLineupScreen(activity, shot);
                            if (visible != lastSettingsVisible) {
                                Log.i("plus settings tile visible=" + visible);
                                lastSettingsVisible = visible;
                            }
                            if (training != lastTrainingVisible) {
                                Log.i("plus training tile visible=" + training);
                                lastTrainingVisible = training;
                            }
                            if (lineup != lastLineupVisible) {
                                Log.i("plus lineup number tile visible=" + lineup);
                                lastLineupVisible = lineup;
                            }
                            if (careerBar != lastCareerVisible) {
                                Log.i("plus career tab visible=" + careerBar);
                                lastCareerVisible = careerBar;
                            }
                            entry.setVisibility(visible ? View.VISIBLE : View.GONE);
                            View careerEntry = watchCareerTab == null ? null : watchCareerTab.get();
                            if (careerEntry != null) careerEntry.setVisibility(careerBar ? View.VISIBLE : View.GONE);
                            View trainEntry = watchTrainingTile == null ? null : watchTrainingTile.get();
                            if (trainEntry != null) trainEntry.setVisibility(training ? View.VISIBLE : View.GONE);
                            View lineupEntry = watchLineupTile == null ? null : watchLineupTile.get();
                            if (lineupEntry != null) lineupEntry.setVisibility(lineup ? View.VISIBLE : View.GONE);
                            shot.recycle();
                            if (watchRunning) WATCH_HANDLER.postDelayed(SETTINGS_WATCH, 500);
                        }
                    }, WATCH_HANDLER);
        } catch (Throwable t) {
            android.util.Log.e("FIFA14PLUS", "PixelCopy request failed", t);
            shot.recycle();
            WATCH_HANDLER.postDelayed(SETTINGS_WATCH, 800);
        }
    }

    private static SurfaceView findSurfaceView(View v) {
        if (v instanceof SurfaceView) return (SurfaceView) v;
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            for (int i = 0; i < g.getChildCount(); i++) {
                SurfaceView found = findSurfaceView(g.getChildAt(i));
                if (found != null) return found;
            }
        }
        return null;
    }

    /** The active native tab label is the darkest of the four top labels. */
    private static boolean isSettingsTab(Bitmap shot) {
        int w = shot.getWidth(), h = shot.getHeight();
        int[] x0 = {0, 0, 0, 0};
        double[][] spans = {{.1719, .2760}, {.3646, .4896}, {.5729, .6875}, {.7500, .8438}};
        int best = 0, bestMin = 255; int[] minima = new int[spans.length];
        for (int i = 0; i < spans.length; i++) {
            int fromX = (int) Math.floor(spans[i][0] * w);
            int toX = (int) Math.ceil(spans[i][1] * w);
            int fromY = (int) Math.floor(.1500 * h);
            int toY = (int) Math.ceil(.2333 * h);
            int min = 255;
            for (int y = fromY; y < toY; y++) {
                for (int x = fromX; x < toX; x++) {
                    int p = shot.getPixel(x, y);
                    int luma = (int) (((p >> 16 & 255) * 299 + (p >> 8 & 255) * 587 + (p & 255) * 114) / 1000);
                    if (luma < min) min = luma;
                }
            }
            minima[i] = min;
            if (min < bestMin) { bestMin = min; best = i; }
        }
        // At the 384x240 PixelCopy resolution, screens without the four native top tabs (e.g. 读取选项)
        // can look like a dark Settings label. Requiring the other three labels to be bright avoids it.
        return best == 3 && bestMin < 85 && minima[0] > 90 && minima[1] > 90 && minima[2] > 90;
    }

    /** Both the manager-career back-arrow block and right checkmark block are dark on top-bar career pages. */
    private static boolean isCareerTopBar(Bitmap shot) {
        int w = shot.getWidth(), h = shot.getHeight();
        int x1 = (int) (0.014 * w), x2 = (int) (0.080 * w);
        int x3 = (int) (0.918 * w), x4 = (int) (0.987 * w);
        int y1 = (int) (0.153 * h), y2 = (int) (0.230 * h);
        int lc = 0, n = 0, rc = 0;
        for (int y = y1; y < y2; y++) for (int x = x1; x < x2; x++) {
            int p = shot.getPixel(x, y);
            int l = ((p >> 16 & 255) * 299 + (p >> 8 & 255) * 587 + (p & 255) * 114) / 1000;
            if (l < 85) lc++; n++;
        }
        for (int y = y1; y < y2; y++) for (int x = x3; x < x4; x++) {
            int p = shot.getPixel(x, y);
            int l = ((p >> 16 & 255) * 299 + (p >> 8 & 255) * 587 + (p & 255) * 114) / 1000;
            if (l < 85) rc++;
        }
        return lc > n * 0.18 && rc > (x4 - x3) * (y2 - y1) * 0.18;
    }

    /** Whole-game scope tab (top-level Settings only). */
    private static void showGlobalPlusDialog(final Activity a) {
        AlertDialog.Builder b = new AlertDialog.Builder(a, android.R.style.Theme_Material_Light_Dialog_Alert);
        b.setTitle("FIFA14 PLUS · 全游戏");
        b.setMessage("作用范围：全游戏，所有模式。\n\n"
                + "比赛：FIFA14 原版引擎，11 对 11。\n"
                + "球员脸、球场、激烈对抗：EA 原版。\n"
                + "自研 2D / 3D 画面：已移除。\n\n"
                + "只对当前生涯生效的号码与训练增强，请到「经理模式 → 生涯」顶部 PLUS 标签。");
        b.setPositiveButton("关闭", null);
        b.show();
    }

    /** Current-career-only scope tab (top tab bar of manager-career hub pages). */
    private static void showCareerPlusDialog(final Activity a) {
        String teamName = "当前球队";
        try {
            PlayerIndex ix = PlayerIndex.get(a);
            PlayerIndex.Team t = ix == null ? null : ix.team(prefs(a).getInt(KEY_TEAM, -1));
            if (t != null) teamName = t.name;
        } catch (Throwable ignored) {}
        String[] items = {"球员号码增强", "保留空号", "每周训练专项与强度"};
        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(48, 8, 48, 4);
        TextView scope = new TextView(a);
        scope.setText("只对当前经理生涯存档生效，不改其它模式。\n当前球队：" + teamName);
        scope.setTextSize(15);
        scope.setTextColor(0xFF4B6575);
        scope.setPadding(0, 0, 0, 20);
        box.addView(scope, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        final AlertDialog[] dlg = {null};
        for (int i = 0; i < items.length; i++) {
            final int which = i;
            Button row = new Button(a);
            row.setText(items[i]);
            row.setAllCaps(false);
            row.setTextSize(19);
            row.setOnClickListener(v -> {
                if (dlg[0] != null) dlg[0].dismiss();
                if (which == 0) {
                    a.startActivity(new Intent(a, JerseyActivity.class));
                } else if (which == 1) {
                    Intent j = new Intent(a, JerseyActivity.class);
                    j.putExtra("open_empty", true);
                    a.startActivity(j);
                } else {
                    showTrainingPlusDialog(a);
                }
            });
            LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rp.setMargins(0, 0, 0, 10);
            box.addView(row, rp);
        }
        AlertDialog.Builder b = new AlertDialog.Builder(a, android.R.style.Theme_Material_Light_Dialog_Alert);
        b.setTitle("FIFA14 PLUS · 当前生涯");
        b.setView(box);
        b.setNegativeButton("关闭", null);
        dlg[0] = b.show();
    }

    /** True only on FIFA14's GL-rendered manager career 训练 -> 日历 page. */
    private static boolean isTrainingScreen(Activity a, Bitmap shot) {
        int[] tpl = trainingTemplate;
        if (tpl == null) {
            Bitmap t = null;
            try {
                t = BitmapFactory.decodeStream(a.getAssets().open("plus/detect_training.png"));
                if (t == null || t.getWidth() != 96 || t.getHeight() != 60) return false;
                tpl = new int[96 * 60];
                for (int y = 0; y < 60; y++) for (int x = 0; x < 96; x++) {
                    int p = t.getPixel(x, y);
                    tpl[y * 96 + x] = ((p >> 16 & 255) * 299 + (p >> 8 & 255) * 587 + (p & 255) * 114) / 1000;
                }
                trainingTemplate = tpl;
            } catch (Throwable ignored) {
                return false;
            } finally { if (t != null) t.recycle(); }
        }
        Bitmap small = null;
        try {
            small = Bitmap.createScaledBitmap(shot, 96, 60, false);
            long diff = 0;
            for (int y = 0; y < 60; y++) for (int x = 0; x < 96; x++) {
                int p = small.getPixel(x, y);
                int l = ((p >> 16 & 255) * 299 + (p >> 8 & 255) * 587 + (p & 255) * 114) / 1000;
                diff += Math.abs(l - tpl[y * 96 + x]);
            }
            return diff / (96.0 * 60.0) < 24.0;
        } catch (Throwable ignored) {
            return false;
        } finally { if (small != null) small.recycle(); }
    }

    /** True only on FIFA14's original manager-career lineup/阵型设置 pitch screen. */
    private static boolean isLineupScreen(Activity a, Bitmap shot) {
        int[] tpl = lineupTemplate;
        if (tpl == null) {
            Bitmap t = null;
            try {
                t = BitmapFactory.decodeStream(a.getAssets().open("plus/detect_lineup.png"));
                if (t == null || t.getWidth() != 96 || t.getHeight() != 60) return false;
                tpl = new int[96 * 60];
                for (int y = 0; y < 60; y++) for (int x = 0; x < 96; x++) {
                    int p = t.getPixel(x, y);
                    tpl[y * 96 + x] = ((p >> 16 & 255) * 299 + (p >> 8 & 255) * 587 + (p & 255) * 114) / 1000;
                }
                lineupTemplate = tpl;
            } catch (Throwable ignored) { return false; }
            finally { if (t != null) t.recycle(); }
        }
        Bitmap small = null;
        try {
            small = Bitmap.createScaledBitmap(shot, 96, 60, false);
            long diff = 0;
            for (int y = 0; y < 60; y++) for (int x = 0; x < 96; x++) {
                int p = small.getPixel(x, y);
                int l = ((p >> 16 & 255) * 299 + (p >> 8 & 255) * 587 + (p & 255) * 114) / 1000;
                diff += Math.abs(l - tpl[y * 96 + x]);
            }
            return diff / (96.0 * 60.0) < 24.0;
        } catch (Throwable ignored) { return false; }
        finally { if (small != null) small.recycle(); }
    }

    /** Native 球队管理/训练 enhancement choice; the rejected WebView trainer is gone. */
    private static void showTrainingPlusDialog(final Activity a) {
        final String[] drills = {"均衡", "跑位", "配合", "套边", "无球跑位", "阵型保持", "主动逼抢", "主动收缩"};
        final String[] levels = {"轻量", "标准", "高强度"};
        final SharedPreferences p = prefs(a);
        int di = 0, li = 1;
        for (int i = 0; i < drills.length; i++) if (drills[i].equals(p.getString("plus_training_drill", "均衡"))) di = i;
        for (int i = 0; i < levels.length; i++) if (levels[i].equals(p.getString("plus_training_intensity", "标准"))) li = i;
        final int[] choice = {di}, level = {li};

        LinearLayout panel = new LinearLayout(a);
        panel.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{0xFFF7FBFD, 0xFFDCE8EF, 0xFFC8D8E3});
        bg.setStroke(dp(a, 1), 0xFF4F8098);
        panel.setBackground(bg);
        panel.setPadding(dp(a, 24), dp(a, 16), dp(a, 24), dp(a, 16));

        TextView title = new TextView(a);
        title.setText("FIFA14 PLUS · 训练增强");
        title.setTextColor(0xFF0D2C40);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        title.setGravity(Gravity.CENTER_HORIZONTAL);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        panel.addView(title);
        TextView note = new TextView(a);
        note.setText("每周训练专项 · 训练强度 — 原版经理模式 → 阵型设置 → 训练");
        note.setTextColor(0xFF31546A);
        note.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        note.setGravity(Gravity.CENTER_HORIZONTAL);
        note.setPadding(0, dp(a, 2), 0, dp(a, 12));
        panel.addView(note);

        TextView dlab = new TextView(a);
        dlab.setText("每周训练专项");
        dlab.setTextColor(0xFF0D2C40);
        dlab.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19);
        dlab.setTypeface(null, android.graphics.Typeface.BOLD);
        panel.addView(dlab);
        final Button[] db = new Button[drills.length];
        final Runnable paintDrills = new Runnable() {
            @Override public void run() {
                for (int i = 0; i < db.length; i++) paintTrainingChoice(db[i], i == choice[0]);
            }
        };
        LinearLayout drow = null;
        for (int i = 0; i < drills.length; i++) {
            if (i % 4 == 0) {
                drow = new LinearLayout(a); drow.setOrientation(LinearLayout.HORIZONTAL);
                panel.addView(drow, new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            }
            final int idx = i;
            Button b = trainingChoice(a, drills[i]);
            b.setOnClickListener(v -> { choice[0] = idx; paintDrills.run(); });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(a, 58), 1f);
            lp.setMargins(i % 4 == 0 ? 0 : dp(a, 4), 0, i % 4 == 3 ? 0 : dp(a, 4), dp(a, 4));
            drow.addView(b, lp);
            db[i] = b;
        }
        paintDrills.run();

        TextView llab = new TextView(a);
        llab.setText("训练强度");
        llab.setTextColor(0xFF0D2C40);
        llab.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19);
        llab.setTypeface(null, android.graphics.Typeface.BOLD);
        llab.setPadding(0, dp(a, 8), 0, 0);
        panel.addView(llab);
        LinearLayout lrow = new LinearLayout(a);
        lrow.setOrientation(LinearLayout.HORIZONTAL);
        final Button[] lb = new Button[levels.length];
        final Runnable paintLevels = new Runnable() {
            @Override public void run() {
                for (int i = 0; i < lb.length; i++) paintTrainingChoice(lb[i], i == level[0]);
            }
        };
        for (int i = 0; i < levels.length; i++) {
            final int idx = i;
            Button b = trainingChoice(a, levels[i]);
            b.setOnClickListener(v -> { level[0] = idx; paintLevels.run(); });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(a, 54), 1f);
            lp.setMargins(i == 0 ? 0 : dp(a, 4), 0, i == 2 ? 0 : dp(a, 4), dp(a, 4));
            lrow.addView(b, lp);
            lb[i] = b;
        }
        paintLevels.run();
        panel.addView(lrow);

        LinearLayout foot = new LinearLayout(a);
        foot.setOrientation(LinearLayout.HORIZONTAL);
        final Dialog d = new Dialog(a);
        Button save = trainingChoice(a, "保存");
        paintTrainingChoice(save, true);
        save.setOnClickListener(v -> {
            p.edit().putString("plus_training_drill", drills[choice[0]])
                    .putString("plus_training_intensity", levels[level[0]]).apply();
            Toast.makeText(a, "训练专项：" + drills[choice[0]] + " · " + levels[level[0]], Toast.LENGTH_SHORT).show();
            d.dismiss();
        });
        Button cancel = trainingChoice(a, "取消");
        paintTrainingChoice(cancel, false);
        cancel.setOnClickListener(v -> d.dismiss());
        LinearLayout.LayoutParams fp1 = new LinearLayout.LayoutParams(0, dp(a, 54), 1f);
        fp1.setMargins(dp(a, 0), dp(a, 10), dp(a, 4), 0);
        foot.addView(save, fp1);
        LinearLayout.LayoutParams fp2 = new LinearLayout.LayoutParams(0, dp(a, 54), 1f);
        fp2.setMargins(dp(a, 4), dp(a, 10), 0, 0);
        foot.addView(cancel, fp2);
        panel.addView(foot);

        d.requestWindowFeature(Window.FEATURE_NO_TITLE);
        d.setContentView(panel);
        d.show();
        Window w = d.getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(0xFF0E2C3E));
            int screen = a.getResources().getDisplayMetrics().widthPixels;
            w.setLayout(Math.min(dp(a, 1000), screen - dp(a, 16)), ViewGroup.LayoutParams.WRAP_CONTENT);
        }
    }

    private static Button trainingChoice(Activity a, String label) {
        Button b = new Button(a);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        b.setPadding(dp(a, 4), 0, dp(a, 4), 0);
        b.setMinHeight(0);
        b.setMinimumHeight(0);
        return b;
    }

    private static void paintTrainingChoice(Button b, boolean selected) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(selected ? 0xFF1C96CE : 0xFF12384D);
        g.setCornerRadius(2);
        g.setStroke(Math.round(b.getResources().getDisplayMetrics().density), selected ? 0xFFFFFFFF : 0xFF4C7D95);
        b.setBackground(g);
        b.setTextColor(Color.WHITE);
    }

    private static TextView button(Activity a, String label) {
        TextView b = new TextView(a);
        b.setText(label);
        b.setTextColor(Color.WHITE);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        b.setGravity(Gravity.CENTER);
        b.setClickable(true);
        b.setFocusable(true);
        b.setPadding(dp(a, 10), dp(a, 7), dp(a, 10), dp(a, 7));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xDD14532D);
        bg.setCornerRadius(dp(a, 16));
        bg.setStroke(dp(a, 1), 0xCC86EFAC);
        b.setBackground(bg);
        b.setElevation(dp(a, 6));
        return b;
    }

    private static SharedPreferences prefs(Activity a) {
        return a.getSharedPreferences(PREFS, 0);
    }

    private static int dp(Activity a, int v) {
        return (int) (v * a.getResources().getDisplayMetrics().density + 0.5f);
    }

    private static void toast(final Activity a, final String s) {
        a.runOnUiThread(new Runnable() {
            @Override public void run() { Toast.makeText(a, s, Toast.LENGTH_SHORT).show(); }
        });
    }

    private static void enforceRules(final Activity a) {
        final String text = prefs(a).getString(NumberRules.KEY, null);
        if (text == null || text.trim().isEmpty()) return;
        long now = System.currentTimeMillis();
        if (now - lastEnforce < 1000) return;
        lastEnforce = now;
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    String msg = NumberRules.apply(a, text);
                    Log.i("onResume enforce rules: " + msg.replace('\n', ' '));
                } catch (Throwable t) {
                    Log.i("onResume enforce rules failed: " + t);
                }
            }
        }).start();
    }

    /** Parse "3,6 10" -> [3, 6, 10], rejecting anything outside 1..99. */
    private static List<Integer> parseNumbers(String s) {
        List<Integer> out = new ArrayList<>();
        for (String part : s.split("[,，;；\\s]+")) {
            if (part.isEmpty()) continue;
            int n;
            try { n = Integer.parseInt(part); }
            catch (NumberFormatException e) { throw new IllegalArgumentException("号码无效：" + part); }
            if (n < 1 || n > 99) throw new IllegalArgumentException("号码必须在 1–99：" + n);
            if (!out.contains(n)) out.add(n);
        }
        return out;
    }

    private static String vacantText(Activity a, int team) {
        String text = prefs(a).getString(NumberRules.KEY, null);
        if (text != null) {
            try {
                NumberRules.Rule r = NumberRules.parse(text).get(team);
                if (r != null) {
                    StringBuilder sb = new StringBuilder();
                    for (int n : r.vacant) { if (sb.length() > 0) sb.append(','); sb.append(n); }
                    return sb.toString();
                }
            } catch (Exception ignored) {}
        }
        return NumberRules.defaultVacant(team);
    }

    private static String serialize(Map<Integer, NumberRules.Rule> rules) {
        StringBuilder out = new StringBuilder();
        for (NumberRules.Rule r : rules.values()) {
            out.append(r.team).append('|');
            for (int i = 0; i < r.vacant.size(); i++) {
                if (i > 0) out.append(',');
                out.append(r.vacant.get(i));
            }
            out.append('|');
            boolean first = true;
            for (Map.Entry<Integer, Integer> e : r.locked.entrySet()) {
                if (!first) out.append(',');
                first = false;
                out.append(e.getKey()).append('=').append(e.getValue());
            }
            out.append('\n');
        }
        return out.toString();
    }

    /** Add permanent vacant numbers for one team, persist the rule text and apply it to the save. */
    private static String protect(Activity a, int team, List<Integer> numbers) {
        String text = prefs(a).getString(NumberRules.KEY, null);
        Map<Integer, NumberRules.Rule> rules;
        try {
            rules = NumberRules.parse(text == null ? "" : text);
        } catch (Exception e) {
            rules = new java.util.LinkedHashMap<Integer, NumberRules.Rule>();
        }
        NumberRules.Rule r = rules.get(team);
        if (r == null) { r = new NumberRules.Rule(); r.team = team; rules.put(team, r); }
        r.vacant.clear();
        for (int n : numbers) if (!r.vacant.contains(n)) r.vacant.add(n);
        r.locked.clear(); // the visible #2 lock is gone: it is now a built-in bugfix in NumberRules
        java.util.Collections.sort(r.vacant);
        String serialized = serialize(rules);
        prefs(a).edit().putString(NumberRules.KEY, serialized).apply();
        return NumberRules.apply(a, serialized);
    }

    public static void showPermanentProtect(final Activity activity) {
        try {
            final PlayerIndex ix = PlayerIndex.get(activity);
            int teamId = prefs(activity).getInt(KEY_TEAM, -1);
            if (ix == null) { toast(activity, "球员库未加载，无法选择球队"); return; }
            if (ix.team(teamId) == null) {
                String path = SaveBackend.newestPath();
                byte[] save = path == null ? null : SaveBackend.read(activity, path);
                int h = save == null ? -1 : SaveBackend.headerTeam(save);
                teamId = ix.team(h) != null ? h : (ix.teams().isEmpty() ? -1 : ix.teams().get(0).id);
            }
            if (teamId <= 0) { toast(activity, "找不到球队"); return; }

            final int[] chosen = {teamId};
            final TextView teamView = new TextView(activity);
            teamView.setTextColor(Color.WHITE);
            teamView.setTextSize(16);
            final EditText nums = new EditText(activity);
            nums.setHint("永久空缺号码，如 3,6（留空保存=解除本队全部）");
            nums.setInputType(InputType.TYPE_CLASS_TEXT);
            nums.setTextSize(17);
            nums.setSelectAllOnFocus(true);
            final TextView note = new TextView(activity);
            note.setTextColor(0xFFB0BEC5);
            note.setTextSize(12);

            final Runnable refresh = new Runnable() {
                @Override public void run() {
                    PlayerIndex.Team t = ix.team(chosen[0]);
                    teamView.setText("球队：" + (t == null ? ("#" + chosen[0]) : (t.name + "（" + t.id + "）")));
                    nums.setText(vacantText(activity, chosen[0]));
                    note.setText("这些号码永久留空，除非以后清空本框保存以解除。\n"
                            + "原来的持有人会被改到其他空号；AC 米兰 #2 是内置保护，无需输入。\n"
                            + "规则会保存在本机，回到游戏时自动再执行。应用后回 FIFA14「读取选项」重读生涯。");
                }
            };

            LinearLayout box = new LinearLayout(activity);
            box.setOrientation(LinearLayout.VERTICAL);
            box.setPadding(dp(activity, 18), dp(activity, 6), dp(activity, 18), 0);
            box.addView(teamView);
            TextView pick = button(activity, "选择球队");
            pick.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    final List<PlayerIndex.Team> all = new ArrayList<PlayerIndex.Team>(ix.teams());
                    String[] labels = new String[all.size()];
                    for (int i = 0; i < all.size(); i++) {
                        PlayerIndex.Team t = all.get(i);
                        labels[i] = t.name + "  (" + t.id + ")";
                    }
                    new AlertDialog.Builder(activity).setTitle("选择球队")
                            .setItems(labels, (d, which) -> { chosen[0] = all.get(which).id; refresh.run(); })
                            .setNegativeButton("取消", null).show();
                }
            });
            LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            plp.topMargin = dp(activity, 4);
            box.addView(pick, plp);
            box.addView(nums, new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
            box.addView(note);
            refresh.run();

            new AlertDialog.Builder(activity).setTitle("号码永久保护").setView(box)
                    .setPositiveButton("保存并执行", (d, w) -> {
                        final int tm = chosen[0];
                        final String raw = nums.getText().toString();
                        new Thread(new Runnable() {
                            @Override public void run() {
                                String msg;
                                try {
                                    msg = protect(activity, tm, parseNumbers(raw));
                                } catch (Exception e) {
                                    msg = "无法应用：" + e.getMessage();
                                }
                                Log.i("permanent protect team=" + tm + " nums=" + raw + " result=" + msg.replace('\n', ' '));
                                final String show = msg;
                                activity.runOnUiThread(new Runnable() {
                                    @Override public void run() {
                                        new AlertDialog.Builder(activity).setTitle("号码永久保护")
                                                .setMessage(show)
                                                .setPositiveButton("好", null).show();
                                    }
                                });
                            }
                        }).start();
                    })
                    .setNegativeButton("取消", null).show();
        } catch (Throwable t) {
            Log.i("permanent protect dialog failed: " + t);
            toast(activity, "号码保护打开失败：" + t);
        }
    }

    private static String lockNumber(Activity a, int team, int pid, int number) {
        String text = prefs(a).getString(NumberRules.KEY, null);
        Map<Integer, NumberRules.Rule> rules;
        try { rules = NumberRules.parse(text == null ? "" : text); }
        catch (Exception e) { rules = new java.util.LinkedHashMap<Integer, NumberRules.Rule>(); }
        NumberRules.Rule r = rules.get(team);
        if (r == null) { r = new NumberRules.Rule(); r.team = team; rules.put(team, r); }
        r.vacant.remove(Integer.valueOf(number));
        java.util.Iterator<Map.Entry<Integer, Integer>> it = r.locked.entrySet().iterator();
        while (it.hasNext()) if (it.next().getValue() == pid) it.remove();
        r.locked.put(number, pid);
        String serialized = serialize(rules);
        prefs(a).edit().putString(NumberRules.KEY, serialized).apply();
        return NumberRules.apply(a, serialized);
    }

    private static void showLockNumbers(final Activity activity, final int team, final PlayerIndex ix) {
        String path = SaveBackend.newestPath();
        byte[] data = path == null ? null : SaveBackend.read(activity, path);
        if (data == null) { toast(activity, "读不到存档，不能锁定号码"); return; }
        SaveBackend.Block block = SaveBackend.teamBlock(SaveBackend.parse(data), team);
        if (block == null) { toast(activity, "存档里没有该队名单"); return; }
        final List<SaveBackend.Row> rows = new ArrayList<SaveBackend.Row>(block.list);
        java.util.Collections.sort(rows, (a, b) -> Integer.compare(a.jersey(), b.jersey()));
        String[] labels = new String[rows.size()];
        for (int i = 0; i < rows.size(); i++) {
            SaveBackend.Row row = rows.get(i);
            labels[i] = "#" + row.jersey() + "  " + ix.name(row.pid) + "  (pid " + row.pid + ")";
        }
        new AlertDialog.Builder(activity).setTitle("锁定号码 · 选择球员")
                .setItems(labels, (d, which) -> promptLockNumber(activity, team, rows.get(which), ix))
                .setNegativeButton("取消", null).show();
    }

    private static void promptLockNumber(final Activity activity, final int team,
                                          final SaveBackend.Row player, final PlayerIndex ix) {
        final EditText ed = new EditText(activity);
        ed.setText(String.valueOf(player.jersey()));
        ed.setInputType(InputType.TYPE_CLASS_NUMBER);
        ed.setSelectAllOnFocus(true);
        ed.setTextSize(20);
        ed.setPadding(dp(activity, 18), dp(activity, 8), dp(activity, 18), dp(activity, 8));
        new AlertDialog.Builder(activity)
                .setTitle("锁定 " + ix.name(player.pid) + " 的号码")
                .setMessage("输入 1–99。占据该号的其他队员会移到空号；以后此号固定给该球员。")
                .setView(ed)
                .setPositiveButton("锁定", (d, w) -> {
                    final int n;
                    try { n = Integer.parseInt(ed.getText().toString().trim()); }
                    catch (Exception e) { toast(activity, "号码无效"); return; }
                    if (n < 1 || n > 99) { toast(activity, "号码 1–99"); return; }
                    new Thread(new Runnable() { @Override public void run() {
                        String msg;
                        try { msg = lockNumber(activity, team, player.pid, n); }
                        catch (Exception e) { msg = "不能锁定：" + e.getMessage(); }
                        Log.i("lock number team=" + team + " pid=" + player.pid + " number=" + n + " result=" + msg.replace('\n', ' '));
                        final String show = msg;
                        activity.runOnUiThread(new Runnable() { @Override public void run() {
                            new AlertDialog.Builder(activity).setTitle("锁定号码").setMessage(show)
                                    .setPositiveButton("好", null).show();
                        }});
                    }}).start();
                })
                .setNegativeButton("取消", null).show();
    }
}
