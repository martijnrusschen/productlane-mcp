#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { ProductLaneClient } from "./productlane-client.js";

const apiKey = process.env.PRODUCTLANE_API_KEY;
if (!apiKey) {
  console.error("PRODUCTLANE_API_KEY environment variable is required");
  process.exit(1);
}

const client = new ProductLaneClient(apiKey);

const server = new McpServer({
  name: "productlane",
  version: "1.0.0",
});

// ── Thread Tools ───────────────────────────────────────────

server.tool(
  "list_threads",
  "List support threads. Filter by state: NEW (open inbox), PROCESSED (done), COMPLETED, SNOOZED. Use NEW to see unhandled tickets.",
  {
    state: z
      .enum(["NEW", "PROCESSED", "COMPLETED", "SNOOZED", "UNSNOOZED"])
      .optional()
      .describe("Filter by thread state. Defaults to all."),
    take: z
      .number()
      .max(100)
      .optional()
      .describe("Max threads to return (default 20, max 100)"),
  },
  async ({ state, take }) => {
    const result = await client.listThreads(state, take);
    const summary = result.threads.map((t) => ({
      id: t.id,
      title: t.title,
      state: t.state,
      email: t.contact?.email ?? "unknown",
      preview: (t.text ?? "").slice(0, 200),
      lastInbound: t.lastInboundMessageAt,
    }));
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(
            { count: result.count, hasMore: result.hasMore, threads: summary },
            null,
            2
          ),
        },
      ],
    };
  }
);

server.tool(
  "get_thread",
  "Get full details of a specific support thread including the original message, contact info, and attachments.",
  {
    threadId: z.string().describe("The thread ID"),
  },
  async ({ threadId }) => {
    const thread = await client.getThread(threadId);
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(thread, null, 2),
        },
      ],
    };
  }
);

server.tool(
  "get_thread_messages",
  "Get the full conversation history (all messages/replies) for a thread.",
  {
    threadId: z.string().describe("The thread ID"),
  },
  async ({ threadId }) => {
    const messages = await client.listThreadMessages(threadId);
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(messages, null, 2),
        },
      ],
    };
  }
);

server.tool(
  "reply_to_thread",
  "Send a reply to a support thread. The reply is sent as an email to the customer. Content supports HTML — use <br> or <p> tags for line breaks.",
  {
    threadId: z.string().describe("The thread ID to reply to"),
    content: z.string().describe("The reply content (HTML). Use <br> for line breaks and <p> tags for paragraphs."),
  },
  async ({ threadId, content }) => {
    const result = await client.replyToThread(threadId, content);
    return {
      content: [
        {
          type: "text" as const,
          text: `Reply sent. Message ID: ${result.messageId}`,
        },
      ],
    };
  }
);

server.tool(
  "update_thread",
  "Update a thread. Can change state, title, assignee, pain level, project, tags, etc. State does not directly control inbox tab — tab placement depends on multiple factors.",
  {
    threadId: z.string().describe("The thread ID to update"),
    state: z
      .enum(["NEW", "PROCESSED", "COMPLETED", "SNOOZED"])
      .optional()
      .describe("Processing state. Use PROCESSED to mark as handled."),
    title: z.string().max(512).optional().describe("Thread title"),
    painLevel: z
      .enum(["UNKNOWN", "LOW", "MEDIUM", "HIGH"])
      .optional()
      .describe("Pain level"),
    assigneeId: z
      .string()
      .nullable()
      .optional()
      .describe("Workspace member ID to assign, or null to unassign"),
    projectId: z.string().optional().describe("Project ID to link to"),
    tagIds: z
      .array(z.string())
      .optional()
      .describe("Tag IDs to set on the thread"),
  },
  async ({ threadId, state, title, painLevel, assigneeId, projectId, tagIds }) => {
    const updates: Record<string, unknown> = {};
    if (state !== undefined) updates.state = state;
    if (title !== undefined) updates.title = title;
    if (painLevel !== undefined) updates.painLevel = painLevel;
    if (assigneeId !== undefined) updates.assigneeId = assigneeId;
    if (projectId !== undefined) updates.projectId = projectId;
    if (tagIds !== undefined) updates.tagIds = tagIds;
    const thread = await client.updateThread(threadId, updates);
    return {
      content: [
        {
          type: "text" as const,
          text: `Thread ${thread.id} updated. State: ${thread.state}`,
        },
      ],
    };
  }
);

// ── Contact Tools ──────────────────────────────────────────

