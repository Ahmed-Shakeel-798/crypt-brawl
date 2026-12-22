/** A tiny client for a local Ollama server (https://github.com/ollama/ollama/blob/main/docs/api.md). */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatRequest {
  model: string;
  messages: ChatMessage[];
  /** A JSON schema the reply must match (Ollama "structured outputs"). */
  format: object;
  temperature: number;
  /** Makes sampling repeatable on the same machine and model. */
  seed?: number;
  /** Context window in tokens. The system prompt alone is a few thousand. */
  numCtx: number;
  /** Upper bound on the reply length, so a rambling model cannot stall a match. */
  numPredict: number;
}

export interface ChatResult {
  content: string;
  promptTokens: number;
  outputTokens: number;
}

/** Anything that can answer a chat request. The real one is Ollama; tests use a fake. */
export interface ChatBackend {
  chat(request: ChatRequest): Promise<ChatResult>;
}

/** Ollama answered, but with an error (unknown model, bad request, timeout). */
export class OllamaError extends Error {
  override name = 'OllamaError';
}

/** Ollama could not be reached at all. A long run should stop rather than play on randomly. */
export class OllamaUnavailableError extends Error {
  override name = 'OllamaUnavailableError';
}

export interface OllamaOptions {
  host?: string;
  /** Per request, in milliseconds. A 3B model on a CPU can be slow on the first call. */
  timeoutMs?: number;
  /** For tests. */
  fetch?: typeof fetch;
  /** How long to wait before retrying when the server cannot be reached. */
  retryDelayMs?: number;
}

export const DEFAULT_HOST = 'http://localhost:11434';

export class OllamaClient implements ChatBackend {
  private readonly host: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly retryDelayMs: number;

  constructor(options: OllamaOptions = {}) {
    this.host = (options.host ?? DEFAULT_HOST).replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? 180_000;
    this.fetchFn = options.fetch ?? fetch;
    this.retryDelayMs = options.retryDelayMs ?? 2_000;
  }

  /** Names of the models that are downloaded (`ollama list`). */
  async listModels(): Promise<string[]> {
    const response = await this.request('/api/tags', undefined);
    const body = (await response.json()) as { models?: Array<{ name?: string }> };
    return (body.models ?? []).flatMap((m) => (m.name ? [m.name] : []));
  }

  async chat(request: ChatRequest): Promise<ChatResult> {
    const response = await this.request('/api/chat', {
      model: request.model,
      messages: request.messages,
      stream: false,
      format: request.format,
      keep_alive: '30m',
      options: {
        temperature: request.temperature,
        num_ctx: request.numCtx,
        num_predict: request.numPredict,
        ...(request.seed === undefined ? {} : { seed: request.seed }),
      },
    });
    const body = (await response.json()) as {
      message?: { content?: string };
      prompt_eval_count?: number;
      eval_count?: number;
    };
    return {
      content: body.message?.content ?? '',
      promptTokens: body.prompt_eval_count ?? 0,
      outputTokens: body.eval_count ?? 0,
    };
  }

  private async request(path: string, body: unknown): Promise<Response> {
    const attempts = 3;
    for (let attempt = 1; ; attempt++) {
      let response: Response;
      try {
        response = await this.fetchFn(`${this.host}${path}`, {
          method: body === undefined ? 'GET' : 'POST',
          ...(body === undefined
            ? {}
            : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
      } catch (error) {
        if (error instanceof Error && error.name === 'TimeoutError') {
          throw new OllamaError(`Ollama did not answer within ${this.timeoutMs / 1000} seconds`);
        }
        if (attempt >= attempts) {
          throw new OllamaUnavailableError(
            `Cannot reach Ollama at ${this.host}. Is it running? (start it with "ollama serve")`,
          );
        }
        await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs));
        continue;
      }
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new OllamaError(`Ollama returned ${response.status}: ${text.slice(0, 300)}`);
      }
      return response;
    }
  }
}
