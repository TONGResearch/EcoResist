# 游戏数据字典

## 核心指标

| 字段 | 含义 | 主要范围 |
|---|---|---|
| `stability` | 供能稳定度 S | 0–100 |
| `budget` | 公共预算 B，单位 EcoCredits | 可为负，低于 -30 触发失稳 |
| `emissions` | 累积碳排 C，单位 tCO₂e | 不小于 0 |
| `resilience` | 城市韧性 R | 0–100 |
| `satisfaction` | 民生满意度 | 0–100 |

## 基础设施状态

`solarCapacity`、`windCapacity`、`storageCapacity`、`storageCharge`、`gridRedundancy`、`drainage`、`efficiency`、`preparedness`、`fieldVerification`、`localKnowledge`、`cleanHeat` 和 `renewableShare` 共同构成跨回合长期状态。

## 单回合结算摘要

- 需求由基础负荷、危机倍率、建筑效率与行动降需共同决定。
- 可用供能由风光、可调度电源、进口、储能和行动供能组成。
- 准备度按 `30% preparedness + 35% fieldVerification + 35% localKnowledge` 汇总。
- 影响风险同时考虑危害、暴露、准备度、行动匹配和城市韧性。
- 预算包含行动成本、危机损失、长期节省和每回合基础市政收入。
- 应急授信只用于避免“无任何选项可选”的交互死局；结算后预算低于红线仍会触发财政失稳。

精确公式与版本参数以 `src/domain/engine/GameRules.ts` 为准；事件与行动参数以 `src/domain/entities/CrisisEvents.ts` 为准。当前规则版本为 `2026.1`。

## 存储记录

| 记录 | 关键字段 | 说明 |
|---|---|---|
| 会话 | `sessionId`, `state`, `ruleVersion`, `updatedAt` | 当前完整游戏状态与计算规则版本 |
| 回合 | `id`, `sessionId`, `round`, `ruleVersion`, `item` | 供需、风险、指标前后值和行动摘要 |
| 元数据 | `key`, `value` | 当前活动会话指针 |

所有数值均为教育模拟参数，用于体现公开资料中合理的方向性关系，不可用于现实工程、财政或应急决策。