server.tool(
  "get_contact",
  "Look up a contact by ID for additional context (company, plan, previous conversations).",
  {
    contactId: z.string().describe("The contact ID"),
  },
  async ({ contactId }) => {
    const contact = await client.getContact(contactId);
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(contact, null, 2),
        },
      ],
    };
  }
);

// ── Changelog Tools ────────────────────────────────────────

server.tool(
  "list_changelogs",
  "List existing changelog entries for the workspace.",
  {
    workspaceId: z.string().describe("The workspace ID"),
    take: z
      .number()
      .max(100)
      .optional()
      .describe("Max entries to return (default 10)"),
  },
  async ({ workspaceId, take }) => {
    const changelogs = await client.listChangelogs(workspaceId, take);
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(changelogs, null, 2),
        },
      ],
    };
  }
);

server.tool(
  "create_changelog",
  "Publish a new changelog entry.",
  {
    workspaceId: z.string().describe("The workspace ID"),
    title: z
      .string()
      .describe('Changelog title (e.g., "Week of March 4")'),
    content: z.string().describe("The changelog content (Markdown/HTML)"),
    date: z
      .string()
      .describe("ISO 8601 date for the entry (e.g., 2026-03-04T12:00:00.000Z)"),
    published: z
      .boolean()
      .optional()
      .default(true)
      .describe("Whether to publish immediately (default true)"),
  },
  async ({ workspaceId, title, content, date, published }) => {
    const changelog = await client.createChangelog({
      workspaceId,
      title,
      content,
      date,
      published,
    });
    return {
      content: [
        {
          type: "text" as const,
          text: `Changelog created: ${changelog.id} — "${changelog.title}"`,
        },
      ],
    };
  }
);

server.tool(
  "update_changelog",
  "Update an existing changelog entry.",
  {
    changelogId: z.string().describe("The changelog entry ID to update"),
    title: z.string().optional().describe("New title"),
    content: z.string().optional().describe("New content"),
    published: z.boolean().optional().describe("Published state"),
  },
  async ({ changelogId, title, content, published }) => {
    const updates: Record<string, unknown> = {};
    if (title !== undefined) updates.title = title;
    if (content !== undefined) updates.content = content;
    if (published !== undefined) updates.published = published;
    const changelog = await client.updateChangelog(changelogId, updates);
    return {
      content: [
        {
          type: "text" as const,
          text: `Changelog ${changelog.id} updated — "${changelog.title}"`,
        },
      ],
    };
  }
);

server.tool(
  "delete_changelog",
  "Delete a changelog entry.",
  {
    changelogId: z.string().describe("The changelog entry ID to delete"),
  },
  async ({ changelogId }) => {
    await client.deleteChangelog(changelogId);
    return {
      content: [
        {
          type: "text" as const,
          text: `Changelog ${changelogId} deleted.`,
        },
      ],
    };
  }
);

// ── Docs: Article Tools ───────────────────────────────────

server.tool(
  "list_doc_articles",
  "List published doc articles for a workspace. Optionally filter by group.",
  {
    workspaceId: z.string().describe("The workspace ID"),
    groupId: z.string().optional().describe("Filter by group ID"),
    language: z.string().optional().describe("Language code"),
    skip: z.number().optional().describe("Number of articles to skip"),
    take: z
      .number()
      .max(100)
      .optional()
      .describe("Max articles to return (max 100)"),
  },
  async ({ workspaceId, groupId, language, skip, take }) => {
    const articles = await client.listDocArticles(workspaceId, {
      groupId,
      language,
      skip,
      take,
    });
    const summary = articles.map((a) => ({
      id: a.id,
      title: a.title,
      summary: a.summary,
      published: a.published,
      archived: a.archived,
      groupId: a.helpCenterGroupId,
      urlName: a.urlName,
      updatedAt: a.updatedAt,
    }));
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(summary, null, 2),
        },
      ],
    };
  }
);

server.tool(
  "get_doc_article",
  "Get a published doc article by ID, including its full content.",
  {
    workspaceId: z.string().describe("The workspace ID"),
    articleId: z.string().describe("The article ID"),
    language: z.string().optional().describe("Language code"),
  },
  async ({ workspaceId, articleId, language }) => {
    const article = await client.getDocArticle(workspaceId, articleId, language);
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(article, null, 2),
        },
      ],
    };
  }
);

