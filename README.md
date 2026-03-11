<p align="center">
  <img src="assets/spider-128.png" width="120" alt="BossCawler logo" />
</p>

<h1 align="center">BossCawler</h1>
<p align="center">BOSS 直聘职位接口采集 Chrome 扩展</p>

## 简介
BossCawler 是一个被动采集扩展：在你正常浏览 BOSS 直聘时，拦截页面自身的 `joblist/detail` 接口，按关键词分组保存 `raw + extracted` 数据，并支持手动导出 JSON。

## 主要能力
- `MAIN` world 注入 `page-hook.js`，监听 `fetch/XHR` 的职位接口响应。
- popup 支持开始/暂停采集、实时计数、活动流、清空记录、手动保存。
- 导出结构按关键词分组：
  - `[{ keyword, meta, raw, extracted }]`
- 悬浮球显示当前状态与已保存条数，并支持暂停后拉起 popup。

## 设置与关于
- 设置：启动自动刷新、手动保存导出。
- 关于：`BossCawler v0.1.0 · 作者 小龙`（版本号来自 `manifest.json`）。

## 本地使用
1. 打开 `chrome://extensions`
2. 开启开发者模式
3. 点击「加载已解压的扩展程序」
4. 选择本目录 `chrome_extension`

## 图标
- 扩展图标资源位于 `assets/spider-*.png`。
- 如需重新生成透明 Q 版蜘蛛图标：
  - `node tools/generate_spider_icons.mjs`

## 目录结构
```text
chrome_extension/
├── manifest.json
├── background.js
├── content.js
├── page-hook.js
├── popup.html
├── popup.css
├── popup.js
├── shared/
│   └── recorder-core.js
├── assets/
│   └── spider-*.png
└── tools/
    └── generate_spider_icons.mjs
```
