package com.zcode.jersey;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

public class AttrEditorActivity extends Activity {

    private static final int REQUEST_STORAGE = 2201;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private AttrBackend.Database mainDb;
    private AttrBackend.Database newDb;
    private boolean loading;
    private TextView statusView;
    private EditText searchBox;
    private LinearLayout resultsBox;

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

    private View buildSearchScreen() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(16), dp(16), dp(16), dp(16));
        root.setBackgroundColor(0xFF121212);

        TextView title = text("改能力 / 潜力", 24, Color.WHITE);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        root.addView(title);
        root.addView(text("搜索任意球员，编辑属性、潜力与位置。\n保存后冷启动 FIFA14 生效。", 13, 0xFFB0BEC5));

        statusView = text("读取数据库…", 13, 0xFFB0BEC5);
        statusView.setPadding(0, dp(8), 0, dp(8));
        root.addView(statusView);

        LinearLayout searchRow = new LinearLayout(this);
        searchRow.setOrientation(LinearLayout.HORIZONTAL);
        searchBox = input("搜索球员，例如 Maignan", false);
        searchBox.setSingleLine(true);
        searchRow.addView(searchBox, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button searchButton = button("搜索", v -> search());
        searchRow.addView(searchButton);
        root.addView(searchRow);

        resultsBox = new LinearLayout(this);
        resultsBox.setOrientation(LinearLayout.VERTICAL);
        ScrollView resultsScroll = new ScrollView(this);
        resultsScroll.addView(resultsBox);
        root.addView(resultsScroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        return root;
    }

    private void loadDatabases() {
        if (loading) return;
        loading = true;
        if (statusView != null) statusView.setText("读取数据库…");
        new Thread(() -> {
            final AttrBackend.Database loadedMain = AttrBackend.open(this, AttrBackend.MAIN);
            final AttrBackend.Database loadedNew = AttrBackend.open(this, AttrBackend.NEWDB);
            Log.i("AttrEditorActivity load main=" + (loadedMain != null)
                    + " new=" + (loadedNew != null));
            ui.post(() -> {
                loading = false;
                mainDb = loadedMain;
                newDb = loadedNew;
                if (statusView != null) {
                    statusView.setText(loadedMain == null
                            ? "读取失败：请授予存储权限，并确认游戏至少启动过一次"
                            : "主库 " + loadedMain.recordCount + " 人 / New DB "
                            + (loadedNew == null ? "未读到" : loadedNew.recordCount + " 人"));
                }
                search();
            });
        }).start();
    }

    private void search() {
        if (mainDb == null || resultsBox == null) return;
        String query = searchBox.getText().toString().trim();
        resultsBox.removeAllViews();
        if (query.isEmpty()) {
            resultsBox.addView(text("输入球员名开始搜索。支持模糊搜索。", 13, 0xFF9E9E9E));
            return;
        }
        final AttrBackend.Database database = mainDb;
        new Thread(() -> {
            final List<Integer> hits = database.searchByName(query, 40);
            Log.i("AttrEditorActivity search '" + query + "' hits=" + hits.size());
            ui.post(() -> showResults(database, hits));
        }).start();
    }

    private void showResults(AttrBackend.Database database, List<Integer> hits) {
        if (resultsBox == null) return;
        resultsBox.removeAllViews();
        if (hits.isEmpty()) {
            resultsBox.addView(text("没有匹配的球员", 13, 0xFF9E9E9E));
            return;
        }
        for (Integer playerId : hits) {
            String name = database.name(playerId);
            int position = database.position(playerId);
            String caption = (name == null ? "pid " + playerId : name)
                    + " · " + AttrBackend.positionName(position)
                    + " · 潜力 " + database.potential(playerId);
            Button row = button(caption, v -> showEditor(playerId));
            row.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
            row.setTextColor(Color.WHITE);
            row.setTextSize(14);
            resultsBox.addView(row, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }
    }

    private void showEditor(int playerId) {
        if (mainDb == null) return;
        setContentView(buildEditor(playerId));
    }

    private View buildEditor(int playerId) {
        final AttrBackend.Database database = mainDb;
        final int position = database.position(playerId);
        final String name = database.name(playerId);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(16), dp(12), dp(16), dp(12));
        root.setBackgroundColor(0xFF121212);

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = text((name == null ? "pid " + playerId : name)
                + "　潜力 " + database.potential(playerId), 20, Color.WHITE);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        header.addView(title, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        header.addView(button("返回", v -> setContentView(buildSearchScreen())));
        root.addView(header);

        LinearLayout positionRow = new LinearLayout(this);
        positionRow.setOrientation(LinearLayout.HORIZONTAL);
        positionRow.setGravity(Gravity.CENTER_VERTICAL);
        positionRow.addView(text("位置", 15, Color.WHITE), new LinearLayout.LayoutParams(
                dp(110), ViewGroup.LayoutParams.WRAP_CONTENT));
        final Spinner positionChoice = new Spinner(this);
        ArrayAdapter<String> adapter = new ArrayAdapter<>(this,
                android.R.layout.simple_spinner_item, AttrBackend.POSITION_NAMES);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        positionChoice.setAdapter(adapter);
        boolean matchedPosition = false;
        int positionIndex = 0;
        for (int i = 0; i < AttrBackend.POSITION_CODES.length; i++) {
            if (AttrBackend.POSITION_CODES[i] == position) {
                positionIndex = i;
                matchedPosition = true;
            }
        }
        final boolean positionKnown = matchedPosition;
        positionChoice.setSelection(positionIndex);
        positionRow.addView(positionChoice, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        root.addView(positionRow);

        final EditText targetInput = input("", true);
        targetInput.setText("80");
        targetInput.setTextSize(14);
        LinearLayout targetRow = new LinearLayout(this);
        targetRow.setOrientation(LinearLayout.HORIZONTAL);
        targetRow.setGravity(Gravity.CENTER_VERTICAL);
        targetRow.addView(text("目标值", 15, Color.WHITE), new LinearLayout.LayoutParams(
                dp(110), ViewGroup.LayoutParams.WRAP_CONTENT));
        targetRow.addView(targetInput, new LinearLayout.LayoutParams(dp(62),
                ViewGroup.LayoutParams.WRAP_CONTENT));

        final List<EditText> inputs = new ArrayList<>();
        final List<AttrBackend.Field> fields = new ArrayList<>(AttrBackend.ATTRIBUTES);
        LinearLayout fieldList = new LinearLayout(this);
        fieldList.setOrientation(LinearLayout.VERTICAL);
        for (AttrBackend.Field field : fields) {
            LinearLayout line = new LinearLayout(this);
            line.setOrientation(LinearLayout.HORIZONTAL);
            line.setGravity(Gravity.CENTER_VERTICAL);
            line.addView(text(field.label, 15, Color.WHITE), new LinearLayout.LayoutParams(
                    dp(120), ViewGroup.LayoutParams.WRAP_CONTENT));
            EditText fieldInput = input("", true);
            fieldInput.setTextSize(14);
            fieldInput.setText(String.valueOf(database.field(playerId, field.bit)));
            line.addView(fieldInput, new LinearLayout.LayoutParams(0,
                    ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            fieldList.addView(line);
            inputs.add(fieldInput);
        }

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
                    current = database.field(playerId, fields.get(i).bit);
                }
                if (current < target) {
                    inputs.get(i).setText(String.valueOf(target));
                    changed++;
                }
            }
            toast("已把 " + changed + " 项补到 " + target + "，点保存写入");
        }));
        root.addView(targetRow);

        ScrollView attributesScroll = new ScrollView(this);
        attributesScroll.addView(fieldList);
        root.addView(attributesScroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        root.addView(button("保存到两个数据库", v -> {
            List<Integer> values = new ArrayList<>();
            for (int i = 0; i < fields.size(); i++) {
                int value;
                try {
                    value = Integer.parseInt(inputs.get(i).getText().toString().trim());
                } catch (Exception e) {
                    toast(fields.get(i).label + " 不是数字");
                    return;
                }
                if (value < 1 || value > 99) {
                    toast(fields.get(i).label + " 必须在 1-99");
                    return;
                }
                values.add(value);
            }
            int chosenPosition = AttrBackend.POSITION_CODES[positionChoice.getSelectedItemPosition()];
            if (!positionKnown && positionChoice.getSelectedItemPosition() == 0) chosenPosition = position;
            saveValues(playerId, fields, values, chosenPosition);
        }));
        root.addView(text("潜力是独立字段。综合由游戏按属性计算。\n全部补到目标值后，综合会达到目标值以上。", 12, 0xFF9E9E9E));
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
