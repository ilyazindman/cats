import { createClient } from '@supabase/supabase-js';

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env;
export const supabase = url && key ? createClient(url, key) : null;
export const mapStyle = import.meta.env.VITE_MAP_STYLE_URL ||
  (import.meta.env.VITE_MAPTILER_KEY
    ? `https://api.maptiler.com/maps/streets-v2/style.json?key=${encodeURIComponent(import.meta.env.VITE_MAPTILER_KEY)}`
    : null);

export const samples = [
  {
    id: 'istanbul-cats', latitude: 41.01, longitude: 28.98, image: '/istanbul-cats.jpg',
    label: 'Istanbul, Türkiye', story: 'A moment with the cats of Istanbul.',
    credit: 'Elgaard, CC BY-SA 4.0', license: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Istanbul_cats.jpg',
  },
  {
    id: 'istanbul', latitude: 41.01, longitude: 28.98, image: '/cat-istanbul.jpg',
    label: 'Istanbul, Türkiye', story: 'A cat taking a break in the Fatih district.',
    credit: 'BWV784, CC BY 4.0', license: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Cat_in_Istanbul.jpg',
  },
  {
    id: 'portugal', latitude: 38.72, longitude: -9.14, image: '/cat-portugal.jpg',
    label: 'Portugal', story: 'A tabby demonstrates the art of getting comfortable.',
    credit: 'Alvesgaspar, CC BY-SA 3.0', license: 'https://creativecommons.org/licenses/by-sa/3.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Cat_August_2010-4.jpg',
  },
];

export function photoUrl(sighting) {
  return sighting.image ?? supabase?.storage.from('cat-photos').getPublicUrl(sighting.photo_path).data.publicUrl;
}

export async function listPublished(signal) {
  if (!supabase) return samples;
  const sightings = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from('sightings')
      .select('id,latitude,longitude,photo_path,story,created_at')
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(offset, offset + 499).abortSignal(signal);
    if (error) throw error;
    sightings.push(...data);
    if (data.length < 500) return sightings;
  }
}

export async function api(session, { method = 'GET', query = '', body } = {}) {
  const response = await fetch(`/api/sightings${query}`, {
    method,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error ?? 'Request failed. Try again.');
    error.status = response.status;
    throw error;
  }
  return result;
}
