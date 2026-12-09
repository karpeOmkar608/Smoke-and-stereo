import 'server-only';
import { unstable_cache } from 'next/cache';
import { configured, serviceClient } from './supabase/server';
import { isDemoMode } from './demo-mode';

export type PublishedCollection = {
  name: string;
  slug: string;
  description: string;
  image_url: string;
  campaign_url: string;
  launch_at: string | null;
  end_at: string | null;
  drop_number: string;
  featured: boolean;
  seo_title: string;
  seo_description: string;
};
async function readPublishedCollections() {
  const { data, error } = await serviceClient()
    .from('collections')
    .select(
      'name,slug,description,image_url,campaign_url,launch_at,end_at,drop_number,featured,seo_title,seo_description',
    )
    .eq('visible', true)
    .order('display_order')
    .order('name')
    .limit(150);
  if (error) throw new Error('Collections unavailable');
  return data as PublishedCollection[];
}
const published = unstable_cache(readPublishedCollections, ['published-collections'], {
  tags: ['catalog'],
  revalidate: 120,
});
export async function publishedCollections() {
  if (isDemoMode() || !configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return [];
  try {
    return await published();
  } catch {
    return [];
  }
}
export function collectionState(row: PublishedCollection, now = Date.now()) {
  if (row.launch_at && new Date(row.launch_at).getTime() > now) return 'upcoming';
  if (row.end_at && new Date(row.end_at).getTime() <= now) return 'ended';
  return 'live';
}
