package com.zcode.attr;

import android.content.Context;

import java.io.File;
import java.io.FileWriter;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

final class Log {

    private static final String TAG = "attr-app";
    private static final SimpleDateFormat STAMP = new SimpleDateFormat("MM-dd HH:mm:ss.SSS", Locale.US);
    private static File logFile;

    private Log() {}

    static void init(Context ctx) {
        File dir = new File(ctx.getExternalFilesDir(null), "logs");
        if (!dir.exists() && !dir.mkdirs()) return;
        logFile = new File(dir, "attr.log");
        if (logFile.exists() && logFile.length() > 512 * 1024) {
            File old = new File(dir, "attr.old.log");
            if (old.exists() && !old.delete()) return;
            if (!logFile.renameTo(old)) return;
        }
    }

    static void i(String message) {
        write("I", message, null);
    }

    static String path() {
        return logFile == null ? "(no log)" : logFile.getAbsolutePath();
    }

    static void w(String message) {
        write("W", message, null);
    }

    static void e(String message) {
        write("E", message, null);
    }

    static void e(String message, Throwable error) {
        write("E", message, error);
    }

    private static void write(String level, String message, Throwable error) {
        String line = STAMP.format(new Date()) + " " + level + " " + message;
        if (level.equals("E")) android.util.Log.e(TAG, line, error);
        else if (level.equals("W")) android.util.Log.w(TAG, line);
        else android.util.Log.i(TAG, line);
        if (logFile == null) return;
        try (FileWriter writer = new FileWriter(logFile, true)) {
            writer.write(line);
            writer.write('\n');
            if (error != null) {
                writer.write(error.toString());
                writer.write('\n');
            }
        } catch (Exception ignored) {
        }
    }
}
