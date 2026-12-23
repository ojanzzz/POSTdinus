import { readdirSync, statSync, mkdirSync, cpSync, writeFileSync, rmSync, existsSync } from "node:fs";
import path from "node:path";

const outDir = path.resolve("deploy_hostinger");
if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

// 1. Collect all route handlers from src/method_function
const rootDir = path.resolve("src/method_function");
const imports: string[] = [];
const mappings: string[] = [];
let idx = 0;

function walk(dir: string) {
    for (const entry of readdirSync(dir)) {
        const full = path.join(dir, entry);
        if (statSync(full).isDirectory()) {
            walk(full);
            continue;
        }
        if (!entry.endsWith(".ts")) continue;
        const rel = path.relative(rootDir, full).replaceAll("\\", "/");
        const parts = rel.split("/");
        const method = parts.shift()!;
        const route = "/" + parts.join("/").slice(0, -3);
        const key = `${method}:${route}`;
        const varName = `h_${idx++}`;
        const importPath = path.relative(outDir, full).replaceAll("\\", "/");
        imports.push(`import ${varName} from "${importPath.startsWith(".") ? importPath : "./" + importPath}";`);
        mappings.push(`  "${key}": ${varName}`);
    }
}
walk(rootDir);

// 2. Generate _entry.ts for Node.js 24 + node:sqlite + @node-rs/argon2
const entryCode = `
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as argon2 from "@node-rs/argon2";

${imports.join("\n")}

// Polyfill globalThis.Bun for shared backend code
const bunPolyfill = {
  env: {
    DB_TYPE: "sqlite",
    DB_NAME: "postdinus",
    APP_LISTEN_PORT: process.env.PORT || "3000",
    ...process.env,
  },
  file(p: string) {
    const abs = path.resolve(p);
    return {
      async exists() {
        return fs.existsSync(abs);
      },
      async text() {
        return await fsp.readFile(abs, "utf8");
      },
      async arrayBuffer() {
        const buf = await fsp.readFile(abs);
        return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      },
      get lastModified() {
        try { return fs.statSync(abs).mtimeMs; } catch { return Date.now(); }
      },
      stream() {
        return fs.createReadStream(abs);
      }
    };
  },
  password: {
    verifySync(plain: string, hash: string) {
      return argon2.verifySync(hash, plain);
    },
    hashSync(plain: string, opts?: any) {
      return argon2.hashSync(plain, {
        algorithm: argon2.Algorithm.Argon2id,
        memoryCost: opts?.memoryCost || 1024,
        timeCost: opts?.timeCost || 2,
      });
    }
  }
};
(globalThis as any).Bun = bunPolyfill;

import { global as appGlobal } from "../src/global";
import * as schema from "../src/database/schema/sqlite";
import { user_session } from "../src/user_session/user_session";
import { sse_server } from "../src/sse_server/sse_server";
import { rate_limit } from "../src/rate_limit/rate_limit";
import { parse_cookie, mime_types } from "../src/utils/utils";
import { ensureSchemaUpgrades } from "../src/database/upgrade";

const dbPath = path.resolve("database/postdinus.db");
const sqlite = new DatabaseSync(dbPath);
sqlite.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

const db: any = drizzle(async (sqlStr: string, params: any[], method: string) => {
  const stmt = sqlite.prepare(sqlStr);
  if (method === "run") {
    stmt.run(...params);
    return { rows: [] };
  }
  if (method === "get") {
    const r = stmt.get(...params);
    return { rows: r ? Object.values(r) : [] };
  }
  const rows = stmt.all(...params);
  return { rows: rows.map((r: any) => Object.values(r)) };
});

// Helper methods for raw queries (used in upgrade.ts)
db.all = (q: any) => {
  const queryStr = typeof q === "string" ? q : (q?.queryChunks?.map((c: any) => c?.value ?? "").join("") || "");
  return sqlite.prepare(queryStr).all();
};
db.run = (q: any) => {
  const queryStr = typeof q === "string" ? q : (q?.queryChunks?.map((c: any) => c?.value ?? "").join("") || "");
  return sqlite.exec(queryStr);
};

appGlobal.database = db;
appGlobal.schema = schema;
appGlobal.user_sessions = new user_session(32, 43200000);
appGlobal.sse_clients = new sse_server(5000);
appGlobal.rate_limit = new rate_limit(10, 100, 5);
appGlobal.method_cache = {
${mappings.join(",\n")}
};

await ensureSchemaUpgrades(db, "sqlite");

function withCors(res: Response, req: Request): Response {
  const origin = req.headers.get("origin");
  if (origin) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.set("Access-Control-Allow-Credentials", "true");
  }
  return res;
}

async function handleWebRequest(req: Request, remoteIp: string): Promise<Response> {
  const origin = req.headers.get("origin") || "*";
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, token, Authorization, X-Requested-With",
        "Access-Control-Max-Age": "86400",
      },
    });
  }

  const url = new URL(req.url);
  url.pathname = decodeURIComponent(url.pathname);
  const cookies = parse_cookie(req.headers.get("cookie") || "");
  const token = req.headers.get("token") || cookies.get("token") || url.searchParams.get("token");

  if (req.method === "GET" || req.method === "HEAD") {
    const pathname = url.pathname.replace(/\\/+/g, "/");
    if (pathname.startsWith("/api/")) {
      if (!appGlobal.rate_limit.check(remoteIp)) return withCors(new Response("Too Many Requests", { status: 429 }), req);
      const apiPath = pathname.slice(4);
      if (apiPath === "/sse") {
        const userInfo = token ? await appGlobal.user_sessions.get(token) : null;
        if (!token || !userInfo) {
          return withCors(new Response(new ReadableStream({
            start(c) {
              c.enqueue(new TextEncoder().encode("data: " + JSON.stringify({ type: 1, code: "UNAUTHORIZED" }) + "\\n\\n"));
              c.close();
            }
          }), { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" } }), req);
        }
        return withCors(new Response(appGlobal.sse_clients.add(token, req, userInfo), {
          headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" }
        }), req);
      }
      const userInfo = token ? await appGlobal.user_sessions.get(token) : null;
      if (apiPath !== "/public_info" && (!token || !userInfo)) {
        return withCors(new Response("Unauthorized", { status: 401 }), req);
      }
      const fn = appGlobal.method_cache[\`\${req.method}:\${apiPath}\`];
      if (!fn) return withCors(new Response("Not Found", { status: 404 }), req);
      try {
        return withCors(await fn(req, url, userInfo), req);
      } catch (e) {
        console.error("API error:", e);
        return withCors(new Response("Internal Server Error", { status: 500 }), req);
      }
    }

    if (pathname.startsWith("/profile_img/")) {
      const f = bunPolyfill.file(pathname.slice(1));
      if (!(await f.exists())) return withCors(new Response("Not Found", { status: 404 }), req);
      const ext = pathname.split(".").pop() || "";
      const buf = new Uint8Array(await f.arrayBuffer());
      return withCors(new Response(buf, { status: 200, headers: { "Content-Type": mime_types[ext] || "application/octet-stream", "Cache-Control": "public, max-age=86400" } }), req);
    }

    let targetPath = \`./dist\${pathname}\`;
    let f = bunPolyfill.file(targetPath);
    let exists = await f.exists();
    if (pathname === "/" || pathname === "/index.html") {
      targetPath = "./dist/index.html";
      f = bunPolyfill.file(targetPath);
      exists = await f.exists();
    }
    if (!exists && (!pathname.includes(".") || pathname.endsWith(".html"))) {
      targetPath = "./dist/index.html";
      f = bunPolyfill.file(targetPath);
      exists = await f.exists();
    }
    if (!exists) return withCors(new Response("Not Found", { status: 404 }), req);

    const ext = targetPath.split(".").pop() || "";
    const isAsset = pathname.startsWith("/assets/") || pathname === "/favicon.ico";
    const buf = new Uint8Array(await f.arrayBuffer());
    return withCors(new Response(req.method === "HEAD" ? null : buf, {
      status: 200,
      headers: {
        "Content-Type": (mime_types[ext] || "application/octet-stream") + (ext === "html" ? "; charset=utf-8" : ""),
        "Cache-Control": isAsset ? "public, max-age=31536000, immutable" : "no-cache",
      }
    }), req);
  }

  if (["POST", "PATCH", "PUT", "DELETE"].includes(req.method)) {
    if (!appGlobal.rate_limit.check(remoteIp)) return withCors(new Response("Too Many Requests", { status: 429 }), req);
    const apiPath = url.pathname.startsWith("/api/") ? url.pathname.slice(4) : url.pathname;
    const fn = appGlobal.method_cache[\`\${req.method}:\${apiPath}\`] || appGlobal.method_cache[\`\${req.method}:\${url.pathname}\`];
    if (!fn) return withCors(new Response("Not Found", { status: 404 }), req);
    try {
      return withCors(await fn(req, token || ""), req);
    } catch (e) {
      console.error("API error:", e);
      return withCors(new Response("Internal Server Error", { status: 500 }), req);
    }
  }

  return withCors(new Response("Bad Request", { status: 400 }), req);
}

const port = Number(process.env.PORT) || 3000;
const server = http.createServer(async (nodeReq, nodeRes) => {
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of nodeReq) chunks.push(chunk);
    const body = chunks.length > 0 && !["GET", "HEAD"].includes(nodeReq.method || "GET") ? Buffer.concat(chunks) : undefined;
    const proto = (nodeReq.headers["x-forwarded-proto"] as string) || "http";
    const host = nodeReq.headers.host || \`localhost:\${port}\`;
    const webReq = new Request(\`\${proto}://\${host}\${nodeReq.url || "/"}\`, {
      method: nodeReq.method,
      headers: nodeReq.headers as any,
      body
    });
    const remoteIp = nodeReq.socket.remoteAddress || "127.0.0.1";
    const webRes = await handleWebRequest(webReq, remoteIp);
    const headersObj: Record<string, string | string[]> = {};
    webRes.headers.forEach((v, k) => { headersObj[k] = v; });
    nodeRes.writeHead(webRes.status, headersObj);
    if (webRes.body) {
      const reader = webRes.body.getReader();
      const pump = async () => {
        while (true) {
          const { done, value } = await reader.read();
          if (done) { nodeRes.end(); break; }
          nodeRes.write(value);
        }
      };
      pump().catch(() => nodeRes.end());
      nodeReq.on("close", () => { try { reader.cancel(); } catch {} });
    } else {
      nodeRes.end();
    }
  } catch (e) {
    console.error("HTTP Bridge Error:", e);
    if (!nodeRes.headersSent) nodeRes.writeHead(500);
    nodeRes.end("Internal Server Error");
  }
});

server.listen(port, () => {
  console.log(\`[POSTdinus Node.js] Server running on port \${port}\`);
});
`;

writeFileSync(path.join(outDir, "_entry.ts"), entryCode);

// 3. Copy static assets, database, and profile_img
cpSync(path.resolve("dist"), path.join(outDir, "dist"), { recursive: true });
mkdirSync(path.join(outDir, "database"), { recursive: true });
cpSync(path.resolve("database/postdinus.db"), path.join(outDir, "database/postdinus.db"));
if (existsSync(path.resolve("profile_img"))) {
  cpSync(path.resolve("profile_img"), path.join(outDir, "profile_img"), { recursive: true });
} else {
  mkdirSync(path.join(outDir, "profile_img"), { recursive: true });
}

// 4. Write package.json for Hostinger Node.js deployment
writeFileSync(path.join(outDir, "package.json"), JSON.stringify({
  name: "postdinus-pos",
  version: "2.5.0",
  type: "module",
  scripts: {
    start: "node server.mjs"
  },
  dependencies: {
    "@node-rs/argon2": "^2.0.2"
  }
}, null, 2));

console.log("[BUILD-HOSTINGER] Entry & assets prepared in deploy_hostinger/");
