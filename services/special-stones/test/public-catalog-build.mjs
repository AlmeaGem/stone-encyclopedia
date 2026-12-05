import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { specialChapters } from '../src/catalog.mjs';
const root = 'dist';
const read = (p) => readFileSync(join(root, p), 'utf8');
const index = read('index.html'),
  hub = read('premium/index.html'),
  catalog = read('special-stones/index.html'),
  chapter = read('special-stones/chapter-one/index.html');
assert.match(index, /premium\//);
assert.match(hub, /スペシャルストーン/);
assert.match(hub, /パーソナル診断/);
assert.match(hub, /占い\/四柱推命/);
assert.match(hub, /どこよりも詳しい四柱推命レポート/);
assert.match(hub, /人生計画や相性占いも、これ一つで♡/);
assert.match(hub, /組み合わせたら最強かも/);
assert.match(hub, /天然石7種類を厳選/);
assert.match(catalog, /chapter-one\//);
assert.match(catalog, /記事一覧/);
assert.match(catalog, /MORE STORIES TO COME/);
assert.match(catalog, /180/);
assert.doesNotMatch(catalog, /(?:150|580)円/);
assert.match(chapter, /この先で明かされる、宝石の秘密/);
assert.doesNotMatch(chapter, /\/members\/\?view=store/);
const fifth = read('special-stones/chapter-five/index.html');
assert.match(catalog, /chapter-five\//);
assert.match(fifth, /奇跡を呼び込む/);
assert.match(fifth, /世界三大ヒーリングストーン/);
assert.match(fifth, /カイヤナイト/);
assert.match(fifth, /ハーキマーダイヤモンド/);
assert.match(fifth, /登場する宝石を見る/);
assert.doesNotMatch(fifth, /\/members\/\?view=store/);
assert.ok(existsSync(join(root, 'special-stones/05_chapter_miracle.svg')));
const sixth = read('special-stones/chapter-six/index.html');
assert.match(catalog, /chapter-six\//);
assert.match(sixth, /見えない邪気を払い/);
assert.match(sixth, /ブラックダイヤモンド/);
assert.match(sixth, /protection-shield\.svg/);
assert.doesNotMatch(sixth, /破邪と守護のイメージ/);
assert.ok(existsSync(join(root, 'special-stones/protection-eye.svg')));
assert.match(sixth, /五つの守り方/);
assert.doesNotMatch(sixth, /\/members\/\?view=store/);
assert.ok(existsSync(join(root, 'special-stones/06_chapter_protection.svg')));
for (const slug of ['one', 'two', 'three', 'four', 'five', 'six', 'seven']) {
  const html = read('special-stones/chapter-' + slug + '/index.html');
  assert.equal((html.match(/本編の内容を見る/g) || []).length, 1);
  assert.match(html, /180円/);
  assert.match(html, /620円/);
  assert.doesNotMatch(html, /(?:150|580)円/);
}
// Keep all original gallery entries and the new editorial panels in each refreshed preview.
for (const chapter of specialChapters.slice(0, 6)) {
  const html = read('special-stones/' + chapter.id + '/index.html');
  assert.match(html, /chapter-editorial/);
  assert.match(html, /editorial-group-title/);
  assert.doesNotMatch(html, /画像準備中/);
  const rendered = Array.from(
    html.matchAll(/data-preview-gem="([^"]+)"/g),
    (m) => m[1],
  );
  assert.deepEqual(rendered.sort(), chapter.preview.map((g) => g.slug).sort());
  assert.doesNotMatch(html, /\/members\/\?view=store/);
}
const seventh = read('special-stones/chapter-seven/index.html');
assert.match(catalog, /chapter-seven\//);
assert.match(seventh, /水晶に封じられた/);
assert.match(seventh, /天賦の造形美/);
assert.match(seventh, /クォーツインクォーツ/);
assert.match(seventh, /スタールチルクォーツ/);
assert.match(seventh, /五つの鑑賞カテゴリー/);
assert.match(seventh, /quartz-growth\.svg/);
assert.match(seventh, /quartz-time\.svg/);
assert.doesNotMatch(seventh, /\/members\/\?view=store/);
assert.ok(existsSync(join(root, 'special-stones/07_chapter_quartz.svg')));
const eighth = read('special-stones/chapter-eight/index.html');
assert.match(catalog, /chapter-eight\//);
assert.match(eighth, /美しさは、意志になる/);
assert.match(eighth, /十四の宝石、十四の美意識/);
assert.match(eighth, /ピンクダイヤモンド/);
assert.match(eighth, /レッドスピネル/);
assert.match(eighth, /パール/);
assert.match(eighth, /180円/);
assert.match(eighth, /620円/);
assert.doesNotMatch(eighth, /(?:150|580)円/);
assert.equal((eighth.match(/本編の内容を見る/g) || []).length, 1);
assert.doesNotMatch(eighth, /\/members\/\?view=store/);
const ninth = read('special-stones/chapter-nine/index.html');
assert.match(catalog, /chapter-nine\//);
assert.match(ninth, /十四の宝石、六つの繁栄/);
assert.match(ninth, /ツァボライト/);
assert.match(ninth, /180円/);
assert.match(ninth, /620円/);
assert.doesNotMatch(ninth, /(?:150|580)円/);
assert.doesNotMatch(ninth, /\/members\/\?view=store/);
for (const chapter of specialChapters) {
  const html = read('special-stones/' + chapter.id + '/index.html');
  assert.match(html, /id="chapter-gallery"/);
  assert.match(html, /登場する宝石を見る/);
  assert.match(html, /本編の販売は準備中です。/);
  assert.match(html, /スペシャルストーンの章移動/);
  assert.match(html, /章移動/);
  assert.deepEqual(
    Array.from(html.matchAll(/data-feature="([^"]+)"/g), (m) => m[1]),
    Array.from({ length: 10 }, (_, i) => String(i + 1).padStart(2, '0')),
  );
  assert.doesNotMatch(
    html,
    /無料で内容を見る|この章の内容を見る|無料紹介をお楽しみください/,
  );
  assert.doesNotMatch(html, /\/members\/\?view=store/);
}
const tenth = read('special-stones/chapter-ten/index.html');
assert.match(catalog, /chapter-ten\//);
assert.match(tenth, /十二の宝石、内なる光/);
assert.match(tenth, /フェナカイト/);
assert.match(tenth, /ペタライト/);
const requiredChapterTenArt = [
  '10_chapter_awakening.jpg',
  'ch10-scolecite.webp',
  'ch10-natrolite.webp',
  'ch10-euclase.webp',
  'ch10-hambergite.webp',
  'ch10-goshenite.webp',
];
const missingChapterTenArt = requiredChapterTenArt.filter(
  (name) => !existsSync(join(root, 'special-stones', name)),
);
assert.deepEqual(
  missingChapterTenArt,
  [],
  'Chapter X artwork missing: ' + missingChapterTenArt.join(', '),
);
assert.doesNotMatch(tenth, /画像準備中|表紙準備中/);
assert.equal(
  Array.from(tenth.matchAll(/data-preview-gem="([^"]+)"/g)).length,
  12,
);
assert.ok(existsSync(join(root, 'special-stones/10_chapter_awakening.jpg')));
const eleventh = read('special-stones/chapter-eleven/index.html');
assert.match(catalog, /chapter-eleven\//);
assert.match(eleventh, /夜と昼の魔法石/);
assert.match(eleventh, /運命を照らす、ふたつの光の秘宝/);
assert.match(eleventh, /二十五の魔法石、三つの系譜/);
assert.match(eleventh, /CELESTIAL ATLAS/);
assert.equal(
  Array.from(eleventh.matchAll(/data-preview-gem="([^"]+)"/g)).length,
  25,
);
const requiredChapterElevenArt = [
  '11_chapter_celestial.jpg',
  'ch11-relic-lunar.webp',
  'ch11-relic-solar.webp',
  'ch11-relic-eclipse.webp',
  'ch11-blue-schiller-moonstone.webp',
  'ch11-peach-moonstone.webp',
  'ch11-orange-moonstone.webp',
  'ch11-green-moonstone.webp',
  'ch11-gray-moonstone.webp',
  'ch11-black-moonstone.webp',
  'ch11-brown-moonstone.webp',
  'ch11-rainbow-moonstone.webp',
  'ch11-cat-eye-moonstone.webp',
  'ch11-star-moonstone.webp',
  'ch11-orange-sunstone.webp',
  'ch11-golden-sunstone.webp',
  'ch11-red-sunstone.webp',
  'ch11-pink-sunstone.webp',
  'ch11-green-sunstone.webp',
  'ch11-blue-green-sunstone.webp',
  'ch11-colorless-sunstone.webp',
  'ch11-bicolor-sunstone.webp',
  'ch11-sun-moonstone.webp',
  'ch11-spectrolite.webp',
  'ch11-rainbow-lattice-sunstone.webp',
];
const missingChapterElevenArt = requiredChapterElevenArt.filter(
  (name) => !existsSync(join(root, 'special-stones', name)),
);
assert.deepEqual(
  missingChapterElevenArt,
  [],
  'Chapter XI artwork missing: ' + missingChapterElevenArt.join(', '),
);
assert.doesNotMatch(eleventh, /画像準備中|表紙準備中/);
assert.equal(
  specialChapters.find((c) => c.id === 'chapter-eleven').sellable,
  false,
);
const twelfth = read('special-stones/chapter-twelve/index.html');
assert.match(catalog, /chapter-twelve\//);
assert.match(twelfth, /女神と宝石/);
assert.match(twelfth, /十五の宝石、三つの宝冠/);
assert.equal(
  Array.from(twelfth.matchAll(/data-preview-gem="([^"]+)"/g)).length,
  15,
);
assert.ok(existsSync(join(root, 'special-stones/12_chapter_goddesses.jpg')));
assert.doesNotMatch(twelfth, /画像準備中|表紙準備中/);
assert.equal(
  specialChapters.find((c) => c.id === 'chapter-twelve').sellable,
  false,
);
function walk(p) {
  for (const e of readdirSync(p, { withFileTypes: true })) {
    const v = join(p, e.name);
    if (e.isDirectory()) walk(v);
    else
      assert.doesNotMatch(
        e.name,
        /^(02_paid_article\.md|02_sapphire\.png|03_ruby\.png|04_emerald\.png)$/,
      );
  }
}
walk(root);
console.log(
  'Premium public navigation and private asset exclusion checks passed',
);
