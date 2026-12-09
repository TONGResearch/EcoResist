# 前后端接口接入指南

浏览器以 IndexedDB 作为离线存档，并通过 `GameApiClient` 与团队后端通信。浏览器
永远不直接连接 Oracle，也不包含数据库用户、密码、Service Name 或 Wallet。

## GameRepository

`SyncedGameRepository` 先保证本地读写成功。用户同意远程存档时，它将同一份版本化
`GameState` 发送到 API；再次打开游戏时，如 API 可用，会使用远程状态刷新本地副本。
API 不可用时继续使用 IndexedDB，不阻断游戏。

```text
GET    /api/game-sessions/{anonymousSessionId}
PUT    /api/game-sessions/{anonymousSessionId}
DELETE /api/game-sessions/{anonymousSessionId}
GET    /api/game-sessions/{anonymousSessionId}/rounds
```

## AnalyticsPort

只接受最小化匿名事件：会话编号、事件名、回合、危机 ID、行动 ID。禁止主动传输
姓名、学号、邮箱或精确位置。

```text
POST /api/anonymous-events
```

## 健康检查

```text
GET /api/health
```

只有在 Oracle 可连接且规则版本种子数据存在时才返回成功。响应不会包含连接字符串
或数据库凭据。

## 前端生产变量

GitHub Pages 的 Actions 仓库变量：

```text
VITE_API_BASE_URL=https://公开的后端地址/api
```

这是公开 API 地址，不是秘密。所有 `ORACLE_*` 变量只能存在于后端 `.env` 或部署
平台的 secret manager。

## 数据兼容

- `GameState.version` 与 IndexedDB schema version 当前均为 `1`。
- 会话与回合记录携带规则版本 `2026.1`。
- 接口变更时新增迁移，不覆盖旧字段语义。
- Phaser 场景和规则引擎不依赖具体数据库产品。
