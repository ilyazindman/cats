import { createClient } from '@supabase/supabase-js';

export default async function cleanup(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const { VITE_SUPABASE_URL, SUPABASE_SECRET_KEY, CRON_SECRET } = process.env;
  if (!CRON_SECRET || req.headers.authorization !== `Bearer ${CRON_SECRET}`) {
    res.statusCode = 401;
    res.end(JSON.stringify({ error: 'Unauthorized.' }));
    return;
  }
  try {
    const db = createClient(VITE_SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
    const bucket = db.storage.from('cat-staging');
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    let removed = 0;
    for (let offset = 0; ; offset += 100) {
      const { data: folders, error } = await bucket.list('', { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
      if (error) throw error;
      // Read the entire folder before removing objects so pagination offsets stay valid.
      for (const folder of folders) {
        const expired = [];
        for (let skip = 0; ; skip += 100) {
          const { data: files, error } = await bucket.list(folder.name, {
            limit: 100, offset: skip, sortBy: { column: 'name', order: 'asc' },
          });
          if (error) throw error;
          expired.push(...files.filter((file) => file.id && Date.parse(file.created_at) < cutoff)
            .map((file) => `${folder.name}/${file.name}`));
          if (files.length < 100) break;
        }
        for (let index = 0; index < expired.length; index += 100) {
          const { data, error } = await bucket.remove(expired.slice(index, index + 100));
          if (error) throw error;
          removed += data.length;
        }
      }
      // Removal can shrink the root listing. Resume on the next daily run if the page was full.
      if (folders.length < 100 || removed > 0) break;
    }
    res.end(JSON.stringify({ removed }));
  } catch (error) {
    console.error('Staging cleanup failed', error.message);
    res.statusCode = 500;
    res.end(JSON.stringify({ error: 'Staging cleanup failed.' }));
  }
}
