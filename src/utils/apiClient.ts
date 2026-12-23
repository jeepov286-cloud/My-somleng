const LEGACY_GEMINI_API_KEY_STORAGE_KEY = "my-somleng-gemini-api-key-v1";

export interface GeminiApiKeyStatus {
  configured: boolean;
  storedOnMachine: boolean;
  source: "machine" | "environment" | "none";
  aiMode: "local" | "gemini";
  localEngines: {
    ollamaModel: string;
    piperConfigured: boolean;
    whisperConfigured: boolean;
  };
}

export async function readJsonResponse<T>(response: Response): Promise<T & { error?: string }> {
  const contentType = response.headers.get("content-type") || "";
  const text = await response.text();

  if (!text.trim()) {
    return {} as T & { error?: string };
  }

  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(text) as T & { error?: string };
    } catch {
      throw new Error("The server returned invalid JSON.");
    }
  }

  throw new Error(
    response.ok
      ? "The server returned an unexpected response instead of JSON."
      : `The server returned HTTP ${response.status} instead of JSON.`
  );
}

async function readApiKeyStatus(): Promise<GeminiApiKeyStatus> {
  const response = await fetch("/api/settings/api-key");
  const result = await readJsonResponse<GeminiApiKeyStatus>(response);
  if (!response.ok) {
    throw new Error(result.error || "Could not read API key settings.");
  }
  return result;
}

async function migrateLegacyApiKey(): Promise<void> {
  const legacyApiKey = localStorage.getItem(LEGACY_GEMINI_API_KEY_STORAGE_KEY);
  if (!legacyApiKey) return;

  const status = await readApiKeyStatus();
  if (status.source !== "machine") {
    const response = await fetch("/api/settings/api-key", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: legacyApiKey }),
    });
    const result = await readJsonResponse<Record<string, never>>(response);
    if (!response.ok) {
      throw new Error(result.error || "Could not move the saved API key to this machine.");
    }
  }
  localStorage.removeItem(LEGACY_GEMINI_API_KEY_STORAGE_KEY);
}

let legacyMigration: Promise<void> | null = null;

async function ensureLegacyKeyMigration(): Promise<void> {
  if (!legacyMigration) {
    legacyMigration = migrateLegacyApiKey().catch((error: unknown) => {
      legacyMigration = null;
      throw error;
    });
  }
  await legacyMigration;
}

export async function getGeminiApiKeyStatus(): Promise<GeminiApiKeyStatus> {
  await ensureLegacyKeyMigration();
  return readApiKeyStatus();
}

export async function saveGeminiApiKey(apiKey: string): Promise<GeminiApiKeyStatus> {
  const normalizedKey = apiKey.trim();
  if (!normalizedKey) {
    throw new Error("API key cannot be empty.");
  }

  const response = await fetch("/api/settings/api-key", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey: normalizedKey }),
  });
  const result = await readJsonResponse<GeminiApiKeyStatus>(response);
  if (!response.ok) {
    throw new Error(result.error || "Could not save the API key on this machine.");
  }
  localStorage.removeItem(LEGACY_GEMINI_API_KEY_STORAGE_KEY);
  return result;
}

export async function clearGeminiApiKey(): Promise<GeminiApiKeyStatus> {
  const response = await fetch("/api/settings/api-key", { method: "DELETE" });
  const result = await readJsonResponse<GeminiApiKeyStatus>(response);
  if (!response.ok) {
    throw new Error(result.error || "Could not remove the API key from this machine.");
  }
  localStorage.removeItem(LEGACY_GEMINI_API_KEY_STORAGE_KEY);
  return result;
}

export async function saveAiMode(aiMode: "local" | "gemini"): Promise<void> {
  const response = await fetch("/api/settings/ai-mode", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ aiMode }),
  });
  const result = await readJsonResponse<Record<string, never>>(response);
  if (!response.ok) {
    throw new Error(result.error || "Could not save the AI mode.");
  }
}

export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  await ensureLegacyKeyMigration();
  return fetch(input, init);
}
