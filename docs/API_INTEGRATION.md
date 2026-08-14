# 后续接口接入指南

当前版本不连接远程后端，但已使用浏览器原生 IndexedDB 建立本地游戏数据库。为了让另一位组员后续接入，应用层只依赖 `src/services/contracts.ts` 中的异步接口。

## GameRepository

负责 `GameState` 的异步读取、写入和清除。当前实现是 `IndexedDbGameRepository`，并以 `LocalGameRepository` 作为受限环境降级。未来可新增 `HttpGameRepository`，将同一版本化对象发送到团队 API；不要让 UI 直接调用数据库。

建议端点框架：

```text
GET    /api/game-sessions/{anonymousSessionId}
PUT    /api/game-sessions/{anonymousSessionId}
DELETE /api/game-sessions/{anonymousSessionId}
```

## AnalyticsPort

只接受最小化匿名事件：会话编号、事件名、回合、危机 ID、行动 ID。禁止传输姓名、学号、邮箱、IP 或精确位置。若未来用于研究聚合，应在服务端增加同意校验、字段白名单、最小样本量和地区级输出。

建议端点框架：

```text
POST /api/anonymous-events
```

## AdvisorPort

当前由 `RuleBasedAdvisor` 在浏览器内生成透明提示。未来的远程实现应只读取去标识化的当前状态和事件，不替玩家选择行动，并提供超时与本地规则降级。

建议端点框架：

```text
POST /api/advisor/round-brief
```

## 数据兼容

- `GameState.version` 与 IndexedDB schema version 当前均为 `1`；接口变更时新增迁移，不覆盖旧字段语义。
- 会话与回合记录携带规则版本 `2026.1`；调整公式时递增规则版本，以保证历史结算可解释。
- 数据库由团队成员确定后，在 services 层增加适配器和环境变量，不需要改 Phaser 场景或规则引擎。
- 密钥不得写进前端仓库；后续通过后端或受控部署环境注入。
