#!/usr/bin/env python3
"""Build FIFA14 (original APK) + the non-floating JerseyActivity add-on."""

import argparse
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src" / "java"

PERMISSION = '    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE"/>'
ACTIVITY = '''        <activity android:label="FIFA14 改号" android:name="com.zcode.jersey.JerseyActivity" android:screenOrientation="sensorLandscape" android:exported="false" android:theme="@android:style/Theme.Material.NoActionBar">
        </activity>
        <activity android:label="FIFA14 PLUS" android:name="com.zcode.jersey.ModernActivity" android:screenOrientation="sensorLandscape" android:exported="false" android:configChanges="orientation|screenSize|keyboardHidden" android:theme="@android:style/Theme.Material.NoActionBar">
        </activity>
'''


def run(args, cwd=None):
    print('+', ' '.join(map(str, args)))
    subprocess.run(args, cwd=cwd, check=True)


def patch_manifest(path: Path):
    s = path.read_text(encoding='utf-8')
    if 'com.zcode.jersey.JerseyActivity' in s:
        raise SystemExit('manifest already contains JerseyActivity; refusing to patch twice')
    if PERMISSION not in s:
        needle = '    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE"/>'
        if needle in s:
            s = s.replace(needle, needle + '\n' + PERMISSION, 1)
        else:
            s = s.replace('</manifest>', PERMISSION + '\n</manifest>', 1)
    if '</application>' not in s:
        raise SystemExit('no </application> in manifest')
    s = s.replace('</application>', ACTIVITY + '    </application>', 1)
    path.write_text(s, encoding='utf-8')


def patch_smali(dec: Path):
    '''Call GameEntry.install() from Fifa14Activity.onResume.'''
    p = dec / 'smali' / 'com' / 'ea' / 'game' / 'fifa14' / 'Fifa14Activity.smali'
    s = p.read_text(encoding='utf-8')
    lines = s.splitlines()
    i = lines.index('.method public onResume()V')
    j = next(k for k in range(i, len(lines)) if lines[k].strip() == 'invoke-super {p0}, Lcom/ea/blast/MainActivity;->onResume()V')
    if 'Lcom/zcode/jersey/GameEntry;' in s:
        raise SystemExit('Fifa14Activity already patched for GameEntry')
    lines.insert(j + 1, '    invoke-static {p0}, Lcom/zcode/jersey/GameEntry;->install(Landroid/app/Activity;)V')
    p.write_text('\n'.join(lines) + '\n', encoding='utf-8')


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--base', default=str(ROOT / 'base' / 'fifa14_base.apk'))
    ap.add_argument('--out', default=str(ROOT / 'apk' / 'fifa14-plus-v0.12.apk'))
    ap.add_argument('--apktool-jar', default=os.environ.get('APKTOOL_JAR'))
    ap.add_argument('--android-home', default=os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT'))
    ap.add_argument('--build-tools', default=os.environ.get('BUILD_TOOLS'))
    ap.add_argument('--android-jar', default=os.environ.get('PLATFORM_JAR'))
    ap.add_argument('--keystore', default=os.environ.get('FIFA14_PLUS_KEYSTORE'))
    ap.add_argument('--ks-pass', default=os.environ.get('FIFA14_PLUS_KS_PASS'))
    ap.add_argument('--key-alias', default=os.environ.get('FIFA14_PLUS_KEY_ALIAS', 'jersey'))
    a = ap.parse_args()
    if not a.apktool_jar: ap.error('set APKTOOL_JAR or pass --apktool-jar (apktool 2.11.1 tested)')
    if not a.android_home: ap.error('set ANDROID_HOME or pass --android-home')
    if not a.keystore: ap.error('pass --keystore or set FIFA14_PLUS_KEYSTORE')
    if not a.ks_pass: ap.error('pass --ks-pass or set FIFA14_PLUS_KS_PASS')
    ah = Path(a.android_home)
    bt = Path(a.build_tools) if a.build_tools else sorted((ah / 'build-tools').glob('*'))[-1]
    aj = Path(a.android_jar) if a.android_jar else sorted((ah / 'platforms').glob('android-*/android.jar'))[-1]
    base = Path(a.base).resolve()
    out = Path(a.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    if not base.is_file(): raise SystemExit(f'missing base APK: {base}')
    with tempfile.TemporaryDirectory(prefix='fifa14plus_') as tdname:
        td = Path(tdname)
        dec = td / 'dec'
        run(['java', '-jar', a.apktool_jar, 'd', '-f', '-o', str(dec), str(base)])
        patch_manifest(dec / 'AndroidManifest.xml')
        patch_smali(dec)
        src_assets = ROOT / 'assets'
        if src_assets.is_dir():
            for f in src_assets.rglob('*'):
                if f.is_file():
                    dst = dec / 'assets' / f.relative_to(src_assets)
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(f, dst)
            print('ASSETS modern', sum(1 for _ in (dec / 'assets' / 'modern').rglob('*') if _.is_file()))
        cls = td / 'classes'
        dex = td / 'dex'
        cls.mkdir(); dex.mkdir()
        javas = sorted(str(p) for p in SRC.rglob('*.java'))
        run(['javac', '-source', '8', '-target', '8', '-Xlint:-options', '-cp', str(aj), '-d', str(cls)] + javas)
        run([str(bt / 'd8'), '--lib', str(aj), '--min-api', '23', '--output', str(dex)] + sorted(str(p) for p in (cls / 'com' / 'zcode' / 'jersey').glob('*.class')))
        un = td / 'unsigned.apk'
        run(['java', '-jar', a.apktool_jar, 'b', str(dec), '-o', str(un)])
        with zipfile.ZipFile(un, 'a', zipfile.ZIP_DEFLATED) as z:
            z.write(dex / 'classes.dex', 'classes2.dex')
        aligned = td / 'aligned.apk'
        run([str(bt / 'zipalign'), '-p', '-f', '4', str(un), str(aligned)])
        run([str(bt / 'apksigner'), 'sign', '--ks', a.keystore, '--ks-pass', a.ks_pass, '--ks-key-alias', a.key_alias, '--out', str(out), str(aligned)])
        run([str(bt / 'apksigner'), 'verify', '--verbose', str(out)])
    h = hashlib.sha256(out.read_bytes()).hexdigest()
    print(f'OUTPUT {out}\nSIZE   {out.stat().st_size}\nSHA256 {h}')


if __name__ == '__main__':
    main()
