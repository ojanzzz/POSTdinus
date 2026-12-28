const { app, BrowserWindow, dialog, Menu, shell } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const http = require("node:http");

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
  const win = createWindow();
  try {
    const startUrl = await startBackend();
    if (win && !win.isDestroyed()) {
      win.loadURL(startUrl);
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
