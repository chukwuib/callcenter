// Chunks a knowledge document and generates embeddings via Lovable AI.
// Called by the admin UI after uploading a document. Uploaded files are stored on UploadThing;
// this function only reads bounded text from UploadThing URLs and never uses Supabase Storage.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const MAX_CONTENT = 60_000;
const MAX_FILE_BYTES = 250_000;
const MAX_CHUNKS = 40;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function chunkText(text: string, chunkSize = 800, overlap = 100): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= chunkSize) return [clean];
  const chunks: string[] = [];
  let i = 0;
  while (i < clean.length) {
    const end = Math.min(i + chunkSize, clean.length);
    let cut = end;
    if (end < clean.length) {
      const lastDot = clean.lastIndexOf(".", end);
      const lastSpace = clean.lastIndexOf(" ", end);
      cut = Math.max(lastDot, lastSpace, i + chunkSize / 2);
    }
    chunks.push(clean.slice(i, cut).trim());
    i = cut - overlap;
    if (i < 0) i = 0;
  }
  return chunks.filter((c) => c.length > 50);
}

function isTextLikeUpload(url: string) {
  const parsed = new URL(url);
  const name = `${parsed.pathname}${parsed.hash}`.toLowerCase();
  return name.endsWith(".txt") || name.endsWith(".md") || name.endsWith(".markdown") || name.endsWith(".csv") || name.endsWith(".json");
}

async function readTextBounded(res: Response, maxBytes = MAX_FILE_BYTES): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let read = 0;
  while (read < maxBytes) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    const slice = value.byteLength > maxBytes - read ? value.slice(0, maxBytes - read) : value;
    read += slice.byteLength;
    parts.push(decoder.decode(slice, { stream: read < maxBytes }));
    if (value.byteLength > slice.byteLength) break;
  }
  await reader.cancel().catch(() => null);
  return parts.join("").slice(0, MAX_CONTENT);
}

async function fetchBoundedText(url: string): Promise<string> {
  if (!/^https:\/\//i.test(url)) throw new Error("UploadThing file URL must be HTTPS");
  if (!isTextLikeUpload(url)) throw new Error("Only text/markdown UploadThing files can be ingested directly. Paste PDF text instead.");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  const fetchUrl = new URL(url);
  fetchUrl.hash = "";
  const res = await fetch(fetchUrl.toString(), { signal: controller.signal, headers: { Range: `bytes=0-${MAX_FILE_BYTES - 1}` } }).finally(() => clearTimeout(timeout));
  if (!res.ok && res.status !== 206) throw new Error(`UploadThing fetch failed ${res.status}`);
  const type = (res.headers.get("content-type") || "").toLowerCase();
  if (type && !type.includes("text/") && !type.includes("json") && !type.includes("csv") && !type.includes("octet-stream")) {
    throw new Error("Uploaded file is not plain text");
  }
  return readTextBounded(res);
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchUrlBoundedText(url: string): Promise<string> {
  if (!/^https?:\/\//i.test(url)) throw new Error("URL must be http(s)");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const res = await fetch(url, {
    signal: controller.signal,
    redirect: "follow",
    headers: {
      "User-Agent": "Mozilla/5.0 PulsePointBot/1.0",
      "Accept": "text/html,text/plain,application/xhtml+xml",
      "Accept-Encoding": "identity",
      "Range": `bytes=0-${MAX_FILE_BYTES - 1}`,
    },
  }).finally(() => clearTimeout(timeout));
  if (!res.ok && res.status !== 206) throw new Error(`URL fetch failed ${res.status}`);
  const type = (res.headers.get("content-type") || "").toLowerCase();
  const raw = await readTextBounded(res, MAX_FILE_BYTES);
  const text = type.includes("html") || /<html|<body|<div|<p[\s>]/i.test(raw) ? htmlToText(raw) : raw;
  return text.slice(0, MAX_CONTENT);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const documentId: string = body.documentId;
    if (!documentId) return json({ error: "documentId required" }, 400);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: doc, error } = await supabase
      .from("knowledge_documents")
      .select("*")
      .eq("id", documentId)
      .single();
    if (error || !doc) return json({ error: "Document not found" }, 404);

    await supabase
      .from("knowledge_documents")
      .update({ status: "processing", error_message: null })
      .eq("id", documentId);

    let content = ((doc.content as string | null) || "").slice(0, MAX_CONTENT);
    // If file_path present and no content, fetch a bounded text slice from UploadThing URL
    if (!content && doc.file_path) {
      try {
        content = await fetchBoundedText(doc.file_path);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        await supabase
          .from("knowledge_documents")
          .update({ status: "failed", error_message: msg, content: null, chunk_count: 0 })
          .eq("id", documentId);
        return json({ success: false, error: msg }, 200);
      }
    }
    // URL scraping is intentionally disabled here: it can exceed worker memory on large pages.
    // Use UploadThing text uploads or pasted text content instead.
    if (!content && doc.source_url) {
      try {
        content = await fetchUrlBoundedText(doc.source_url);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        await supabase
          .from("knowledge_documents")
          .update({ status: "failed", error_message: `URL ingest failed: ${msg}`, chunk_count: 0 })
          .eq("id", documentId);
        return json({ success: false, error: msg }, 200);
      }
    }
    if (!content) {
      await supabase
        .from("knowledge_documents")
        .update({ status: "failed", error_message: "No content to ingest" })
        .eq("id", documentId);
      return json({ error: "No content" }, 400);
    }

    if (content.length > MAX_CONTENT) content = content.slice(0, MAX_CONTENT);

    // Clear old chunks
    await supabase.from("knowledge_chunks").delete().eq("document_id", documentId);

    const chunks = chunkText(content).slice(0, MAX_CHUNKS); // hard cap chunks

    if (chunks.length > 0) {
      const rows = chunks.map((chunk, i) => ({ document_id: documentId, chunk_index: i, content: chunk }));
      const { error: insertError } = await supabase.from("knowledge_chunks").insert(rows);
      if (insertError) throw insertError;
    }

    await supabase
      .from("knowledge_documents")
      .update({ status: "ready", chunk_count: chunks.length, content: content.slice(0, MAX_CONTENT) })
      .eq("id", documentId);

    return json({ success: true, chunks: chunks.length, queued: chunks.length });
  } catch (err) {
    console.error("knowledge-ingest error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
