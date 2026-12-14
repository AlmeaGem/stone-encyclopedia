import type { z } from 'zod';
import type { articleSchema } from './schema';
type Article = z.infer<typeof articleSchema>;

/** Translate legacy production copy without modifying saved editorial records. */
export function publicArticle(article: Article): Article {
  return {
    ...article,
    category:
      article.slug === 'editorial-policy' && article.category === '編集方針'
        ? '図鑑の読み方'
        : article.category,
    sections: article.sections.map((section) => {
      if (article.slug === 'editorial-policy') {
        if (section.body.startsWith('移行元の資料にない'))
          return {
            heading: '石の性質を確かめる。',
            body: '鉱物名や硬度、処理の有無は、石選びやお手入れに役立ちます。確認できていない性質は断定していません。流通名や見た目だけで個体を鑑別せず、購入時には販売表示や鑑別情報をご確認ください。',
          };
        if (section.body.startsWith('画像検索の結果が見つかっても自動'))
          return {
            heading: '写真と色の見方。',
            body: '天然石は同じ名前でも色や模様が異なります。当図鑑では生成AIによるイメージ画像や参考画像を使用しています。生成AIによる画像は実物写真ではなく、参考画像も個々の石の鑑別を保証するものではありません。実物写真を掲載する場合は、画像ごとのクレジットや利用条件をご確認ください。',
          };
        if (section.body.includes('有料レポートは次の開発段階で'))
          return {
            heading: '図鑑と個別選定について。',
            body: 'この図鑑では、石の一般的な性質や伝承を無料で調べられます。スペシャルストーンは無料紹介と有料本編を分けて提供しています。個別選定レポートは別のサービスで、現在は販売準備中です。石の伝承は医療・投資などの重要な判断を置き換えるものではありません。',
          };
      }
      return {
        ...section,
        body: section.body.replace(
          '分類自体が確認待ちの項目もあるため、',
          '分類が確かでない場合は、',
        ),
      };
    }),
  };
}
