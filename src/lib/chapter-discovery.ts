import { specialChapters } from '../../services/special-stones/src/catalog.mjs';
import { approvedSearchPaths } from './approved-search-paths';
import { stones } from './content';

// Link only exact, published and explicitly search-approved public pages.
const approved = new Set(approvedSearchPaths);
const publicStones = new Map(
  stones
    .filter((stone) => approved.has(`stones/${stone.slug}/`))
    .map((stone) => [stone.slug, stone]),
);
const chapters = specialChapters.filter(
  (chapter) =>
    chapter.sellable && approved.has(`special-stones/${chapter.id}/`),
);

export function stonesForChapter(chapterId: string) {
  const chapter = chapters.find((entry) => entry.id === chapterId);
  const slugs = new Set(chapter?.preview.map((gem) => gem.slug));
  return [...slugs].flatMap((slug) => {
    const stone = publicStones.get(slug);
    return stone ? [stone] : [];
  });
}

export function chaptersForStone(slug: string) {
  if (!publicStones.has(slug)) return [];
  return chapters.filter((chapter) =>
    chapter.preview.some((gem) => gem.slug === slug),
  );
}
