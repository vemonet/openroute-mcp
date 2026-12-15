// Anonymous usage statistics, written to Workers Analytics Engine.
//
// The goal is only to know how many people use the server, and how much. No IP address,
// user agent, coordinates, search text or API key is stored. Each client gets a visitor ID:
// a truncated keyed hash of its IP address that changes every month, so that visitors
// cannot be followed over time, and the ID cannot be turned back into an IP address
// without the secret salt.

/** Columns of a data point. Keep in sync with stats.sql. */
export interface UsageEvent {
  /** JSON-RPC method, e.g. "tools/call" */
  method: string;
  /** Tool name for tools/call */
  tool: string;
  /** Whether the caller brought their own OpenRouteService key: "shared", "header" or "argument" */
  key: "shared" | "header" | "argument";
}

/** Pseudonymous visitor ID: HMAC-SHA256(salt, "YYYY-MM|ip"), truncated to 64 bits. */
export async function visitorId(ip: string, salt: string, date = new Date()): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(salt), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const month = date.toISOString().slice(0, 7);
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(`${month}|${ip}`));
  return [...new Uint8Array(digest).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Extract what to count from a JSON-RPC request body (a message or a batch). Notifications and responses are ignored. */
export function usageEvents(body: unknown, hasKeyHeader: boolean): UsageEvent[] {
  const messages = Array.isArray(body) ? body : [body];
  return messages.flatMap((message): UsageEvent[] => {
    if (typeof message !== "object" || message === null) return [];
    const { method, id, params } = message as { method?: unknown; id?: unknown; params?: { name?: unknown; arguments?: { api_key?: unknown } } };
    if (typeof method !== "string" || id === undefined) return [];
    const isCall = method === "tools/call";
    return [
      {
        method: method.slice(0, 64),
        tool: isCall && typeof params?.name === "string" ? params.name.slice(0, 64) : "",
        key: isCall && typeof params?.arguments?.api_key === "string" && params.arguments.api_key ? "argument" : hasKeyHeader ? "header" : "shared",
      },
    ];
  });
}

/**
 * Record the JSON-RPC requests of an MCP HTTP request. Pass a clone of the request, its body is read.
 * Never throws: statistics must not break the server.
 */
export async function recordUsage(request: Request, dataset: AnalyticsEngineDataset | undefined, salt: string, keyHeader: string): Promise<void> {
  try {
    if (!dataset || request.method !== "POST") return;
    const events = usageEvents(await request.json(), !!request.headers.get(keyHeader));
    if (!events.length) return;
    // CF-Connecting-IP is set by Cloudflare itself, clients cannot forge it
    const visitor = await visitorId(request.headers.get("CF-Connecting-IP") ?? "unknown", salt);
    const country = (request.cf?.country as string | undefined) ?? "";
    for (const event of events) {
      dataset.writeDataPoint({ indexes: [visitor], blobs: [event.method, event.tool, event.key, country], doubles: [1] });
    }
  } catch (e) {
    console.warn("Could not record usage", e instanceof Error ? e.message : e);
  }
}
