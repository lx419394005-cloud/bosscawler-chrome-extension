# BossCawler Agent Notes

## 项目定位
BossCawler 是一个 Chrome 扩展，用于在用户正常浏览 BOSS 直聘时被动采集职位接口数据，并按关键词分组导出。

## 核心模块
- `page-hook.js`: 在页面主世界拦截 `fetch/XHR`，提取接口响应。
- `content.js`: 页面与扩展消息桥接，维护状态悬浮球。
- `background.js`: 采集状态管理、存储、导出快照、popup 协调。
- `shared/recorder-core.js`: 采集归并与导出结构核心逻辑。
- `popup.*`: 采集控制与状态展示 UI。

## 导出协议
- 当前导出结构为关键词分组数组：
  - `[{ keyword, meta, raw, extracted }]`
- `meta` 包含至少：
  - `saved_count`
  - `started_at`
  - `updated_at`
  - `output_filename`

## 开发约束
- 扩展目标域名：`https://www.zhipin.com/*`
- 仅手动保存导出，不做后台自动落盘。
- popup 文案和状态必须与后台 `GET_STATUS` 一致。

## 图标规范
- 主图标使用 `assets/spider-*.png`（Q 版蜘蛛）。
- 如需重生图标，使用：
  - `node tools/generate_spider_icons.mjs`

## 忽略文件
- 必须忽略 macOS 元数据：
  - `.DS_Store`
  - `.AppleDouble`
  - `._*`
