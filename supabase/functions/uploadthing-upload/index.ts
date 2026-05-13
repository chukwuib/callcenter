// Server-side proxy for uploading files to UploadThing.
// Accepts multipart/form-data with a "file" field, returns { key, url, name, size }.
import { UTApi, UTFile } from "npm:uploadthing@7.4.4/server";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const token = Deno.env.get("UPLOADTHING_TOKEN");
    if (!token) return json({ error: "UPLOADTHING_TOKEN not configured" }, 500);

    const utapi = new UTApi({ token });

    const ct = req.headers.get("content-type") || "";
    if (!ct.includes("multipart/form-data")) {
      return json({ error: "Expected multipart/form-data" }, 400);
    }

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return json({ error: "Missing file" }, 400);

    const customName = (form.get("name") as string | null) || file.name;
    const utf = new UTFile([await file.arrayBuffer()], customName, { type: file.type });

    const result = await utapi.uploadFiles(utf);
    if (result.error || !result.data) {
      return json({ error: "Upload failed", detail: result.error }, 500);
    }
    const { key, url, name, size } = result.data;
    // Prefer ufsUrl when available (newer fields); fall back to url
    const ufsUrl = (result.data as { ufsUrl?: string }).ufsUrl || url;
    return json({ success: true, key, url: ufsUrl, name, size });
  } catch (err) {
    console.error("uploadthing-upload error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
