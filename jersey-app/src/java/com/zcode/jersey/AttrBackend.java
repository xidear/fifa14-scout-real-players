package com.zcode.jersey;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

final class AttrBackend {

    static final String PACKAGE = "com.ea.game.fifa14_row";
    static final String BASE_DIR = "/storage/emulated/0/Android/data/" + PACKAGE + "/data/cmn/";

    static final class Layout {
        final String label;
        final String path;
        final int tableCount;
        final int playersTable;
        final int linksTable;
        final int rowSize;
        final int blockOffset;
        final int positionBit;

        Layout(String label, String path, int tableCount, int playersTable, int linksTable,
               int rowSize, int blockOffset, int positionBit) {
            this.label = label;
            this.path = path;
            this.tableCount = tableCount;
            this.playersTable = playersTable;
            this.linksTable = linksTable;
            this.rowSize = rowSize;
            this.blockOffset = blockOffset;
            this.positionBit = positionBit;
        }
    }

    static final Layout MAIN = new Layout("main", BASE_DIR + "fifa.db",
            90, 79, 80, 72, 20, 175);
    static final Layout NEWDB = new Layout("newdb", BASE_DIR + "New DB/fifa.db",
            123, 112, 113, 76, 24, 207);

    static final int BLOCK_BYTES = 52;

    static final class Field {
        final String key;
        final String label;
        final int bit;

        Field(String key, String label, int bit) {
            this.key = key;
            this.label = label;
            this.bit = bit;
        }
    }

    static final List<Field> ATTRIBUTES = new ArrayList<>();

    static {
        ATTRIBUTES.add(new Field("acceleration", "加速度", 128));
        ATTRIBUTES.add(new Field("aggression", "侵略性", 135));
        ATTRIBUTES.add(new Field("ballcontrol", "控球", 142));
        ATTRIBUTES.add(new Field("crossing", "传中", 149));
        ATTRIBUTES.add(new Field("dribbling", "盘带", 156));
        ATTRIBUTES.add(new Field("finishing", "射门", 163));
        ATTRIBUTES.add(new Field("freekicks", "任意球", 170));
        ATTRIBUTES.add(new Field("heading", "头球", 177));
        ATTRIBUTES.add(new Field("longpassing", "长传", 184));
        ATTRIBUTES.add(new Field("longshotaccuracy", "远射", 191));
        ATTRIBUTES.add(new Field("marking", "盯人", 198));
        ATTRIBUTES.add(new Field("playercomposure", "沉着", 205));
        ATTRIBUTES.add(new Field("positioning", "跑位", 212));
        ATTRIBUTES.add(new Field("potential", "潜力", 219));
        ATTRIBUTES.add(new Field("reactions", "反应", 226));
        ATTRIBUTES.add(new Field("shortpassing", "短传", 233));
        ATTRIBUTES.add(new Field("shotpower", "射门力量", 240));
        ATTRIBUTES.add(new Field("sprintspeed", "冲刺速度", 247));
        ATTRIBUTES.add(new Field("stamina", "体能", 254));
        ATTRIBUTES.add(new Field("strength", "力量", 261));
        ATTRIBUTES.add(new Field("tackling", "抢断", 268));
        ATTRIBUTES.add(new Field("tacticalawareness", "战术意识", 275));
        ATTRIBUTES.add(new Field("gkdiving", "扑救", 282));
        ATTRIBUTES.add(new Field("gkpositioning", "门将站位", 289));
        ATTRIBUTES.add(new Field("handling", "手型", 296));
        ATTRIBUTES.add(new Field("reflexes", "门将反应", 303));
    }

    static Field field(String key) {
        for (Field f : ATTRIBUTES) if (f.key.equals(key)) return f;
        return null;
    }

    private AttrBackend() {}

    static int readBitsMsb(byte[] buf, int bit, int width) {
        int value = 0;
        for (int k = 0; k < width; k++) {
            int b = bit + k;
            value = (value << 1) | ((buf[b >> 3] >> (7 - (b & 7))) & 1);
        }
        return value;
    }

