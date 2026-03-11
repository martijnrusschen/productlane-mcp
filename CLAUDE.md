# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

MCP server that exposes the ProductLane API (threads, contacts, changelogs) as tools for AI assistants. Uses stdio transport via `@modelcontextprotocol/sdk`.

## Commands

```bash
npm run build   # Compile TypeScript (tsc)
npm run dev     # Run directly with tsx (no build needed)
npm start       # Run compiled dist/index.js
```

Requires `PRODUCTLANE_API_KEY` environment variable.

## Architecture

Two source files in `src/`:

- **`index.ts`** — MCP server setup. Registers all tools (19 total) with Zod schemas and connects via `StdioServerTransport`. Each tool handler calls the client and formats the response as MCP text content.
- **`productlane-client.ts`** — HTTP client wrapping the ProductLane REST API (`https://productlane.com/api/v1`). Handles auth via Bearer token, JSON serialization, and error handling. Also defines all TypeScript interfaces (`Thread`, `Contact`, `Changelog`, `DocArticle`, `DocGroup`).

ESM project (`"type": "module"`) — all imports use `.js` extensions.

## ProductLane API Quirks

- `?includeConversation=true` on thread GET may 500 for threads with API-sent replies (reported 2026-03-04). The client tries with it enabled and falls back without it.
- Thread state does not directly control inbox tab placement — determined by multiple factors including state, snooze timing, and workspace settings.
- Plain-text newlines in reply content are auto-converted to `<br>` tags. If content already contains HTML tags, it's sent as-is.
