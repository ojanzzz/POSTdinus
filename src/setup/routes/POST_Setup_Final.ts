import { current_config, stop_server } from "..";
import { findAvailablePort, isPortAvailable } from "../../preflight";

export async function POST_Setup_Final(req: Request) {
    if (current_config.temp.setup_done.every(v => v === 1)) {
        if (Bun.env.POSTDINUS_DESKTOP === "1") {
            const desiredPort = Number(current_config.listen_port || 80);
            if (!(await isPortAvailable(desiredPort))) {
                const setupPort = Number(Bun.env.SETUP_PORT || 18080);
                current_config.listen_port = setupPort || await findAvailablePort(18080, [18081, 18082, 3000, 8080]);
            }
        }

        const env = `APP_LISTEN_PORT=${current_config.listen_port}
APP_USE_TLS=${current_config.use_tls ? 1 : ''}
DB_TYPE=${current_config.db_type}
DB_NAME=${current_config.db_name}
POSTGRES_HOST=${current_config.postgresql.host}
POSTGRES_PORT=${current_config.postgresql.port}
POSTGRES_USER=${current_config.postgresql.user}
POSTGRES_PASSWORD=${current_config.postgresql.password}
MYSQL_HOST=${current_config.mysql.host}
MYSQL_PORT=${current_config.mysql.port}
MYSQL_USER=${current_config.mysql.user}
MYSQL_PASSWORD=${current_config.mysql.password}
TLS_KEY_PATH=${current_config.tls_key_path}
TLS_CERT_PATH=${current_config.tls_cert_path}`;

        if (current_config.db_type === "mysql") await current_config.temp.ms_conn.end();
        else if (current_config.db_type === "postgresql") await current_config.temp.pg_conn.end();
        else if (current_config.db_type === "sqlite") current_config.temp.sqlite_conn.close();
        
        await Bun.write(".env", env);

        // Otomatis buat Shortcut Desktop di Windows setelah instalasi selesai (kecuali mode Desktop App)
        if (process.platform === "win32" && Bun.env.POSTDINUS_DESKTOP !== "1") {
            try {
                const proto = current_config.use_tls ? "https" : "http";
                const port = String(current_config.listen_port || 80);
                Bun.spawn(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "scripts/create-desktop-shortcut.ps1", "-Port", port, "-Protocol", proto], {
                    stdout: "ignore",
                    stderr: "ignore"
                });
            } catch (err) {
                console.error("[SETUP LOG] Gagal membuat desktop shortcut:", err);
            }
        }

        stop_server();
        
        return new Response(JSON.stringify({
            port: current_config.listen_port,
            protocol: current_config.use_tls ? "https" : "http"
        }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
        });
    } else {
        current_config.temp.setup_done = [0, 0, 0, 0];
        return new Response("Bad Request", { status: 400 });
    }
}