    static void writeBitsMsb(byte[] buf, int bit, int width, int value) {
        for (int k = 0; k < width; k++) {
            int b = bit + k;
            int mask = 1 << (7 - (b & 7));
            if (((value >> (width - 1 - k)) & 1) != 0) buf[b >> 3] |= mask;
            else buf[b >> 3] &= ~mask;
        }
    }

    static final class Database {
        final Layout layout;
        final byte[] data;
        int recordsBase;
        int recordsEnd;
        int recordCount;
        final Map<Integer, Integer> rowIndex = new HashMap<>();

        Database(Layout layout, byte[] data) {
            this.layout = layout;
            this.data = data;
            ByteBuffer b = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN);
            int playersOffset = b.getInt(12 + layout.playersTable * 4);
            int linksOffset = b.getInt(12 + layout.linksTable * 4);
            this.recordsBase = playersOffset + 8;
            this.recordsEnd = linksOffset;
            this.recordCount = (recordsEnd - recordsBase) / layout.rowSize;
            for (int i = 0; i < recordCount; i++) {
                int offset = recordsBase + i * layout.rowSize;
                if (offset + 4 > data.length) break;
                rowIndex.put(b.getInt(offset), offset);
            }
        }

        int row(int playerId) {
            Integer offset = rowIndex.get(playerId);
            return offset == null ? -1 : offset;
        }

        String name(int playerId) {
            int offset = row(playerId);
            if (offset < 0) return null;
            String first = namePart(offset + 4);
            String last = namePart(offset + 8);
            String nick = namePart(offset + 12);
            String extra = layout.rowSize >= 76 ? namePart(offset + 16) : null;
            first = first == null ? "" : first.trim();
            last = last == null ? "" : last.trim();
            nick = nick == null ? "" : nick.trim();
            extra = extra == null ? "" : extra.trim();
            // Same display rule as PlayerIndex: first + surname; nickname only as fallback.
            if (!first.isEmpty() && !last.isEmpty()) return first + " " + last;
            if (!last.isEmpty()) return last;
            if (!first.isEmpty()) return first;
            if (!nick.isEmpty()) return nick;
            return extra.isEmpty() ? null : extra;
        }

        private String namePart(int fieldOffset) {
            int pointer = (data[fieldOffset] & 0xFF) | ((data[fieldOffset + 1] & 0xFF) << 8)
                    | ((data[fieldOffset + 2] & 0xFF) << 16) | ((data[fieldOffset + 3] & 0xFF) << 24);
            if (pointer <= 0 || pointer + 2 > data.length) return null;
            int length = (data[pointer] & 0xFF) | ((data[pointer + 1] & 0xFF) << 8);
            if (length <= 0 || length > 512 || pointer + 2 + length > data.length) return null;
            try {
                return new String(data, pointer + 2, length, "UTF-8");
            } catch (Exception e) {
                return null;
            }
        }

        int position(int playerId) {
            int offset = row(playerId);
            if (offset < 0) return -1;
            byte[] record = new byte[layout.rowSize];
            System.arraycopy(data, offset, record, 0, layout.rowSize);
            return readBitsMsb(record, layout.positionBit, 4);
        }

        int potential(int playerId) {
            return field(playerId, 219);
        }

        byte[] block(int playerId) {
            int offset = row(playerId);
            if (offset < 0) return null;
            byte[] out = new byte[BLOCK_BYTES];
            System.arraycopy(data, offset + layout.blockOffset, out, 0, BLOCK_BYTES);
            return out;
        }

        int field(int playerId, int bit) {
            byte[] b = block(playerId);
            return b == null ? -1 : readBitsMsb(b, bit, 7) + 1;
        }

        boolean setField(int playerId, int bit, int value) {
            int offset = row(playerId);
            if (offset < 0) return false;
            byte[] b = block(playerId);
            writeBitsMsb(b, bit, 7, Math.max(1, Math.min(99, value)) - 1);
            System.arraycopy(b, 0, data, offset + layout.blockOffset, BLOCK_BYTES);
            return field(playerId, bit) == Math.max(1, Math.min(99, value));
        }

