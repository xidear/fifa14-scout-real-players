package com.zcode.attr;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

final class RootUtil {

    private RootUtil() {}

    static Process sh(String command) throws IOException {
        return new ProcessBuilder("su", "-c", command).redirectErrorStream(true).start();
    }

    static String shRead(String command, int maxLines) {
        try {
            Process p = sh(command);
            BufferedReader reader = new BufferedReader(new InputStreamReader(p.getInputStream()));
            StringBuilder out = new StringBuilder();
            String line;
            int count = 0;
            while ((line = reader.readLine()) != null && count++ < maxLines) {
                out.append(line).append('\n');
            }
            p.waitFor();
            String text = out.toString();
            Log.i("su: " + brief(command) + " -> " + brief(text));
            return text;
        } catch (Exception e) {
            Log.w("su: " + brief(command) + " failed: " + e);
            return "";
        }
    }

    static String shellRead(String command, int maxLines) {
        try {
            Process p = new ProcessBuilder("sh", "-c", command)
                    .redirectErrorStream(true).start();
            BufferedReader reader = new BufferedReader(new InputStreamReader(p.getInputStream()));
            StringBuilder out = new StringBuilder();
            String line;
            int count = 0;
            while ((line = reader.readLine()) != null && count++ < maxLines) {
                out.append(line).append('\n');
            }
            p.waitFor();
            return out.toString();
        } catch (Exception e) {
            Log.w("shell failed: " + brief(command) + " " + e);
            return "";
        }
    }

    private static String brief(String text) {
        if (text == null) return "null";
        String flat = text.replace("\n", " | ").replace("\r", "");
        return flat.length() > 300 ? flat.substring(0, 300) + "..." : flat;
    }

    private static volatile Boolean rootCached = null;
    private static volatile long rootCheckedAt = 0;

    static boolean hasRoot() {
        long now = System.currentTimeMillis();
        if (rootCached != null && now - rootCheckedAt < 5000) return rootCached;
        boolean ok = checkRoot();
        rootCached = ok;
        rootCheckedAt = now;
        return ok;
    }

    private static boolean checkRoot() {
        try {
            Process p = sh("id");
            BufferedReader reader = new BufferedReader(new InputStreamReader(p.getInputStream()));
            String line;
            boolean isRoot = false;
            while ((line = reader.readLine()) != null) {
                if (line.startsWith("uid=0")) isRoot = true;
            }
            p.waitFor();
            return isRoot;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean hasMagisk() {
        return new java.io.File("/data/adb/magisk").exists()
                || new java.io.File("/sbin/magisk").exists();
    }
}
