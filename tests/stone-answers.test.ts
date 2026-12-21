import { describe, expect, it } from 'vitest';
import entries from '../src/content/stone-answers.json';
import { stones } from '../src/lib/content';
import { approvedSearchPaths } from '../src/lib/approved-search-paths';

describe('public stone answers', () => {
  it('uses six existing indexed entries and twelve distinct answers', () => {
    expect(entries).toHaveLength(6);
    const questions = new Set<string>();
    for (const entry of entries) {
      expect(stones.some((stone) => stone.slug === entry.slug)).toBe(true);
      expect(approvedSearchPaths).toContain(`stones/${entry.slug}/`);
      expect(entry.answers).toHaveLength(2);
      for (const answer of entry.answers) {
        expect(answer.answer.length).toBeGreaterThan(30);
        expect(answer.question).toMatch(/？$/u);
        expect(answer.basis).toBeTruthy();
        questions.add(answer.question);
        for (const link of answer.links)
          expect(approvedSearchPaths).toContain(link.path);
        if (answer.source)
          expect(new URL(answer.source.url).hostname).toBe('www.gia.edu');
      }
    }
    expect(questions.size).toBe(12);
  });
});
