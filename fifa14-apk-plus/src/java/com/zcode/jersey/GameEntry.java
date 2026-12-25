package com.zcode.jersey;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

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
    private static final String PREFS = "jersey";
    private static final String KEY_TEAM = "team_id";
    private static long lastEnforce;

    private GameEntry() {}

    public static void install(final Activity activity) {
        try {
            View old = activity.getWindow().getDecorView().findViewWithTag(TAG);
            if (old == null) {
                LinearLayout panel = new LinearLayout(activity);
                panel.setOrientation(LinearLayout.VERTICAL);
                panel.setTag(TAG);
                panel.setGravity(Gravity.CENTER_HORIZONTAL);

                TextView change = button(activity, "换号");
                change.setContentDescription("打开 FIFA14 换号");
                change.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        activity.startActivity(new Intent(activity, JerseyActivity.class));
                    }
                });
                panel.addView(change);

                TextView protect = button(activity, "号码保护");
                protect.setContentDescription("号码永久保护");
                protect.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        showPermanentProtect(activity);
                    }
                });
                LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT);
                plp.topMargin = dp(activity, 4);
                panel.addView(protect, plp);

                TextView modern = button(activity, "现代足球");
                modern.setContentDescription("打开 FIFA14 现代足球中心");
                modern.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        activity.startActivity(new Intent(activity, ModernActivity.class));
                    }
                });
                LinearLayout.LayoutParams mlp = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT);
                mlp.topMargin = dp(activity, 4);
                panel.addView(modern, mlp);

                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.WRAP_CONTENT,
                        FrameLayout.LayoutParams.WRAP_CONTENT,
                        Gravity.END | Gravity.CENTER_VERTICAL);
                lp.rightMargin = dp(activity, 4);
                activity.addContentView(panel, lp);
            } else {
                old.bringToFront();
            }
            // Re-apply stored protections after returning to the game, so a
            // number the game has just assigned is again kept vacant.
            enforceRules(activity);
        } catch (Throwable ignored) {
            // Never let the optional entry button stop the actual game from starting.
        }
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
        if (out.isEmpty()) throw new IllegalArgumentException("请至少输入一个号码");
        return out;
    }

    private static String vacantText(Activity a, int team) {
        String text = prefs(a).getString(NumberRules.KEY, null);
        if (text != null) {
            try {
                NumberRules.Rule r = NumberRules.parse(text).get(team);
                if (r != null && !r.vacant.isEmpty()) {
                    StringBuilder sb = new StringBuilder();
                    for (int n : r.vacant) { if (sb.length() > 0) sb.append(','); sb.append(n); }
                    return sb.toString();
                }
            } catch (Exception ignored) {}
        }
        return "";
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
        for (int n : numbers) {
            if (!r.vacant.contains(n)) r.vacant.add(n);
            r.locked.remove(n); // "permanently vacant" wins over a stale lock
        }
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
            nums.setHint("一个或多个号码，如 3,6,10");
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
                    note.setText("这些号码永久留空；原来的持有人会被改到其他空号。\n"
                            + "规则会保存在本机，回到游戏时自动再执行。\n"
                            + "应用后回 FIFA14「读取选项」重读生涯。");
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
                    .setNeutralButton("锁定号码…", (d, w) -> showLockNumbers(activity, chosen[0], ix))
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
