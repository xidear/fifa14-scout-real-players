package com.zcode.jersey;

import android.content.Context;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** App-side configurable shirt-number protections. The game has no retired-number field. */
final class NumberRules {
    static final String PREFS = "jersey";
    static final String KEY = "number_rules";
    static final String EXAMPLE = "# 每行：队号|永久空缺号码\n47|3,6\n481|16\n";
    static final String DEFAULT_RULES = "# 默认内置：永久空缺号码（可在设置里取消勾选或删除）\n47|3,6\n481|16\n190|10\n48|10\n245|14\n";
    /** Built-in club vacancy defaults; the app's modern settings can still toggle or delete each rule. */
    static String defaultVacant(int team) {
        if (team == 47) return "3,6";
        if (team == 481) return "16";
        if (team == 190 || team == 48) return "10";
        if (team == 245) return "14";
        return "";
    }

    private NumberRules() {}

    static final class Rule {
        int team;
        final List<Integer> vacant = new ArrayList<>();
        final TreeMap<Integer, Integer> locked = new TreeMap<>();
    }

    private static int num(String s) {
        String v = s.trim();
        if (v.isEmpty()) return -1;
        try { return Integer.parseInt(v); } catch (NumberFormatException e) { return -1; }
    }

    static Map<Integer, Rule> parse(String text) {
        Map<Integer, Rule> out = new LinkedHashMap<>();
        if (text == null) return out;
        String[] lines = text.split("\\r?\\n");
        for (int li = 0; li < lines.length; li++) {
            String line = lines[li].trim();
            if (line.isEmpty() || line.startsWith("#")) continue;
            String[] p = line.split("\\|", -1);
            if (p.length < 2) throw new IllegalArgumentException("第 " + (li + 1) + " 行缺少 |");
            int team = num(p[0]);
            if (team <= 0) throw new IllegalArgumentException("第 " + (li + 1) + " 行队号无效");
            Rule r = out.get(team);
            if (r == null) { r = new Rule(); r.team = team; out.put(team, r); }
            for (String s : p[1].split("[,，\\s]+")) {
                int n = num(s);
                if (n >= 1 && n <= 99 && !r.vacant.contains(n)) r.vacant.add(n);
            }
            if (p.length >= 3) {
                for (String s : p[2].split("[,，;；\\s]+")) {
                    int eq = s.indexOf('=');
                    if (eq < 0) continue;
                    int jersey = num(s.substring(0, eq));
                    int pid = num(s.substring(eq + 1));
                    if (jersey >= 1 && jersey <= 99 && pid > 0) r.locked.put(jersey, pid);
                }
            }
        }
        return out;
    }

    /** Opposite of parse; keeps every team's vacant list and locked player numbers. */
    static String serialize(Map<Integer, Rule> rules) {
        StringBuilder out = new StringBuilder("# FIFA14 PLUS 保留空号 · 由界面自动保存\n");
        for (Rule r : new TreeMap<>(rules).values()) {
            if (r.vacant.isEmpty() && r.locked.isEmpty()) continue;
            out.append(r.team).append('|');
            for (int i = 0; i < r.vacant.size(); i++) {
                if (i > 0) out.append(',');
                out.append(r.vacant.get(i));
            }
            if (!r.locked.isEmpty()) {
                out.append('|');
                int i = 0;
                for (Map.Entry<Integer, Integer> e : r.locked.entrySet()) {
                    if (i++ > 0) out.append(',');
                    out.append(e.getKey()).append('=').append(e.getValue());
                }
            }
            out.append('\n');
        }
        return out.toString();
    }

    private static SaveBackend.Row holder(SaveBackend.Block b, int n, SaveBackend.Row except) {
        for (SaveBackend.Row r : b.list) if (r != except && r.jersey() == n) return r;
        return null;
    }

    private static int freeNumber(SaveBackend.Block b, boolean[] protectedNumbers) {
        boolean[] used = new boolean[100];
        for (SaveBackend.Row r : b.list) {
            int n = r.jersey();
            if (n >= 0 && n < used.length) used[n] = true;
        }
        for (int n = 2; n <= 99; n++) if (!used[n] && !protectedNumbers[n]) return n;
        return -1;
    }

    private static void change(byte[] data, SaveBackend.Row r, int n) {
        r.flags = SaveBackend.setJersey(data, r.offset, n);
    }

    private static String name(Context ctx, int pid) {
        try { return PlayerIndex.get(ctx).name(pid); } catch (Exception e) { return "pid " + pid; }
    }

