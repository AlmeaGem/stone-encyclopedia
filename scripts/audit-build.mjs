import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
const stones = JSON.parse(
  await readFile('src/content/stones.json', 'utf8'),
).filter((s) => s.status === 'published');
const index = await readFile('dist/stones/index.html', 'utf8');
if (stones.length !== 212) throw new Error('212項目すべてを公開してください');
const slugs = new Set();
for (const s of stones) {
  if (slugs.has(s.slug)) throw new Error('URLが重複しています');
  slugs.add(s.slug);
  const html = await readFile(`dist/stones/${s.slug}/index.html`, 'utf8');
  for (const token of [
    'rel="canonical"',
    'application/ld+json',
    'og:title',
    s.name,
    '鉱物・物理的な情報',
    '伝承',
  ])
    if (!html.includes(token)) throw new Error(`${s.id} lacks ${token}`);
  for (const internal of [
    '出典・確認状況',
    '出典確認状況',
    '移行資料',
    s.reviewNote,
  ].filter(Boolean))
    if (html.includes(internal))
      throw new Error(`${s.id} exposes internal review notes`);
  if (!index.includes(s.slug)) throw new Error('一覧に含まれない石があります');
}
async function files(dir) {
  return (
    await Promise.all(
      (await readdir(dir)).map(async (f) => {
        const p = join(dir, f);
        return (await stat(p)).isDirectory() ? files(p) : [p];
      }),
    )
  ).flat();
}
const output = await files('dist');
const draftPrototype = JSON.parse(
  await readFile('prototype/diagnosis-v3/draft-data.json', 'utf8'),
);
const privateWishIds = draftPrototype.branches.flatMap((branch) =>
  branch.items.map((item) => item.id),
);
if (privateWishIds.length !== 99 || new Set(privateWishIds).size !== 99)
  throw new Error('Private prototype must have exactly 99 distinct draft IDs');
for (const file of output) {
  if (/prototype|draft-data/i.test(file))
    throw new Error(`${file} exposes private prototype assets`);
  if (/\.(html|js|json|xml|txt)$/.test(file)) {
    const text = await readFile(file, 'utf8');
    if (
      text.includes('PRIVATE PROTOTYPE') ||
      text.includes('BEST7_TRIAL_NOT_APPROVED') ||
      privateWishIds.some((id) => text.includes(id))
    )
      throw new Error(`${file} exposes private prototype data`);
  }
}
const restrictedReferenceUrls = new Set(
  stones.flatMap((s) =>
    s.sources
      .filter((r) => r.publication === 'internal' && r.url)
      .map((r) => r.url),
  ),
);
for (const file of output.filter((p) => /\.(html|js|json|xml|txt)$/.test(p))) {
  const text = await readFile(file, 'utf8');
  for (const url of restrictedReferenceUrls)
    if (text.includes(url))
      throw new Error(`${file} exposes a restricted reference URL`);
}

