# 架构说明

## 设计边界

当前版本是纯前端单机游戏。Phaser 负责可缩放、可拖拽的实时城市沙盘、六区节点和区域反馈动效；HTML/CSS 负责可访问的指标、城区状态、现场决策和复盘。游戏规则不依赖渲染层，因此可以独立测试，也便于后续由团队替换数据库或 AI 服务。

## 分层关系

```text
App（流程与 UI）
├─ CityGame / CityMapScene（Phaser 画布）
├─ GameEngine（规则、结算、长期反馈、结局）
│  ├─ BaseCrisisEvent（事件父类）
│  ├─ 6 个事件子类
│  └─ GameAction（行动类）
└─ Services
   ├─ GameRepository → IndexedDbGameRepository → LocalGameRepository（降级）
   ├─ AnalyticsPort → InMemoryAnalytics
   └─ AdvisorPort → RuleBasedAdvisor
```

## 主流程

1. 欢迎页确认匿名本地模式和语言。
2. 前测完成后展示城市目标与规则。
3. `GameEngine.prepareNextRound` 根据状态和确定性随机种子抽取事件。
4. `GameAction.isAvailable` 校验基础设施和受控预算授信门槛。
5. `DistrictSimulation` 每 500 毫秒为六区计算实时供能、负荷、余量、风险、状态和趋势；事故区风险随响应时间持续增长。
6. 玩家必须点击城区查看区域参数，并在事故区发出现场行动。
7. `GameEngine.resolveRound` 将真实响应延迟纳入需求、风险和损失，再统一计算预算、排放与长期升级。
8. 行动效果在对应城区播放粒子、冲击波和结果标签；侧边结算面板解释即时结果。
9. 完成 8 回合或越过失稳阈值后进入后测和个性化复盘。

## 可扩展点

- 用 HTTP 数据仓储替换 `LocalGameRepository`。
- 用团队数据库事件表替换 TypeScript 事件配置。
- 用远程模型适配器替换 `RuleBasedAdvisor`，同时保留玩家最终决策权。
- 在不修改引擎的前提下增加地区、危机子类、行动和结局评分权重。

当前没有后端、账号、远程数据库和多人状态，符合本阶段范围。

## 本地数据库

浏览器内使用原生 IndexedDB `ecoresist-taiyuan`，数据库版本为 `1`：

| Object store | 主键 | 用途 |
|---|---|---|
| `sessions` | `sessionId` | 保存版本化 `GameState`、规则版本和更新时间 |
| `rounds` | `sessionId:round` | 独立保存每回合结算明细，便于复盘与后续匿名聚合 |
| `metadata` | `key` | 指向当前活动会话 |

首次读取时会迁移旧 `localStorage` 存档。IndexedDB 在隐私模式或受限浏览器中不可用时，应用降级到旧存档实现，游戏不会因持久化失败而中断。

## 规则边界

`GameRules.ts` 保存规则版本、可调参数和无副作用的 `calculateRound`。`GameEngine` 只负责事件选择、输入校验、历史记录和结局编排。相同状态、事件、行动与响应时间必须产生相同计算结果。
