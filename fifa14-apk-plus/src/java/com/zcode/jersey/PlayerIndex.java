package com.zcode.jersey;

import android.content.Context;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Live player/team index read from the tablet's own cmn/fifa.db and New DB/fifa.db.
 *
 * The old APK bundled assets/fifa.db.  The career-fix database reassigned the
 * 400000-416281 fake-player slots, so a bundled pid-name snapshot silently drifted
 * (Castagne became Golovin, etc.).  Reading the current DB each time removes that
 * whole class of bug.  Names for career-generated players are not in either DB;
 * those are filled from the save's 72-byte player table by SaveNames.
 */
public final class PlayerIndex {

    private static PlayerIndex INSTANCE;

    static final String BASE_DIR =
            "/storage/emulated/0/Android/data/com.ea.game.fifa14_row/data/cmn/";
    static final String MAIN_DB = BASE_DIR + "fifa.db";
    static final String NEW_DB = BASE_DIR + "New DB/fifa.db";

    private static final int MAIN_TABLES = 90;
    private static final int MAIN_PLAYERS = 79;
    private static final int MAIN_LINKS = 80;
    private static final int MAIN_TEAMS = 81;
    private static final int MAIN_ROW = 72;
    private static final int NEW_TABLES = 123;
    private static final int NEW_PLAYERS = 112;
    private static final int NEW_LINKS = 113;
    private static final int NEW_ROW = 76;

    public static final class Team {
        public int id;
        public String name;
        public int[] pids;
        public int[] jerseys;

        public int size() { return pids.length; }
    }

    private final Map<Integer, String> pidName = new HashMap<>();
    private volatile Map<Integer, String> saveNames = Collections.emptyMap();
    private final List<Team> teamList = new ArrayList<>();
    private final int[] sortedPids;

    private PlayerIndex(Context ctx) throws IOException {
        byte[] main = readDb(ctx, MAIN_DB, "index_main.db");
        if (main == null) throw new IOException("读不到 " + MAIN_DB);
        loadNames(main, MAIN_TABLES, MAIN_PLAYERS, MAIN_LINKS, MAIN_ROW);
        loadTeamsAndLinks(main);
        byte[] newdb = readDb(ctx, NEW_DB, "index_new.db");
        if (newdb != null) loadNames(newdb, NEW_TABLES, NEW_PLAYERS, NEW_LINKS, NEW_ROW);
        int[] pids = new int[pidName.size()];
        int k = 0;
        for (Integer pid : pidName.keySet()) pids[k++] = pid;
        Arrays.sort(pids);
        sortedPids = pids;
        Collections.sort(teamList, (a, b) -> a.name.compareToIgnoreCase(b.name));
        Log.i("index live loaded: players=" + pidName.size() + " teams=" + teamList.size()
                + " from " + MAIN_DB + " + " + NEW_DB);
    }

    public static synchronized PlayerIndex get(Context ctx) {
        if (INSTANCE == null) {
            try {
                INSTANCE = new PlayerIndex(ctx);
            } catch (Exception e) {
                Log.indexError(ctx, e);
            }
        }
        return INSTANCE;
    }

    public static int size() { return INSTANCE == null ? 0 : INSTANCE.sortedPids.length; }

    /** Called after every save read: fills career-generated players absent from the DB. */
    public void setSaveNames(byte[] save) {
        Map<Integer, String> found = SaveNames.parse(save);
        saveNames = found;
        Log.i("save names: " + found.size() + " (pid 213666=" + found.get(213666) + ")");
    }

    public String name(int pid) {
        String s = pidName.get(pid);
        if (s == null) s = saveNames.get(pid);
        return s == null ? ("pid " + pid) : dedupe(s);
    }

