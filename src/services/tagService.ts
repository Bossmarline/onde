import { getSupabaseClient } from '@/lib/supabase';
import { notConfiguredResult, ok, type ServiceResult } from './errors';

export const tagService = {
  async attachTags(problemId: string, rawTags: string[]): Promise<ServiceResult<string[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const cleaned = Array.from(
      new Set(
        rawTags
          .map((t) => t.trim().toLowerCase().replace(/^#+/, '').replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, ''))
          .filter((t) => t.length >= 2 && t.length <= 32),
      ),
    ).slice(0, 6);

    if (cleaned.length === 0) return ok([]);

    const attached: string[] = [];
    for (const slug of cleaned) {
      const { data: existing } = await client
        .from('tags')
        .select('id, name')
        .eq('slug', slug)
        .maybeSingle();

      let tagId = existing?.id;
      if (!tagId) {
        const { data: created } = await client
          .from('tags')
          .insert({ name: slug, slug })
          .select('id')
          .maybeSingle();
        tagId = created?.id;
      }

      if (tagId) {
        const { error: linkErr } = await client
          .from('problem_tags')
          .insert({ problem_id: problemId, tag_id: tagId });
        if (!linkErr) attached.push(slug);
      }
    }

    return ok(attached);
  },
};
