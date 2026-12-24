package com.zcode.jersey;

import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

/**
 * Position-aware attribute guidance shared by the roster rows and the attribute editor.
 * The 26 editable DB fields are grouped like FIFA14 (pace / shooting / passing / dribbling /
 * defending / physical / mental / goalkeeper); every position has an ordered shortlist.
 */
final class AttrGuide {

    private AttrGuide() {}

    static final class Group {
        final String label;
        final String[] keys;

        Group(String label, String[] keys) {
            this.label = label;
            this.keys = keys;
        }
    }

    static final Group[] GROUPS = {
            new Group("速度", new String[]{"acceleration", "sprintspeed"}),
            new Group("射门", new String[]{"finishing", "shotpower", "longshotaccuracy", "freekicks", "heading"}),
            new Group("传球", new String[]{"crossing", "shortpassing", "longpassing"}),
            new Group("盘带", new String[]{"ballcontrol", "dribbling"}),
            new Group("防守", new String[]{"tackling", "marking"}),
            new Group("身体", new String[]{"strength", "stamina", "aggression"}),
            new Group("精神", new String[]{"reactions", "playercomposure", "tacticalawareness", "positioning"}),
            new Group("门将", new String[]{"gkdiving", "gkpositioning", "handling", "reflexes"})
    };

    // Same order as AttrBackend.POSITION_CODES / POSITION_NAMES.
    private static final String[] POSITION_ZH = {
            "门将", "右后卫", "中后卫", "左后卫", "后腰", "右前卫",
            "中前卫", "左前卫", "左边锋", "前腰", "右边锋", "前锋"
    };

    private static final Map<Integer, String[]> SUGGESTIONS = new HashMap<>();

    static {
        SUGGESTIONS.put(0, new String[]{"gkdiving", "gkpositioning", "reflexes", "handling", "reactions"});
        SUGGESTIONS.put(1, new String[]{"sprintspeed", "acceleration", "crossing", "stamina", "tackling", "marking"});
        SUGGESTIONS.put(2, new String[]{"tackling", "marking", "heading", "strength", "tacticalawareness", "stamina"});
        SUGGESTIONS.put(3, new String[]{"sprintspeed", "acceleration", "crossing", "stamina", "tackling", "marking"});
        SUGGESTIONS.put(5, new String[]{"tackling", "marking", "tacticalawareness", "shortpassing", "strength", "stamina"});
        SUGGESTIONS.put(7, new String[]{"sprintspeed", "acceleration", "crossing", "dribbling", "stamina", "shortpassing"});
        SUGGESTIONS.put(8, new String[]{"shortpassing", "longpassing", "ballcontrol", "tacticalawareness", "stamina", "reactions"});
        SUGGESTIONS.put(9, new String[]{"sprintspeed", "acceleration", "crossing", "dribbling", "stamina", "shortpassing"});
        SUGGESTIONS.put(10, new String[]{"sprintspeed", "acceleration", "dribbling", "crossing", "finishing", "ballcontrol"});
        SUGGESTIONS.put(11, new String[]{"shortpassing", "dribbling", "finishing", "longshotaccuracy", "positioning", "playercomposure"});
        SUGGESTIONS.put(13, new String[]{"sprintspeed", "acceleration", "dribbling", "crossing", "finishing", "ballcontrol"});
        SUGGESTIONS.put(15, new String[]{"finishing", "positioning", "shotpower", "heading", "sprintspeed", "playercomposure"});
    }

    private static final String[] FALLBACK = {
            "sprintspeed", "acceleration", "ballcontrol", "shortpassing", "tackling"
    };

    static int positionIndex(int code) {
        for (int i = 0; i < AttrBackend.POSITION_CODES.length; i++) {
            if (AttrBackend.POSITION_CODES[i] == code) return i;
        }
        return -1;
    }

    static String positionText(int code) {
        int i = positionIndex(code);
        if (i < 0) return "未知位置";
        return AttrBackend.POSITION_NAMES[i] + " " + POSITION_ZH[i];
    }

    static String[] suggested(int code) {
        String[] keys = SUGGESTIONS.get(code);
        return keys == null ? FALLBACK : keys;
    }

    /** Five linked stats for a roster row: keeper abilities for GK, pace + position keys otherwise. */
    static String[] listKeys(int code) {
        if (code == 0) {
            return new String[]{"gkdiving", "reflexes", "gkpositioning", "handling", "reactions"};
        }
        Set<String> out = new LinkedHashSet<>();
        out.add("sprintspeed");
        out.add("acceleration");
        for (String key : suggested(code)) {
            if (out.size() >= 5) break;
            out.add(key);
        }
        return out.toArray(new String[0]);
    }

    static String summary(AttrBackend.Database db, int playerId) {
        int position = db.position(playerId);
        StringBuilder sb = new StringBuilder();
        for (String key : listKeys(position)) {
            AttrBackend.Field field = AttrBackend.field(key);
            if (field == null) continue;
            if (sb.length() > 0) sb.append(" · ");
            sb.append(field.label).append(' ').append(db.field(playerId, field.bit));
        }
        return sb.toString();
    }
}
