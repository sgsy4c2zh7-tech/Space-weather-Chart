# SWIFT-CHART v2.2 / Space-weather-Chart

元のチャート書式を保つ、公開宇宙天気情報の自動集計ツール。添付PowerPoint、元のExcel、VBA、過去の記入値、元ファイルのコメントや図形は同梱していません。

## 使い方

- チャート画面: https://sgsy4c2zh7-tech.github.io/Space-weather-Chart/
- 最新Excelの直接ダウンロード: https://sgsy4c2zh7-tech.github.io/Space-weather-Chart/latest.xlsx

1. ZIPを展開し、`src/`、`scripts/`、`tests/`、`web/`、`.github/workflows/weather-chart.yml` とREADMEを、既存リポジトリの同じ場所に上書きアップロード。
2. Settings → Pages → Source は GitHub Actions のまま。
3. Actions → Generate and deploy SWIFT-CHART → Run workflow。
4. 緑のチェックが付いたら、上のExcelリンクで取得。定時更新は日本時間15:20・15:30・15:50・16:20（GitHubの実行遅延あり）。基準日15:00発行の予報が未配信の場合は30秒間隔で最大4回再取得し、前日予報で埋めない。

`latest.xlsx` は最新の生成済みファイル。URLを押すたびに新たにサーバー上で計算する方式ではありません。

## データ保存期間

- 日付付き画像判読データ：直近10日間（10×24時間の移動窓）。範囲外のデータを次回実行時に除外。
- 取得した公開データのスナップショット、判定JSON、出力Excel：GitHub ActionsのArtifactsに10日間保存。元画像は保存しない。
- 公開サイトは常に最新のExcelとJSONのみ。データの保存期間を延長しても、Excelの過去5日間の表示様式は変更しない。
- 過去のキャッシュ本体の削除時期はGitHubの管理ポリシーに従う。既に生成済みの旧Artifactsの保存期限は自動変更されない。

## Excel

- 先頭シート：元の表のA1:P19に対応。セル幅、高さ、29結合範囲、BIZ UDPゴシック（11/10/8/6pt）、見出しと目盛、境界、条件付き書式、NICTの4項目入力欄を維持。
- 予報欄の見出しは6pt・明示的な3行折り返し、予報の判定文字は8pt・中央揃え・縮小して全体表示。列幅、行高は原様式のまま。
- 緑・黄・赤は元のカラー（#00B050、#FFFF00、#FF0000）。元表に合わせ、分類文字は文字色と背景色を同じにする。フレア回数は見える字色。欠測・未確定は例外として灰色「要確認」。
- 現象・影響の各セルのメモに時刻と根拠。中央の影響度行にはExcel計算式を入れ、入力修正時に再計算。GPSの周波数ごとの強度が異なる特殊事例、および航空機被ばくの行は独立判定の結果を入力。
- 「判定根拠」「取得状況」の2シートも残す。画像のURLから原典に移動して確認できる。
- 前日までの過去5日、当日00–06I、06–12I、12–15I、当日以降の予報の構造を維持。

## 判定データと方式

|現象|自動取得・判定方式|
|---|---|
|太陽フレア|NICT日報を09I以前に優先。以降はLMSAL HEKのSolarSoftイベント、取得できないときはNOAA GOESイベント。PeakをJSTへ変換しM/X回数を集計。翌日のNICT日報で修正。|
|太陽電波バースト|NOAA SWPCの公開編集済みイベントJSON（SolarMonitorの元データ）。RBR、5000/10000 sfu、周波数別、同一事象の重複除外、根室・与那国日照条件。1415MHzを個別判定。速報遅延は要確認。|
|プロトン現象|NOAA GOES 10MeV以上5分値。1000/10000 PFUの閾値通過時刻をコメント。資料中に100と1000の記載差があるため、繰返し記載された1000を使用。|
|放射線帯擾乱|NICT 24時間電子フルエンス画像をHTTPS取得。2衛星の描画色とHigh/Extreme境界を画像処理。3.8e8/3.8e9。グレー・未取得は未確定。|
|磁気嵐|NICT柿岡K画像をHTTPS取得。3時間単位の確定色バーの高さを判読し、K=5/6とK>=7を区分。惑星Kpは代用しない。|
|デリンジャー現象|NICT 10/22時配信の日報、発生時間と地点を抽出。弱い現象は活発。強度不明の場合はNICTカラーイオノグラムを15分単位、稚内・国分寺・山川・沖縄の4地点から取得し、E/F層の連続エコーと直前観測を判読。完全欠測との区別ができない場合は要確認。|
|電離圏嵐|NICT foF2（4地点）、GEONET TEC（5緯度）のI-scale画像を取得。IP/INの色付き縦境界、2/3のOCR、3時間枠へ拡張、地域ごとの重複統合。日報の代用なし。|
|航空機被ばく|WASAVIES ICAOしきい値マップを高度FL250〜580で取得し、日本付近の表示色を判読。NICT現行説明のFL250〜460で30µSv/h、FL250〜600で80µSv/hを使用（資料の高度の対応に差あり）。GLE時は5分ごとの取得、1回24時刻を上限とし、未取得期間は要確認。正常時は日単位画像。|

NICT15時の予報レベルは元チャートの判定に用いる。公式予報有効期間を超えた部分は元様式方式の参考延長であり、独立した公式予報ではない（メモに記載）。プロトン継続や被ばく予報は判定できないとき手動確認を要する。

## 注意

- OCRは同時実行数を2に限定し、Tesseractのスレッド数を1に設定。45秒でタイムアウトした場合は75秒で再試行。
- 画像の寸法、日付、軸、ラベルと色を検証してから判定。画像仕様変更、未確定、OCR失敗、未発表の場合は要確認とし、静穏に置換しない。
- 現在のNICT画像は時期により最初の数時間が足りないことがある。日付付き判読結果をGitHub Actionsキャッシュに基準日時から直近10日間保持し、次回以降の履歴を補う。初回は過去期間の画像を遡れないことがある。
- LMSAL、SolarMonitor、山川、Learmonthの全履歴・非公開連絡等は完全自動照合していない。GOES/NOAAの代替を使用した場合をメモに残す。代替観測データを同じ数値として推定しない。
- イオノグラムのE/F遮断の完全自動判別および強いGLE地図の分類は実事例での追加検証が必要。航空機線量および業務上の判断は必ず公式資料と照合すること。
- 公開情報の観測画像の取得・処理はGitHub runner内で行う。外部の有料画像認識API・APIキー不要。画像自体は公開サイトに再配布しない。

主な公開情報源:
- NICT: https://swc.nict.go.jp/
- NICT イオノグラム: https://wdc.nict.go.jp/Ionosphere/archive/ionog_viewer/index.html
- NOAA SWPC: https://www.swpc.noaa.gov/
- WASAVIES: https://wasavies.nict.go.jp/WorldDoseIcao.html （しきい値: https://wasavies.nict.go.jp/about.html ）
- LMSAL: https://www.lmsal.com/solarsoft/last_events/

## 開発

Node.js 22、Python 3.12、Pillow/numpy、Tesseract OCR（英語）。GitHub Actionsが自動セットアップする。
```sh
python -m pip install Pillow numpy
node --test tests/model.test.mjs
node scripts/generate.mjs _site
```
