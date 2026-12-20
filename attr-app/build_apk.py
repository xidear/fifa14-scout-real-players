#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build the attribute editor APK without Gradle.

Requirements: JDK 17, Android SDK build-tools and a platform (android.jar).
Environment:
    ANDROID_HOME (or ANDROID_SDK_ROOT), JAVA_HOME
    KEYSTORE, KEY_ALIAS, KEY_PASS   (keystore to sign with)
Optional:
    BUILD_TOOLS   explicit build-tools directory
    PLATFORM_JAR  explicit android.jar
    ADB           adb executable (for --install)

    python build_apk.py [--install]
"""
import os
import shutil
import subprocess
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src")
OUT = os.path.join(HERE, "out")
IS_WIN = os.name == "nt"


def exe(name):
    return name + ".exe" if IS_WIN else name


def batch(name):
    return name + ".bat" if IS_WIN else name


def newest_dir(parent, prefix=None):
    if not os.path.isdir(parent):
        return None
    candidates = [os.path.join(parent, name) for name in os.listdir(parent)
                  if os.path.isdir(os.path.join(parent, name))]
    if prefix:
        candidates = [c for c in candidates if os.path.basename(c).startswith(prefix)]
    return sorted(candidates)[-1] if candidates else None


def find_tools():
    sdk = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
    if not sdk:
        sys.exit("set ANDROID_HOME (or ANDROID_SDK_ROOT)")
    build_tools = os.environ.get("BUILD_TOOLS") or newest_dir(os.path.join(sdk, "build-tools"))
    if not build_tools:
        sys.exit("no build-tools under " + sdk)
    platform_jar = os.environ.get("PLATFORM_JAR")
    if not platform_jar:
        platform = newest_dir(os.path.join(sdk, "platforms"), "android-")
        if not platform:
            sys.exit("no platforms/android-* under " + sdk)
        platform_jar = os.path.join(platform, "android.jar")
    java_home = os.environ.get("JAVA_HOME")
    javac = os.path.join(java_home, "bin", exe("javac")) if java_home else shutil.which("javac")
    if not javac or not os.path.isfile(javac):
        sys.exit("javac not found; set JAVA_HOME")
    return build_tools, platform_jar, javac


def run(command):
    result = subprocess.run(command, capture_output=True, text=True,
                            encoding="utf-8", errors="replace")
    if result.returncode != 0:
        print("FAILED:", " ".join(command))
        print(result.stdout)
        print(result.stderr)
        sys.exit(result.returncode)
    return result.stdout


def main():
    install = "--install" in sys.argv
    build_tools, platform_jar, javac = find_tools()
    keystore = os.environ.get("KEYSTORE")
    alias = os.environ.get("KEY_ALIAS", "attr")
    password = os.environ.get("KEY_PASS")
    if not keystore or not password:
        sys.exit("set KEYSTORE and KEY_PASS (KEY_ALIAS defaults to 'attr')")

    if os.path.isdir(OUT):
        shutil.rmtree(OUT, ignore_errors=True)
    for name in ("gen", "classes"):
        os.makedirs(os.path.join(OUT, name), exist_ok=True)

    run([os.path.join(build_tools, exe("aapt2")), "compile", "--dir",
         os.path.join(SRC, "res"), "-o", os.path.join(OUT, "res.zip")])
    run([os.path.join(build_tools, exe("aapt2")), "link", "-I", platform_jar,
         "--manifest", os.path.join(SRC, "AndroidManifest.xml"),
         "-o", os.path.join(OUT, "res.apk"),
         "--java", os.path.join(OUT, "gen"),
         "-A", os.path.join(SRC, "assets"), os.path.join(OUT, "res.zip")])

    java_files = []
    for base in (os.path.join(SRC, "java"), os.path.join(OUT, "gen")):
        for dirpath, _, files in os.walk(base):
            java_files += [os.path.join(dirpath, name) for name in files if name.endswith(".java")]
    run([javac, "-nowarn", "-encoding", "UTF-8", "--release", "8",
         "-cp", platform_jar, "-d", os.path.join(OUT, "classes")] + java_files)

    classes = []
    for dirpath, _, files in os.walk(os.path.join(OUT, "classes")):
        classes += [os.path.join(dirpath, name) for name in files if name.endswith(".class")]
    run([os.path.join(build_tools, batch("d8")), "--min-api", "23", "--lib", platform_jar,
         "--output", OUT] + classes)

    shutil.copy(os.path.join(OUT, "res.apk"), os.path.join(OUT, "unsigned.apk"))
    with zipfile.ZipFile(os.path.join(OUT, "unsigned.apk"), "a", zipfile.ZIP_DEFLATED) as archive:
        archive.write(os.path.join(OUT, "classes.dex"), "classes.dex")
    run([os.path.join(build_tools, exe("zipalign")), "-f", "-p", "4",
         os.path.join(OUT, "unsigned.apk"), os.path.join(OUT, "aligned.apk")])
    apk = os.path.join(OUT, "attr-app.apk")
    run([os.path.join(build_tools, batch("apksigner")), "sign", "--ks", keystore,
         "--ks-pass", "pass:" + password, "--key-pass", "pass:" + password,
         "--ks-key-alias", alias, "--out", apk, os.path.join(OUT, "aligned.apk")])
    print("BUILT", apk, os.path.getsize(apk), "bytes")

    if install:
        adb = os.environ.get("ADB", "adb")
        run([adb, "install", "-r", apk])
        print("INSTALLED")


if __name__ == "__main__":
    main()
