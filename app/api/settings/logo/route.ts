import { NextResponse } from "next/server";
import { Pool } from "pg";
import { getStore } from "@netlify/blobs";
import crypto from "crypto";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";
import {
  COMPANY_LOGO_STORE,
  LOGO_API_PREFIX,
  LOGO_EXTENSIONS,
  LOGO_MIME_BY_KIND,
  generateLogoKey,
  logoKeyFromPath,
  type LogoImageKind,
} from "@/lib/company-logo";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB
const SINGLETON_ID = "default";

function detectImageKind(buf: Buffer): LogoImageKind | null {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return "png";
  }
  // JPEG: FF D8 FF
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpeg";
  }
  // WEBP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

async function getExistingLogoPath(): Promise<string | null> {
  const r = await pool.query('SELECT logo_path FROM "CompanySettings" WHERE id = $1', [SINGLETON_ID]);
  return r.rows[0]?.logo_path ?? null;
}

/** Best-effort removal of a previous logo blob. Never throws — orphans are logged, not fatal. */
async function deleteLogoBlob(logoPath: string | null): Promise<void> {
  const key = logoKeyFromPath(logoPath);
  if (!key) return;
  try {
    await getStore(COMPANY_LOGO_STORE).delete(key);
  } catch (error) {
    console.error("Failed to delete company logo blob (orphan left in store):", error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const formData = await request.formData();
    const file = formData.get("logo") as File | null;
    if (!file) {
      return NextResponse.json({ error: "Logo file is required" }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `Logo is too large (${(file.size / 1024 / 1024).toFixed(2)} MB). Maximum allowed is 2 MB.` },
        { status: 400 }
      );
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "Logo file is empty" }, { status: 400 });
    }

    const dotIndex = (file.name || "").lastIndexOf(".");
    const ext = dotIndex >= 0 ? (file.name || "").slice(dotIndex).toLowerCase() : "";
    if (!LOGO_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: `Unsupported file type "${ext || "(none)"}". Use PNG, JPG, JPEG or WEBP.` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // Magic-byte detection — never trust file.type or extension alone
    const kind = detectImageKind(buffer);
    if (!kind) {
      return NextResponse.json(
        { error: "File content is not a valid PNG, JPEG or WEBP image." },
        { status: 400 }
      );
    }

    // Cross-check: extension must agree with content
    const extOk =
      (kind === "png" && ext === ".png") ||
      (kind === "jpeg" && (ext === ".jpg" || ext === ".jpeg")) ||
      (kind === "webp" && ext === ".webp");
    if (!extOk) {
      return NextResponse.json(
        { error: `File extension "${ext}" does not match the detected image type "${kind}".` },
        { status: 400 }
      );
    }

    const contentType = LOGO_MIME_BY_KIND[kind];
    const key = generateLogoKey(crypto.randomBytes(6).toString("hex"));

    const store = getStore(COMPANY_LOGO_STORE);
    try {
      await store.set(
        key,
        buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer,
        {
          metadata: {
            contentType,
            originalFileName: (file.name || "").slice(0, 255),
            uploadedAt: new Date().toISOString(),
            uploadedBy: auth.session.email ?? auth.actorUserId,
          },
        }
      );
    } catch (error) {
      console.error("Logo blob upload error:", error);
      return NextResponse.json({ error: "Failed to store logo image" }, { status: 502 });
    }

    const previousLogoPath = await getExistingLogoPath();
    const newLogoPath = `${LOGO_API_PREFIX}${key}`;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        'INSERT INTO "CompanySettings" (id, logo_path) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET logo_path = $2, updated_at = NOW()',
        [SINGLETON_ID, newLogoPath]
      );
      await client.query(
        `INSERT INTO "AuditLog" (action, entity_type, entity_id, user_id, details) VALUES ($1, $2, $3, $4, $5::jsonb)`,
        ["UPDATE", "CompanySettings", SINGLETON_ID, auth.actorUserId, JSON.stringify({ field: "logo_path", previousLogoPath, newLogoPath })]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      // Compensating cleanup: don't leave an orphaned blob pointing at nothing (or vice versa).
      console.error("Logo database update failed; rolling back blob:", error);
      await deleteLogoBlob(newLogoPath);
      client.release();
      throw error;
    }
    client.release();

    // DB now references the new blob — safe to remove the old one (best-effort).
    await deleteLogoBlob(previousLogoPath);

    return NextResponse.json({
      success: true,
      logoPath: newLogoPath,
      message: "Logo uploaded successfully",
    });
  } catch (error: any) {
    console.error("Logo upload error:", error);
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const previousLogoPath = await getExistingLogoPath();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        'UPDATE "CompanySettings" SET logo_path = NULL, updated_at = NOW() WHERE id = $1',
        [SINGLETON_ID]
      );
      await client.query(
        `INSERT INTO "AuditLog" (action, entity_type, entity_id, user_id, details) VALUES ($1, $2, $3, $4, $5::jsonb)`,
        ["DELETE", "CompanySettings", SINGLETON_ID, auth.actorUserId, JSON.stringify({ field: "logo_path", previousLogoPath })]
      );
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      client.release();
      throw e;
    }
    client.release();

    // The DB no longer references the blob — remove it (best-effort).
    await deleteLogoBlob(previousLogoPath);

    return NextResponse.json({ success: true, message: "Logo removed" });
  } catch (error: any) {
    console.error("Logo delete error:", error);
    return jsonError(error);
  }
}
