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
    // Try with conversation included; fall back if the API still 500s
    // (known bug with API-sent replies, reported 2026-03-04).
    try {
      return await this.request<Thread>(
        `/threads/${threadId}?includeConversation=true`
      );
    } catch (err) {
      if (err instanceof Error && err.message.includes("500")) {
        return this.request<Thread>(`/threads/${threadId}`);
      }
      throw err;
    }
  }

  async listThreadMessages(threadId: string) {
    return this.request<ThreadMessage[]>(`/threads/${threadId}/messages`);
  }

  async replyToThread(threadId: string, content: string) {
    // Convert plain-text newlines to <br> if the content isn't already HTML
    const isHtml = /<[a-z][\s\S]*>/i.test(content);
    const htmlContent = isHtml ? content : content.replace(/\n/g, "<br>");
    return this.request<{ messageId: string; threadId: string }>(
      `/threads/${threadId}/messages`,
      { method: "POST", body: { content: htmlContent } }
    );
  }

  async updateThread(
    threadId: string,
    updates: {
      state?: string;
      title?: string;
      text?: string;
      painLevel?: string;
      assigneeId?: string | null;
      projectId?: string;
      contactId?: string;
      companyId?: string;
      tagIds?: string[];
    }
  ) {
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

  // ── Docs: Articles ─────────────────────────────────────────

  async listDocArticles(
    workspaceId: string,
    opts?: { language?: string; groupId?: string; skip?: number; take?: number }
  ) {
    const params = new URLSearchParams();
    if (opts?.language) params.set("language", opts.language);
    if (opts?.groupId) params.set("groupId", opts.groupId);
    if (opts?.skip) params.set("skip", String(opts.skip));
    if (opts?.take) params.set("take", String(opts.take));
    const qs = params.toString();
    return this.request<DocArticle[]>(
      `/docs/articles/${workspaceId}${qs ? `?${qs}` : ""}`
    );
  }

  async getDocArticle(workspaceId: string, articleId: string, language?: string) {
    const params = new URLSearchParams();
    if (language) params.set("language", language);
    const qs = params.toString();
    return this.request<DocArticle>(
      `/docs/articles/${workspaceId}/${articleId}${qs ? `?${qs}` : ""}`
    );
  }

  async createDocArticle(data: {
    title: string;
    content: string;
    groupId: string;
    summary?: string;
    published?: boolean;
    language?: string;
  }) {
    return this.request<DocArticle>("/docs/articles", {
      method: "POST",
      body: data,
    });
  }

  async updateDocArticle(
    articleId: string,
    updates: {
      title?: string;
      content?: string;
      summary?: string;
      published?: boolean;
      archived?: boolean;
      showOnHomePage?: boolean;
    }
  ) {
    return this.request<DocArticle>(`/docs/articles/${articleId}`, {
      method: "PATCH",
      body: updates,
    });
  }

  async deleteDocArticle(articleId: string) {
    return this.request<{ isDeleted: boolean }>(`/docs/articles/${articleId}`, {
      method: "DELETE",
    });
  }

  // ── Docs: Groups ───────────────────────────────────────────

  async createDocGroup(name: string) {
    return this.request<DocGroup>("/docs/groups", {
      method: "POST",
      body: { name },
    });
  }

  async updateDocGroup(groupId: string, updates: { name?: string; order?: number }) {
    return this.request<DocGroup>(`/docs/groups/${groupId}`, {
      method: "PATCH",
      body: updates,
    });
  }

  async deleteDocGroup(groupId: string) {
    return this.request<{ isDeleted: boolean }>(`/docs/groups/${groupId}`, {
      method: "DELETE",
    });
  }

  async moveArticlesToGroup(articleIds: string[], groupId: string | null) {
    return this.request<{ updatedCount: number }>("/docs/groups/move-articles", {
      method: "POST",
      body: { articleIds, groupId },
    });
  }
}

// ── Types ────────────────────────────────────────────────────

export interface ThreadMessage {
  id: string;
  content?: string;
  text?: string;
  from?: string;
  direction?: string;
  createdAt?: string;
  [key: string]: unknown;
}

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
  conversation?: ThreadMessage[];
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

export interface DocArticle {
  id: string;
  title: string;
  summary: string;
  content: unknown;
  published: boolean;
  archived: boolean;
  urlName: string;
  showOnHomePage: boolean;
  icon: string;
  order: number;
  version: number;
  workspaceId: string;
  helpCenterGroupId: string | null;
  imageUrl: string | null;
  imageBlurhash: string | null;
  date: string | null;
  createdAt: string;
  updatedAt: string;
  isDeleted: boolean;
}

export interface DocGroup {
  id: string;
  name: string;
  order: number;
  version: number;
  workspaceId: string;
}