    /** "Lucas Piazon Piazon" -> "Lucas Piazon"; keeps names that merely repeat a word apart. */
    private static String dedupe(String s) {
        String[] t = s.trim().split("\\s+");
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < t.length; i++) {
            if (i > 0 && t[i].equalsIgnoreCase(t[i - 1])) continue;
            if (b.length() > 0) b.append(' ');
            b.append(t[i]);
        }
        return b.toString();
    }

    public boolean knows(int pid) { return pidName.containsKey(pid) || saveNames.containsKey(pid); }

    public int pid(String exact) {
        for (int pid : sortedPids) if (exact.equalsIgnoreCase(pidName.get(pid))) return pid;
        return -1;
    }

    public List<Team> teams() { return teamList; }

    public Team team(int id) {
        for (Team t : teamList) if (t.id == id) return t;
        return null;
    }

    /** Every query token must appear in the name (order-independent, case-insensitive). */
    static boolean nameMatches(String name, String[] tokens) {
        if (tokens == null || tokens.length == 0) return true;
        String low = name.toLowerCase();
        for (String t : tokens) {
            if (t == null || t.isEmpty()) continue;
            if (!low.contains(t)) return false;
        }
        return true;
    }

    static boolean teamMatches(String teamName, String[] tokens) {
        if (tokens == null || tokens.length == 0) return true;
        String name = teamName.toLowerCase();
        for (String tok : tokens) {
            if (tok.isEmpty()) continue;
            if (name.contains(tok)) continue;
            boolean hit = false;
            for (String w : name.split("[^a-z0-9]+")) {
                if (!w.isEmpty() && (w.startsWith(tok) || tok.startsWith(w))) { hit = true; break; }
            }
            if (!hit) return false;
        }
        return true;
    }

    /** Looks a team up by (partial) name; exact match wins, then prefix, then contains. */
    public Team team(String query) {
        if (query == null) return null;
        String q = query.trim().toLowerCase();
        if (q.isEmpty()) return null;
        for (Team t : teamList) if (t.name.toLowerCase().equals(q)) return t;
        for (Team t : teamList) if (t.name.toLowerCase().startsWith(q)) return t;
        for (Team t : teamList) if (t.name.toLowerCase().contains(q)) return t;
        return null;
    }

    public List<int[]> search(String q, int limit) {
        ArrayList<int[]> out = new ArrayList<>();
        String qq = q.toLowerCase().trim();
        if (qq.isEmpty()) return out;
        String[] toks = qq.split("\\s+");
        for (int pid : sortedPids) {
            String s = pidName.get(pid);
            if (s == null) continue;
            String ln = s.toLowerCase();
            boolean ok = true;
            for (String t : toks) if (!ln.contains(t)) { ok = false; break; }
            if (ok) {
                out.add(new int[]{pid});
                if (out.size() >= limit) break;
            }
        }
        return out;
    }

    private static byte[] readDb(Context ctx, String path, String cacheName) {
        File direct = new File(path);
        if (direct.canRead()) {
            byte[] b = readAll(direct);
            if (b != null && b.length > 0) return b;
        }
        File cache = new File(ctx.getCacheDir(), cacheName);
        if (cache.exists()) cache.delete();
        String cmd = "cp '" + path + "' '" + cache.getAbsolutePath() + "' && chmod 644 '"
                + cache.getAbsolutePath() + "'";
        RootUtil.shRead(cmd, 2);
        if (!cache.exists() || cache.length() == 0) {
            Log.e("index live: cannot read " + path + " directly or via root");
            return null;
        }
        return readAll(cache);
    }

    private static byte[] readAll(File file) {
        try (FileInputStream in = new FileInputStream(file)) {
            byte[] out = new byte[(int) file.length()];
            int off = 0, n;
            while (off < out.length && (n = in.read(out, off, out.length - off)) > 0) off += n;
            if (off != out.length) return null;
            return out;
        } catch (Exception e) {
            Log.e("index live: read failed " + file + ": " + e, e);
            return null;
        }
    }

    private void loadNames(byte[] d, int tableCount, int playersTable, int linksTable, int row) {
        int pOff = le32(d, 12 + playersTable * 4);
        int lOff = le32(d, 12 + linksTable * 4);
        if (pOff < 12 || lOff <= pOff + 8 || lOff > d.length) {
            throw new IllegalStateException("bad player table offsets");
        }
        int base = pOff + 8;
        int n = (lOff - base) / row;
        if (n <= 0 || n > 200000) throw new IllegalStateException("bad player count " + n);
        int added = 0;
        for (int i = 0; i < n; i++) {
            int o = base + i * row;
            int pid = le32(d, o);
            String name = displayName(d, o, row);
            if (name != null && !name.isEmpty() && !pidName.containsKey(pid)) {
                pidName.put(pid, name);
                added++;
            }
        }
        Log.i("index live: " + added + " names from table " + playersTable + " (" + n + " rows)");
    }

    private static String displayName(byte[] d, int record, int row) {
        String first = cstr(d, le32(d, record + 4));
        String second = cstr(d, le32(d, record + 8));
        String nick = cstr(d, le32(d, record + 12));
        String extra = row >= 76 ? cstr(d, le32(d, record + 16)) : null;
        first = first == null ? "" : first.trim();
        second = second == null ? "" : second.trim();
        nick = nick == null ? "" : nick.trim();
        extra = extra == null ? "" : extra.trim();
        if (!first.isEmpty() && !second.isEmpty()) return first + " " + second;
        if (!second.isEmpty()) return second;
        if (!first.isEmpty()) return first;
        if (!nick.isEmpty()) return nick;
        return extra.isEmpty() ? null : extra;
    }

    private static String cstr(byte[] d, int ptr) {
        if (ptr <= 0 || ptr + 2 > d.length) return null;
        int len = (d[ptr] & 0xFF) | ((d[ptr + 1] & 0xFF) << 8);
        if (len == 0 || len > 512 || ptr + 2 + len > d.length) return null;
        try {
            return new String(d, ptr + 2, len, StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    private void loadTeamsAndLinks(byte[] d) {
        int tOff = le32(d, 12 + MAIN_TEAMS * 4);
        int tEnd = le32(d, 12 + (MAIN_TEAMS + 1) * 4);
        int lOff = le32(d, 12 + MAIN_LINKS * 4);
        if (tOff < 12 || tEnd <= tOff + 8 || tEnd > d.length) {
            throw new IllegalStateException("bad team table offsets");
        }
        Map<Integer, String> teamNames = new HashMap<>();
        int tBase = tOff + 8;
        int tn = (tEnd - tBase) / 44;
        for (int i = 0; i < tn; i++) {
            int o = tBase + i * 44;
            int id = le32(d, o);
            String name = cstr(d, le32(d, o + 4));
            if (name != null && !name.trim().isEmpty()) teamNames.put(id, name.trim());
        }
        int lBase = lOff + 8;
        int ln = (tOff - lBase) / 16;
        if (ln < 0 || ln > 500000) throw new IllegalStateException("bad link count " + ln);
        Map<Integer, List<int[]>> byTeam = new HashMap<>();
        for (int i = 0; i < ln; i++) {
            int o = lBase + i * 16;
            int team = le32(d, o);
            int pid = le32(d, o + 4);
            int flags = le32(d, o + 8);
            int jersey = ((flags & 0xFF) >> 1) + 1;
            List<int[]> list = byTeam.get(team);
            if (list == null) { list = new ArrayList<>(); byTeam.put(team, list); }
            list.add(new int[]{pid, jersey});
        }
        for (Map.Entry<Integer, List<int[]>> e : byTeam.entrySet()) {
            String nm = teamNames.get(e.getKey());
            if (nm == null) nm = "team " + e.getKey();
            List<int[]> pairs = e.getValue();
            Team t = new Team();
            t.id = e.getKey();
            t.name = nm;
            t.pids = new int[pairs.size()];
            t.jerseys = new int[pairs.size()];
            for (int i = 0; i < pairs.size(); i++) {
                t.pids[i] = pairs.get(i)[0];
                t.jerseys[i] = pairs.get(i)[1];
            }
            teamList.add(t);
        }
    }

    private static int le32(byte[] d, int o) {
        return (d[o] & 0xFF) | ((d[o + 1] & 0xFF) << 8)
                | ((d[o + 2] & 0xFF) << 16) | ((d[o + 3] & 0xFF) << 24);
    }

    /** Teams whose cmn jersey table contains the given pid. */
    public List<Team> teamsOf(int pid) {
        ArrayList<Team> out = new ArrayList<>();
        for (Team t : teamList) {
            for (int p : t.pids) if (p == pid) { out.add(t); break; }
        }
        return out;
    }
}
