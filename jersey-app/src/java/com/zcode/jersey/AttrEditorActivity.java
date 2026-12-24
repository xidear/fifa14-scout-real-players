package com.zcode.jersey;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 改能力 / 潜力。默认显示当前生涯球队名单（和改号面板一样读 SAVECAREER 的球队块），
 * 输入名字时搜索全存档；存档里找不到再退回搜索 fifa.db。
 */
public class AttrEditorActivity extends Activity {

    private static final int REQUEST_STORAGE = 2201;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private AttrBackend.Database mainDb;
    private AttrBackend.Database newDb;
    private boolean loading;
    private TextView statusView;
    private EditText searchBox;
    private LinearLayout resultsBox;
    private String query = "";
    private PlayerIndex index;
    private List<SaveBackend.Block> saveBlocks = new ArrayList<>();
    private SaveBackend.Block teamBlock;
    private int teamId = -1;
    private String teamName = "";
    private boolean showingEditor;
    private Runnable pendingSearch;

    private static final class Career {
        List<SaveBackend.Block> blocks = new ArrayList<>();
        SaveBackend.Block team;
        int teamId = -1;
        String teamName = "";
    }

    @Override
    protected void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        Log.init(this);
        Log.i("AttrEditorActivity.onCreate");
        setContentView(buildSearchScreen());
        if (Build.VERSION.SDK_INT >= 23 && !hasStoragePermission()) {
            requestPermissions(new String[]{
                    Manifest.permission.READ_EXTERNAL_STORAGE,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQUEST_STORAGE);
        } else {
            loadDatabases();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (!loading && mainDb == null && hasStoragePermission()) loadDatabases();
    }

    @Override
    public void onBackPressed() {
        if (showingEditor) { showSearchScreen(); return; }
        super.onBackPressed();
    }

    private boolean hasStoragePermission() {
        if (Build.VERSION.SDK_INT < 23) return true;
        return checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == REQUEST_STORAGE) {
            if (hasStoragePermission()) loadDatabases();
            else if (statusView != null) statusView.setText("请授予存储权限");
        }
    }

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private EditText input(String hint, boolean numeric) {
        EditText field = new EditText(this);
        field.setTextColor(Color.WHITE);
        field.setHintTextColor(0xFF9E9E9E);
        field.setBackgroundColor(0xFF333333);
        field.setPadding(dp(8), dp(6), dp(8), dp(6));
        field.setHint(hint);
        if (numeric) field.setInputType(InputType.TYPE_CLASS_NUMBER);
        return field;
    }

    private Button button(String text, View.OnClickListener listener) {
        Button button = new Button(this);
        button.setText(text);
        button.setTextSize(13);
        button.setOnClickListener(listener);
        return button;
    }

