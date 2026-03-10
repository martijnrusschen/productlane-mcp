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
  "reply_to_thread",
  "Send a reply to a support thread. The reply is sent as an email to the customer.",
  {
    threadId: z.string().describe("The thread ID to reply to"),
    content: z.string().describe("The reply content (plain text or HTML)"),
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
  "Update a thread's state. Use PROCESSED to move out of the Open inbox after handling. Use NEW to reopen. COMPLETED does NOT reliably move to Done.",
  {
    threadId: z.string().describe("The thread ID to update"),
    state: z
      .enum(["NEW", "PROCESSED", "COMPLETED", "SNOOZED"])
      .describe(
        "New state. Use PROCESSED to mark as handled (moves out of Open inbox)."
      ),
  },
  async ({ threadId, state }) => {
    const thread = await client.updateThread(threadId, { state });
    return {
      content: [
        {
          type: "text" as const,
          text: `Thread ${thread.id} updated to state: ${thread.state}`,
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

// ── Start ──────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
