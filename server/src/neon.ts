import { isIP } from "node:net";
import serverless from "serverless-http";
import app from "./app";

const invoke = serverless(app, { binary: true });
const maxBodyBytes = 20 * 1024 * 1024;

async function readBody(request: Request): Promise<Buffer | null> {
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks, length);
    length += value.byteLength;
    if (length > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

export default async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  // Neon supplies the client address as the first forwarded address.
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0].trim();
  headers.delete("x-forwarded-for");
  const body = await readBody(request);
  if (body === null) {
    return Response.json({ error: "Request is too large." }, { status: 413 });
  }
  const result = await invoke({
    version: "2.0",
    rawPath: url.pathname,
    rawQueryString: url.search.slice(1),
    headers: Object.fromEntries(headers),
    requestContext: { http: {
      method: request.method,
      sourceIp: forwarded && isIP(forwarded) ? forwarded : "127.0.0.1",
    } },
    body,
  }, {}) as {
    statusCode: number;
    headers: Record<string, string>;
    cookies: string[];
    body: string;
    isBase64Encoded: boolean;
  };
  const responseHeaders = new Headers(result.headers);
  responseHeaders.delete("transfer-encoding");
  for (const cookie of result.cookies) responseHeaders.append("set-cookie", cookie);
  const hasBody = request.method !== "HEAD" && ![204, 205, 304].includes(result.statusCode);
  return new Response(hasBody ? Buffer.from(result.body, result.isBase64Encoded ? "base64" : "utf8") : null, {
    status: result.statusCode,
    headers: responseHeaders,
  });
}