    private TextView text(String value, int size, int color) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        return view;
    }

    /** The numeric IME on the tablet has no dismiss control, so the editor exposes its own. */
    private void hideKeyboard() {
        InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (imm == null) return;
        View focus = getCurrentFocus();
        if (focus != null) {
            imm.hideSoftInputFromWindow(focus.getWindowToken(), 0);
            focus.clearFocus();
        }
        if (getWindow() != null && getWindow().getDecorView() != null) {
            imm.hideSoftInputFromWindow(getWindow().getDecorView().getWindowToken(), 0);
        }
    }

    private EditText numberInput(String value) {
        EditText field = input("", true);
        field.setText(value);
        field.setTextSize(15);
        field.setSingleLine(true);
        field.setGravity(Gravity.CENTER);
        field.setPadding(dp(4), dp(4), dp(4), dp(4));
        field.setImeOptions(EditorInfo.IME_ACTION_DONE);
        field.setSelectAllOnFocus(true);
        field.setOnEditorActionListener((v, actionId, event) -> {
            hideKeyboard();
            v.clearFocus();
            return true;
        });
        return field;
    }

    private View buildSearchScreen() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(16), dp(16), dp(16), dp(16));
        root.setBackgroundColor(0xFF121212);

        TextView title = text("改能力 / 潜力", 24, Color.WHITE);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        root.addView(title);
        root.addView(text("默认显示当前生涯球队名单；输入球员名搜索全存档。\n点球员改属性、潜力与位置，保存后冷启动 FIFA14 生效。", 13, 0xFFB0BEC5));

        statusView = text(mainDb == null ? "读取数据库和当前球队…" : "读取当前球队…", 13, 0xFFB0BEC5);
        statusView.setPadding(0, dp(8), 0, dp(8));
        root.addView(statusView);

        LinearLayout searchRow = new LinearLayout(this);
        searchRow.setOrientation(LinearLayout.HORIZONTAL);
        searchBox = input("搜索球员（模糊，如 raya）；清空回到当前球队", false);
        searchBox.setSingleLine(true);
        searchBox.setText(query);
        searchBox.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            public void onTextChanged(CharSequence s, int a, int b, int c) {}
            public void afterTextChanged(Editable s) {
                query = s.toString();
                scheduleSearch();
            }
        });
        searchRow.addView(searchBox, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        searchRow.addView(button("刷新", v -> loadDatabases()));
        root.addView(searchRow);

        resultsBox = new LinearLayout(this);
        resultsBox.setOrientation(LinearLayout.VERTICAL);
        ScrollView resultsScroll = new ScrollView(this);
        resultsScroll.addView(resultsBox);
        root.addView(resultsScroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        return root;
    }

    private void scheduleSearch() {
        if (pendingSearch != null) ui.removeCallbacks(pendingSearch);
        pendingSearch = () -> {
            pendingSearch = null;
            if (!showingEditor) renderResults();
        };
        ui.postDelayed(pendingSearch, 120);
    }

    private Career loadCareer(PlayerIndex ix) {
        Career c = new Career();
        try {
            String path = SaveBackend.newestPath();
            if (path == null) return c;
            byte[] data = SaveBackend.read(this, path);
            if (data == null) return c;
            if (ix != null) ix.setSaveNames(data);
            c.blocks = SaveBackend.parse(data);
            int use = SaveBackend.headerTeam(data);
            if (use <= 0 || SaveBackend.teamBlock(c.blocks, use) == null) {
                int pref = getSharedPreferences("jersey", MODE_PRIVATE).getInt("team_id", -1);
                if (pref > 0 && SaveBackend.teamBlock(c.blocks, pref) != null) use = pref;
                else use = detectLargestTeam(c.blocks);
            }
            c.team = SaveBackend.teamBlock(c.blocks, use);
            c.teamId = use;
            if (ix != null && use > 0) {
                PlayerIndex.Team t = ix.team(use);
                c.teamName = t == null ? ("team " + use) : t.name;
            }
        } catch (Exception e) {
            Log.e("AttrEditorActivity loadCareer failed", e);
        }
        return c;
    }

    private static int detectLargestTeam(List<SaveBackend.Block> blocks) {
        SaveBackend.Block best = null;
        for (SaveBackend.Block b : blocks) {
            if (best == null || b.rows > best.rows
                    || (b.rows == best.rows && b.team < best.team)) best = b;
        }
        return best == null ? -1 : best.team;
    }

    private void loadDatabases() {
        if (loading) return;
        loading = true;
        if (statusView != null) statusView.setText("读取数据库和当前球队…");
        new Thread(() -> {
            final AttrBackend.Database loadedMain = AttrBackend.open(this, AttrBackend.MAIN);
            final AttrBackend.Database loadedNew = AttrBackend.open(this, AttrBackend.NEWDB);
            final PlayerIndex loadedIndex = PlayerIndex.get(this);
            final Career career = loadCareer(loadedIndex);
            Log.i("AttrEditorActivity load main=" + (loadedMain != null)
                    + " new=" + (loadedNew != null) + " team=" + career.teamId
                    + " rows=" + (career.team == null ? 0 : career.team.rows));
            ui.post(() -> {
                loading = false;
                mainDb = loadedMain;
                newDb = loadedNew;
                index = loadedIndex;
                saveBlocks = career.blocks;
                teamBlock = career.team;
                teamId = career.teamId;
                teamName = career.teamName;
                if (showingEditor || resultsBox == null) return;
                if (mainDb == null) {
                    statusView.setText("读取数据库失败：请授予存储权限，并确认游戏至少启动过一次");
                    resultsBox.removeAllViews();
                    return;
                }
                renderResults();
            });
        }).start();
    }

    private String playerName(int pid) {
        if (index != null) return index.name(pid);
        if (mainDb != null) {
            String n = mainDb.name(pid);
            if (n != null) return n;
        }
        return "pid " + pid;
    }

    private String teamLabel(int id) {
        if (index != null) {
            PlayerIndex.Team t = index.team(id);
            if (t != null) return t.name;
        }
        return "队 " + id;
    }

    private void renderResults() {
        if (resultsBox == null || mainDb == null) return;
        resultsBox.removeAllViews();
        String q = query == null ? "" : query.trim();
        if (q.isEmpty()) renderTeam();
        else renderSaveSearch(q);
    }

    private void renderTeam() {
        if (teamBlock == null || teamBlock.list.isEmpty()) {
            statusView.setText("未读到当前生涯球队名单；可输入球员名搜索数据库");
            resultsBox.addView(text("未读到当前球队存档（读取 SAVECAREER 需要 root）。", 13, 0xFF9E9E9E));
            return;
        }
        List<SaveBackend.Row> rows = new ArrayList<>(teamBlock.list);
        Collections.sort(rows, Comparator.comparingInt(SaveBackend.Row::jersey));
        statusView.setText("当前球队：" + (teamName.isEmpty() ? "队 " + teamId : teamName)
                + " (id " + teamId + ") · " + rows.size() + " 人\n主库 "
                + mainDb.recordCount + " 人 / New DB "
                + (newDb == null ? "未读到" : newDb.recordCount + " 人"));
        for (SaveBackend.Row r : rows) {
            boolean editable = mainDb.row(r.pid) >= 0;
            String caption = "#" + r.jersey() + "  " + playerName(r.pid);
            if (editable) {
                caption += " · " + AttrBackend.positionName(mainDb.position(r.pid))
                        + " · 潜力 " + mainDb.potential(r.pid);
                addPlayerRow(r.pid, caption, AttrGuide.summary(mainDb, r.pid));
            } else {
                caption += " · 生涯生成球员";
                addPlayerRow(r.pid, caption, null);
            }
        }
    }

    private void renderSaveSearch(String q) {
        String[] tokens = q.toLowerCase().split("[ ]+");
        int shown = 0;
        for (SaveBackend.Block b : saveBlocks) {
            String tn = teamLabel(b.team);
            for (SaveBackend.Row r : b.list) {
                String nm = playerName(r.pid);
                if (!PlayerIndex.nameMatches(nm, tokens)) continue;
                boolean editable = mainDb.row(r.pid) >= 0;
                String caption = "#" + r.jersey() + "  " + nm + " · " + tn;
                if (editable) {
                    caption += " · " + AttrBackend.positionName(mainDb.position(r.pid))
                            + " · 潜力 " + mainDb.potential(r.pid);
                    addPlayerRow(r.pid, caption, AttrGuide.summary(mainDb, r.pid));
                } else {
                    caption += " · 生涯生成球员";
                    addPlayerRow(r.pid, caption, null);
                }
                if (++shown >= 300) break;
            }
            if (shown >= 300) break;
        }
        Log.i("AttrEditorActivity save search '" + q + "' hits=" + shown);
        if (shown == 0) { renderDbSearch(q); return; }
        statusView.setText("搜索 “" + q + "”：全存档 " + shown + " 人 · 清空搜索返回当前球队");
    }

    private void renderDbSearch(String q) {
        List<Integer> hits = mainDb.searchByName(q, 60);
        if (hits.isEmpty()) {
            statusView.setText("没有匹配 “" + q + "” 的球员");
            resultsBox.addView(text("没有匹配的球员", 13, 0xFF9E9E9E));
            return;
        }
        statusView.setText("存档中未找到 “" + q + "”；数据库匹配 " + hits.size() + " 人");
        for (Integer playerId : hits) {
            String caption = playerName(playerId) + " · "
                    + AttrBackend.positionName(mainDb.position(playerId))
                    + " · 潜力 " + mainDb.potential(playerId);
            addPlayerRow(playerId, caption, AttrGuide.summary(mainDb, playerId));
        }
    }

    private void addPlayerRow(final int playerId, String caption, String stats) {
        final boolean editable = mainDb.row(playerId) >= 0;
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.VERTICAL);
        row.setPadding(dp(10), dp(5), dp(10), dp(5));
        row.setBackgroundColor(editable ? 0xFF1E1E1E : 0xFF161616);
        TextView line1 = text(caption, 15, editable ? Color.WHITE : 0xFF9E9E9E);
        line1.setTypeface(null, android.graphics.Typeface.BOLD);
        row.addView(line1);
        if (stats != null && !stats.isEmpty()) {
            TextView line2 = text(stats, 13, 0xFFB0BEC5);
            line2.setPadding(0, dp(1), 0, 0);
            row.addView(line2);
        }
        row.setClickable(true);
        row.setFocusable(true);
        row.setOnClickListener(v -> {
            if (editable) showEditor(playerId);
            else toast("该球员是生涯生成球员，不在 fifa.db 中，无法改能力/潜力");
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(3);
        resultsBox.addView(row, lp);
    }

    private void showEditor(int playerId) {
        if (mainDb == null || mainDb.row(playerId) < 0) {
            toast("该球员是生涯生成球员，不在 fifa.db 中，无法改能力/潜力");
            return;
        }
        showingEditor = true;
        if (searchBox != null) {
            InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null) imm.hideSoftInputFromWindow(searchBox.getWindowToken(), 0);
        }
        setContentView(buildEditor(playerId));
    }

    private void showSearchScreen() {
        showingEditor = false;
        setContentView(buildSearchScreen());
        if (mainDb != null) renderResults();
    }

    private View buildEditor(final int playerId) {
        final AttrBackend.Database database = mainDb;
        final int originalPosition = database.position(playerId);
        final String name = playerName(playerId);
        final int widthDp = getResources().getConfiguration().screenWidthDp;
        final int columns = widthDp >= 900 ? 4 : widthDp >= 600 ? 3 : widthDp >= 380 ? 2 : 1;

        final LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xFF121212);

        ScrollView scroll = new ScrollView(this);
        final LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(16), dp(8), dp(16), dp(8));
        content.setClickable(true);
        content.setOnClickListener(v -> hideKeyboard());
        scroll.addView(content);
        root.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = text(name, 20, Color.WHITE);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        header.addView(title, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        header.addView(button("返回", v -> {
            hideKeyboard();
            showSearchScreen();
        }));
        content.addView(header);

        final TextView guideView = text("", 13, 0xFFFFB74D);
        guideView.setPadding(0, dp(2), 0, dp(2));
        content.addView(guideView);

        final Map<String, EditText> inputByKey = new HashMap<>();
        final Map<String, TextView> labelByKey = new HashMap<>();

        LinearLayout controls = new LinearLayout(this);
        controls.setOrientation(LinearLayout.HORIZONTAL);
        controls.setGravity(Gravity.CENTER_VERTICAL);
        controls.addView(text("位置", 14, Color.WHITE));
        final Spinner positionChoice = new Spinner(this);
        ArrayAdapter<String> adapter = new ArrayAdapter<>(this,
                android.R.layout.simple_spinner_item, AttrBackend.POSITION_NAMES);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        positionChoice.setAdapter(adapter);
        int positionIndex = AttrGuide.positionIndex(originalPosition);
        final boolean positionKnown = positionIndex >= 0;
        positionChoice.setSelection(positionKnown ? positionIndex : 0);
        controls.addView(positionChoice, new LinearLayout.LayoutParams(dp(96),
                ViewGroup.LayoutParams.WRAP_CONTENT));

        controls.addView(text(" 潜力", 14, Color.WHITE));
        final EditText potentialInput = numberInput(String.valueOf(database.potential(playerId)));
        controls.addView(potentialInput, new LinearLayout.LayoutParams(dp(56),
                ViewGroup.LayoutParams.WRAP_CONTENT));
        inputByKey.put("potential", potentialInput);

        controls.addView(text(" 目标值", 14, Color.WHITE));
        final EditText targetInput = numberInput("80");
        controls.addView(targetInput, new LinearLayout.LayoutParams(dp(56),
                ViewGroup.LayoutParams.WRAP_CONTENT));

        final Button fillButton = button("全部补到目标值", v -> {
            hideKeyboard();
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
            for (AttrBackend.Field field : AttrBackend.ATTRIBUTES) {
                EditText in = inputByKey.get(field.key);
                if (in == null) continue;
                int current;
                try {
                    current = Integer.parseInt(in.getText().toString().trim());
                } catch (Exception e) {
                    current = database.field(playerId, field.bit);
                }
                if (current < target) {
                    in.setText(String.valueOf(target));
                    changed++;
                }
            }
            toast("已把 " + changed + " 项补到 " + target + "，点保存写入");
        });
        controls.addView(fillButton);
        content.addView(controls);

        // FIFA14-like groups in a compact grid: 3 columns on the Mi Pad 4 landscape window.
        for (AttrGuide.Group group : AttrGuide.GROUPS) {
            TextView heading = text(group.label, 13, 0xFF80CBC4);
            heading.setTypeface(null, android.graphics.Typeface.BOLD);
            heading.setPadding(0, dp(4), 0, 0);
            content.addView(heading);
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            int inRow = 0;
            for (String key : group.keys) {
                final AttrBackend.Field field = AttrBackend.field(key);
                if (field == null) continue;
                LinearLayout cell = new LinearLayout(this);
                cell.setOrientation(LinearLayout.HORIZONTAL);
                cell.setGravity(Gravity.CENTER_VERTICAL);
                cell.setPadding(dp(3), 0, dp(3), 0);
                TextView label = text(field.label, 14, Color.WHITE);
                cell.addView(label, new LinearLayout.LayoutParams(0,
                        ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                EditText fieldInput = numberInput(String.valueOf(database.field(playerId, field.bit)));
                cell.addView(fieldInput, new LinearLayout.LayoutParams(dp(56),
                        ViewGroup.LayoutParams.WRAP_CONTENT));
                row.addView(cell, new LinearLayout.LayoutParams(0,
                        ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                labelByKey.put(key, label);
                inputByKey.put(key, fieldInput);
                inRow++;
                if (inRow == columns) {
                    content.addView(row);
                    row = new LinearLayout(this);
                    row.setOrientation(LinearLayout.HORIZONTAL);
                    inRow = 0;
                }
            }
            if (inRow > 0) {
                for (int i = inRow; i < columns; i++) {
                    row.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1f));
                }
                content.addView(row);
            }
        }

        final Runnable updateGuide = new Runnable() {
            @Override
            public void run() {
                int selected = positionChoice.getSelectedItemPosition();
                if (selected < 0) selected = 0;
                int code = AttrBackend.POSITION_CODES[selected];
                if (!positionKnown && selected == 0) code = originalPosition;
                String[] recommended = AttrGuide.suggested(code);
                Set<String> recommendedSet = new HashSet<>();
                StringBuilder sb = new StringBuilder("位置建议（")
                        .append(AttrGuide.positionText(code)).append("）· 优先修改：");
                for (String key : recommended) {
                    AttrBackend.Field field = AttrBackend.field(key);
                    if (field == null) continue;
                    if (recommendedSet.size() > 0) sb.append("、");
                    sb.append(field.label);
                    recommendedSet.add(key);
                }
                guideView.setText(sb.toString());
                for (Map.Entry<String, TextView> e : labelByKey.entrySet()) {
                    boolean rec = recommendedSet.contains(e.getKey());
                    e.getValue().setText((rec ? "★ " : "") + AttrBackend.field(e.getKey()).label);
                    e.getValue().setTextColor(rec ? 0xFFFFB74D : Color.WHITE);
                }
            }
        };
        positionChoice.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int pos, long id) {
                updateGuide.run();
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {}
        });
        updateGuide.run();

        TextView note = text("★ 为该位置建议优先修改的能力。潜力是独立字段；综合由游戏按属性计算。\n点「收起键盘」或输入法的完成键可收起数字键盘。", 12, 0xFF9E9E9E);
        note.setPadding(0, dp(6), 0, 0);
        content.addView(note);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setPadding(dp(16), dp(4), dp(16), dp(8));
        bar.addView(button("收起键盘", v -> hideKeyboard()), new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button save = button("保存到两个数据库", v -> {
            hideKeyboard();
            List<Integer> values = new ArrayList<>();
            for (AttrBackend.Field field : AttrBackend.ATTRIBUTES) {
                EditText in = inputByKey.get(field.key);
                int value;
                try {
                    value = Integer.parseInt(in == null ? "" : in.getText().toString().trim());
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
            if (selected < 0) selected = 0;
            int chosenPosition = AttrBackend.POSITION_CODES[selected];
            if (!positionKnown && selected == 0) chosenPosition = originalPosition;
            saveValues(playerId, AttrBackend.ATTRIBUTES, values, chosenPosition);
        });
        bar.addView(save, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 2f));
        root.addView(bar);

        return root;
    }

    private void saveValues(int playerId, List<AttrBackend.Field> fields,
                            List<Integer> values, int chosenPosition) {
        Log.i("AttrEditorActivity save start pid=" + playerId);
        new Thread(() -> {
            boolean running = AttrBackend.gameRunning();
            boolean rooted = RootUtil.hasRoot();
            Log.i("AttrEditorActivity save running=" + running + " root=" + rooted);
            if (running && rooted) AttrBackend.forceStop();
            final AttrBackend.Database mainReloaded = AttrBackend.open(this, AttrBackend.MAIN);
            final AttrBackend.Database newReloaded = AttrBackend.open(this, AttrBackend.NEWDB);
            if (mainReloaded == null || newReloaded == null) {
                fail("读取数据库失败：" + (mainReloaded == null ? "主库" : "New DB"));
                return;
            }
            List<String> failures = new ArrayList<>();
            for (int i = 0; i < fields.size(); i++) {
                AttrBackend.Field field = fields.get(i);
                int value = values.get(i);
                if (!mainReloaded.setField(playerId, field.bit, value)) failures.add("主库 " + field.label);
                if (!newReloaded.setField(playerId, field.bit, value)) failures.add("New DB " + field.label);
            }
            if (chosenPosition != mainReloaded.position(playerId)) {
                if (!mainReloaded.setPosition(playerId, chosenPosition)) failures.add("主库 位置");
                if (!newReloaded.setPosition(playerId, chosenPosition)) failures.add("New DB 位置");
            }
            if (!failures.isEmpty()) {
                fail("回读不一致：" + failures);
                return;
            }
            AttrBackend.SaveResult mainResult = AttrBackend.writeFile(
                    this, AttrBackend.MAIN.path, mainReloaded.data, ".bak_attr");
            if (!mainResult.ok) {
                fail("主库写入失败：" + mainResult.error);
                return;
            }
            AttrBackend.SaveResult newResult = AttrBackend.writeFile(
                    this, AttrBackend.NEWDB.path, newReloaded.data, ".bak_attr");
            if (!newResult.ok) {
                fail("主库已写入，New DB 失败：" + newResult.error);
                return;
            }
            Log.i("AttrEditorActivity save ok method=" + mainResult.method);
            ui.post(() -> {
                mainDb = mainReloaded;
                newDb = newReloaded;
                Toast.makeText(this, "已写入并校验（" + mainResult.method
                        + "）。冷启动 FIFA14 后生效。", Toast.LENGTH_LONG).show();
                setContentView(buildEditor(playerId));
            });
        }).start();
    }

    private void fail(String message) {
        Log.e("AttrEditorActivity " + message);
        ui.post(() -> Toast.makeText(this, message, Toast.LENGTH_LONG).show());
    }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }
}
