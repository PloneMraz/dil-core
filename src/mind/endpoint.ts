/**
 * Where the mind's model is reached — a local model at an address, or a hosted
 * one by an API key — and how a request is sent (CONTEXT.md §5a).
 *
 * The protocol is the OpenAI-compatible `/chat/completions` that llama.cpp,
 * vLLM and most hosted providers serve; a provider with an API of its own needs
 * a transport of its own (a way of sending, not a new model).
 *
 * A MECHANISM, WHEREVER IT RUNS (protocol v0.4.0 §9, §11 "A rented model").
 * The model is a mechanism of the mind: not the mind, and not another agent.
 * A key points to the same mechanism in someone else's keeping: the service
 * that rents it is of the region, the model is not. The service holds the far
 * end of the mind's link to it, a vulnerability nothing here closes: what is
 * sent is read by the service (and by the account's holder, where the service
 * shows requests), what comes back passes through its hands, and it may end it. The model sees only
 * what the mind sends. A deployment SHOULD run the model in the host.
 *
 * THE KEY. `apiKeyEnv` names the environment variable that holds it, never the
 * key itself. It is read when a request is sent and goes into the request's
 * `Authorization: Bearer` header and nowhere else: not the store, not `[event]`,
 * not a snapshot, not a thought the mind writes (mind.test.ts holds it to that).
 *
 * WHY THE REQUEST RUNS IN A CHILD PROCESS (MODEL_TRANSPORT, declared). The mind
 * sits at T5's rule, and the loop runs a cycle synchronously; `fetch` is
 * asynchronous. Rather than make the loop asynchronous, the request is sent from
 * a short-lived Node process the mind waits on — the standard library only, no
 * dependency. The key reaches that process through its environment, never its
 * arguments.
 */

import { execFileSync } from "node:child_process";
import { isOutsideHost } from "../host/declaration.js";

export interface ModelEndpoint {
  /** The base URL: `http://127.0.0.1:8080/v1`, or a provider's. */
  readonly url: string;
  /** The model's name at that endpoint. */
  readonly model: string;
  /** The environment variable holding the API key; absent for a local model with none. */
  readonly apiKeyEnv?: string;
  /** How long to wait for an answer, in milliseconds (declared by whoever seats the mind). */
  readonly timeoutMs?: number;
  /** Anything else the model needs in the request body (sampling, a model's own switches). */
  readonly extra?: Readonly<Record<string, unknown>>;
  /**
   * The outward channel the host declared for this endpoint (protocol v0.4.0 §4,
   * §9): the same entry it lists in its declaration's `outward`. Required when
   * the model is outside the host — what the mind sends it leaves the host —
   * and `chat` sends nothing to such an endpoint without it.
   */
  readonly outward?: { readonly id: string; readonly kind: string; readonly to: string };
}

/** Whether an endpoint is outside the host: the host's to say (host/declaration.ts). */
export { isOutsideHost };

export interface ChatMessage {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}

/** What came back: the text, or why there is none. */
export type ChatResult = { readonly ok: true; readonly text: string } | { readonly ok: false; readonly error: string };

/** A way of sending: messages in, the model's text out. Synchronous (see above). */
export type ChatFn = (endpoint: ModelEndpoint, messages: readonly ChatMessage[]) => ChatResult;

/** DECIDE@IMPL — how long a request may take when the endpoint declares none. */
export const DEFAULT_TIMEOUT_MS = 120_000;

// The child: reads {url, body, timeoutMs} on stdin, the key from its environment,
// and prints {ok, text} or {ok: false, error}. Standard library only.
const CHILD = `
const chunks = [];
process.stdin.on("data", (c) => chunks.push(c));
process.stdin.on("end", async () => {
  const { url, body, timeoutMs } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const headers = { "content-type": "application/json" };
  const key = process.env.DIL_MODEL_KEY;
  if (key) headers.authorization = "Bearer " + key;
  try {
    const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
    const raw = await res.text();
    if (!res.ok) { process.stdout.write(JSON.stringify({ ok: false, error: "HTTP " + res.status + ": " + raw.slice(0, 300) })); return; }
    const text = JSON.parse(raw)?.choices?.[0]?.message?.content;
    process.stdout.write(JSON.stringify(typeof text === "string" ? { ok: true, text } : { ok: false, error: "no message in the answer" }));
  } catch (e) {
    process.stdout.write(JSON.stringify({ ok: false, error: String(e && e.message || e) }));
  }
});
`;

/** Send over `/chat/completions`, waiting on a child process. */
export const chat: ChatFn = (endpoint, messages) => {
  // "An implementation MUST NOT send content of the store out by a channel the
  // host has not declared" (v0.4.0 §9). What the mind sends a model outside the
  // host is such content.
  if (isOutsideHost(endpoint.url) && endpoint.outward === undefined) {
    return { ok: false, error: `not sent: ${endpoint.url} is outside the host and is no outward channel it declared (protocol v0.4.0 §9)` };
  }
  const timeoutMs = endpoint.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const body = { model: endpoint.model, messages, ...(endpoint.extra ?? {}) };
  const url = `${endpoint.url.replace(/\/+$/, "")}/chat/completions`;
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.DIL_MODEL_KEY;
  const key = endpoint.apiKeyEnv !== undefined ? process.env[endpoint.apiKeyEnv] : undefined;
  if (key) env.DIL_MODEL_KEY = key;
  try {
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", CHILD], {
      input: JSON.stringify({ url, body, timeoutMs }),
      env,
      timeout: timeoutMs + 5_000,
      maxBuffer: 64 * 1024 * 1024,
    });
    return JSON.parse(out.toString("utf8")) as ChatResult;
  } catch (e) {
    return { ok: false, error: `transport: ${(e as Error).message.split("\n")[0]}` };
  }
};
