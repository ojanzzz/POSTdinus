import { current_config } from "..";
import { global } from "../../global";
import { get_password_hash_only } from "../../utils/utils";

export async function POST_Setup_Admin(req: Request) {
    let req_json: Record<string, any>;

    try {
        req_json = await req.json();
    } catch {
        current_config.temp.setup_done = [0, 0, 0, 0];
        return new Response("Bad Request", { status: 400 });
    }

    const username = typeof req_json.username === "string" ? req_json.username.trim() : "";
    const full_name = typeof req_json.full_name === "string" ? req_json.full_name.trim() : "";
    const password = typeof req_json.password === "string" ? req_json.password : "";
    const confirm_password = typeof req_json.confirm_password === "string" ? req_json.confirm_password : "";

    if (
        !username ||
        !full_name ||
        !password || password !== confirm_password
    ) {
        current_config.temp.setup_done = [0, 0, 0, 0];
        return new Response("Bad Request", { status: 400 });
    }

    const password_hash = get_password_hash_only(
        Bun.password.hashSync(password, {
            algorithm: "argon2id",
            timeCost: global.ph_timecost,
            memoryCost: global.ph_memorycost,
        })
    );

    const now = Date.now();

    const employee = req_json.employee;
    let emp_username = "";
    let emp_full_name = "";
    let emp_password_hash = "";
    let emp_role_id = 2; // Default: Karyawan (2)

    if (employee && employee.enabled && typeof employee.username === "string" && employee.username.trim() && typeof employee.password === "string" && employee.password) {
        emp_username = employee.username.trim();
        emp_full_name = typeof employee.full_name === "string" && employee.full_name.trim() ? employee.full_name.trim() : emp_username;
        emp_role_id = Number(employee.role_id) === 3 ? 3 : 2;
        emp_password_hash = get_password_hash_only(
            Bun.password.hashSync(employee.password, {
                algorithm: "argon2id",
                timeCost: global.ph_timecost,
                memoryCost: global.ph_memorycost,
            })
        );
    }

    try {
        if (current_config.db_type === "mysql") {
            const conn = current_config.temp.ms_conn;
            if (!conn) throw new Error("MySQL connection is not available");

            const [res]: any = await conn.query(`UPDATE users SET username = ?, full_name = ?, password_hash = ?, modified_ms = ? WHERE username = "admin" OR id = 1`,
                [username, full_name, password_hash, now]
            );
            if (!res || res.affectedRows === 0) {
                await conn.query(`INSERT INTO users (username, full_name, password_hash, role_id, created_ms, modified_ms) VALUES (?, ?, ?, 1, ?, ?)`,
                    [username, full_name, password_hash, now, now]
                );
            }

            if (emp_username && emp_password_hash) {
                const [empRes]: any = await conn.query(`SELECT id FROM users WHERE username = ?`, [emp_username]);
                if (empRes && empRes.length > 0) {
                    await conn.query(`UPDATE users SET full_name = ?, password_hash = ?, role_id = ?, modified_ms = ? WHERE username = ?`,
                        [emp_full_name, emp_password_hash, emp_role_id, now, emp_username]
                    );
                } else {
                    await conn.query(`INSERT INTO users (username, full_name, password_hash, role_id, created_ms, modified_ms) VALUES (?, ?, ?, ?, ?, ?)`,
                        [emp_username, emp_full_name, emp_password_hash, emp_role_id, now, now]
                    );
                }
            }
        }
        else if (current_config.db_type === "postgresql") {
            const conn = current_config.temp.pg_conn;
            if (!conn) throw new Error("PostgreSQL connection is not available");

            const res = await conn.query(`UPDATE users SET username = $1, full_name = $2, password_hash = $3, modified_ms = $4 WHERE username = 'admin' OR id = 1`,
                [username, full_name, password_hash, now]
            );
            if (!res || res.rowCount === 0) {
                await conn.query(`INSERT INTO users (username, full_name, password_hash, role_id, created_ms, modified_ms) VALUES ($1, $2, $3, 1, $4, $5)`,
                    [username, full_name, password_hash, now, now]
                );
            }

            if (emp_username && emp_password_hash) {
                const empRes = await conn.query(`SELECT id FROM users WHERE username = $1`, [emp_username]);
                if (empRes && empRes.rowCount && empRes.rowCount > 0) {
                    await conn.query(`UPDATE users SET full_name = $1, password_hash = $2, role_id = $3, modified_ms = $4 WHERE username = $5`,
                        [emp_full_name, emp_password_hash, emp_role_id, now, emp_username]
                    );
                } else {
                    await conn.query(`INSERT INTO users (username, full_name, password_hash, role_id, created_ms, modified_ms) VALUES ($1, $2, $3, $4, $5, $6)`,
                        [emp_username, emp_full_name, emp_password_hash, emp_role_id, now, now]
                    );
                }
            }
        }
        else if (current_config.db_type === "sqlite") {
            const conn = current_config.temp.sqlite_conn;
            if (!conn) throw new Error("SQLite connection is not available");

            const res = conn.run(`UPDATE users SET username = ?, full_name = ?, password_hash = ?, modified_ms = ? WHERE username = "admin" OR id = 1`,
                [username, full_name, password_hash, now]
            );
            if (!res || res.changes === 0) {
                conn.run(`INSERT INTO users (username, full_name, password_hash, role_id, created_ms, modified_ms) VALUES (?, ?, ?, 1, ?, ?)`,
                    [username, full_name, password_hash, now, now]
                );
            }

            if (emp_username && emp_password_hash) {
                const existing = conn.query(`SELECT id FROM users WHERE username = ?`).get(emp_username);
                if (existing) {
                    conn.run(`UPDATE users SET full_name = ?, password_hash = ?, role_id = ?, modified_ms = ? WHERE username = ?`,
                        [emp_full_name, emp_password_hash, emp_role_id, now, emp_username]
                    );
                } else {
                    conn.run(`INSERT INTO users (username, full_name, password_hash, role_id, created_ms, modified_ms) VALUES (?, ?, ?, ?, ?, ?)`,
                        [emp_username, emp_full_name, emp_password_hash, emp_role_id, now, now]
                    );
                }
            }
        }
        else {
            current_config.temp.setup_done = [0, 0, 0, 0];
            return new Response("Bad Request", {status: 400});
        }
    } catch (err: any) {
        current_config.temp.setup_done = [0, 0, 0, 0];
        return new Response(err.message, {status: 403});
    }

    current_config.temp.setup_done[3] = 1;
    return new Response("", {status: 200});
}