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
    static final String EXAMPLE = "# 每行：队号|保留空号|号码=球员ID\n47|3,6|2=206058\n";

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
        if (rules.isEmpty()) return "没有有效规则。例：47|3,6|2=206058";
        String path = SaveBackend.newestPath();
        if (path == null) return "找不到 SAVECAREER 存档";
        byte[] data = SaveBackend.read(ctx, path);
        if (data == null || data.length < 16) return "读取存档失败";
        List<SaveBackend.Block> blocks = SaveBackend.parse(data);
        StringBuilder log = new StringBuilder();
        boolean changed = false;
        try {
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
        try {
            String p = SaveBackend.newestPath();
            if (p != null) {
                byte[] d = SaveBackend.read(ctx, p);
                int team = SaveBackend.headerTeam(d);
                if (team > 0) {
                    SaveBackend.Block b = SaveBackend.teamBlock(SaveBackend.parse(d), team);
                    if (b != null) {
                        int pid2 = -1;
                        for (SaveBackend.Row r : b.list) if (r.jersey() == 2) { pid2 = r.pid; break; }
                        return "# 队号|保留空号|号码=球员ID\n" + team + "|3,6|"
                                + (pid2 > 0 ? "2=" + pid2 : "") + "\n";
                    }
                }
            }
        } catch (Exception ignored) {}
        return EXAMPLE;
    }
}
