import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Bot, Upload, FileText, Loader2, Save, RefreshCw, Trash2 } from "lucide-react";

type InboundConfig = {
  id: string;
  name: string;
  is_active: boolean;
  ai_provider: string;
  llm_model: string;
  voice_id: string | null;
  elevenlabs_agent_id: string | null;
  default_language: string;
  supported_languages: string[];
  welcome_greeting: string;
  system_prompt: string;
  enable_human_escalation: boolean;
  escalation_phrase: string | null;
  enable_caller_memory: boolean;
  enable_knowledge_base: boolean;
  max_call_duration_seconds: number;
  ollama_base_url: string | null;
  ollama_api_key: string | null;
  ollama_model: string | null;
};

type KnowledgeDoc = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  chunk_count: number;
  error_message: string | null;
  created_at: string;
};

const TEXT_KNOWLEDGE_EXTENSIONS = [".txt", ".md", ".markdown", ".csv", ".json"];

function isTextKnowledgeFile(file: File) {
  const name = file.name.toLowerCase();
  return file.type.startsWith("text/") || TEXT_KNOWLEDGE_EXTENSIONS.some((ext) => name.endsWith(ext));
}

type OllamaModel = { name: string; parameter_size?: string; family?: string };

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "ha", label: "Hausa" },
  { code: "ig", label: "Igbo" },
  { code: "yo", label: "Yoruba" },
];

const PROVIDERS = [
  { id: "ollama", label: "Ollama (self-hosted / custom endpoint)" },
];

