import type { Stone } from './schema';

/** Reuse the publicly displayed mineral/material description, including caveats. */
export function stoneSearchMetadata(
  stone: Pick<Stone, 'name' | 'english' | 'mineral'>,
) {
  const material = stone.mineral.trim().replace(/[。]+$/u, '');
  return {
    title: `${stone.name}の意味・特徴・選び方`,
    description: `${stone.name}（${stone.english}）の鉱物・素材：${material}。特徴、伝承や象徴的な意味、相性のよい石、選び方と取り扱いを紹介します。`,
  };
}
