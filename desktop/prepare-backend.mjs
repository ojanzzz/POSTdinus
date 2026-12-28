import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

const rootDir = path.resolve(import.meta.dir, "..");
const desktopDir = import.meta.dir;
const stagingDir = path.join(desktopDir, "staging");
const runtimeDir = path.join(stagingDir, "runtime");
const backendDir = path.join(stagingDir, "backend");

console.log("[DESKTOP PREPARE] Membersihkan folder staging...");
rmSync(stagingDir, { recursive: true, force: true });
mkdirSync(runtimeDir, { recursive: true });
mkdirSync(backendDir, { recursive: true });

// 1. Pastikan build frontend utama & setup wizard sudah tersedia
if (!existsSync(path.join(rootDir, "dist/index.html"))) {
  console.log("[DESKTOP PREPARE] Membangun frontend utama...");
  const res = Bun.spawnSync(["bun", "run", "frontend:build"], { cwd: rootDir, stdout: "inherit", stderr: "inherit" });
  if (res.exitCode !== 0) process.exit(res.exitCode);
}

if (!existsSync(path.join(rootDir, "src/setup/dist/index.html"))) {
  console.log("[DESKTOP PREPARE] Membangun setup wizard...");
  const res = Bun.spawnSync(["bun", "run", "setup:build"], { cwd: rootDir, stdout: "inherit", stderr: "inherit" });
  if (res.exitCode !== 0) process.exit(res.exitCode);
}

// 2. Salin runtime bun.exe
const bunExe = process.execPath;
if (!existsSync(bunExe)) {
  console.error("[DESKTOP PREPARE] bun.exe tidak ditemukan di:", bunExe);
  process.exit(1);
}
cpSync(bunExe, path.join(runtimeDir, "bun.exe"));
console.log("[DESKTOP PREPARE] Runtime bun.exe disalin dari:", bunExe);

// 3. Salin source backend, frontend dist, dan migrasi database (tanpa .env / database lokal)
for (const file of ["index.ts", "package.json", "tsconfig.json"]) {
  cpSync(path.join(rootDir, file), path.join(backendDir, file));
}

for (const dir of ["src", "dist", "config"]) {
  cpSync(path.join(rootDir, dir), path.join(backendDir, dir), { recursive: true });
}

mkdirSync(path.join(backendDir, "database"), { recursive: true });
cpSync(path.join(rootDir, "database/migrations"), path.join(backendDir, "database/migrations"), { recursive: true });

// 3b. Sertakan APK Android lokal jika tersedia agar HP bisa download & install offline via LAN
const localApkCandidates = [
  path.join(rootDir, "release-android", "POSTdinus-2.5.0-debug.apk"),
  path.join(rootDir, "mobile", "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk"),
];
const foundApk = localApkCandidates.find((p) => existsSync(p));
if (foundApk) {
  mkdirSync(path.join(backendDir, "assets"), { recursive: true });
  cpSync(foundApk, path.join(backendDir, "assets", "POSTdinus.apk"));
  console.log("[DESKTOP PREPARE] Bundled offline Android APK dari:", foundApk);
}

// 4. Install hanya production dependencies di staging backend
console.log("[DESKTOP PREPARE] Memasang production dependencies backend...");
const installRes = Bun.spawnSync([bunExe, "install", "--production"], {
  cwd: backendDir,
  stdout: "inherit",
  stderr: "inherit",
});
if (installRes.exitCode !== 0) {
  console.error("[DESKTOP PREPARE] Gagal memasang dependencies backend.");
  process.exit(installRes.exitCode);
}

console.log("[DESKTOP PREPARE] Staging backend & runtime selesai!");
