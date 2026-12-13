import { describe, expect, it } from 'vitest';
import { specialChapters } from '../services/special-stones/src/catalog.mjs';
import { approvedSearchPaths } from '../src/lib/approved-search-paths';
import {
  stonesForChapter,
  chaptersForStone,
} from '../src/lib/chapter-discovery';

describe('public chapter discovery', () => {
  it('links exact public stone identities in both directions', () => {
    const unique = new Set<string>();
    let links = 0;
    expect(specialChapters).toHaveLength(11);
    for (const chapter of specialChapters) {
      const stones = stonesForChapter(chapter.id);
      expect(stones.length).toBeGreaterThan(0);
      const slugs = new Set(stones.map((stone) => stone.slug));
      expect(slugs.size).toBe(stones.length);
      for (const stone of stones) {
        expect(approvedSearchPaths).toContain(`stones/${stone.slug}/`);
        expect(stone.status).toBe('published');
        const slug = stone.slug;
        const featured = chapter.preview.some((gem) => gem.slug === slug);
        expect(featured).toBe(true);
        const chapterIds = chaptersForStone(slug).map((entry) => entry.id);
        expect(chapterIds).toContain(chapter.id);
        unique.add(stone.slug);
        links++;
      }
    }
    expect(links).toBe(75);
    expect(unique.size).toBe(58);
  });

  it('does not guess aliases or link unpublished destinations', () => {
    expect(stonesForChapter('chapter-twelve')).toEqual([]);
    expect(chaptersForStone('gibeon')).toEqual([]);
    expect(chaptersForStone('not-a-real-stone')).toEqual([]);
    const first = stonesForChapter('chapter-one').map((stone) => stone.slug);
    expect(first).toEqual(['sapphire', 'ruby', 'emerald']);
  });
});
