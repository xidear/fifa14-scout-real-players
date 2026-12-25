package com.zcode.jersey;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Names of career-generated players, which do not exist in cmn/fifa.db.
 *
 * The save has a contiguous table of 72-byte records: u32 pid, three u32 name
 * pointers, then opaque fields.  Pointers with high byte 0xcf encode a low-24-bit
 * offset into a name string pool stored elsewhere in the same save.  The pool
 * start is not fixed between saves, so we locate it by validating sampled strings.
 * Static DB players have file pointers (often zeroed) and fall back to PlayerIndex.
 */
final class SaveNames {

    private static final int REC = 72;

    private SaveNames() {}

    static Map<Integer, String> parse(byte[] d) {
        Map<Integer, String> out = new HashMap<>();
        if (d == null || d.length < REC * 16) return out;
        int start = findTable(d);
        if (start < 0) {
            Log.i("save names: no 72-byte player table found");
            return out;
        }
        int end = start;
        int prev = -1;
        while (end + REC <= d.length) {
            int pid = u32(d, end);
            if (pid <= prev || pid > 999999 || !pointersOk(d, end)) break;
            prev = pid;
            end += REC;
        }
        int records = (end - start) / REC;
        int[] samples = new int[80];
        int ns = 0, maxLow = 0;
        for (int o = start; o < end; o += REC) {
            int p1 = u32(d, o + 4), p2 = u32(d, o + 8), p3 = u32(d, o + 12);
            int[] ps = {p1, p2, p3};
            for (int k = 0; k < 3; k++) {
                if ((ps[k] >>> 24) == 0xcf) {
                    int low = ps[k] & 0xFFFFFF;
                    if (low > maxLow) maxLow = low;
                    if (k < 2 && ns < samples.length) samples[ns++] = low;
                }
            }
        }
        if (ns == 0) return out;
        int poolBase = findPoolBase(d, samples, ns, maxLow);
        if (poolBase < 0) {
            Log.i("save names: player table found but name pool base unknown");
            return out;
        }
        for (int o = start; o < end; o += REC) {
            int pid = u32(d, o);
            String first = ptrName(d, poolBase, u32(d, o + 4));
            String second = ptrName(d, poolBase, u32(d, o + 8));
            String third = ptrName(d, poolBase, u32(d, o + 12));
            String name = combine(first, second, third);
            if (name != null && !name.isEmpty()) out.put(pid, name);
        }
        Log.i("save names: records=" + records + " poolBase=0x" + Integer.toHexString(poolBase)
                + " names=" + out.size());
        return out;
    }

    private static int findTable(byte[] d) {
        for (int off = 0; off + REC * 16 <= d.length; off += 4) {
            int prev = -1, cf = 0;
            boolean ok = true;
            for (int k = 0; k < 16; k++) {
                int o = off + REC * k;
                int pid = u32(d, o);
                if (pid <= prev || pid > 999999 || !pointersOk(d, o)) { ok = false; break; }
                int p1 = u32(d, o + 4), p2 = u32(d, o + 8), p3 = u32(d, o + 12);
                if ((p1 >>> 24) == 0xcf) cf++;
                if ((p2 >>> 24) == 0xcf) cf++;
                if ((p3 >>> 24) == 0xcf) cf++;
                prev = pid;
            }
            if (ok && cf >= 8) {
                while (off >= REC) {
                    int p = u32(d, off - REC);
                    int q = u32(d, off);
                    if (p >= q || p < 1 || p > 999999 || !pointersOk(d, off - REC)) break;
                    off -= REC;
                }
                return off;
            }
        }
        return -1;
    }

    private static boolean pointersOk(byte[] d, int o) {
        if (o < 0 || o + 16 > d.length) return false;
        for (int k = 1; k <= 3; k++) {
            int p = u32(d, o + k * 4);
            if (p == 0 || (p >>> 24) == 0xcf || (p > 0 && p < d.length)) continue;
            return false;
        }
        return true;
    }

    private static int findPoolBase(byte[] d, int[] samples, int ns, int maxLow) {
        int limit = d.length - maxLow - 2;
        for (int base = 0; base < limit; base += 2) {
            int nonEmpty = 0;
            boolean bad = false;
            for (int i = 0; i < ns; i++) {
                int kind = cstrKind(d, base + samples[i]);
                if (kind == 0) { bad = true; break; }
                if (kind == 2) nonEmpty++;
            }
            if (!bad && nonEmpty >= (ns * 3) / 4) return base;
        }
        return -1;
    }

    /** 0 = not a valid length-prefixed string; 1 = empty; 2 = non-empty printable UTF-8. */
    private static int cstrKind(byte[] d, int off) {
        if (off < 0 || off + 2 > d.length) return 0;
        int n = (d[off] & 0xFF) | ((d[off + 1] & 0xFF) << 8);
        if (n == 0) return 1;
        if (n > 80 || off + 2 + n > d.length) return 0;
        String s = new String(d, off + 2, n, StandardCharsets.UTF_8);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\uFFFD' || (c < 0x20 && c != '\t' && c != '\n' && c != '\r')) return 0;
        }
        return 2;
    }

    private static String ptrName(byte[] d, int poolBase, int p) {
        if (p == 0) return null;
        if ((p >>> 24) == 0xcf) return cstr(d, poolBase + (p & 0xFFFFFF));
        if (p > 0 && p < d.length) return cstr(d, p);
        return null;
    }

    private static String cstr(byte[] d, int off) {
        if (off < 0 || off + 2 > d.length) return null;
        int n = (d[off] & 0xFF) | ((d[off + 1] & 0xFF) << 8);
        if (n <= 0 || n > 80 || off + 2 + n > d.length) return null;
        String s = new String(d, off + 2, n, StandardCharsets.UTF_8);
        return s.indexOf('\uFFFD') >= 0 ? null : s;
    }

    private static String combine(String a, String b, String c) {
        a = a == null ? "" : a.trim();
        b = b == null ? "" : b.trim();
        c = c == null ? "" : c.trim();
        if (!a.isEmpty() && !b.isEmpty()) return a + " " + b;
        if (!b.isEmpty()) return b;
        if (!a.isEmpty()) return a;
        return c.isEmpty() ? null : c;
    }

    private static int u32(byte[] d, int o) {
        return (d[o] & 0xFF) | ((d[o + 1] & 0xFF) << 8)
                | ((d[o + 2] & 0xFF) << 16) | ((d[o + 3] & 0xFF) << 24);
    }
}
