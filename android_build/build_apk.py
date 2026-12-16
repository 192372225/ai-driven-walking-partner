import os
import subprocess
import zipfile
import shutil

BASE_DIR = r"c:\Users\manik\OneDrive\Desktop\ai driven walking\android_build"
SDK_DIR = r"C:\Users\manik\AppData\Local\Android\Sdk"
BUILD_TOOLS = os.path.join(SDK_DIR, r"build-tools\36.0.0")
ANDROID_JAR = os.path.join(SDK_DIR, r"platforms\android-36.1\android.jar")
JDK_BIN = r"C:\Program Files\Amazon Corretto\jdk21.0.5_11\bin"
if not os.path.exists(os.path.join(JDK_BIN, "javac.exe")):
    JDK_BIN = r"C:\Program Files\Amazon Corretto\jdk21.0.0.31.1\bin"
os.environ["JAVA_HOME"] = os.path.dirname(JDK_BIN)

AAPT2 = os.path.join(BUILD_TOOLS, "aapt2.exe")
D8 = os.path.join(BUILD_TOOLS, "d8.bat")
ZIPALIGN = os.path.join(BUILD_TOOLS, "zipalign.exe")
APKSIGNER = os.path.join(BUILD_TOOLS, "apksigner.bat")
JAVAC = os.path.join(JDK_BIN, "javac.exe")
KEYTOOL = os.path.join(JDK_BIN, "keytool.exe")

OUT_DIR = os.path.join(BASE_DIR, "output")
GEN_DIR = os.path.join(BASE_DIR, "gen")
BIN_DIR = os.path.join(BASE_DIR, "bin")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(GEN_DIR, exist_ok=True)
os.makedirs(BIN_DIR, exist_ok=True)

print("[1/7] Compiling Android resources with AAPT2...")
compiled_res = os.path.join(OUT_DIR, "compiled_res.zip")
res_dir = os.path.join(BASE_DIR, "res")
subprocess.run([AAPT2, "compile", "--dir", res_dir, "-o", compiled_res], check=True)

print("[2/7] Linking resources and generating R.java...")
manifest_path = os.path.join(BASE_DIR, "AndroidManifest.xml")
assets_dir = os.path.join(BASE_DIR, "assets")
unaligned_apk = os.path.join(OUT_DIR, "app.unaligned.apk")

subprocess.run([
    AAPT2, "link",
    "-I", ANDROID_JAR,
    "--manifest", manifest_path,
    compiled_res,
    "-A", assets_dir,
    "-o", unaligned_apk,
    "--java", GEN_DIR
], check=True)

print("[3/7] Compiling Java classes with javac...")
r_java = os.path.join(GEN_DIR, "com", "safewalk", "app", "R.java")
main_java = os.path.join(BASE_DIR, "src", "com", "safewalk", "app", "MainActivity.java")

subprocess.run([
    JAVAC,
    "-cp", ANDROID_JAR,
    "-d", BIN_DIR,
    r_java,
    main_java
], check=True)

print("[4/7] Converting bytecode to classes.dex with D8...")
dex_dir = os.path.join(OUT_DIR, "dex")
os.makedirs(dex_dir, exist_ok=True)

class_files = []
for root, _, files in os.walk(BIN_DIR):
    for f in files:
        if f.endswith(".class"):
            class_files.append(os.path.join(root, f))

subprocess.run([
    D8,
    "--lib", ANDROID_JAR,
    "--output", dex_dir
] + class_files, check=True)

print("[5/7] Adding classes.dex into unaligned APK...")
classes_dex = os.path.join(dex_dir, "classes.dex")
with zipfile.ZipFile(unaligned_apk, "a") as zip_ref:
    zip_ref.write(classes_dex, "classes.dex")

print("[6/7] Aligning APK with zipalign...")
aligned_apk = os.path.join(OUT_DIR, "app.aligned.apk")
if os.path.exists(aligned_apk):
    os.remove(aligned_apk)
subprocess.run([ZIPALIGN, "-f", "-p", "4", unaligned_apk, aligned_apk], check=True)

print("[7/7] Generating release keystore and signing APK...")
keystore_path = os.path.join(BASE_DIR, "safewalk.keystore")
if not os.path.exists(keystore_path):
    subprocess.run([
        KEYTOOL,
        "-genkeypair",
        "-keystore", keystore_path,
        "-storepass", "safewalk123",
        "-alias", "safewalk",
        "-keypass", "safewalk123",
        "-dname", "CN=SafeWalk, OU=Mobile Security, O=SafeWalk, L=Bengaluru, ST=KA, C=IN",
        "-keyalg", "RSA",
        "-keysize", "2048",
        "-validity", "10000"
    ], check=True)

final_apk = r"c:\Users\manik\OneDrive\Desktop\ai driven walking\SafeWalk.apk"
if os.path.exists(final_apk):
    os.remove(final_apk)

subprocess.run([
    APKSIGNER, "sign",
    "--ks", keystore_path,
    "--ks-pass", "pass:safewalk123",
    "--out", final_apk,
    aligned_apk
], check=True)

print(f"SUCCESS! Signed APK generated at: {final_apk}")
apk_size = os.path.getsize(final_apk)
print(f"APK Size: {apk_size} bytes ({apk_size / (1024*1024):.2f} MB)")
