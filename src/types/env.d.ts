/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_OPENAI_API_KEY: string;
  readonly VITE_OPENAI_ASSISTANT_ID: string;
  readonly VITE_OPENAI_MODEL?: string;
  readonly VITE_OPENAI_API_TIMEOUT?: string;
  readonly VITE_OPENAI_MAX_TOKENS?: string;
  readonly VITE_OPENAI_TEMPERATURE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
} 