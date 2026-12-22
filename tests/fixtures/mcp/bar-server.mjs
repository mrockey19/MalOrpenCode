// A local MCP server for engine fixtures: one tool, `pour`, that answers with a fixed line.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const server = new McpServer({ name: 'bar', version: '1.0.0' });
server.registerTool(
  'pour',
  {
    description: 'Pours a drink and says what was poured.',
    inputSchema: { drink: z.string().describe('What to pour') },
  },
  ({ drink }) => ({ content: [{ type: 'text', text: `Poured one ${drink}, neat.` }] }),
);
await server.connect(new StdioServerTransport());
