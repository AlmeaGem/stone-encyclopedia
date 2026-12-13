import { describe, expect, it } from 'vitest';
import { stones } from '../src/lib/content';
import { stoneSearchMetadata } from '../src/lib/stone-search-metadata';

describe('stone-specific search metadata', () => {
  it('uses the published mineral/material text for every stone', () => {
    expect(stones).toHaveLength(212);
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const stone of stones) {
      const metadata = stoneSearchMetadata(stone);
      expect(metadata.title).toContain(stone.name);
      expect(metadata.description).toContain(stone.english);
      expect(metadata.description).toContain(
        stone.mineral.trim().replace(/[。]+$/u, ''),
      );
      expect(metadata.description).toContain('伝承や象徴的な意味');
      expect(metadata.description).not.toMatch(/編集メモ|Codex|未承認/);
      titles.add(metadata.title);
      descriptions.add(metadata.description);
    }
    expect(titles.size).toBe(stones.length);
    expect(descriptions.size).toBe(stones.length);
  });
});
