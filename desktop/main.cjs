const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const http = require("node:http");
const https = require("node:https");
const os = require("node:os");

const GITHUB_OWNER = "ojanzzz";
const GITHUB_REPO = "POSTdinus";
const ALLOWED_UPDATE_HOSTS = new Set([
  "github.com",
  "api.github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
]);

function compareSemver(a, b) {
  const pa = String(a || "0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

function isAllowedUpdateUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return false;
    return ALLOWED_UPDATE_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function fetchJson(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          "User-Agent": `POSTdinus-Desktop/${app.getVersion()}`,
          Accept: "application/vnd.github+json",
        },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          if (!isAllowedUpdateUrl(res.headers.location)) {
            return reject(new Error("Redirect URL tidak diizinkan."));
          }
          return resolve(fetchJson(res.headers.location, timeoutMs));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`GitHub API HTTP ${res.statusCode}`));
        }
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on("error", reject);
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error("Timeout menghubungi server GitHub."));
    });
  });
}

function downloadFile(url, destPath, onProgress, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error("Terlalu banyak redirect saat mengunduh update."));
    if (!isAllowedUpdateUrl(url)) return reject(new Error("Sumber unduhan update tidak diizinkan."));

    const req = https.get(
      url,
      { headers: { "User-Agent": `POSTdinus-Desktop/${app.getVersion()}` } },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return resolve(downloadFile(res.headers.location, destPath, onProgress, redirects + 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Gagal mengunduh update (HTTP ${res.statusCode})`));
        }

        const total = parseInt(res.headers["content-length"] || "0", 10) || 0;
        let received = 0;
        const fileStream = fs.createWriteStream(destPath);

        res.on("data", (chunk) => {
          received += chunk.length;
          if (onProgress) {
            const percent = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
            onProgress({ received, total, percent });
          }
        });

        res.pipe(fileStream);
        fileStream.on("finish", () => {
          fileStream.close(() => resolve({ destPath, size: received }));
        });
        fileStream.on("error", (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      }
    );
    req.on("error", (err) => {
      fs.unlink(destPath, () => {});
      reject(err);
    });
    req.setTimeout(60000, () => {
      req.destroy(new Error("Koneksi timeout saat mengunduh installer."));
    });
  });
}

async function checkForGitHubUpdate() {
  const currentVersion = app.getVersion();
  const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
  const release = await fetchJson(apiUrl);
  const latestTag = String(release.tag_name || "").trim();
  const latestVersion = latestTag.replace(/^v/i, "");
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const winAsset = assets.find((a) => /\.exe$/i.test(String(a.name || "")) && !/blockmap/i.test(String(a.name || "")));
  const hasUpdate = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0 && winAsset?.browser_download_url);

  return {
    ok: true,
    currentVersion,
    latestVersion: latestVersion || currentVersion,
    tagName: latestTag,
    hasUpdate,
    releaseUrl: release.html_url || `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`,
    releaseNotes: String(release.body || "").trim(),
    publishedAt: release.published_at || "",
    asset: winAsset
      ? {
          name: winAsset.name,
          url: winAsset.browser_download_url,
          size: Number(winAsset.size || 0),
        }
      : null,
  };
}

let isUpdating = false;
async function performDownloadAndInstall(asset, onProgress) {
  if (isUpdating) return { ok: false, error: "Proses pembaruan sedang berjalan." };
  if (!asset || !asset.url || !isAllowedUpdateUrl(asset.url)) {
    return { ok: false, error: "URL installer pembaruan tidak valid." };
  }

  isUpdating = true;
  const safeName = String(asset.name || "POSTdinus-Setup.exe").replace(/[^a-zA-Z0-9._-]/g, "_");
  const destPath = path.join(os.tmpdir(), safeName);

  try {
    const result = await downloadFile(asset.url, destPath, (prog) => {
      if (onProgress) onProgress(prog);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("updater:progress", prog);
        if (prog.percent > 0) {
          mainWindow.setProgressBar(prog.percent / 100);
        }
      }
    });

    if (asset.size > 0 && result.size !== asset.size) {
      fs.unlink(destPath, () => {});
      throw new Error(`Ukuran file tidak sesuai (${result.size} vs ${asset.size} bytes).`);
    }

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(-1);
    }

    isQuitting = true;
    stopBackend();

    spawn(destPath, [], {
      detached: true,
      stdio: "ignore",
    }).unref();

    setTimeout(() => app.quit(), 400);
    return { ok: true, path: destPath };
  } catch (err) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(-1);
    }
    return { ok: false, error: err?.message || String(err) };
  } finally {
    isUpdating = false;
  }
}

async function silentStartupUpdateCheck() {
  try {
    const info = await checkForGitHubUpdate();
    if (!info.hasUpdate || !info.asset || !mainWindow || mainWindow.isDestroyed()) return;

    const sizeMb = info.asset.size > 0 ? ` (${(info.asset.size / 1048576).toFixed(1)} MB)` : "";
    const choice = await dialog.showMessageBox(mainWindow, {
      type: "info",
      title: "Pembaruan POSTdinus Tersedia",
      message: `Versi baru POSTdinus v${info.latestVersion} tersedia (saat ini v${info.currentVersion}).`,
      detail: `Installer akan diunduh dari GitHub${sizeMb} dan dipasang otomatis tanpa menghapus data kasir Anda.\n\n${info.releaseNotes ? info.releaseNotes.slice(0, 400) : ""}`,
      buttons: ["Perbarui Sekarang", "Nanti Saja"],
      defaultId: 0,
      cancelId: 1,
    });

    if (choice.response === 0) {
      mainWindow.setTitle(`POSTdinus — Mengunduh Update v${info.latestVersion}...`);
      const res = await performDownloadAndInstall(info.asset, (p) => {
        if (mainWindow && !mainWindow.isDestroyed() && p.percent > 0) {
          mainWindow.setTitle(`POSTdinus — Mengunduh Update v${info.latestVersion} (${p.percent}%)`);
        }
      });
      if (!res.ok && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setTitle("POSTdinus");
        dialog.showErrorBox("Gagal Memperbarui POSTdinus", res.error || "Terjadi kesalahan saat mengunduh pembaruan.");
      }
    }
  } catch {
    // Offline atau GitHub tidak terjangkau: abaikan diam-diam agar kasir tetap berjalan normal
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let backendProcess = null;
let isQuitting = false;

function getPaths() {
  const isPackaged = app.isPackaged;
  const bunPath = isPackaged
    ? path.join(process.resourcesPath, "runtime", "bun.exe")
    : path.join(__dirname, "staging", "runtime", "bun.exe");
  const backendDir = isPackaged
    ? path.join(process.resourcesPath, "backend")
    : path.join(__dirname, "staging", "backend");
  const dataDir = path.join(app.getPath("userData"), "data");
  return { bunPath, backendDir, dataDir };
}

function readEnvFile(envPath) {
  const result = {};
  if (!fs.existsSync(envPath)) return result;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    result[key] = val;
  }
  return result;
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once("error", () => resolve(false));
    srv.listen(port, "127.0.0.1", () => {
      srv.close(() => resolve(true));
    });
  });
}

async function findFreePort(preferredPorts = [18080, 18081, 18082, 3000, 8080]) {
  for (const p of preferredPorts) {
    if (await isPortAvailable(p)) return p;
  }
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 18080;
      srv.close(() => resolve(port));
    });
  });
}

function pingServer(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(getDetectedUrl, fallbackPorts, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (!backendProcess || backendProcess.exitCode !== null) {
      throw new Error("Backend server berhenti sebelum siap.");
    }
    const detected = getDetectedUrl();
    if (detected) {
      if (await pingServer(`${detected}/ping`) || await pingServer(`${detected}/`)) {
        return detected;
      }
    } else {
      for (const p of fallbackPorts) {
        const url = `http://127.0.0.1:${p}`;
        if (await pingServer(`${url}/ping`)) {
          return url;
        }
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Timeout menunggu server POSTdinus siap.");
}

async function startBackend() {
  const { bunPath, backendDir, dataDir } = getPaths();
  fs.mkdirSync(dataDir, { recursive: true });

  if (!fs.existsSync(bunPath)) {
    throw new Error(`Runtime Bun tidak ditemukan di ${bunPath}`);
  }
  const entryScript = path.join(backendDir, "index.ts");
  if (!fs.existsSync(entryScript)) {
    throw new Error(`Entry backend tidak ditemukan di ${entryScript}`);
  }

  const setupPort = await findFreePort([18080, 18081, 18082, 3000, 8080]);

  const env = {
    ...process.env,
    AUTO_OPEN_BROWSER: "false",
    POSTDINUS_DESKTOP: "1",
    SETUP_PORT: String(setupPort),
  };

  backendProcess = spawn(bunPath, ["run", entryScript], {
    cwd: dataDir,
    env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });

  let detectedUrl = null;
  let stderrTail = "";
  let stdoutBuf = "";
  backendProcess.stdout.on("data", (d) => {
    const text = d.toString();
    process.stdout.write(`[POSTdinus] ${text}`);
    stdoutBuf += text;
    const lines = stdoutBuf.split(/\r?\n/);
    stdoutBuf = lines.pop() || "";
    for (const line of lines) {
      const marker = "[POSTDINUS_DESKTOP_URL] ";
      const idx = line.indexOf(marker);
      if (idx !== -1) {
        detectedUrl = line.slice(idx + marker.length).trim();
      }
    }
  });
  backendProcess.stderr.on("data", (d) => {
    const text = d.toString();
    stderrTail = (stderrTail + text).slice(-2000);
    process.stderr.write(`[POSTdinus ERR] ${text}`);
  });

  backendProcess.on("exit", (code) => {
    if (!isQuitting && code !== 0) {
      dialog.showErrorBox(
        "POSTdinus Server Berhenti",
        `Server lokal berhenti tak terduga (kode ${code}).\n\n${stderrTail}`
      );
      app.quit();
    }
  });

  const fallbackPorts = Array.from(new Set([setupPort, 18080, 18081, 18082]));
  return await waitForServer(() => detectedUrl, fallbackPorts, 30000);
}

function stopBackend() {
  if (backendProcess && backendProcess.exitCode === null) {
    try {
      backendProcess.kill("SIGTERM");
    } catch {}
  }
}

function createWindow() {
  Menu.setApplicationMenu(null);
  const { backendDir } = getPaths();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    title: "POSTdinus",
    backgroundColor: "#0b151a",
    icon: path.join(backendDir, "dist", "favicon.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const loadingHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#0b151a;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;}
    .spinner{width:36px;height:36px;border:3px solid rgba(255,255,255,.15);border-top-color:#38bdf8;border-radius:50%;animation:spin .8s linear infinite;margin-bottom:16px;}
    @keyframes spin{to{transform:rotate(360deg)}}
    .title{font-size:16px;font-weight:600;letter-spacing:.2px;}
    .sub{font-size:12px;color:#94a3b8;margin-top:6px;}
  </style></head><body><div class="spinner"></div><div class="title">POSTdinus</div><div class="sub">Menyiapkan server kasir lokal...</div></body></html>`;
  mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(loadingHtml)}`);

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3) return; // Aborted navigation (normal during redirects)
    const errHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      body{margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#0b151a;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center;}
      .card{max-width:420px;background:#111f26;border:1px solid #1e323d;border-radius:12px;padding:24px;}
      h2{margin:0 0 8px;font-size:18px;color:#f87171;}
      p{margin:0 0 16px;font-size:13px;color:#94a3b8;line-height:1.5;}
      button{background:#0284c7;color:#fff;border:none;border-radius:8px;padding:10px 18px;font-size:13px;font-weight:600;cursor:pointer;}
    </style></head><body><div class="card"><h2>Gagal Memuat POSTdinus</h2><p>${errorDescription} (${errorCode})<br><small>${validatedURL || ""}</small></p><button onclick="location.reload()">Coba Lagi</button></div></body></html>`;
    mainWindow?.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(errHtml)}`);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    // Izinkan popup internal (mis. Customer Display / preview cetak) di window Electron
    if (url.startsWith("http://127.0.0.1") || url.startsWith("http://localhost")) {
      const isCustomerDisplay = url.includes("/customer-display");
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: isCustomerDisplay ? 1100 : 1024,
          height: isCustomerDisplay ? 720 : 700,
          minWidth: isCustomerDisplay ? 800 : 600,
          minHeight: isCustomerDisplay ? 540 : 480,
          autoHideMenuBar: true,
          backgroundColor: "#0e1416",
          icon: path.join(backendDir, "dist", "favicon.ico"),
          title: isCustomerDisplay ? "POSTdinus — Layar Pelanggan" : "POSTdinus",
        },
      };
    }
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  return mainWindow;
}

app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  ipcMain.handle("app:get-version", () => app.getVersion());
  ipcMain.handle("app:open-external", async (_e, url) => {
    if (typeof url === "string" && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
      return true;
    }
    return false;
  });
  ipcMain.handle("updater:check", async () => {
    try {
      return await checkForGitHubUpdate();
    } catch (err) {
      return {
        ok: false,
        currentVersion: app.getVersion(),
        hasUpdate: false,
        error: err?.message || "Tidak dapat terhubung ke server GitHub (mode offline).",
      };
    }
  });
  ipcMain.handle("updater:download-install", async (_e, asset) => {
    return await performDownloadAndInstall(asset);
  });
  ipcMain.handle("print:list-printers", async (event) => {
    try {
      const printers = await event.sender.getPrintersAsync();
      return {
        ok: true,
        printers: printers.map((p) => ({
          name: p.name,
          displayName: p.displayName || p.name,
          description: p.description || "",
          isDefault: Boolean(p.isDefault),
          status: p.status ?? 0,
        })),
      };
    } catch (err) {
      return {
        ok: false,
        printers: [],
        error: err?.message || String(err),
      };
    }
  });
  ipcMain.handle("print:silent", async (_e, payload) => {
    const html = typeof payload?.html === "string" ? payload.html : "";
    if (!html) return { ok: false, error: "Konten struk kosong." };
    const silent = payload?.options?.silent !== false;
    const is80mm = payload?.options?.paperWidth === "80mm";
    const widthMm = is80mm ? 80 : 58;
    const contentWidthPx = Math.round((widthMm * 96) / 25.4);
    const requestedPrinter =
      typeof payload?.options?.printerName === "string"
        ? payload.options.printerName.trim()
        : "";
    const strictPrinter = Boolean(payload?.options?.strictPrinter);
    const tempFile = path.join(os.tmpdir(), `postdinus-receipt-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
    let printWin = null;
    const cleanup = () => {
      if (printWin && !printWin.isDestroyed()) printWin.close();
      printWin = null;
      fs.unlink(tempFile, () => {});
    };
    try {
      // Inject tight print rules before measuring so zero extra blank paper feeds below
      const tightPrintStyle = `<style id="postdinus-tight-print">
        html, body {
          width: ${widthMm}mm !important;
          max-width: ${widthMm}mm !important;
          height: auto !important;
          min-height: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          display: block !important;
          overflow: visible !important;
          background: #ffffff !important;
        }
        .receipt {
          width: 100% !important;
          max-width: ${widthMm}mm !important;
          margin: 0 !important;
          padding-bottom: 1mm !important;
        }
        .receipt > *:last-child {
          margin-bottom: 0 !important;
          padding-bottom: 0 !important;
        }
      </style>`;
      const preparedHtml = html.includes("</head>")
        ? html.replace("</head>", `${tightPrintStyle}</head>`)
        : `${tightPrintStyle}${html}`;

      await fs.promises.writeFile(tempFile, preparedHtml, "utf8");
      printWin = new BrowserWindow({
        show: false,
        width: contentWidthPx,
        height: 120,
        useContentSize: true,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });
      await printWin.loadFile(tempFile);

      // Wait for fonts & images (e.g. store logo) to finish loading before measuring exact height
      const measuredPx = await printWin.webContents.executeJavaScript(`
        (async () => {
          try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch {}
          const imgs = Array.from(document.querySelectorAll('img'));
          await Promise.all(imgs.map((img) => {
            if (img.complete) return Promise.resolve();
            return new Promise((res) => {
              const t = setTimeout(res, 1500);
              img.addEventListener('load', () => { clearTimeout(t); res(); }, { once: true });
              img.addEventListener('error', () => { clearTimeout(t); res(); }, { once: true });
            });
          }));
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const receipt = document.querySelector('.receipt') || document.body;
          const rectH = receipt ? receipt.getBoundingClientRect().height : 0;
          const bodyRectH = document.body ? document.body.getBoundingClientRect().height : 0;
          const scrollH = Math.max(
            receipt ? receipt.scrollHeight : 0,
            document.body ? document.body.scrollHeight : 0
          );
          const candidate = Math.max(rectH, bodyRectH, Math.min(scrollH, Math.max(rectH, bodyRectH) + 16));
          return Math.ceil(candidate);
        })()
      `);

      const heightMm = Math.max(20, Math.ceil((Number(measuredPx || 0) * 25.4) / 96) + 2);

      // Lock @page exact height to prevent Chromium / Windows driver from feeding extra blank tail
      await printWin.webContents.insertCSS(
        `@page { size: ${widthMm}mm ${heightMm}mm !important; margin: 0 !important; }`
      );
      await new Promise((r) => setTimeout(r, 40));

      let deviceName = "";
      if (requestedPrinter) {
        try {
          const printers = await printWin.webContents.getPrintersAsync();
          const matched = printers.find(
            (p) => p.name === requestedPrinter || p.displayName === requestedPrinter
          );
          if (matched) {
            deviceName = matched.name;
          } else if (strictPrinter) {
            cleanup();
            return {
              ok: false,
              error: `Printer "${requestedPrinter}" tidak ditemukan di sistem. Periksa kabel atau driver printer.`,
            };
          } else {
            console.warn(`[POSTdinus] Printer "${requestedPrinter}" tidak ditemukan, menggunakan printer default OS.`);
          }
        } catch (err) {
          console.warn("[POSTdinus] Gagal memeriksa daftar printer:", err?.message || err);
        }
      }

      const printOptions = {
        silent,
        printBackground: true,
        landscape: false,
        margins: { marginType: "none" },
        pageSize: {
          width: widthMm * 1000,
          height: heightMm * 1000,
        },
      };
      if (deviceName) {
        printOptions.deviceName = deviceName;
      }

      return await new Promise((resolve) => {
        printWin.webContents.print(printOptions, (success, failureReason) => {
          cleanup();
          if (success) resolve({ ok: true, printerUsed: deviceName || "default", paperHeightMm: heightMm });
          else resolve({ ok: false, error: failureReason || "Gagal mencetak struk." });
        });
      });
    } catch (err) {
      cleanup();
      return { ok: false, error: err?.message || String(err) };
    }
  });

  const win = createWindow();
  try {
    const startUrl = await startBackend();
    if (win && !win.isDestroyed()) {
      win.loadURL(startUrl);
      if (app.isPackaged) {
        setTimeout(() => silentStartupUpdateCheck(), 4500);
      }
    }
  } catch (err) {
    dialog.showErrorBox("Gagal Menjalankan POSTdinus", err?.message || String(err));
    app.quit();
  }
});

app.on("before-quit", () => {
  isQuitting = true;
  stopBackend();
});

app.on("window-all-closed", () => {
  app.quit();
});