for (const p of output) {
  if (/\.(html|js|json)$/.test(p)) {
    const published = await readFile(p, 'utf8');
    // Approved reader prose is byte-checked at build time and covered by the
    // full-text E2E audit. Keep heuristic wording checks on legacy surfaces;
    // approved s125/s173 intentionally contain 「として紹介します」.
    const editorialText = published.replace(
      /<p\b[^>]*class="[^"]*manuscript-paragraph[^"]*"[^>]*>[\s\S]*?<\/p>/g,
      '',
    );
    if (
      /という表現が適切|編集提案|編集上の提案|書籍では|今回の調査では|として紹介します|として説明できます|掲載テーマ|既存の象徴/u.test(
        editorialText,
      )
    )
      throw new Error(`${p} contains reader-inappropriate editorial copy`);
    if (p.includes('public-stone-copy'))
      throw new Error('公開文の比較用原稿が配信されています');
  }

  if (p.endsWith('.html')) {
    const html = await readFile(p, 'utf8');
    if (
      /編集ガイド|表示確認|移行資料|移行元|掲載ID順|公開ビルド|管理者が/.test(
        html,
      )
    )
      throw new Error(`${p} contains production-only copy`);
  }
  if (
    /(?:admin-server|candidates|\.editor|password|stone_catalog\.json)/.test(p)
  )
    throw new Error('非公開ファイルが出力されています');
  if (p.endsWith('.html')) {
    const html = await readFile(p, 'utf8');
    // A provider name in this exact privacy-policy text node is a disclosure,
    // not a client dependency. No URLs, credentials, attributes or scripts
    // are exempted, and the exception is restricted to the privacy page.
    const auditedHtml =
      p === join('dist', 'privacy', 'index.html')
        ? html.replace(
            '<span>会員認証・データ管理にはSupabase、サイト配信にはCloudflare、決済にはStripeを利用する予定です。</span>',
            '',
          )
        : html;
    if (
      /supabase|amule-private|api\.openai|stripe\.com\/v3|data-report-result/i.test(
        auditedHtml,
      )
    )
      throw new Error(`${p}: 管理システム・有料結果への依存が検出されました`);
  }
}
console.log(
  `Build audit: ${stones.length} static stone pages, unique URLs, SEO and private-file isolation OK (${output.length} files)`,
);

const prefix = (process.env.BASE_PATH || '/').replace(/\/?$/, '/');
if (prefix !== '/') {
  for (const file of output.filter((p) => p.endsWith('.html'))) {
    const html = await readFile(file, 'utf8');
    for (const [, url] of html.matchAll(/(?:href|src)="(\/[^"\s]*)"/g)) {
      if (!url.startsWith(prefix))
        throw new Error(`Subpath deployment has a broken URL: ${url}`);
    }
  }
  console.log('Subpath URL audit OK: ' + prefix);
}

for (const file of output.filter((p) => p.endsWith('.html'))) {
  const html = await readFile(file, 'utf8');
  for (const [, attrs] of html.matchAll(
    /<script([^>]*)>([\s\S]*?)<\/script>/g,
  )) {
    if (!attrs.includes('application/ld+json') && !attrs.includes('src='))
      throw new Error(`Inline executable script violates public CSP: ${file}`);
  }
}
console.log(
  'CSP audit: all executable scripts are external first-party assets',
);

const allowedImages = new Set(
  JSON.parse(await readFile('src/content/images.json', 'utf8')).map(
    (image) => 'dist' + image.localPath,
  ),
);
const publicImages = JSON.parse(
  await readFile('.astro/public-images.json', 'utf8'),
);
if (publicImages.length !== allowedImages.size)
  throw Error('Public image provenance count differs from approved images');
for (const image of publicImages) {
  const file = 'dist' + image.localPath;
  if (!allowedImages.has(file)) throw Error('Unapproved public image: ' + file);
  const bytes = await readFile(file);
  const hash = createHash('sha256').update(bytes).digest('hex');
  const metadata = await sharp(bytes).metadata();
  if (
    hash !== image.publicSha256 ||
    metadata.width !== image.width ||
    metadata.height !== image.height ||
    Math.max(metadata.width, metadata.height) > 960
  )
    throw Error('Public image integrity or size mismatch: ' + file);
}
if (
  output.some((file) =>
    /(?:approved-images|watermark-preview|public-images\.json|watermark-manifest)/.test(
      file,
    ),
  )
)
  throw Error(
    'Source images or private image provenance entered public output',
  );
console.log(
  'Public image audit: approved derivatives only, SHA256 and 960px limit OK',
);
for (const file of output.filter((p) => p.startsWith('dist/images/')))
  if (!allowedImages.has(file))
    throw new Error('Unselected image entered public output: ' + file);

