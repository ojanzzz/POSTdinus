/*
──────────────────────────────────────────────────────────────
                          POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : POSTdinus License
──────────────────────────────────────────────────────────────
*/

import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

export const ANDROID_PACKAGE_ID = "com.tdinus.postdinus";
export const ANDROID_APP_SCHEME = "postdinus";
export const ANDROID_APK_FILENAME = "POSTdinus-2.5.1.apk";
export const ANDROID_APK_FALLBACK_URL =
    "https://github.com/ojanzzz/POSTdinus/releases/latest/download/POSTdinus-2.5.1-debug.apk";

export function resolveLocalApkPath(appRoot: string): string | null {
    const directCandidates = [
        path.join(appRoot, "assets", "POSTdinus.apk"),
        path.join(appRoot, "release-android", "POSTdinus-2.5.1-debug.apk"),
    ];
    for (const candidate of directCandidates) {
        if (existsSync(candidate)) return candidate;
    }

    const releaseDir = path.join(appRoot, "release-android");
    if (existsSync(releaseDir)) {
        try {
            const apks = readdirSync(releaseDir)
                .filter((f) => f.toLowerCase().endsWith(".apk"))
                .map((f) => {
                    const full = path.join(releaseDir, f);
                    return { full, mtime: statSync(full).mtimeMs };
                })
                .sort((a, b) => b.mtime - a.mtime);
            if (apks.length > 0) return apks[0].full;
        } catch {}
    }

    return null;
}

