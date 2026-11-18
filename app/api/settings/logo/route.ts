import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { Pool } from "pg";
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { verifySessionToken, SESSION_COOKIE, isAdminRole } from "@/lib/session";
import { jsonError } from "@/lib/api-helpers";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB
const ALLOWED_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg"]);
const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "company");
const PUBLIC_PATH = "/uploads/company";
const SINGLETON_ID = "default";

function detectImageKind(buf: Buffer): "png" | "jpeg" | "webp" | "svg" | null {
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
  // SVG: text starting with an XML/SVG declaration (possibly with BOM/whitespace)
  const head = buf.toString("utf8", 0, Math.min(buf.length, 1024)).trimStart().replace(/^﻿/, "");
  if (head.startsWith("<?xml") || head.startsWith("<svg")) {
    return "svg";
  }
  return null;
}

/** Rejects SVG documents that contain active content. */
function isSvgSafe(buf: Buffer): boolean {
  const text = buf.toString("utf8");
  const lowered = text.toLowerCase();
  const forbidden = [
    "<script",
    "javascript:",
    "onerror=",
    "onload=",
    "onclick=",
    "onfocus=",
    "onmouseover=",
    "onkeydown=",
    "<foreignObject",
    "<iframe",
    "<object",
    "<embed",
    "<animate",
    "<set ",
    "xlink:href",
    "data:text/html",
    "@import",
    "expression(",
  ];
  for (const token of forbidden) {
    if (lowered.includes(token.toLowerCase())) {
      // allow xlink:href="#..." internal references only
      if (token === "xlink:href") {
        const matches = text.match(/xlink:href\s*=\s*["'][^"']+["']/gi) ?? [];
        if (matches.some((m) => !m.includes('xlink:href="#') && !m.includes("xlink:href='#"))) {
          return false;
        }
        continue;
      }
      return false;
    }
  }
  // Must actually contain an <svg> root element
  return /<svg[\s>]/i.test(text);
}

async function getExistingLogo(): Promise<string | null> {
  const r = await pool.query('SELECT logo_path FROM "CompanySettings" WHERE id = $1', [SINGLETON_ID]);
  return r.rows[0]?.logo_path ?? null;
}

async function removeFileIfInsideUploads(publicPath: string | null): Promise<void> {
  if (!publicPath) return;
  const fileName = path.basename(publicPath);
  const target = path.join(UPLOAD_DIR, fileName);
  try {
    await fs.unlink(target);
  } catch {
    // already missing — fine
  }
}

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const session = verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
    if (!session || !isAdminRole(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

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

    const ext = path.extname(file.name || "").toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: `Unsupported file type "${ext || "(none)"}". Use PNG, JPG, JPEG, WEBP or SVG.` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // Magic-byte detection — never trust file.type or extension alone
    const kind = detectImageKind(buffer);
    if (!kind) {
      return NextResponse.json(
        { error: "File content is not a valid PNG, JPEG, WEBP or SVG image." },
        { status: 400 }
      );
    }

    // Cross-check: extension must agree with content
    const extOk =
      (kind === "png" && ext === ".png") ||
      (kind === "jpeg" && (ext === ".jpg" || ext === ".jpeg")) ||
      (kind === "webp" && ext === ".webp") ||
      (kind === "svg" && ext === ".svg");
    if (!extOk) {
      return NextResponse.json(
        { error: `File extension "${ext}" does not match the detected image type "${kind}".` },
        { status: 400 }
      );
    }

    if (kind === "svg" && !isSvgSafe(buffer)) {
      return NextResponse.json(
        { error: "SVG contains active content (scripts or event handlers) and was rejected." },
        { status: 400 }
      );
    }

    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const fileName = `company-logo-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
    const absolutePath = path.join(UPLOAD_DIR, fileName);
    await fs.writeFile(absolutePath, buffer, { flag: "wx" });

    const previousLogo = await getExistingLogo();
    await pool.query(
      'INSERT INTO "CompanySettings" (id, logo_path) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET logo_path = $2, updated_at = NOW()',
      [SINGLETON_ID, `${PUBLIC_PATH}/${fileName}`]
    );
    await removeFileIfInsideUploads(previousLogo);

    return NextResponse.json({
      success: true,
      logoPath: `${PUBLIC_PATH}/${fileName}`,
      message: "Logo uploaded successfully",
    });
  } catch (error: any) {
    console.error("Logo upload error:", error);
    return jsonError(error);
  }
}

export async function DELETE() {
  try {
    const cookieStore = await cookies();
    const session = verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
    if (!session || !isAdminRole(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const previousLogo = await getExistingLogo();
    await pool.query(
      'UPDATE "CompanySettings" SET logo_path = NULL, updated_at = NOW() WHERE id = $1',
      [SINGLETON_ID]
    );
    await removeFileIfInsideUploads(previousLogo);

    return NextResponse.json({ success: true, message: "Logo removed" });
  } catch (error: any) {
    console.error("Logo delete error:", error);
    return jsonError(error);
  }
}