// App icons must stay inside the deployment base and use the current artwork revision.
const iconHash = createHash('sha256');
for (const file of [
  'favicon.ico',
  'favicon-32.png',
  'favicon-48.png',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
]) {
  iconHash.update(file + '\0');
  iconHash.update(await readFile('dist/' + file));
}
const iconVersion = iconHash.digest('hex').slice(0, 16);
const manifest = JSON.parse(await readFile('dist/site.webmanifest', 'utf8'));
for (const field of ['id', 'scope', 'start_url']) {
  if (manifest[field] !== prefix)
    throw new Error(`Manifest ${field} escapes deployment base`);
}
for (const size of [192, 512]) {
  if (
    !manifest.icons.some(
      (icon) =>
        icon.src === `${prefix}icon-${size}.png?v=${iconVersion}` &&
        icon.sizes === `${size}x${size}` &&
        icon.purpose === 'any',
    )
  )
    throw new Error(`Manifest lacks supplied ${size}px icon`);
}
for (const file of output.filter((p) => p.endsWith('.html'))) {
  const html = await readFile(file, 'utf8');
  for (const asset of [
    'apple-touch-icon.png',
    'favicon.ico',
    'site.webmanifest',
  ]) {
    if (!html.includes(`href="${prefix}${asset}?v=${iconVersion}"`))
      throw new Error(`${file} lacks app icon link ${asset}`);
  }
  if (html.includes('favicon.svg'))
    throw new Error(`${file} references the retired text icon`);
}
console.log('App icon and manifest subpath audit OK: ' + prefix);

// Check the chapter seven artwork in the actual publication output.
const chapterSevenHtml = await readFile(
  'dist/special-stones/chapter-seven/index.html',
  'utf8',
);
const catalogPath = 'dist/special-stones/index.html';
const chapterSevenCatalog = await readFile(catalogPath, 'utf8');
const chapterSevenAssets = [
  '07_chapter_quartz_edition2.jpg',
  'ch7-quartz-in-quartz-v2.png',
  'ch7-angel-ladder-quartz-v2.png',
  'ch7-aurora-quartz-v2.png',
  'ch7-agate-in-quartz-v2.png',
  'ch7-stibnite-in-quartz-v2.png',
  'ch7-hematite-in-quartz-v2.png',
  'ch7-dumortierite-in-quartz-v2.png',
  'ch7-ajoite-in-quartz-v2.png',
  'ch7-papagoite-in-quartz-v2.png',
];
for (const name of chapterSevenAssets) {
  const path = 'special-stones/' + name;
  if (!chapterSevenHtml.includes(path))
    throw Error('Chapter seven image reference missing: ' + name);
  const bytes = await readFile('dist/' + path);
  const metadata = await sharp(bytes).metadata();
  const cover = name.endsWith('.jpg');
  if (
    metadata.format !== (cover ? 'jpeg' : 'png') ||
    metadata.width !== (cover ? 900 : 400) ||
    metadata.height !== (cover ? 1200 : 400)
  )
    throw Error('Invalid chapter seven image dimensions or format: ' + name);
  await sharp(bytes).raw().toBuffer();
  if (cover && !chapterSevenCatalog.includes(path))
    throw Error('Chapter seven catalog cover reference missing');
}
const chapterSevenFinalAssets = [
  'trapiche-quartz.png',
  'pyrite-in-quartz.png',
  'hollandite-in-quartz.png',
  'star-rutilated-quartz.png',
  'gilalite-in-quartz.png',
  'fluorite-in-quartz.png',
  'tourmaline-in-quartz.png',
  'epidote-in-quartz.png',
  'actinolite-in-quartz.png',
  'pink-angel-ladder.png',
  'super-seven.png',
  'enhydro-quartz.png',
];
for (const name of chapterSevenFinalAssets) {
  const path = 'special-stones/' + name;
  if (!chapterSevenHtml.includes(path))
    throw Error('Chapter seven final image reference missing: ' + name);
  const bytes = await readFile('dist/' + path);
  const metadata = await sharp(bytes).metadata();
  if (
    metadata.format !== 'png' ||
    !metadata.width ||
    metadata.width !== metadata.height
  )
    throw Error('Invalid chapter seven final image: ' + name);
  await sharp(bytes).raw().toBuffer();
}
if (chapterSevenHtml.includes('画像準備中'))
  throw Error('Chapter seven still contains an image placeholder');