function escapeHtml(value: string): string {
    return value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function getSafeOrigin(url: URL): string {
    const proto = url.protocol === "https:" ? "https:" : "http:";
    return `${proto}//${url.host}`;
}

export function renderConnectPage(url: URL, userAgent: string, hasLocalApk: boolean): string {
    const origin = getSafeOrigin(url);
    const mode = url.searchParams.get("mode") || "";
    const isInstallMode = mode === "install";
    const isAndroid = /android/i.test(userAgent);

    const encodedOrigin = encodeURIComponent(origin);
    const fallbackInstallUrl = `${origin}/connect?mode=install`;
    const deepLinkUrl = `${ANDROID_APP_SCHEME}://connect?server=${encodedOrigin}`;
    const intentUrl = `intent://connect?server=${encodedOrigin}#Intent;scheme=${ANDROID_APP_SCHEME};package=${ANDROID_PACKAGE_ID};S.browser_fallback_url=${encodeURIComponent(fallbackInstallUrl)};end`;
    const apkUrl = `${origin}/download/android.apk`;
    const webLoginUrl = `${origin}/login`;

    const safeOriginHtml = escapeHtml(origin);
    const safeIntentHtml = escapeHtml(intentUrl);
    const safeDeepLinkHtml = escapeHtml(deepLinkUrl);
    const safeApkHtml = escapeHtml(apkUrl);
    const safeWebLoginHtml = escapeHtml(webLoginUrl);

    const subtitle = isInstallMode
        ? "Aplikasi belum terpasang di HP ini. Unduh & pasang APK untuk terhubung langsung ke kasir."
        : isAndroid
            ? "Mendeteksi aplikasi POSTdinus di perangkat Anda..."
            : "Pilih cara membuka kasir POSTdinus dari perangkat ini.";

    const apkSourceNote = hasLocalApk
        ? "File APK diunduh langsung dari komputer kasir melalui WiFi/LAN (bisa offline tanpa internet)."
        : "File APK akan diunduh dari rilis resmi GitHub POSTdinus.";

    return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>POSTdinus — Hubungkan Perangkat</title>
  <link rel="icon" href="/favicon.ico" />
  <style>
    :root {
      --bg: #0b151a;
      --surface: #111f26;
      --surface-2: #162831;
      --border: #203742;
      --text: #f1f5f9;
      --muted: #94a3b8;
      --accent: #0ea5e9;
      --accent-hover: #0284c7;
      --emerald: #10b981;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: radial-gradient(circle at top, #132c38 0%, var(--bg) 55%);
      color: var(--text);
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .card {
      width: 100%;
      max-width: 420px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 26px 22px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 18px;
    }
    .brand img {
      width: 46px;
      height: 46px;
      border-radius: 12px;
      background: var(--bg);
      padding: 5px;
      border: 1px solid var(--border);
      object-fit: contain;
    }
    .brand h1 { margin: 0; font-size: 19px; font-weight: 700; letter-spacing: -0.01em; }
    .brand p { margin: 2px 0 0; font-size: 12px; color: var(--muted); }
    .status-box {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 13px 14px;
      border-radius: 12px;
      background: var(--surface-2);
      border: 1px solid var(--border);
      margin-bottom: 16px;
      font-size: 13px;
      line-height: 1.5;
      color: var(--text);
    }
    .spinner {
      width: 18px;
      height: 18px;
      border: 2.5px solid rgba(14, 165, 233, 0.25);
      border-top-color: var(--accent);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      flex-shrink: 0;
      margin-top: 2px;
    }
    .dot-ok {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--emerald);
      flex-shrink: 0;
      margin-top: 6px;
      box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.18);
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .server-chip {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      color: #7dd3fc;
      background: rgba(14, 165, 233, 0.1);
      border: 1px solid rgba(14, 165, 233, 0.25);
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 18px;
      word-break: break-all;
      text-align: center;
    }
    .actions {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      padding: 13px 16px;
      border-radius: 12px;
      text-decoration: none;
      font-size: 14px;
      font-weight: 600;
      border: 1px solid transparent;
      cursor: pointer;
      transition: transform 0.08s ease, background 0.15s ease;
    }
    .btn:active { transform: scale(0.99); }
    .btn-primary {
      background: var(--accent);
      color: #ffffff;
    }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-secondary {
      background: var(--surface-2);
      color: var(--text);
      border-color: var(--border);
    }
    .btn-ghost {
      background: transparent;
      color: var(--muted);
      border-color: var(--border);
      font-size: 13px;
    }
    .steps {
      margin-top: 18px;
      padding-top: 14px;
      border-top: 1px solid var(--border);
      font-size: 12px;
      color: var(--muted);
      line-height: 1.55;
    }
    .steps strong { color: var(--text); }
    .steps ol { margin: 6px 0 0; padding-left: 18px; }
    .footer {
      margin-top: 18px;
      text-align: center;
      font-size: 11px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">
      <img src="/images/postdinus.png" alt="POSTdinus" />
      <div>
        <h1>POSTdinus</h1>
        <p>Powered by Tdinus.com</p>
      </div>
    </div>

    <div class="status-box" id="status-box">
      <div class="${isAndroid && !isInstallMode ? "spinner" : "dot-ok"}" id="status-indicator"></div>
      <div id="status-text">${escapeHtml(subtitle)}</div>
    </div>

    <div class="server-chip">${safeOriginHtml}</div>

    <div class="actions">
      ${isInstallMode ? `
        <a class="btn btn-primary" href="${safeApkHtml}" download="${ANDROID_APK_FILENAME}">Download &amp; Install APK Android</a>
        <a class="btn btn-secondary" href="${safeIntentHtml}">Sudah Terpasang? Buka di Aplikasi</a>
        <a class="btn btn-ghost" href="${safeWebLoginHtml}">Lanjut via Browser (Web)</a>
      ` : isAndroid ? `
        <a class="btn btn-primary" id="btn-open-app" href="${safeIntentHtml}">Buka di Aplikasi POSTdinus</a>
        <a class="btn btn-secondary" href="${safeApkHtml}" download="${ANDROID_APK_FILENAME}">Belum Punya? Install APK Android</a>
        <a class="btn btn-ghost" href="${safeWebLoginHtml}">Lanjut via Browser (Web)</a>
      ` : `
        <a class="btn btn-primary" href="${safeWebLoginHtml}">Buka Halaman Login (Web)</a>
        <a class="btn btn-secondary" href="${safeApkHtml}" download="${ANDROID_APK_FILENAME}">Download APK Android</a>
      `}
    </div>

    <div class="steps">
      <strong>Cara cepat pemasangan APK Android:</strong>
      <ol>
        <li>Buka file <strong>${ANDROID_APK_FILENAME}</strong> setelah selesai diunduh.</li>
        <li>Izinkan pemasangan dari sumber ini jika diminta HP.</li>
        <li>Setelah terpasang, scan ulang QR ini untuk langsung masuk ke layar <strong>Login</strong>.</li>
      </ol>
      <div style="margin-top:8px;font-size:11px;opacity:0.85;">${escapeHtml(apkSourceNote)}</div>
    </div>

    <div class="footer">Simple &amp; Efficient Point of Sale (PoS) System</div>
  </div>

  <script>
    (function () {
      var isAndroid = ${JSON.stringify(isAndroid)};
      var isInstallMode = ${JSON.stringify(isInstallMode)};
      var intentUrl = ${JSON.stringify(intentUrl)};
      var deepLinkUrl = ${JSON.stringify(deepLinkUrl)};
      var apkUrl = ${JSON.stringify(apkUrl)};
      var statusText = document.getElementById('status-text');
      var indicator = document.getElementById('status-indicator');

      if (!isAndroid) return;

      if (isInstallMode) {
        // Otomatis mulai unduh APK jika dialihkan dari fallback intent
        setTimeout(function () {
          var a = document.createElement('a');
          a.href = apkUrl;
          a.setAttribute('download', ${JSON.stringify(ANDROID_APK_FILENAME)});
          document.body.appendChild(a);
          a.click();
          a.remove();
          if (statusText) {
            statusText.textContent = 'Unduhan APK dimulai. Jika tidak otomatis, tekan tombol "Download & Install APK Android" di bawah.';
          }
        }, 450);
        return;
      }

      // Coba buka aplikasi POSTdinus jika sudah terpasang di HP.
      // Jika belum terpasang, Chrome akan otomatis mengalihkan ke /connect?mode=install.
      var appOpened = false;
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) appOpened = true;
      });

      setTimeout(function () {
        window.location.href = intentUrl;
      }, 200);

      // Cadangan untuk browser scanner yang tidak mengeksekusi intent:// otomatis
      setTimeout(function () {
        if (appOpened) return;
        if (indicator) indicator.className = 'dot-ok';
        if (statusText) {
          statusText.textContent = 'Tekan "Buka di Aplikasi POSTdinus" jika sudah terpasang, atau "Install APK Android" jika belum.';
        }
      }, 2200);

      var openBtn = document.getElementById('btn-open-app');
      if (openBtn) {
        openBtn.addEventListener('click', function () {
          // Gunakan intent:// sebagai utama, fallback Chrome ke /connect?mode=install
          if (!/chrome|crios|edga|samsungbrowser/i.test(navigator.userAgent)) {
            setTimeout(function () {
              if (!appOpened) window.location.href = deepLinkUrl;
            }, 50);
          }
        });
      }
    })();
  </script>
</body>
</html>`;
}
