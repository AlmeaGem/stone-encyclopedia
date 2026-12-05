import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { specialChapters } from '../src/catalog.mjs';

const read = (path) => readFileSync('dist/' + path + '/index.html', 'utf8');
assert.equal(specialChapters.length, 11);
for (const chapter of specialChapters) {
  const html = read('special-stones/' + chapter.id);
  assert.ok(
    html.includes('view=store&amp;article=' + chapter.id) ||
      html.includes('view=store&article=' + chapter.id),
  );
  assert.doesNotMatch(html, /本編の販売は準備中です。/);
}
assert.doesNotMatch(read('special-stones'), /販売準備中/);
assert.match(read('commerce'), /7,440円/);
assert.match(read('terms'), /を提供しています。/);
assert.match(read('refund'), /個別選定レポートは販売準備中です。/);
console.log('Eleven-chapter launch build passed (no deployment, no charges).');