server.tool(
  "create_doc_article",
  "Create a new docs article. Content supports markdown (headings, lists, etc.).",
  {
    title: z.string().min(1).describe("Article title"),
    content: z.string().min(1).describe("Article content (Markdown)"),
    groupId: z.string().min(1).describe("Group ID to place the article in"),
    summary: z.string().optional().describe("Short summary of the article"),
    published: z
      .boolean()
      .optional()
      .default(false)
      .describe("Whether to publish immediately (default false)"),
    language: z.string().optional().describe("Language code"),
  },
  async ({ title, content, summary, published, groupId, language }) => {
    const article = await client.createDocArticle({
      title,
      content,
      groupId,
      summary,
      published,
      language,
    });
    return {
      content: [
        {
          type: "text" as const,
          text: `Article created: ${article.id} — "${article.title}" (published: ${article.published})`,
        },
      ],
    };
  }
);

server.tool(
  "update_doc_article",
  "Update a docs article by ID. Can change title, content, summary, published/archived state.",
  {
    articleId: z.string().describe("The article ID to update"),
    title: z.string().min(1).optional().describe("New title"),
    content: z.string().min(1).optional().describe("New content (Markdown)"),
    summary: z.string().optional().describe("New summary"),
    published: z.boolean().optional().describe("Published state"),
    archived: z.boolean().optional().describe("Archived state"),
    showOnHomePage: z.boolean().optional().describe("Show on home page"),
  },
  async ({ articleId, title, content, summary, published, archived, showOnHomePage }) => {
    const updates: Record<string, unknown> = {};
    if (title !== undefined) updates.title = title;
    if (content !== undefined) updates.content = content;
    if (summary !== undefined) updates.summary = summary;
    if (published !== undefined) updates.published = published;
    if (archived !== undefined) updates.archived = archived;
    if (showOnHomePage !== undefined) updates.showOnHomePage = showOnHomePage;
    const article = await client.updateDocArticle(articleId, updates);
    return {
      content: [
        {
          type: "text" as const,
          text: `Article ${article.id} updated — "${article.title}"`,
        },
      ],
    };
  }
);

server.tool(
  "delete_doc_article",
  "Delete a docs article by ID.",
  {
    articleId: z.string().describe("The article ID to delete"),
  },
  async ({ articleId }) => {
    await client.deleteDocArticle(articleId);
    return {
      content: [
        {
          type: "text" as const,
          text: `Article ${articleId} deleted.`,
        },
      ],
    };
  }
);

// ── Docs: Group Tools ─────────────────────────────────────

server.tool(
  "create_doc_group",
  "Create a new docs group to organize articles.",
  {
    name: z.string().min(1).describe("Group name"),
  },
  async ({ name }) => {
    const group = await client.createDocGroup(name);
    return {
      content: [
        {
          type: "text" as const,
          text: `Group created: ${group.id} — "${group.name}"`,
        },
      ],
    };
  }
);

server.tool(
  "update_doc_group",
  "Update a docs group name or order.",
  {
    groupId: z.string().describe("The group ID to update"),
    name: z.string().min(1).optional().describe("New group name"),
    order: z.number().optional().describe("New display order"),
  },
  async ({ groupId, name, order }) => {
    const updates: Record<string, unknown> = {};
    if (name !== undefined) updates.name = name;
    if (order !== undefined) updates.order = order;
    const group = await client.updateDocGroup(groupId, updates);
    return {
      content: [
        {
          type: "text" as const,
          text: `Group ${group.id} updated — "${group.name}"`,
        },
      ],
    };
  }
);

server.tool(
  "delete_doc_group",
  "Delete a docs group. Articles in the group will be ungrouped.",
  {
    groupId: z.string().describe("The group ID to delete"),
  },
  async ({ groupId }) => {
    await client.deleteDocGroup(groupId);
    return {
      content: [
        {
          type: "text" as const,
          text: `Group ${groupId} deleted. Articles have been ungrouped.`,
        },
      ],
    };
  }
);

server.tool(
  "move_articles_to_group",
  "Move one or more articles to a group, or pass null groupId to ungroup them.",
  {
    articleIds: z
      .array(z.string().min(1))
      .min(1)
      .describe("Article IDs to move"),
    groupId: z
      .string()
      .nullable()
      .describe("Target group ID, or null to ungroup"),
  },
  async ({ articleIds, groupId }) => {
    const result = await client.moveArticlesToGroup(articleIds, groupId);
    return {
      content: [
        {
          type: "text" as const,
          text: `Moved ${result.updatedCount} article(s) to ${groupId ?? "no group"}.`,
        },
      ],
    };
  }
);

// ── Start ──────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
