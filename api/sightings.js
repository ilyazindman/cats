import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const maxOriginal = 20 * 1024 * 1024;
const columns = 'id,latitude,longitude,photo_path,story,created_at,deleted_at';

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  let raw = req.body ? String(req.body) : '';
  if (!req.body) {
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 16384) throw new HttpError(413, 'Request is too large.');
    }
  }
  try {
    const body = JSON.parse(raw);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {
    // Return the same validation error for invalid JSON and invalid shapes.
  }
  throw new HttpError(400, 'Send a JSON object.');
}

async function publish(db, user, body) {
  const { id, latitude, longitude, story = '' } = body;
  if (typeof id !== 'string' || !uuid.test(id) ||
      !Number.isFinite(latitude) || Math.abs(latitude) > 85 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
      typeof story !== 'string' || story.length > 2000) {
    throw new HttpError(400, 'Choose a valid map location and keep the story under 2,000 characters.');
  }
  const { data: existing, error: lookupError } = await db.from('sightings')
    .select('id,uploader_id,deleted_at').eq('id', id).maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) {
    if (existing.uploader_id === user.id && !existing.deleted_at) return { id };
    throw new HttpError(409, 'This upload is no longer available.');
  }

  const staging = db.storage.from('cat-staging');
  const stagedPath = `${user.id}/${id}`;
  const { data: original, error: downloadError } = await staging.download(stagedPath);
  if (downloadError || !original) throw new HttpError(404, 'The staged photo could not be found.');
  if (!original.size || original.size > maxOriginal) throw new HttpError(413, 'Choose a photo under 20 MB.');

  let photo;
  try {
    const image = sharp(Buffer.from(await original.arrayBuffer()), { limitInputPixels: 50_000_000 });
    const { format } = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format)) throw new Error('Unsupported image');
    photo = await image.rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#F9F4E1' }).jpeg({ quality: 78 }).toBuffer();
  } catch {
    throw new HttpError(422, 'Choose a valid JPEG, PNG, or WebP photo up to 50 megapixels.');
  }

  const photos = db.storage.from('cat-photos');
  const photoPath = `${id}/${randomUUID()}.jpg`;
  const { error: uploadError } = await photos.upload(photoPath, photo, { contentType: 'image/jpeg', cacheControl: '60' });
  if (uploadError) throw uploadError;
  const { error: insertError } = await db.from('sightings').insert({
    id, uploader_id: user.id, latitude, longitude, photo_path: photoPath, story: story.trim() || null,
  });
  if (insertError) {
    const { data: saved, error: recheckError } = await db.from('sightings')
      .select('uploader_id,photo_path,deleted_at').eq('id', id).maybeSingle();
    if (!recheckError && saved?.photo_path !== photoPath) {
      const { error } = await photos.remove([photoPath]);
      if (error) console.error('Unused public photo cleanup failed', error.message);
    }
    if (saved?.uploader_id !== user.id || saved.deleted_at) throw insertError;
  }
  const { error: cleanupError } = await staging.remove([stagedPath]);
  if (cleanupError) console.error('Staging cleanup failed', cleanupError.message);
  return { id };
}

async function remove(db, user, owner, id) {
  if (typeof id !== 'string' || !uuid.test(id)) throw new HttpError(400, 'Choose a sighting to delete.');
  let query = db.from('sightings').update({ deleted_at: new Date().toISOString() }).eq('id', id);
  if (!owner) query = query.eq('uploader_id', user.id);
  const { data, error } = await query.select('photo_path').maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, 'This sighting is unavailable.');
  const { error: removeError } = await db.storage.from('cat-photos').remove([data.photo_path]);
  if (removeError) throw new HttpError(503, 'The sighting is hidden. Retry to finish deleting its photo.');
  // Keep a tombstone so a replay of an earlier publish cannot bring the sighting back.
  const { error: finishError } = await db.from('sightings')
    .update({ story: null, latitude: 0, longitude: 0, photo_path: `deleted/${id}` }).eq('id', id);
  if (finishError) throw finishError;
  return { id };
}

export default async function sightings(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  try {
    const { VITE_SUPABASE_URL, SUPABASE_SECRET_KEY, OWNER_USER_ID } = process.env;
    if (!VITE_SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new HttpError(503, 'Supabase publishing is not configured.');
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
    if (!token) throw new HttpError(401, 'Sign in to continue.');
    const db = createClient(VITE_SUPABASE_URL, SUPABASE_SECRET_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error } = await db.auth.getUser(token);
    if (error || !user || user.is_anonymous || !user.email_confirmed_at) {
      throw new HttpError(401, 'Sign in with your invited email.');
    }
    const owner = user.id === OWNER_USER_ID;
    const url = new URL(req.url, 'http://localhost');
    let result;
    if (req.method === 'GET') {
      const scope = url.searchParams.get('scope');
      if (scope === 'role') result = { owner };
      else {
        if (scope === 'moderation' && !owner) throw new HttpError(403, 'This page is for the site owner.');
        const page = Number(url.searchParams.get('page') ?? 0);
        if (!Number.isSafeInteger(page) || page < 0 || page > 100000) throw new HttpError(400, 'Invalid page.');
        let query = db.from('sightings').select(columns).not('photo_path', 'like', 'deleted/%')
          .order('created_at', { ascending: false }).order('id', { ascending: false }).range(page * 30, page * 30 + 30);
        if (scope !== 'moderation') query = query.eq('uploader_id', user.id);
        const { data, error: listError } = await query;
        if (listError) throw listError;
        result = { items: data.slice(0, 30), more: data.length > 30 };
      }
    } else if (req.method === 'POST') result = await publish(db, user, await readBody(req));
    else if (req.method === 'DELETE') result = await remove(db, user, owner, (await readBody(req)).id);
    else {
      res.setHeader('Allow', 'GET, POST, DELETE');
      throw new HttpError(405, 'Method unavailable.');
    }
    res.statusCode = 200;
    res.end(JSON.stringify(result));
  } catch (error) {
    if (!(error instanceof HttpError)) console.error('Sightings request failed', error.message);
    res.statusCode = error instanceof HttpError ? error.status : 500;
    res.end(JSON.stringify({ error: error instanceof HttpError ? error.message : 'Something went wrong. Try again.' }));
  }
}
