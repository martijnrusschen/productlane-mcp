const BASE_URL = "https://productlane.com/api/v1";

export class ProductLaneClient {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  private async request<T>(
    path: string,
    options?: { method?: string; body?: unknown }
  ): Promise<T> {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: options?.method ?? "GET",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: options?.body ? JSON.stringify(options.body) : undefined,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(
        `ProductLane API ${res.status}: ${res.statusText}${text ? ` — ${text}` : ""}`
      );
    }

    // DELETE returns 204 with no body
    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  }

  // ── Threads ──────────────────────────────────────────────

  async listThreads(state?: string, take?: number) {
    const params = new URLSearchParams();
    if (state) params.set("state", state);
    if (take) params.set("take", String(take));
    const qs = params.toString();
    return this.request<{
      threads: Thread[];
      nextPage?: string;
      hasMore: boolean;
      count: number;
    }>(`/threads${qs ? `?${qs}` : ""}`);
  }

  async getThread(threadId: string) {
    // NOTE: ?includeConversation=true returns 500 on threads with API-sent
    // replies (reported 2026-03-04). We omit it to avoid failures.
    return this.request<Thread>(`/threads/${threadId}`);
  }

  async replyToThread(threadId: string, content: string) {
    return this.request<{ messageId: string; threadId: string }>(
      `/threads/${threadId}/messages`,
      { method: "POST", body: { content } }
    );
  }

  async updateThread(threadId: string, updates: { state?: string }) {
    return this.request<Thread>(`/threads/${threadId}`, {
      method: "PATCH",
      body: updates,
    });
  }

  // ── Contacts ─────────────────────────────────────────────

  async getContact(contactId: string) {
    return this.request<Contact>(`/contacts/${contactId}`);
  }

  // ── Changelogs ───────────────────────────────────────────

  async listChangelogs(workspaceId: string, take?: number) {
    const params = new URLSearchParams();
    if (take) params.set("take", String(take));
    const qs = params.toString();
    return this.request<Changelog[]>(
      `/changelogs/${workspaceId}${qs ? `?${qs}` : ""}`
    );
  }

  async createChangelog(data: {
    workspaceId: string;
    title: string;
    content: string;
    date: string;
    published?: boolean;
  }) {
    return this.request<Changelog>("/changelogs", {
      method: "POST",
      body: data,
    });
  }

  async updateChangelog(
    changelogId: string,
    updates: { title?: string; content?: string; published?: boolean }
  ) {
    return this.request<Changelog>(`/changelogs/${changelogId}`, {
      method: "PATCH",
      body: updates,
    });
  }

  async deleteChangelog(changelogId: string) {
    return this.request<void>(`/changelogs/${changelogId}`, {
      method: "DELETE",
    });
  }
}

// ── Types ────────────────────────────────────────────────────

export interface Thread {
  id: string;
  title?: string;
  text?: string;
  state: string;
  contact?: {
    id: string;
    email?: string;
    name?: string;
  };
  company?: {
    id: string;
    name?: string;
  };
  attachments?: Array<{
    Name: string;
    Content: string;
    ContentType: string;
    ContentLength: number;
  }>;
  lastInboundMessageAt?: string;
  lastOutboundMessageAt?: string;
  createdAt?: string;
}

export interface Contact {
  id: string;
  email?: string;
  name?: string;
  company?: {
    id: string;
    name?: string;
  };
  [key: string]: unknown;
}

export interface Changelog {
  id: string;
  title: string;
  content: string;
  date: string;
  published: boolean;
  workspaceId: string;
}