export default function InboundAISetupView() {
  const [config, setConfig] = useState<InboundConfig | null>(null);
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Document form
  const [docTitle, setDocTitle] = useState("");
  const [docDescription, setDocDescription] = useState("");
  const [docContent, setDocContent] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docUrl, setDocUrl] = useState("");

  // Ollama
  const [ollamaModels, setOllamaModels] = useState<OllamaModel[]>([]);
  const [loadingOllama, setLoadingOllama] = useState(false);

  const fetchOllamaModels = async () => {
    if (!config?.ollama_base_url) {
      toast.error("Set the Ollama base URL first");
      return;
    }
    setLoadingOllama(true);
    const { data, error } = await supabase.functions.invoke("ollama-proxy", {
      body: {
        action: "list_models",
        base_url: config.ollama_base_url,
        api_key: config.ollama_api_key || undefined,
      },
    });
    setLoadingOllama(false);
    if (error || data?.error) {
      toast.error("Failed to fetch models", { description: error?.message || data?.error });
      return;
    }
    setOllamaModels(data?.models ?? []);
    toast.success(`Found ${data?.models?.length ?? 0} model(s)`);
  };

  const load = async () => {
    setLoading(true);
    const { data: cfgs } = await supabase
      .from("ai_inbound_configs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1);
    setConfig((cfgs?.[0] as InboundConfig) ?? null);

    const { data: ds } = await supabase
      .from("knowledge_documents")
      .select("*")
      .order("created_at", { ascending: false });
    setDocs((ds as KnowledgeDoc[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const updateField = <K extends keyof InboundConfig>(key: K, value: InboundConfig[K]) => {
    if (!config) return;
    setConfig({ ...config, [key]: value });
  };

  const toggleLanguage = (code: string) => {
    if (!config) return;
    const has = config.supported_languages.includes(code);
    updateField(
      "supported_languages",
      has ? config.supported_languages.filter((l) => l !== code) : [...config.supported_languages, code],
    );
  };

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    const { error } = await supabase
      .from("ai_inbound_configs")
      .update({
        name: config.name,
        is_active: config.is_active,
        ai_provider: config.ai_provider,
        llm_model: config.llm_model,
        voice_id: config.voice_id,
        default_language: config.default_language,
        supported_languages: config.supported_languages,
        welcome_greeting: config.welcome_greeting,
        system_prompt: config.system_prompt,
        enable_human_escalation: config.enable_human_escalation,
        escalation_phrase: config.escalation_phrase,
        enable_caller_memory: config.enable_caller_memory,
        enable_knowledge_base: config.enable_knowledge_base,
        max_call_duration_seconds: config.max_call_duration_seconds,
        ollama_base_url: config.ollama_base_url,
        ollama_api_key: config.ollama_api_key,
        ollama_model: config.ollama_model,
      })
      .eq("id", config.id);
    setSaving(false);
    if (error) {
      toast.error("Failed to save", { description: error.message });
    } else {
      toast.success("Configuration saved");
    }
  };

  const handleSync = async () => {
    if (!config) return;
    setSyncing(true);
    const { data, error } = await supabase.functions.invoke("elevenlabs-agent-sync", {
      body: { configId: config.id },
    });
    setSyncing(false);
    if (error || data?.error) {
      toast.error("Sync failed", { description: error?.message || data?.error });
    } else {
      toast.success("AI agent synced", { description: `Agent ID: ${data.agent_id}` });
      load();
    }
  };

  const handleUpload = async () => {
    if (!docTitle.trim()) {
      toast.error("Title is required");
      return;
    }
    if (!docContent.trim() && !docFile && !docUrl.trim()) {
      toast.error("Provide text content, a text file, or a URL");
      return;
    }
    setUploading(true);
    try {
      let filePath: string | null = null;
      let content = docContent;
      let sourceUrl: string | null = docUrl.trim() || null;

      if (docFile) {
        if (!isTextKnowledgeFile(docFile)) {
          throw new Error("Only plain text or markdown files can be ingested. Upload PDFs to UploadThing for storage, then paste the extracted text here.");
        }
        const fd = new FormData();
        fd.append("file", docFile);
        const { data: up, error: upErr } = await supabase.functions.invoke("uploadthing-upload", {
          body: fd,
        });
        if (upErr || !up?.success) throw new Error(upErr?.message || up?.error || "Upload failed");
        filePath = up.url as string;
        content = await docFile.text();
      }

      if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) {
        throw new Error("URL must start with http:// or https://");
      }

      const { data: doc, error } = await supabase
        .from("knowledge_documents")
        .insert({
          title: docTitle,
          description: docDescription || null,
          file_path: filePath,
          source_url: sourceUrl,
          content: content || null,
          status: "pending",
        })
        .select()
        .single();
      if (error) throw error;

      toast.success("Document added, ingesting...");
      setDocTitle("");
      setDocDescription("");
      setDocContent("");
      setDocFile(null);
      setDocUrl("");

      const { data: ingest, error: ingestErr } = await supabase.functions.invoke("knowledge-ingest", {
        body: { documentId: doc.id },
      });
      if (ingestErr || ingest?.error) {
        toast.error("Ingest failed", { description: ingestErr?.message || ingest?.error });
      } else {
        toast.success(`Indexed ${ingest.chunks} chunks`);
      }
      load();
    } catch (e: any) {
      toast.error("Upload failed", { description: e.message });
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    if (!confirm("Delete this document and its embeddings?")) return;
    await supabase.from("knowledge_documents").delete().eq("id", id);
    load();
  };

  const handleReingest = async (id: string) => {
    await supabase.functions.invoke("knowledge-ingest", { body: { documentId: id } });
    toast.info("Re-ingesting...");
    setTimeout(load, 2000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!config) {
    return <div className="text-muted-foreground">No inbound AI config found.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-muted-foreground text-sm">Configure the AI agent that answers inbound calls</p>
          {config.elevenlabs_agent_id && (
            <p className="text-xs text-muted-foreground mt-1 font-mono">
              ElevenLabs agent: {config.elevenlabs_agent_id}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleSync} disabled={syncing}>
            {syncing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Bot className="w-4 h-4 mr-2" />}
            Sync to ElevenLabs
          </Button>
          <Button size="sm" onClick={handleSave} disabled={saving} className="bg-primary text-primary-foreground hover:bg-primary/90">
            {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
            Save
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* AI Provider & Voice */}
        <div className="stat-card space-y-4">
          <h4 className="font-display font-semibold">AI Provider & Model</h4>

          <div className="space-y-2">
            <Label>Configuration name</Label>
            <Input value={config.name} onChange={(e) => updateField("name", e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>Voice provider</Label>
            <Select value={config.ai_provider} onValueChange={(v) => updateField("ai_provider", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PROVIDERS.map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>LLM model</Label>
            <p className="text-xs text-muted-foreground">
              Configured in the <span className="font-medium">Ollama</span> section below.
            </p>
          </div>

          <div className="space-y-2">
            <Label>ElevenLabs voice ID (optional)</Label>
            <Input
              value={config.voice_id ?? ""}
              onChange={(e) => updateField("voice_id", e.target.value || null)}
              placeholder="e.g. JBFqnCBsd6RMkjVDRZzb"
            />
          </div>

          <div className="space-y-2">
            <Label>Max call duration (seconds)</Label>
            <Input
              type="number"
              value={config.max_call_duration_seconds}
              onChange={(e) => updateField("max_call_duration_seconds", parseInt(e.target.value) || 600)}
            />
          </div>
        </div>

        {/* Ollama settings */}
        <div className="stat-card space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-display font-semibold">Ollama (custom LLM)</h4>
            <Button variant="outline" size="sm" onClick={fetchOllamaModels} disabled={loadingOllama}>
              {loadingOllama ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
              Fetch models
            </Button>
          </div>

          <div className="space-y-2">
            <Label>Ollama base URL</Label>
            <Input
              value={config.ollama_base_url ?? ""}
              onChange={(e) => updateField("ollama_base_url", e.target.value || null)}
              placeholder="https://your-ollama-host.example.com"
            />
            <p className="text-xs text-muted-foreground">
              Public URL where your Ollama server is reachable (no trailing slash needed).
            </p>
          </div>

          <div className="space-y-2">
            <Label>Ollama API key (optional)</Label>
            <Input
              type="password"
              value={config.ollama_api_key ?? ""}
              onChange={(e) => updateField("ollama_api_key", e.target.value || null)}
              placeholder="Bearer token, if your endpoint requires one"
            />
          </div>

          <div className="space-y-2">
            <Label>Ollama model</Label>
            <Select
              value={config.ollama_model ?? ""}
              onValueChange={(v) => updateField("ollama_model", v)}
            >
              <SelectTrigger>
                <SelectValue placeholder={ollamaModels.length ? "Select a model" : "Click Fetch models first"} />
              </SelectTrigger>
              <SelectContent>
                {ollamaModels.length === 0 && config.ollama_model && (
                  <SelectItem value={config.ollama_model}>{config.ollama_model} (current)</SelectItem>
                )}
                {ollamaModels.map((m) => (
                  <SelectItem key={m.name} value={m.name}>
                    {m.name}{m.parameter_size ? ` · ${m.parameter_size}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Used when "Voice provider" is set to <span className="font-medium">Ollama</span>.
            </p>
          </div>
        </div>

        {/* Languages & Greeting */}
        <div className="stat-card space-y-4">
          <h4 className="font-display font-semibold">Languages & Greeting</h4>

          <div className="space-y-2">
            <Label>Default language</Label>
            <Select value={config.default_language} onValueChange={(v) => updateField("default_language", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l.code} value={l.code}>{l.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Supported languages (caller can switch)</Label>
            <div className="flex flex-wrap gap-2">
              {LANGUAGES.map((l) => {
                const active = config.supported_languages.includes(l.code);
                return (
                  <button
                    key={l.code}
                    onClick={() => toggleLanguage(l.code)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                      active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {l.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Welcome greeting (first thing the AI says)</Label>
            <Textarea
              value={config.welcome_greeting}
              onChange={(e) => updateField("welcome_greeting", e.target.value)}
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label>Escalation phrase (caller says this to reach a human)</Label>
            <Input
              value={config.escalation_phrase ?? ""}
              onChange={(e) => updateField("escalation_phrase", e.target.value || null)}
            />
          </div>
        </div>
      </div>

      {/* System Prompt */}
      <div className="stat-card space-y-4">
        <h4 className="font-display font-semibold">AI Personality & Instructions</h4>
        <div className="space-y-2">
          <Label>System prompt</Label>
          <Textarea
            value={config.system_prompt}
            onChange={(e) => updateField("system_prompt", e.target.value)}
            rows={6}
            className="font-mono text-sm"
          />
          <p className="text-xs text-muted-foreground">
            Tell the AI how to behave, what it knows about your business, and how to handle different situations.
          </p>
        </div>
      </div>

      {/* Toggles */}
      <div className="stat-card space-y-3">
        <h4 className="font-display font-semibold">Capabilities</h4>
        <ToggleRow
          label="Active config"
          description="Use this configuration for inbound AI calls"
          checked={config.is_active}
          onChange={(v) => updateField("is_active", v)}
        />
        <ToggleRow
          label="Caller memory"
          description="Remember past conversations per phone number"
          checked={config.enable_caller_memory}
          onChange={(v) => updateField("enable_caller_memory", v)}
        />
        <ToggleRow
          label="Knowledge base"
          description="Let the AI search uploaded documents"
          checked={config.enable_knowledge_base}
          onChange={(v) => updateField("enable_knowledge_base", v)}
        />
        <ToggleRow
          label="Human escalation"
          description="Allow caller to request a human agent"
          checked={config.enable_human_escalation}
          onChange={(v) => updateField("enable_human_escalation", v)}
        />
      </div>

      {/* Knowledge Base */}
      <div className="stat-card space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="font-display font-semibold">Knowledge Base</h4>
          <Badge variant="outline">{docs.length} document{docs.length === 1 ? "" : "s"}</Badge>
        </div>

        <div className="grid md:grid-cols-2 gap-4 p-4 rounded-lg bg-muted/30">
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>Document title</Label>
              <Input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="e.g. Refund Policy" />
            </div>
            <div className="space-y-2">
              <Label>Description (optional)</Label>
              <Input value={docDescription} onChange={(e) => setDocDescription(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Upload file (.txt, .md)</Label>
              <Input
                type="file"
                accept=".txt,.md,.markdown,.csv,.json,text/plain,text/markdown,text/csv,application/json"
                onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <div className="space-y-2">
              <Label>Or import from URL</Label>
              <Input
                type="url"
                value={docUrl}
                onChange={(e) => setDocUrl(e.target.value)}
                placeholder="https://example.com/faq"
              />
            </div>
          </div>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>Or paste text content</Label>
              <Textarea
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                rows={6}
                placeholder="Paste FAQ, policy, product info..."
              />
            </div>
            <Button onClick={handleUpload} disabled={uploading} className="w-full">
              {uploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
              Add to knowledge base
            </Button>
          </div>
        </div>

        {docs.length > 0 && (
          <div className="space-y-2">
            {docs.map((d) => (
              <div key={d.id} className="flex items-center justify-between p-3 rounded-lg border border-border">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{d.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {d.chunk_count} chunks · {d.status}
                      {d.error_message ? ` · ${d.error_message}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <Badge variant={d.status === "ready" ? "default" : "secondary"}>{d.status}</Badge>
                  <Button variant="ghost" size="icon" onClick={() => handleReingest(d.id)} title="Re-ingest">
                    <RefreshCw className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDeleteDoc(d.id)} title="Delete">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="stat-card bg-primary/5 border-primary/20">
        <h4 className="font-display font-semibold mb-2 text-sm">⚙️ Setup checklist</h4>
        <ul className="text-xs text-muted-foreground space-y-1.5">
          <li>1. Save your config and click <span className="font-medium text-foreground">Sync to ElevenLabs</span> to create the AI agent.</li>
          <li>2. In the ElevenLabs dashboard, copy the agent's SIP URI from Phone Numbers settings.</li>
          <li>3. In the Africa's Talking dashboard, configure your inbound number to forward via SIP to that URI.</li>
          <li>4. Test by calling your AT number — the AI should greet you with the configured welcome message.</li>
        </ul>
      </div>
    </div>
  );
}

function ToggleRow({
  label, description, checked, onChange,
}: { label: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-border last:border-0">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