console.log('Chapter seven: all 22 dedicated artwork files decode OK');

// The standalone diagnosis must not be advertised as a membership benefit.
for (const page of [
  'index',
  'diagnosis/index',
  'sample-report/index',
  'premium/index',
]) {
  const html = await readFile('dist/' + page + '.html', 'utf8');
  if (!html.includes('790'))
    throw Error('Missing standalone diagnosis price: ' + page);
  if (html.includes('月3回') || html.includes('会員特典として月'))
    throw Error('Retired diagnosis membership copy: ' + page);
}

// Chapter eight: never ship incomplete artwork or broken image references.
const chapterEightHtml = await readFile(
  'dist/special-stones/chapter-eight/index.html',
  'utf8',
);
const chapterEightAssets = [
  '08_chapter_beauty.jpg',
  'ch8-alexandrite.png',
  'ch8-blue-zircon.png',
  'ch8-chrysoberyl-cats-eye.png',
  'ch8-fire-opal.png',
  'ch8-padparadscha-sapphire.png',
  'ch8-peach-moonstone.png',
  'ch8-pink-diamond.png',
  'ch8-pink-topaz.png',
  'ch8-red-spinel.png',
  'ch8-rhodolite-garnet.png',
];
for (const name of chapterEightAssets) {
  const path = 'special-stones/' + name;
  if (!chapterEightHtml.includes(path))
    throw Error('Chapter eight image reference missing: ' + name);
  const bytes = await readFile('dist/' + path);
  const metadata = await sharp(bytes).metadata();
  const cover = name.endsWith('.jpg');
  if (
    metadata.format !== (cover ? 'jpeg' : 'png') ||
    !metadata.width ||
    !metadata.height ||
    (cover
      ? metadata.width !== 900 || metadata.height !== 1200
      : metadata.width !== metadata.height || metadata.width < 512)
  )
    throw Error('Invalid chapter eight image: ' + name);
  await sharp(bytes).raw().toBuffer();
  if (cover && !chapterSevenCatalog.includes(path))
    throw Error('Chapter eight catalog cover reference missing');
}
if (/画像準備中|表紙準備中/.test(chapterEightHtml))
  throw Error('Chapter eight artwork is incomplete');
console.log('Chapter eight: all dedicated artwork files decode OK');

// Chapter nine must not enter a release with missing gemstone artwork.
const chapterNineHtml = await readFile(
  'dist/special-stones/chapter-nine/index.html',
  'utf8',
);
const chapterNineAssets = [
  '09_chapter_prosperity.jpg',
  'ch9-yellow-sapphire.png',
  'ch9-tsavorite.png',
  'ch9-demantoid-garnet.png',
];
for (const name of chapterNineAssets) {
  const path = 'special-stones/' + name;
  if (!chapterNineHtml.includes(path))
    throw Error('Chapter nine image reference missing: ' + name);
  const bytes = await readFile('dist/' + path);
  const metadata = await sharp(bytes).metadata();
  const cover = name.endsWith('.jpg');
  if (
    metadata.format !== (cover ? 'jpeg' : 'png') ||
    !metadata.width ||
    !metadata.height ||
    (cover
      ? metadata.width !== 900 || metadata.height !== 1200
      : metadata.width !== metadata.height || metadata.width < 512)
  )
    throw Error('Invalid chapter nine image: ' + name);
  await sharp(bytes).raw().toBuffer();
  if (cover && !chapterSevenCatalog.includes(path))
    throw Error('Chapter nine catalog cover reference missing');
}
if (/画像準備中|表紙準備中/.test(chapterNineHtml))
  throw Error('Chapter nine artwork is incomplete');
console.log('Chapter nine: all dedicated artwork files decode OK');
