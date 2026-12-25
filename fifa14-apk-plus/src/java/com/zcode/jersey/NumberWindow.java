package com.zcode.jersey;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The original career save has the in-game date as text near the header
 * ("14/9/2013"). FIFA14 has no number-window concept, so the mod opens
 * number changes only in the summer and winter calendar windows.
 */
final class NumberWindow {
    private static final Pattern DATE = Pattern.compile("(\\d{1,2})/(\\d{1,2})/(\\d{4})");
    private NumberWindow() {}

    static int[] date(byte[] save) {
        if (save == null) return null;
        int n = Math.min(save.length, 400);
        String s = new String(save, 0, n, java.nio.charset.Charset.forName("US-ASCII"));
        Matcher m = DATE.matcher(s);
        if (!m.find()) return null;
        try {
            return new int[]{Integer.parseInt(m.group(3)), Integer.parseInt(m.group(2)),
                    Integer.parseInt(m.group(1))};
        } catch (Exception e) { return null; }
    }

    private static boolean inDate(int[] d, int m1, int d1, int m2, int d2) {
        int v = d[1] * 100 + d[2], a = m1 * 100 + d1, b = m2 * 100 + d2;
        return v >= a && v <= b;
    }

    static boolean open(byte[] save) {
        int[] d = date(save);
        if (d == null) return true; // an unknown header must not make editing impossible
        return inDate(d, 7, 1, 9, 15) || inDate(d, 1, 1, 2, 1);
    }

    static String status(byte[] save) {
        int[] d = date(save);
        if (d == null) return "号码窗口：日期未知";
        if (inDate(d, 7, 1, 9, 15)) return "号码窗口：夏窗开放（至 " + d[0] + "-09-15）";
        if (inDate(d, 1, 1, 2, 1)) return "号码窗口：冬窗开放（至 " + d[0] + "-02-01）";
        return "号码窗口：已关闭（" + d[0] + "夏窗 7/1–9/15、冬窗 1/1–2/1）";
    }
}