        boolean setPosition(int playerId, int code) {
            int offset = row(playerId);
            if (offset < 0) return false;
            byte[] record = new byte[layout.rowSize];
            System.arraycopy(data, offset, record, 0, layout.rowSize);
            writeBitsMsb(record, layout.positionBit, 4, code);
            System.arraycopy(record, 0, data, offset, layout.rowSize);
            return position(playerId) == code;
        }

        List<Integer> searchByName(String query, int limit) {
            List<Integer> out = new ArrayList<>();
            String needle = query.toLowerCase().trim();
            if (needle.isEmpty()) return out;
            for (Integer pid : rowIndex.keySet()) {
                String name = name(pid);
                if (name != null && name.toLowerCase().contains(needle)) {
                    out.add(pid);
                    if (out.size() >= limit) break;
                }
            }
            return out;
        }
    }

    static byte[] readFileDirect(File file) {
        try (InputStream in = new FileInputStream(file)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream((int) file.length());
            byte[] buf = new byte[1 << 16];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        } catch (Exception e) {
            Log.e("readFileDirect failed for " + file + ": " + e, e);
            return null;
        }
    }

    static byte[] readFile(Context ctx, String path) {
        File source = new File(path);
        if (source.canRead()) {
            byte[] direct = readFileDirect(source);
            if (direct != null) return direct;
        }
        File cache = new File(ctx.getCacheDir(), "attr_read.bin");
        if (cache.exists() && !cache.delete()) {
            Log.w("readFile cannot delete stale cache");
        }
        String command = "cp '" + path + "' '" + cache.getAbsolutePath() + "' && chmod 644 '"
                + cache.getAbsolutePath() + "'";
        RootUtil.shRead(command, 2);
        if (!cache.exists() || cache.length() == 0) {
            Log.e("readFile failed for " + path);
            return null;
        }
        return readFileDirect(cache);
    }

    static final class SaveResult {
        boolean ok;
        String error = "";
        String method = "";

        static SaveResult fail(String why) {
            SaveResult r = new SaveResult();
            r.error = why;
            return r;
        }
    }

    private static void writeBytes(File file, byte[] data) throws Exception {
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(data);
            out.flush();
            out.getFD().sync();
        }
    }

    private static boolean sameBytes(byte[] left, byte[] right) {
        if (left == null || right == null || left.length != right.length) return false;
        for (int i = 0; i < left.length; i++) {
            if (left[i] != right[i]) return false;
        }
        return true;
    }

    private static SaveResult installDirect(String path, byte[] data) {
        File target = new File(path);
        File temp = new File(path + ".attr_tmp");
        if (temp.exists() && !temp.delete()) {
            return SaveResult.fail("无法删除旧临时文件 " + temp);
        }
        SaveResult result = new SaveResult();
        try {
            writeBytes(temp, data);
            if (temp.renameTo(target)) {
                result.method = "临时文件替换";
            } else {
                if (temp.exists() && !temp.delete()) {
                    Log.w("installDirect cannot delete temp after failed rename");
                }
                try (java.io.RandomAccessFile file = new java.io.RandomAccessFile(target, "rw")) {
                    file.seek(0);
                    file.write(data);
                    file.setLength(data.length);
                    file.getFD().sync();
                }
                result.method = "就地写入";
            }
        } catch (Exception e) {
            Log.e("installDirect failed: " + e, e);
            return SaveResult.fail("直写失败: " + e);
        }
        byte[] back = readFileDirect(target);
        if (back == null) return SaveResult.fail("写入后回读失败");
        if (back.length != data.length) {
            return SaveResult.fail("回读长度不符 " + back.length + " != " + data.length);
        }
        for (int i = 0; i < back.length; i++) {
            if (back[i] != data[i]) {
                return SaveResult.fail("回读内容不符，首个差异 @" + Integer.toHexString(i));
            }
        }
        result.ok = true;
        return result;
    }

    private static SaveResult writeFileWithRoot(Context ctx, String path, byte[] data,
                                                String backupSuffix) {
        File temp = new File(ctx.getCacheDir(), "attr_write.bin");
        try {
            writeBytes(temp, data);
        } catch (Exception e) {
            return SaveResult.fail("写临时文件失败: " + e.getMessage());
        }
        String stat = RootUtil.shRead("stat -c '%u %g %a' '" + path + "'", 2).trim();
        String[] parts = stat.split("\\s+");
        if (parts.length != 3) return SaveResult.fail("读不到数据库属主（root 失败？）");
        String tempPath = path + ".attr_tmp";
        String backup = path + backupSuffix;
        String command = "cp '" + temp.getAbsolutePath() + "' '" + tempPath + "'"
                + " && chown " + parts[0] + ":" + parts[1] + " '" + tempPath + "'"
                + " && chmod " + parts[2] + " '" + tempPath + "'"
                + " && { [ -f '" + backup + "' ] || { cp '" + path + "' '" + backup + "'"
                + " && chown " + parts[0] + ":" + parts[1] + " '" + backup + "'"
                + " && chmod " + parts[2] + " '" + backup + "'; } }"
                + " && mv -f '" + tempPath + "' '" + path + "'"
                + " && echo APPLIED";
        String out = RootUtil.shRead(command, 5).trim();
        Log.i("writeFileWithRoot install out=" + out);
        if (!out.contains("APPLIED")) return SaveResult.fail("root 命令未成功: " + out);
        byte[] back = readFile(ctx, path);
        if (!sameBytes(back, data)) return SaveResult.fail("root 写入后回读不一致");
        SaveResult result = new SaveResult();
        result.ok = true;
        result.method = "root";
        return result;
    }

    static SaveResult writeFile(Context ctx, String path, byte[] data, String backupSuffix) {
        File target = new File(path);
        if (!target.canWrite()) {
            if (RootUtil.hasRoot()) return writeFileWithRoot(ctx, path, data, backupSuffix);
            return SaveResult.fail("数据库不可写：请授予存储权限，或关闭占用数据库的游戏");
        }
        File backup = new File(path + backupSuffix);
        if (!backup.exists()) {
            byte[] original = readFileDirect(target);
            if (original == null) return SaveResult.fail("读取原数据库失败，未写入");
            try {
                writeBytes(backup, original);
            } catch (Exception e) {
                return SaveResult.fail("写备份失败: " + e);
            }
        }
        if (backup.length() == 0) return SaveResult.fail("备份文件为空，未写入");
        SaveResult result = installDirect(path, data);
        Log.i("writeFile " + path + " ok=" + result.ok + " method=" + result.method
                + (result.ok ? "" : " error=" + result.error));
        return result;
    }

    static boolean restoreBackup(Context ctx, Layout layout, String backupSuffix) {
        String backup = layout.path + backupSuffix;
        byte[] data = readFile(ctx, backup);
        if (data == null) return false;
        return writeFile(ctx, layout.path, data, backupSuffix).ok;
    }

    static boolean hasBackup(Layout layout, String backupSuffix) {
        return new File(layout.path + backupSuffix).exists();
    }

    static boolean gameRunning() {
        String pid = RootUtil.hasRoot() ? RootUtil.shRead("pidof " + PACKAGE, 1).trim()
                : RootUtil.shellRead("pidof " + PACKAGE, 1).trim();
        return !pid.isEmpty();
    }

    static boolean forceStop() {
        String out = RootUtil.shRead("am force-stop " + PACKAGE + " && echo KILLED", 2).trim();
        return out.contains("KILLED");
    }

    static Database open(Context ctx, Layout layout) {
        byte[] data = readFile(ctx, layout.path);
        if (data == null) return null;
        try {
            return new Database(layout, data);
        } catch (Exception e) {
            Log.e("open: parse failed for " + layout.path + ": " + e, e);
            return null;
        }
    }

    static final int[] POSITION_CODES = {
            0, 1, 2, 3, 5, 7, 8, 9, 10, 11, 13, 15
    };
    static final String[] POSITION_NAMES = {
            "GK", "RB", "CB", "LB", "CDM", "RM", "CM", "LM", "LW", "CAM", "RW", "ST"
    };

    static String positionName(int code) {
        for (int i = 0; i < POSITION_CODES.length; i++) {
            if (POSITION_CODES[i] == code) return POSITION_NAMES[i];
        }
        return "code " + code;
    }
}
