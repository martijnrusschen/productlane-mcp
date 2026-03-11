# ProductLane MCP Server

An [MCP](https://modelcontextprotocol.io) server for the [ProductLane](https://productlane.com) API. Gives AI assistants access to support threads, contacts, and changelogs.

## Tools

### Threads

| Tool | Description |
|------|-------------|
| `list_threads` | List threads, optionally filtered by state (`NEW`, `PROCESSED`, `COMPLETED`, `SNOOZED`) |
| `get_thread` | Get full details of a thread |
| `reply_to_thread` | Send an email reply to a thread |
| `update_thread` | Update thread state (use `PROCESSED` to move out of Open inbox) |

### Contacts

| Tool | Description |
|------|-------------|
| `get_contact` | Look up a contact by ID |

### Changelogs

| Tool | Description |
|------|-------------|
| `list_changelogs` | List changelog entries for a workspace |
| `create_changelog` | Publish a new changelog entry |
| `update_changelog` | Update an existing changelog entry |
| `delete_changelog` | Delete a changelog entry |

## Setup

### 1. Get a ProductLane API key

Go to your ProductLane workspace settings to generate an API key.

### 2. Configure in Claude Code

Add to your `.mcp.json`:

```json
{
  "mcpServers": {
    "productlane": {
      "command": "node",
      "args": ["/path/to/productlane-mcp/dist/index.js"],
      "env": {
        "PRODUCTLANE_API_KEY": "your-api-key"
      }
    }
  }
}
```

### 3. Build

```bash
npm install
npm run build
```

## Development

```bash
npm run dev    # Run with tsx (no build step)
npm run build  # Compile TypeScript
npm start      # Run compiled output
```

## Known Issues

- `GET /threads/{id}?includeConversation=true` returns 500 on threads that have API-sent replies. The server omits this parameter to avoid failures. (Reported to ProductLane 2026-03-04)
- Thread state `COMPLETED` does not reliably move threads to the Done tab. Use `PROCESSED` instead.
