package com.zcode.jersey;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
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
 * Non-floating jersey editor embedded in the FIFA14 APK.
 * It reads and rewrites SAVECAREER.* through the same checked SaveBackend as the old app.
 */
public class JerseyActivity extends Activity {
    private static final String PREFS = "jersey";
    private static final String KEY_TEAM = "team_id";
    private static final int REQ_STORAGE = 2001;
    private static final String NL = String.valueOf((char) 10);

    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextView statusView;
    private LinearLayout listView;
    private ScrollView listScroll;
    private EditText searchBox;
    private Button doneBtn;
    private Dialog modal;
    private LinearLayout contentRoot;
    private List<SaveBackend.Block> blocks = new ArrayList<>();
    private SaveBackend.Block teamBlock;
    private byte[] saveData;
    private String savePath;
    private boolean saveChecksumOk;
    private String query = "";
    private int pending;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Log.init(this);
        Log.i("JerseyActivity.onCreate");
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        buildUi();
        if (Build.VERSION.SDK_INT >= 23 && !hasStoragePermission()) {
            requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORAGE);
        } else {
            loadSave();
        }
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == REQ_STORAGE) {
            if (hasStoragePermission()) loadSave();
            else toast("存储权限用于读写 FIFA14 存档；未授权时无法读取或改号");
        }
    }

    private boolean hasStoragePermission() {
        if (Build.VERSION.SDK_INT < 23) return true;
        return checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                == PackageManager.PERMISSION_GRANTED;
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    private int dp(int n) {
        return Math.round(n * getResources().getDisplayMetrics().density);
    }

    private Button btn(String text, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextSize(14);
        b.setAllCaps(false);
        b.setMinHeight(0);
        b.setMinimumHeight(0);
        b.setPadding(dp(13), dp(7), dp(13), dp(7));
        b.setTextColor(Color.WHITE);
        b.setTypeface(null, android.graphics.Typeface.BOLD);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xFF12384D);
        bg.setCornerRadius(dp(2));
        bg.setStroke(dp(1), 0xFF5D93AC);
        b.setBackground(bg);
        b.setOnClickListener(l);
        return b;
    }

    private EditText edit(boolean numeric) {
        EditText e = new EditText(this);
        e.setTextColor(0xFF0D2C40);
        e.setHintTextColor(0xFF8296A2);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xFFF7FBFD);
        bg.setCornerRadius(dp(1));
        bg.setStroke(dp(1), 0xFF7B96A5);
        e.setBackground(bg);
        e.setPadding(dp(12), dp(8), dp(12), dp(8));
        if (numeric) e.setInputType(InputType.TYPE_CLASS_NUMBER);
        return e;
    }

    /** One label of the FIFA14-style top tab strip. */
    private TextView tab(String text, boolean active, View.OnClickListener l) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(24);
        t.setTextColor(active ? 0xFF0B2B40 : 0xFF6F8595);
        t.setTypeface(null, active ? android.graphics.Typeface.BOLD : android.graphics.Typeface.NORMAL);
        t.setGravity(Gravity.CENTER);
        t.setSingleLine(true);
        t.setPadding(dp(3), 0, dp(3), 0);
        if (l != null) { t.setOnClickListener(l); t.setClickable(true); t.setFocusable(true); }
        return t;
    }

    /** A normal Activity view; its light alternating form rows mirror FIFA14's own 显示 options page. */
    private void buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable page = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{0xFFF2F8FB, 0xFFDDEAF0, 0xFFD0DFE7, 0xFFC6D8D9});
        root.setBackground(page);
        root.setPadding(dp(12), 0, dp(12), dp(8));

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        try {
            android.graphics.Bitmap hb = android.graphics.BitmapFactory.decodeStream(
                    getAssets().open("plus/native_form_header.png"));
            head.setBackground(new android.graphics.drawable.BitmapDrawable(getResources(), hb));
        } catch (Exception ignored) {}
        TextView back = new TextView(this);
        back.setText("←");
        back.setTextColor(Color.WHITE);
        back.setTextSize(36);
        back.setGravity(Gravity.CENTER);
        GradientDrawable backBg = new GradientDrawable();
        backBg.setColor(0xFF1D394A);
        backBg.setCornerRadius(dp(1));
        back.setBackground(backBg);
        back.setContentDescription("返回游戏");
        back.setOnClickListener(v -> finish());
        head.addView(back, new LinearLayout.LayoutParams(dp(68), dp(52)));
        head.addView(tab("号码增强", true, null), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1.35f));
        head.addView(tab("球队", false, v -> pickTeam()), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
        head.addView(tab("刷新", false, v -> loadSave()), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
        head.addView(tab("号码规则", false, v -> showRulesDialog()), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1.2f));
        head.addView(tab("恢复备份", false, v -> restoreBackup()), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1.2f));
        root.addView(head, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(80)));

        statusView = new TextView(this);
        statusView.setTextColor(0xFF0B2B40);
        statusView.setTextSize(14);
        statusView.setPadding(dp(18), dp(5), dp(18), dp(4));
        root.addView(statusView);

        LinearLayout searchRow = new LinearLayout(this);
        searchRow.setOrientation(LinearLayout.HORIZONTAL);
        searchRow.setGravity(Gravity.CENTER_VERTICAL);
        searchRow.setBackgroundColor(0xFFE6E6E6);
        TextView searchLabel = new TextView(this);
        searchLabel.setText("搜索球员");
        searchLabel.setTextColor(0xFF0B2B40);
        searchLabel.setTextSize(23);
        searchLabel.setGravity(Gravity.CENTER_VERTICAL);
        searchLabel.setPadding(dp(54), 0, 0, 0);
        searchRow.addView(searchLabel, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
        View searchSplit = new View(this);
        searchSplit.setBackgroundColor(0xFFFFFFFF);
        searchRow.addView(searchSplit, new LinearLayout.LayoutParams(dp(1), ViewGroup.LayoutParams.MATCH_PARENT));
        searchBox = edit(false);
        searchBox.setHint("输入姓名片段，例如 raya");
        searchBox.setSingleLine(true);
        searchBox.setTextSize(22);
        searchBox.setText(query);
        searchBox.addTextChangedListener(new android.text.TextWatcher() {
            public void beforeTextChanged(CharSequence c, int a, int b, int d) {}
            public void onTextChanged(CharSequence c, int a, int b, int d) {}
            public void afterTextChanged(android.text.Editable e) {
                query = e.toString();
                render();
            }
        });
        searchRow.addView(searchBox, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        root.addView(searchRow, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(90)));

        ScrollView sc = new ScrollView(this);
        listView = new LinearLayout(this);
        listView.setOrientation(LinearLayout.VERTICAL);
        listView.setBackgroundColor(0xFFF5FAFC);
        sc.addView(listView);
        root.addView(sc, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        listScroll = sc;

        doneBtn = btn("完成", v -> confirmForceStop());
        doneBtn.setTextSize(18);
        doneBtn.setVisibility(pending > 0 ? View.VISIBLE : View.GONE);
        root.addView(doneBtn);

        TextView foot = new TextView(this);
        foot.setText("写入存档时自动备份为 .bak_jersey、重算 CRC，并逐字节回读校验。");
        foot.setTextColor(0xFF31546A);
        foot.setTextSize(11);
        foot.setPadding(dp(10), dp(4), dp(10), 0);
        root.addView(foot);

        setContentView(root);
        contentRoot = root;
        root.setFocusableInTouchMode(true);
        root.requestFocus();
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN
                | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
    }

    @Override protected void onResume() {
        super.onResume();
        if (searchBox != null) {
            searchBox.clearFocus();
            if (contentRoot != null) contentRoot.requestFocus();
            InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null) imm.hideSoftInputFromWindow(searchBox.getWindowToken(), 0);
        }
    }

    private void updateDone() {
        if (doneBtn == null) return;
        doneBtn.setText((RootUtil.hasRoot() ? "完成并强退游戏" : "完成")
                + "（已改 " + pending + " 处）");
        doneBtn.setVisibility(pending > 0 ? View.VISIBLE : View.GONE);
    }

    private void openGame() {
        try {
            startActivity(new Intent().setClassName(this, "com.ea.game.fifa14.Fifa14Activity"));
        } catch (Exception e) {
            toast("无法打开 FIFA14：" + e);
        }
    }

    private void restoreBackup() {
        final String p = SaveBackend.newestPath();
        if (p == null) { toast("找不到 SAVECAREER 存档"); return; }
        new Thread(() -> {
            boolean ok = SaveBackend.restoreBackup(p);
            Log.i("restore backup path=" + p + " ok=" + ok);
            ui.post(() -> {
                toast(ok ? "已恢复备份；请回游戏重新读档" : "没有找到备份" );
                if (ok) { pending = 0; updateDone(); loadSave(); }
            });
        }).start();
    }

    private void showRulesDialog() {
        SharedPreferences sp = prefs();
        String text = sp.getString(NumberRules.KEY, null);
        if (text == null) text = NumberRules.initialText(this);
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        input.setSingleLine(false);
        input.setMinLines(5);
        input.setGravity(Gravity.TOP | Gravity.START);
        input.setText(text);
        input.setTextSize(15);
        int pad = dp(16);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(pad, pad / 2, pad, 0);
        TextView help = new TextView(this);
        help.setText("每行：队号|永久空缺号码（例：47|3,6）；修改后保存并应用" + NL
                + "例：47|3,6 → 空 3、6；481|16 → 塞维利亚空 16" + NL
                + "取消勾选或删除规则后即可重新使用；清空本队号码后保存也可解除。" + NL
                + "保存并应用后回 FIFA14「读取选项」。转会 / 球探签约后请再点一次。");
        help.setTextSize(13);
        box.addView(help);
        box.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        final SharedPreferences fsp = sp;
        new AlertDialog.Builder(this)
                .setTitle("号码保护规则")
                .setView(box)
                .setPositiveButton("保存并应用", (d, w) -> {
                    String t = input.getText().toString();
                    fsp.edit().putString(NumberRules.KEY, t).apply();
                    String msg = NumberRules.apply(this, t);
                    Log.i("number rules applied: " + msg);
                    if (msg.startsWith("已应用并校验")) pending++;
                    updateDone();
                    new AlertDialog.Builder(this).setTitle("号码保护").setMessage(msg)
                            .setPositiveButton("好", null).show();
                    loadSave();
                })
                .setNegativeButton("取消", null)
                .show();
    }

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
                useTeam = header;
            } else if (useTeam <= 0) {
                useTeam = detectCareerTeam(bs);
            }
            if (useTeam > 0) prefs().edit().putInt(KEY_TEAM, useTeam).apply();
            SaveBackend.Block tb = SaveBackend.teamBlock(bs, useTeam);
            boolean okSum = SaveBackend.checksumOk(data);
            final int shownTeam = useTeam;
            Log.i("save loaded size=" + data.length + " headerTeam=" + header
                    + " useTeam=" + shownTeam + " blocks=" + bs.size()
                    + " rows=" + (tb == null ? 0 : tb.rows) + " checksum=" + okSum);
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
        title.setTextColor(0xFF0B2B40);
        title.setTextSize(19);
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
        box.addView(sc, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(360)));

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
                none.setTextColor(0xFF4B6575);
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
                    + (saveChecksumOk ? " · 校验✓" : " · 校验✗(写入时修复)")
                    + " · " + NumberWindow.status(saveData));
        }
        for (SaveBackend.Row r : rows) {
            listView.addView(rowView(String.format("#%-3d %s", r.jersey(), ix.name(r.pid)), r));
        }
    }

    private LinearLayout rowView(String text, SaveBackend.Row r) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackgroundColor(listView.getChildCount() % 2 == 0 ? 0xFFE6E6E6 : 0xFFD0D4D7);
        row.setPadding(dp(54), 0, dp(12), 0);
        LinearLayout.LayoutParams rowLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(90));
        row.setLayoutParams(rowLp);
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(0xFF0B2B40);
        tv.setTextSize(23);
        tv.setPadding(dp(4), 0, dp(8), 0);
        tv.setSingleLine(true);
        tv.setGravity(Gravity.CENTER_VERTICAL);
        row.addView(tv, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
        View split = new View(this);
        split.setBackgroundColor(0xFFFFFFFF);
        row.addView(split, new LinearLayout.LayoutParams(dp(1), ViewGroup.LayoutParams.MATCH_PARENT));
        TextView change = new TextView(this);
        change.setText("改号  ›");
        change.setTextColor(0xFF0B2B40);
        change.setTextSize(23);
        change.setGravity(Gravity.CENTER);
        change.setClickable(true);
        change.setFocusable(true);
        change.setOnClickListener(v -> askNumber(r));
        row.addView(change, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
        return row;
    }

    private void renderSearch(PlayerIndex ix, String q) {
        String[] tokens = q.toLowerCase().split("[ ]+");
        int shown = 0;
        for (SaveBackend.Block b : blocks) {
            PlayerIndex.Team team = ix.team(b.team);
            String teamName = team == null ? ("team " + b.team) : team.name;
            for (SaveBackend.Row r : b.list) {
                String nm = ix.name(r.pid);
                if (!PlayerIndex.nameMatches(nm, tokens)) continue;
                listView.addView(rowView(String.format("#%-3d %s · %s", r.jersey(), nm, teamName), r));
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
        if (!NumberWindow.open(saveData)) {
            toast(NumberWindow.status(saveData) + "；只能等夏窗/冬窗再改号");
            return;
        }
        PlayerIndex ix0 = PlayerIndex.get(this);
        String nm0 = ix0 == null ? ("pid " + row.pid) : ix0.name(row.pid);
        Log.i("number dialog: " + nm0 + " pid=" + row.pid + " current=#" + row.jersey()
                + " offset=0x" + Integer.toHexString(row.offset));
        LinearLayout box = newModalBox();
        TextView title = new TextView(this);
        title.setText("新号码 · " + nm0 + "（当前 #" + row.jersey() + "）");
        title.setTextColor(0xFF0B2B40);
        title.setTextSize(19);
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
            catch (Exception e) { toast("号码无效"); return; }
            if (want < 1 || want > 99) { toast("号码 1-99"); return; }
            if (want == row.jersey()) { toast("号码没变，仍是 #" + want); closeModal(); return; }
            Log.i("number confirm: " + nm0 + " typed='" + typed + "' want=" + want
                    + " current=" + row.jersey());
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
                    loadSave();
                    return;
                }
                String msg = owner != null
                        ? ("已与 " + ownerName + " 交换 " + old + "↔" + want)
                        : ("#" + want + " 已写入存档");
                toast(msg + "（已校验写入）");
                pending++;
                updateDone();
                loadSave();
            });
        }).start();
    }

    private void confirmForceStop() {
        Log.i("confirm force-stop shown, pending=" + pending);
        if (!RootUtil.hasRoot()) {
            Log.i("no root: finishing activity");
            finish();
            return;
        }
        LinearLayout box = newModalBox();
        TextView t = new TextView(this);
        t.setTextColor(0xFF0B2B40);
        t.setTextSize(16);
        t.setPadding(dp(4), 0, dp(4), dp(8));
        t.setText("改号已写入并校验（本次 " + pending + " 处）。" + NL + NL
                + "返回游戏后请到「读取选项」继续职业生涯重读；如果已在生涯里，建议强退 FIFA14 再打开并读取（会丢失未保存的比赛进度，号码修改保留）。");
        box.addView(t);
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.addView(btn("返回游戏", v -> { closeModal(); finish(); }));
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
            toast("已强退游戏；重新打开并读取生涯即可");
        } else {
            toast("强退失败: " + out);
        }
    }

    private LinearLayout newModalBox() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xFFE5EDF1);
        bg.setCornerRadius(dp(1));
        bg.setStroke(dp(2), 0xFFFFFFFF);
        box.setBackground(bg);
        box.setPadding(dp(12), dp(10), dp(12), dp(10));
        return box;
    }

    private void closeModal() {
        if (modal != null) {
            try { modal.dismiss(); } catch (Exception ignored) {}
            modal = null;
        }
    }

    private void showModal(LinearLayout box) { showModal(box, false); }
    private void showModalIme(LinearLayout box) { showModal(box, true); }

    private void showModal(LinearLayout box, boolean withKeyboard) {
        closeModal();
        final Dialog d = new Dialog(this, android.R.style.Theme_DeviceDefault_Dialog_NoActionBar);
        d.setContentView(box);
        d.setOnDismissListener(di -> { if (modal == d) modal = null; });
        d.show();
        Window w = d.getWindow();
        if (w != null) {
            int width = Math.min(dp(440), getResources().getDisplayMetrics().widthPixels - dp(16));
            w.setLayout(width, ViewGroup.LayoutParams.WRAP_CONTENT);
            WindowManager.LayoutParams wlp = w.getAttributes();
            wlp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
            wlp.y = dp(24);
            wlp.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
                    | (withKeyboard ? WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE
                    : WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN);
            w.setAttributes(wlp);
        }
        modal = d;
    }

    private void toast(String s) {
        ui.post(() -> Toast.makeText(this, s, Toast.LENGTH_SHORT).show());
    }
}
