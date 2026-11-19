import { cookies } from "next/headers";
import { getStore } from "@netlify/blobs";
import { verifySessionToken, SESSION_COOKIE } from "@/lib/session";
import {
  COMPANY_LOGO_STORE,
  LOGO_KEY_PATTERN,
  LOGO_ALLOWED_MIME_TYPES,
} from "@/lib/company-logo";

const FALLBACK_CONTENT_TYPE = "application/octet-stream";

/**
 * Authenticated retrieval of the company logo from Netlify Blobs.
 *
 * - Requires a valid session (any authenticated role) — the proxy also gates this path.
 * - Extensionless keys only; the key pattern is validated before touching the store.
 * - Strong consistency so a freshly replaced logo is visible immediately.
 * - Content type comes from blob metadata, never from the request.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string }> }
) {
  const cookieStore = await cookies();
  const session = verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { key } = await params;
  if (!LOGO_KEY_PATTERN.test(key)) {
    return Response.json({ error: "Invalid logo key" }, { status: 400 });
  }

  let result: { data: ArrayBuffer; metadata: Record<string, unknown> } | null;
  try {
    result = await getStore(COMPANY_LOGO_STORE).getWithMetadata(key, {
      type: "arrayBuffer",
      consistency: "strong",
    });
  } catch (error) {
    console.error("Logo fetch error:", error);
    return Response.json({ error: "Failed to load logo" }, { status: 502 });
  }

  if (!result) {
    return Response.json({ error: "Logo not found" }, { status: 404 });
  }

  const metaType = result.metadata?.contentType;
  const contentType =
    typeof metaType === "string" && LOGO_ALLOWED_MIME_TYPES.has(metaType)
      ? metaType
      : FALLBACK_CONTENT_TYPE;

  return new Response(result.data, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(result.data.byteLength),
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
      "Content-Disposition": "inline",
    },
  });
}
