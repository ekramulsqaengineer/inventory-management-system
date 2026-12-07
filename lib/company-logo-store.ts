import { getStore } from "@netlify/blobs";
import { promises as fs } from "fs";
import path from "path";
import { COMPANY_LOGO_STORE } from "@/lib/company-logo";

type LogoMetadata = {
  contentType?: string;
  originalFileName?: string;
  uploadedAt?: string;
  uploadedBy?: string;
  [key: string]: unknown;
};

type PutResult = { backend: "blobs" | "local" };

const LOCAL_DIR = path.join(process.cwd(), ".data", "company-logos");

function isBlobsUnconfiguredError(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes("The environment has not been configured to use Netlify Blobs")
  );
}

async function ensureLocalDir(): Promise<void> {
  await fs.mkdir(LOCAL_DIR, { recursive: true });
}

function localFilePath(key: string): string {
  // key is already validated by route (LOGO_KEY_PATTERN) before calling store.
  return path.join(LOCAL_DIR, key);
}

function localMetaPath(key: string): string {
  return path.join(LOCAL_DIR, `${key}.meta.json`);
}

function toArrayBuffer(data: Buffer): ArrayBuffer {
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

export async function putCompanyLogoBlob(
  key: string,
  data: Buffer,
  metadata: LogoMetadata
): Promise<PutResult> {
  try {
    const store = getStore(COMPANY_LOGO_STORE);
    await store.set(key, toArrayBuffer(data), { metadata });
    return { backend: "blobs" };
  } catch (error) {
    if (!isBlobsUnconfiguredError(error)) throw error;
    await ensureLocalDir();
    await fs.writeFile(localFilePath(key), data);
    await fs.writeFile(localMetaPath(key), JSON.stringify(metadata ?? {}), "utf8");
    return { backend: "local" };
  }
}

export async function getCompanyLogoBlob(
  key: string
): Promise<{ data: ArrayBuffer; metadata: LogoMetadata } | null> {
  try {
    const store = getStore(COMPANY_LOGO_STORE);
    const result = await store.getWithMetadata(key, {
      type: "arrayBuffer",
      consistency: "strong",
    });
    if (!result) return null;
    return { data: result.data, metadata: (result.metadata ?? {}) as LogoMetadata };
  } catch (error) {
    if (!isBlobsUnconfiguredError(error)) throw error;
    try {
      const file = await fs.readFile(localFilePath(key));
      let metadata: LogoMetadata = {};
      try {
        metadata = JSON.parse(await fs.readFile(localMetaPath(key), "utf8")) as LogoMetadata;
      } catch {
        // Metadata sidecar is optional; content-type fallback is handled by the route.
      }
      return { data: toArrayBuffer(file), metadata };
    } catch (readError: unknown) {
      if (readError && typeof readError === "object" && "code" in readError && (readError as { code?: unknown }).code === "ENOENT") {
        return null;
      }
      throw readError;
    }
  }
}

export async function deleteCompanyLogoBlob(key: string): Promise<void> {
  try {
    const store = getStore(COMPANY_LOGO_STORE);
    await store.delete(key);
    return;
  } catch (error) {
    if (!isBlobsUnconfiguredError(error)) throw error;
    await Promise.allSettled([
      fs.unlink(localFilePath(key)),
      fs.unlink(localMetaPath(key)),
    ]);
  }
}
