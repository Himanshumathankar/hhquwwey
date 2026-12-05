import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import {
  ALLOWED_ATTACHMENT_EXTENSIONS,
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_SIZE_BYTES,
} from "./constants";

const LOCAL_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.LOCAL_STORAGE_DIR || ".data/uploads");

function isS3Enabled(): boolean {
  return process.env.STORAGE_DRIVER === "s3" && Boolean(process.env.S3_BUCKET && process.env.S3_ENDPOINT);
}

function getS3Client(): S3Client {
  return new S3Client({
    region: process.env.S3_REGION || "us-east-1",
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY || "",
      secretAccessKey: process.env.S3_SECRET_KEY || "",
    },
  });
}

function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === "image/png") {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "application/pdf") {
    return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  return false;
}

export function validateAttachmentFile(
  filename: string,
  mimeType: string,
  buffer: Buffer,
  maxSizeBytes = MAX_ATTACHMENT_SIZE_BYTES
): { valid: boolean; error?: string } {
  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_ATTACHMENT_EXTENSIONS.has(ext)) {
    return { valid: false, error: `Unsupported file extension (${ext}). Allowed: PNG, JPG, JPEG, PDF.` };
  }
  if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(mimeType)) {
    return { valid: false, error: `Unsupported file type (${mimeType}). Allowed: PNG, JPG, JPEG, PDF.` };
  }
  if (buffer.length === 0) {
    return { valid: false, error: "File cannot be empty." };
  }
  if (buffer.length > maxSizeBytes) {
    return {
      valid: false,
      error: `File "${filename}" exceeds the ${Math.round(maxSizeBytes / (1024 * 1024))} MB limit.`,
    };
  }
  if (!verifyMagicBytes(buffer, mimeType)) {
    return { valid: false, error: `File "${filename}" contents do not match declared type (${mimeType}).` };
  }
  return { valid: true };
}

export async function saveAttachmentObject(
  ticketId: string,
  originalFilename: string,
  mimeType: string,
  buffer: Buffer
): Promise<string> {
  const ext = path.extname(originalFilename).toLowerCase();
  const safeId = crypto.randomUUID();
  const storedKey = `tickets/${ticketId}/${safeId}${ext}`;

  if (isS3Enabled()) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: storedKey,
        Body: buffer,
        ContentType: mimeType,
      })
    );
    return storedKey;
  }

  const fullPath = path.join(LOCAL_DIR, storedKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);
  return storedKey;
}

export async function readAttachmentObject(storedKey: string): Promise<Buffer> {
  if (isS3Enabled()) {
    const client = getS3Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: storedKey,
      })
    );
    if (!res.Body) {
      throw new Error("Empty S3 response body");
    }
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  const normalized = path.normalize(storedKey).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.join(/*turbopackIgnore: true*/ LOCAL_DIR, normalized);
  return fs.readFile(fullPath);
}

export async function deleteAttachmentObject(storedKey: string): Promise<void> {
  if (isS3Enabled()) {
    const client = getS3Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: storedKey,
      })
    );
    return;
  }
  const normalized = path.normalize(storedKey).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.join(/*turbopackIgnore: true*/ LOCAL_DIR, normalized);
  await fs.rm(fullPath, { force: true });
}
