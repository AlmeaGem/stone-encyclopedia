# 制作進捗と引き継ぎ

記録日: 2026-12-02（JST）。最新状態は GitHub と本番を再確認すること。

## 確認済み

- 第一章〜第九章の無料紹介ページ統一修正: [PR #84](https://github.com/AlmeaGem/stone-encyclopedia/pull/84) マージ済み。
- 共通デザイン、宝石カード、ボタン、章移動、本編紹介十項目、読みどころカード、公開後チェックを追加。
- [CI #570](https://github.com/AlmeaGem/stone-encyclopedia/actions/runs/46681554339) と [Deploy #223](https://github.com/AlmeaGem/stone-encyclopedia/actions/runs/46681555747) は成功を確認。
- 第2章の表紙横の淡い文字色を修正し、タイトルの影を削除。関連 Playwright 回帰テストを追加。
- [PR #85](https://github.com/AlmeaGem/stone-encyclopedia/pull/85) は [CI #571](https://github.com/AlmeaGem/stone-encyclopedia/actions/runs/46752541808) 成功後にマージ済み。マージ SHA: 2e3134edfbe837f55cee8cc31ec38682a9b79c1e。
- 第2章修正対象: src/pages/special-stones/chapter-two.astro、tests/e2e/special-stones-preview.spec.ts。
- 確認先: https://almeagem.com/special-stones/chapter-two/

## 次の作業

1. 第2章修正の main CI と自動デプロイの成功を確認する。
2. 第2章と全九章の PC・スマートフォン実画面、画像、章移動、購入制限を確認する。実画面未確認を完了扱いしない。
3. 第十章「高次元・直感・覚醒」の企画を確認し、専門調査から制作する。
4. SEO・LLMO の現状監査、無料コンテンツ拡充、導線改善を並行する。

## 現在の制約

既存の正式表紙、有料本文、料金、販売停止状態を無断変更しない。カタログ実装は単品180円・月額620円。料金変更は所有者の指示が必要。実決済や権限の状態は個別に確認する。

過去の初期開発資料は歴史的記録として扱い、現在の公開先・実装状況を断定する根拠にしない。