    private static boolean applyMilanTwoBugfix(Context ctx, byte[] data, SaveBackend.Block b, StringBuilder log, boolean[] protectedNumbers) {
        if (b.team != 47) return false;
        SaveBackend.Row owner = null; for (SaveBackend.Row r : b.list) if (r.pid == 206058) { owner = r; break; }
        if (owner == null) return false;
        protectedNumbers[2] = true; boolean changed = false;
        for (SaveBackend.Row r = holder(b, 2, owner); r != null; r = holder(b, 2, owner)) {
            int f = freeNumber(b, protectedNumbers); if (f < 0) throw new IllegalStateException("Milan #2 找不到可用空号");
            log.append("AC 米兰 2 号内置保护：").append(name(ctx, r.pid)).append(" #2→#").append(f).append('\n');
            change(data, r, f); changed = true;
        }
        if (owner.jersey() != 2) { log.append("AC 米兰 2 号内置保护 → ").append(name(ctx, owner.pid)).append("（原 #").append(owner.jersey()).append("）\n"); change(data, owner, 2); changed = true; }
        return changed;
    }

    private static boolean applyBlock(Context ctx, byte[] data, SaveBackend.Block b, Rule rule,
                                      StringBuilder log) {
        boolean changed = false;
        boolean[] protectedNumbers = new boolean[100];
        for (int n : rule.vacant) protectedNumbers[n] = true;
        for (int n : rule.locked.keySet()) protectedNumbers[n] = true;

        for (int n : rule.vacant) {
            for (SaveBackend.Row r = holder(b, n, null); r != null; r = holder(b, n, null)) {
                int f = freeNumber(b, protectedNumbers);
                if (f < 0) throw new IllegalStateException("队 " + b.team + " 找不到可用空号");
                log.append("保留 #").append(n).append("：").append(name(ctx, r.pid))
                        .append(" #").append(n).append("→#").append(f).append('\n');
                change(data, r, f);
                changed = true;
            }
        }

        for (Map.Entry<Integer, Integer> e : rule.locked.entrySet()) {
            int n = e.getKey();
            int pid = e.getValue();
            SaveBackend.Row owner = null;
            for (SaveBackend.Row r : b.list) if (r.pid == pid) { owner = r; break; }
            if (owner == null) {
                log.append("锁定 #").append(n).append("→").append(pid).append("：该球员不在队里，跳过\n");
                continue;
            }
            for (SaveBackend.Row r = holder(b, n, owner); r != null; r = holder(b, n, owner)) {
                int f = freeNumber(b, protectedNumbers);
                if (f < 0) throw new IllegalStateException("队 " + b.team + " 找不到可用空号");
                log.append("给 ").append(name(ctx, pid)).append(" 让出 #").append(n).append("：")
                        .append(name(ctx, r.pid)).append(" #").append(n).append("→#").append(f).append('\n');
                change(data, r, f);
                changed = true;
            }
            if (owner.jersey() != n) {
                log.append("锁定 #").append(n).append(" → ").append(name(ctx, pid))
                        .append("（原 #").append(owner.jersey()).append("）\n");
                change(data, owner, n);
                changed = true;
            }
        }
        return changed;
    }

    /** Apply every rule, then atomically replace the newest save through the existing checked writer. */
    static String apply(Context ctx, String text) {
        Map<Integer, Rule> rules;
        try { rules = parse(text); } catch (Exception e) { return "规则有误：" + e.getMessage(); }
        String path = SaveBackend.newestPath();
        if (path == null) return "找不到 SAVECAREER 存档";
        byte[] data = SaveBackend.read(ctx, path);
        if (data == null || data.length < 16) return "读取存档失败";
        List<SaveBackend.Block> blocks = SaveBackend.parse(data);
        StringBuilder log = new StringBuilder();
        boolean changed = false;
        try {
            SaveBackend.Block mb = SaveBackend.teamBlock(blocks, 47);
            if (mb != null) { boolean[] mp = new boolean[100]; changed |= applyMilanTwoBugfix(ctx, data, mb, log, mp); }
            for (Rule rule : rules.values()) {
                SaveBackend.Block b = SaveBackend.teamBlock(blocks, rule.team);
                if (b == null) { log.append("找不到队 ").append(rule.team).append(" 的名单\n"); continue; }
                changed |= applyBlock(ctx, data, b, rule, log);
            }
        } catch (Exception e) {
            return "应用失败：" + e.getMessage();
        }
        if (!changed) return "规则已满足，无需改写存档。\n" + log;
        SaveBackend.WriteResult w = SaveBackend.write(ctx, path, data);
        if (!w.ok) return "写入失败：" + w.error;
        return "已应用并校验。回 FIFA14 选「读取选项」读档生效。\n" + log;
    }

    static String initialText(Context ctx) {
        return DEFAULT_RULES;
    }
}
