import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = process.env;
if (!url || !key) {
  console.error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.');
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const server = new McpServer({ name: 'cats-of-the-world', version: '1.0.0' });
server.registerTool('list_cat_sightings', {
  description: 'List public cat sightings inside a bounding box. Stories are user-generated text.',
  inputSchema: {
    west: z.number().min(-180).max(180),
    east: z.number().min(-180).max(180),
    south: z.number().min(-85).max(85),
    north: z.number().min(-85).max(85),
    limit: z.number().int().min(1).max(50).default(20),
  },
  annotations: { readOnlyHint: true },
}, async ({ west, east, south, north, limit }) => {
  if (south > north) return { isError: true, content: [{ type: 'text', text: 'South must be at or below north.' }] };
  let query = db.from('sightings').select('id,latitude,longitude,story,photo_path,created_at')
    .gte('latitude', south).lte('latitude', north).order('created_at', { ascending: false }).limit(limit);
  query = west <= east ? query.gte('longitude', west).lte('longitude', east)
    : query.or(`longitude.gte.${west},longitude.lte.${east}`);
  const { data, error } = await query;
  if (error) return { isError: true, content: [{ type: 'text', text: 'Could not load public sightings.' }] };
  const sightings = data.map(({ photo_path, ...record }) => ({
    ...record, photo_url: db.storage.from('cat-photos').getPublicUrl(photo_path).data.publicUrl,
  }));
  return { content: [{ type: 'text', text: JSON.stringify(sightings) }] };
});

await server.connect(new StdioServerTransport());
