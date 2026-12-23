const GEMINI_API_KEY_STORAGE_KEY = "my-somleng-gemini-api-key-v1";

export function getGeminiApiKey(): string {
  return localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY) || "";
}

export function saveGeminiApiKey(apiKey: string): void {
  const normalizedKey = apiKey.trim();
  if (!normalizedKey) {
    throw new Error("API key cannot be empty.");
  }
  localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, normalizedKey);
}

export function clearGeminiApiKey(): void {
  localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
}

export function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  const apiKey = getGeminiApiKey();
  if (apiKey) {
    headers.set("X-Gemini-API-Key", apiKey);
  }
  return fetch(input, { ...init, headers });
}
