# ALMÉA GEM 作業ガイド

公式サイト: https://almeagem.com/

このリポジトリは天然石・宝石の専門メディア ALMÉA GEM の公開サイトです。

## 作業を始める前に

- [制作基準](docs/MASTER_RULES.md)、[進捗](docs/PROJECT_STATUS.md)、[制作計画](docs/CONTENT_ROADMAP.md)、[SEO・LLMO](docs/SEO_LLMO_STRATEGY.md)、[収益化](docs/MONETIZATION.md) を読む。
- main、関連 PR、Actions、本番の最新状態を確認する。記録の日時と現在の状態を区別する。
- 既存原稿・画像・デザイン・URL・機能を無断で作り直さない。図鑑の既存編集方針は [editorial-guidelines.md](docs/editorial-guidelines.md) も参照する。
- 最新の所有者の指示を優先する。料金・販売・認証・公開範囲に不一致がある場合は現状を維持して報告する。

## 実装と公開

- 変更専用ブランチと PR を使う。変更範囲を絞り、必要なテストを追加する。
- npm ci、npm run lint、npm run validate、npm test、npm run build、関連 E2E と CI を確認する。
- CI 成功を確認してから、依頼された範囲でマージする。デプロイと実画面を別に確認する。
- 既存の販売停止・アクセス制御を維持する。販売開始は明示指示が必要。
- このリポジトリは公開されている。秘密鍵、個人情報、非公開原稿、内部の財務目標・分析データを追加しない。
- 完了報告には実行結果、PR、Actions、確認 URL、残課題を含める。未確認を成功と書かない。
- 作業完了時は PROJECT_STATUS.md を必要に応じて更新し、次の作業を明確にする。
