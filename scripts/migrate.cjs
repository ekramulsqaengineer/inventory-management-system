#!/usr/bin/env node
/**
 * Minimal migration tracker/validator for SQL files in prisma/migrations.
 * - Creates schema_migrations table if missing
 * - Applies pending .sql files in lexicographic order inside a transaction
 * - Validates that all migration files are recorded (and checksums match when available)
 *
 * Safe by default for existing databases: re-running only applies untracked files.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { Pool } = require("pg");

const migrationsDir = path.join(__dirname, "..", "prisma", "migrations");
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}
if (!/localhost|127\.0\.0\.1/i.test(databaseUrl) && process.env.ALLOW_REMOTE_MIGRATIONS !== "1") {
  console.error("Refusing to run against non-local database without ALLOW_REMOTE_MIGRATIONS=1");
  process.exit(1);
}

const pool = new Pool({ connectionString: databaseUrl });

function sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

async function main() {
  const command = process.argv[2] || "status"; // status | apply | validate
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        filename TEXT UNIQUE NOT NULL,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);

    const files = fs.readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    const appliedRes = await client.query("SELECT filename, checksum FROM schema_migrations ORDER BY filename");
    const applied = new Map(appliedRes.rows.map((r) => [r.filename, r.checksum]));

    let pending = 0;
    let mismatches = 0;
    for (const file of files) {
      const full = path.join(migrationsDir, file);
      const sql = fs.readFileSync(full, "utf8");
      const sum = sha256(sql);
      if (!applied.has(file)) {
        pending++;
        if (command === "apply") {
          console.log(`Applying ${file}...`);
          await client.query("BEGIN");
          try {
            await client.query(sql);
            await client.query("INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)", [file, sum]);
            await client.query("COMMIT");
            console.log(`Applied ${file}`);
          } catch (e) {
            await client.query("ROLLBACK");
            throw e;
          }
        } else {
          console.log(`PENDING: ${file}`);
        }
      } else if (applied.get(file) !== sum) {
        mismatches++;
        console.log(`CHECKSUM MISMATCH: ${file} (recorded differs from file)`);
      } else if (command !== "apply") {
        console.log(`OK: ${file}`);
      }
    }

    if (command === "validate") {
      if (pending > 0 || mismatches > 0) {
        console.error(`Validation failed: pending=${pending} mismatches=${mismatches}`);
        process.exit(2);
      }
      console.log("Validation passed: all migrations tracked and checksums match.");
    } else if (command === "status") {
      console.log(`Status: total=${files.length} pending=${pending} mismatches=${mismatches}`);
      if (mismatches > 0) process.exit(2);
    } else if (command === "apply") {
      console.log(`Apply complete: pending_applied=${pending} mismatches=${mismatches}`);
      if (mismatches > 0) process.exit(2);
    } else {
      console.error("Unknown command. Use: status | apply | validate");
      process.exit(1);
    }
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error("Migration error:", e.message);
  process.exit(1);
});
