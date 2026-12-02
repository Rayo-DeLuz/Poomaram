const { Pool } = require("pg");

function compile(sql, input = []) {
  let params = Array.isArray(input) ? [...input] : [input];
  const values = [];
  let index = 0;
  let text = sql;
  const bulk = /VALUES\s+\?/i.test(text) && Array.isArray(params[0]) && Array.isArray(params[0][0]);
  if (bulk) {
    const rows = params.shift();
    const width = rows[0]?.length || 0;
    const groups = rows.map(row => "(" + row.map(value => {
      values.push(value);
      return "$" + values.length;
    }).join(", ") + ")");
    text = text.replace(/VALUES\s+\?/i, "VALUES " + groups.join(", "));
  } else {
    text = text.replace(/\?/g, () => {
      const value = params[index++];
      if (Array.isArray(value) && /\bIN\s*\(\s*\?\s*\)/i.test(text)) {
        const slots = value.map(item => {
          values.push(item);
          return "$" + values.length;
        });
        return slots.length ? slots.join(", ") : "NULL";
      }
      values.push(value);
      return "$" + values.length;
    });
  }
  if (/^\s*INSERT\s+INTO\s+/i.test(text) && !/\bRETURNING\b/i.test(text)) {
    text += " RETURNING id";
  }
  return { text, values };
}

function resultFor(result, sql) {
  if (/^\s*SELECT\b/i.test(sql) || /^\s*WITH\b/i.test(sql)) return result.rows;
  if (/^\s*INSERT\b/i.test(sql)) return { insertId: result.rows[0]?.id ?? null, affectedRows: result.rowCount };
  return { affectedRows: result.rowCount, rowCount: result.rowCount };
}

function callbackify(promise, callback, sql) {
  if (typeof callback !== "function") return promise.then(result => [resultFor(result, sql), []]);
  promise.then(result => callback(null, resultFor(result, sql))).catch(error => callback(error));
  return undefined;
}

function wrapClient(client) {
  return {
    query(sql, params, callback) {
      if (typeof params === "function") { callback = params; params = []; }
      const compiled = compile(sql, params || []);
      return callbackify(client.query(compiled.text, compiled.values), callback, sql);
    },
    beginTransaction(callback) {
      const p = client.query("BEGIN");
      if (callback) { p.then(() => callback(null)).catch(callback); return; }
      return p;
    },
    commit(callback) {
      const p = client.query("COMMIT");
      if (callback) { p.then(() => callback(null)).catch(callback); return; }
      return p;
    },
    rollback(callback) {
      const p = client.query("ROLLBACK");
      if (callback) { p.then(() => callback(null)).catch(callback); return; }
      return p;
    },
    release() { if (client.release) client.release(); }
  };
}

function createPool(config = {}) {
  const pool = new Pool({
    connectionString: config.connectionString || process.env.SUPABASE_DB_URL,
    max: Number(process.env.DB_CONNECTION_LIMIT || 3),
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
    ssl: process.env.SUPABASE_DB_SSL === "false" ? false : { rejectUnauthorized: false }
  });
  return {
    query(sql, params, callback) {
      if (typeof params === "function") { callback = params; params = []; }
      const compiled = compile(sql, params || []);
      return callbackify(pool.query(compiled.text, compiled.values), callback, sql);
    },
    promise() {
      return {
        query: (sql, params = []) => {
          const compiled = compile(sql, params);
          return pool.query(compiled.text, compiled.values).then(result => [resultFor(result, sql), []]);
        },
        getConnection: async () => wrapClient(await pool.connect())
      };
    },
    getConnection(callback) {
      const p = pool.connect().then(wrapClient);
      if (callback) { p.then(client => callback(null, client)).catch(callback); return; }
      return p;
    },
    end: () => pool.end()
  };
}

module.exports = { createPool };
