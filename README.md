# EcoResist AI · 太原城市能源韧性游戏

一款可离线开发、无需账号的二维网页策略游戏。玩家作为太原城市管理者，在 8 个治理回合中应对热浪、暴雨、寒潮、风光出力故障、沙尘与电网过载，并权衡供能稳定、公共预算、累积碳排、城市韧性和民生满意度。

## 当前版本

- Vite 8 + TypeScript 7 + Phaser 4
- 原创太原风格二维城市地图，支持滚轮/按钮缩放、拖拽和六区点击交互
- 六个城区并行运行实时供需、风险与状态；危机倒计时后影响持续恶化
- 决策从事故城区现场发出，并在对应区域播放修复、供能、韧性或排放动效
- 中英双语、前测/后测、规则型本地 AI 顾问、四类结局与反事实复盘
- IndexedDB 浏览器存档；部署 Oracle API 后，用户同意即可通过 HTTPS 同步存档
- 6 个危机事件、18 个行动方案、8 回合透明结算引擎
- 桌面端和移动端响应式界面

## 目录

```text
src/app/                 应用状态与页面流程
src/game/                Phaser 地图场景与动效
src/domain/models/       父类、接口与领域类型
src/domain/entities/     危机事件子类和行动对象
src/domain/engine/       单回合结算、长期反馈与结局引擎
src/data/                地区与知识题配置
src/services/            存档、匿名事件和顾问接口/本地实现
server/                  Oracle API、输入验证和连接池
database/                Oracle 和 PostgreSQL 的 schema、迁移、种子数据和 SQL 测试
src/ui/                  样式系统
tests/                   核心规则单元测试
public/assets/           游戏运行素材
docs/                    架构、接口、素材和测试记录
dist/                    生产构建产物
```

## 本地运行

推荐 Node.js 24 LTS。安装依赖后运行：

```powershell
npm ci
npm run dev
```

打开 `http://127.0.0.1:5173/`。

未配置 Oracle 时游戏仍可完全使用 IndexedDB 运行。需要联调 Oracle 时，先按
`docs/DATABASE_INTEGRATION.md` 配置仅后端可见的 `.env`，再运行 `npm run dev:full`。

## 测试与构建

```powershell
npm test
npm run build
npm run preview
```

生产文件位于 `dist/`。若仓库支持 GitHub Pages，在 Settings → Pages 中选择 GitHub Actions，
添加 Actions 仓库变量 `PUBLISH_GAME_PAGES=true`，再运行 **Build and deploy game**。
静态版可以仅使用浏览器存档。启用远程存档时，将 API 的 HTTPS 地址设置为公开的 Actions
仓库变量 `VITE_API_BASE_URL`，并在后端的 `CORS_ORIGINS` 中加入网站的实际来源。
Oracle 密码和连接字符串只配置在后端。数据库初始化见 [database/README.md](database/README.md)。

## 调整入口

- 改事件与选项：`src/domain/entities/CrisisEvents.ts`
- 改核心公式与版本参数：`src/domain/engine/GameRules.ts`
- 改城市节点：`src/data/districts.ts`
- 改流程与页面：`src/app/App.ts`
- 改地图互动：`src/game/CityMapScene.ts`
- 改视觉主题：`src/ui/styles.css`

详细说明见 `docs/ARCHITECTURE.md`、`docs/DATA_DICTIONARY.md`、`docs/API_INTEGRATION.md` 和 `docs/QA_REPORT.md`。

> 本项目的数值是教育情景参数，不是太原真实能源系统的工程预测。
