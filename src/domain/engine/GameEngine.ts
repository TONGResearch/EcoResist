import { CRISIS_EVENTS, CRISIS_EVENT_BY_ID } from '../entities/CrisisEvents';
import type { BaseCrisisEvent } from '../models/BaseCrisisEvent';
import type { GameAction } from '../models/GameAction';
import type {
  GameState,
  InfrastructureState,
  LocalizedText,
  MetricSnapshot,
  Outcome,
  RoundResolution,
} from '../models/types';
import { clamp, hashString, nextRandom, roundTo } from '../../utils/math';

const INITIAL_METRICS: MetricSnapshot = {
  stability: 76,
  budget: 120,
  emissions: 62,
  resilience: 54,
  satisfaction: 72,
};

const INITIAL_INFRASTRUCTURE: InfrastructureState = {
  solarCapacity: 22,
  windCapacity: 26,
  storageCapacity: 18,
  storageCharge: 15,
  gridRedundancy: 0.56,
  drainage: 0.46,
  efficiency: 0.12,
  preparedness: 0.48,
  fieldVerification: 0.72,
  localKnowledge: 0.76,
  cleanHeat: 0.42,
  renewableShare: 0.38,
};

const OUTCOMES: Record<Outcome['id'], Outcome> = {
  balanced: {
    id: 'balanced',
    eyebrow: { zh: '城市路径 01', en: 'City pathway 01' },
    title: { zh: '平衡转型', en: 'Balanced transition' },
    description: {
      zh: '供能、财政、减排与韧性形成了可延续的组合。你的城市没有追求单一指标，而是在多重风险中保持了行动空间。',
      en: 'Supply, finance, emissions and resilience form a durable portfolio. The city retained room to act instead of optimizing one metric.',
    },
    accent: '#71e6b1',
  },
  'high-carbon': {
    id: 'high-carbon',
    eyebrow: { zh: '城市路径 02', en: 'City pathway 02' },
    title: { zh: '高碳保供', en: 'High-carbon security' },
    description: {
      zh: '短期供能大体稳定，但化石应急与外部电力推高了累积排放，未来城市将面对更高的转型成本。',
      en: 'Supply stayed largely stable, but carbon-heavy emergency choices raised cumulative emissions and future transition costs.',
    },
    accent: '#f3a95f',
  },
  'green-fragile': {
    id: 'green-fragile',
    eyebrow: { zh: '城市路径 03', en: 'City pathway 03' },
    title: { zh: '绿色但脆弱', en: 'Green but fragile' },
    description: {
      zh: '排放得到控制，但供能、预算或基础设施冗余不足。绿色转型只有同时可靠且可负担，才能长期维持。',
      en: 'Emissions were contained, but supply, budget or infrastructure redundancy remained weak. A transition must also be reliable and affordable.',
    },
    accent: '#d7df6c',
  },
  unstable: {
    id: 'unstable',
    eyebrow: { zh: '城市路径 04', en: 'City pathway 04' },
    title: { zh: '系统失稳', en: 'System instability' },
    description: {
      zh: '连续供电缺口、财政压力或关键服务中断使城市进入失稳状态。复盘能够帮助你找到更早的干预窗口。',
      en: 'Repeated supply gaps, fiscal pressure or critical-service failures pushed the city into instability. Review the earlier intervention windows.',
    },
    accent: '#ff746f',
  },
};

function cloneMetrics(metrics: MetricSnapshot): MetricSnapshot {
  return { ...metrics };
}

function localized(zh: string, en: string): LocalizedText {
  return { zh, en };
}

function clampInfrastructure(infrastructure: InfrastructureState): InfrastructureState {
  return {
    solarCapacity: clamp(infrastructure.solarCapacity, 0, 100),
    windCapacity: clamp(infrastructure.windCapacity, 0, 100),
    storageCapacity: clamp(infrastructure.storageCapacity, 0, 80),
    storageCharge: clamp(infrastructure.storageCharge, 0, infrastructure.storageCapacity),
    gridRedundancy: clamp(infrastructure.gridRedundancy, 0, 1),
    drainage: clamp(infrastructure.drainage, 0, 1),
    efficiency: clamp(infrastructure.efficiency, 0, 0.65),
    preparedness: clamp(infrastructure.preparedness, 0, 1),
    fieldVerification: clamp(infrastructure.fieldVerification, 0, 1),
    localKnowledge: clamp(infrastructure.localKnowledge, 0, 1),
    cleanHeat: clamp(infrastructure.cleanHeat, 0, 1),
    renewableShare: clamp(infrastructure.renewableShare, 0, 0.9),
  };
}

function applyUpgrades(
  infrastructure: InfrastructureState,
  upgrades: Partial<InfrastructureState>,
): InfrastructureState {
  const next = { ...infrastructure };
  (Object.keys(upgrades) as Array<keyof InfrastructureState>).forEach((key) => {
    next[key] += upgrades[key] ?? 0;
  });
  return clampInfrastructure(next);
}

export class GameEngine {
  createInitialState(sessionId: string, language: GameState['language'], consent: boolean): GameState {
    return {
      version: 1,
      sessionId,
      language,
      consent,
      phase: 'welcome',
      round: 1,
      maxRounds: 8,
      rngState: hashString(sessionId),
      metrics: cloneMetrics(INITIAL_METRICS),
      infrastructure: { ...INITIAL_INFRASTRUCTURE },
      history: [],
      failures: 0,
      preTestAnswers: [],
      preTestScore: 0,
      postTestAnswers: [],
      postTestScore: 0,
    };
  }

  getEvent(eventId: string | undefined): BaseCrisisEvent | undefined {
    return eventId ? CRISIS_EVENT_BY_ID.get(eventId) : undefined;
  }

  prepareNextRound(state: GameState): GameState {
    const previousEventId = state.history.at(-1)?.eventId;
    const candidates = CRISIS_EVENTS.filter((event) => event.id !== previousEventId);
    const weighted = candidates.map((event) => ({ event, weight: this.eventWeight(event, state) }));
    const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
    const random = nextRandom(state.rngState);
    let cursor = random.value * total;
    let selected = weighted.at(-1)?.event ?? CRISIS_EVENTS[0];

    for (const entry of weighted) {
      cursor -= entry.weight;
      if (cursor <= 0) {
        selected = entry.event;
        break;
      }
    }

    return {
      ...state,
      currentEventId: selected.id,
      currentEventStartedAt: Date.now(),
      rngState: random.seed,
    };
  }

  resolveRound(state: GameState, actionId: string, delaySeconds = 0): RoundResolution {
    const event = this.getEvent(state.currentEventId);
    if (!event) {
      throw new Error('No active crisis event.');
    }
    const action = event.actions.find((candidate) => candidate.id === actionId);
    if (!action) {
      throw new Error(`Unknown action: ${actionId}`);
    }
    if (!action.isAvailable(state.metrics.budget, state.infrastructure)) {
      throw new Error('Action requirements are not satisfied.');
    }

    const before = cloneMetrics(state.metrics);
    const infrastructureWithSignals = clampInfrastructure({
      ...state.infrastructure,
      preparedness: state.infrastructure.preparedness + action.effect.preparedness,
      fieldVerification: state.infrastructure.fieldVerification + action.effect.fieldVerification,
      localKnowledge: state.infrastructure.localKnowledge + action.effect.localKnowledge,
    });
    let nextInfrastructure = applyUpgrades(infrastructureWithSignals, action.effect.upgrades);

    const durationHours = 4;
    const timeEscalation = clamp(delaySeconds / 60, 0, 2);
    const demandEfficiency = 1 - nextInfrastructure.efficiency * 0.24;
    const heatAdjustment = event.id === 'cold-snap' ? 1 - nextInfrastructure.cleanHeat * 0.08 : 1;
    const demand = Math.max(
      55,
      106 * event.profile.demandMultiplier * (1 + timeEscalation * 0.08) * demandEfficiency * heatAdjustment - action.effect.demandReduction,
    );
    const renewable =
      (nextInfrastructure.solarCapacity * 0.22 + nextInfrastructure.windCapacity * 0.34) *
      durationHours *
      event.profile.renewableMultiplier;
    const dispatchable = 58 * (0.94 + nextInfrastructure.gridRedundancy * 0.06);
    const usableStorage = Math.min(action.effect.storageUse, nextInfrastructure.storageCharge);
    const effectiveActionSupply = Math.max(0, action.effect.supply - action.effect.storageUse) + usableStorage;
    const available = renewable + dispatchable + effectiveActionSupply;
    const unserved = Math.max(0, demand - available);
    const operationalStability = clamp(100 * (1 - unserved / demand), 0, 100);

    const preparedness = clamp(
      0.3 * nextInfrastructure.preparedness +
        0.35 * nextInfrastructure.fieldVerification +
        0.35 * nextInfrastructure.localKnowledge,
      0,
      1,
    );
    const actionFit = clamp(
      action.effect.actionFit *
        (0.55 +
          0.25 * nextInfrastructure.fieldVerification +
          0.2 * nextInfrastructure.localKnowledge),
      0,
      1,
    );
    const vulnerability = clamp(
      0.66 - before.resilience * 0.0032 + (100 - before.stability) * 0.0018,
      0.22,
      0.82,
    );
    const infrastructureMitigation =
      event.id === 'flood'
        ? nextInfrastructure.drainage * 0.2
        : nextInfrastructure.gridRedundancy * 0.08;
    const impactRisk = clamp(
      event.profile.hazard * event.profile.exposure * vulnerability * (1 - preparedness) +
        timeEscalation * 0.14 -
        infrastructureMitigation,
      0,
      1,
    );
    const avoidedLoss = event.profile.baseLoss * preparedness * actionFit;
    const realizedLoss = Math.max(
      0,
      event.profile.baseLoss - avoidedLoss + unserved * 0.12 + impactRisk * 10 +
        event.profile.baseLoss * timeEscalation * 0.28,
    );

    const persistentSavings = nextInfrastructure.efficiency * 2.4;
    // Educational scenario parameter: recurring municipal revenue prevents
    // a well-managed eight-round game from becoming a no-action dead end.
    const municipalRevenue = 9;
    const dispatchUsed = Math.max(9, Math.min(dispatchable, demand - renewable - effectiveActionSupply));
    const roundEmissions = Math.max(
      2,
      dispatchUsed * 0.46 +
        action.effect.fossilEnergy * 0.72 +
        action.effect.importEnergy * 0.3 +
        event.profile.carbonPressure +
        action.effect.emissions -
        renewable * nextInfrastructure.renewableShare * 0.035,
    );

    const after: MetricSnapshot = {
      stability: clamp(
        before.stability * 0.42 +
          operationalStability * 0.58 +
          action.effect.stability +
          nextInfrastructure.gridRedundancy * 2 -
          realizedLoss * 0.15,
        0,
        100,
      ),
      budget:
        before.budget -
        action.effect.cost -
        realizedLoss +
        municipalRevenue +
        action.effect.longTermSavings +
        persistentSavings,
      emissions: before.emissions + roundEmissions,
      resilience: clamp(
        before.resilience +
          action.effect.resilience +
          preparedness * 3 -
          impactRisk * 13 -
          realizedLoss * 0.08 +
          nextInfrastructure.gridRedundancy,
        0,
        100,
      ),
      satisfaction: clamp(
        before.satisfaction +
          action.effect.satisfaction -
          (unserved / demand) * 24 -
          impactRisk * 5 -
          Math.max(0, -before.budget) * 0.02,
        0,
        100,
      ),
    };

    nextInfrastructure = clampInfrastructure({
      ...nextInfrastructure,
      storageCharge:
        nextInfrastructure.storageCharge - usableStorage + Math.max(0, available - demand) * 0.22 + 1.5,
    });

    const roundedAfter: MetricSnapshot = {
      stability: roundTo(after.stability),
      budget: roundTo(after.budget),
      emissions: roundTo(after.emissions),
      resilience: roundTo(after.resilience),
      satisfaction: roundTo(after.satisfaction),
    };
    const deltas: MetricSnapshot = {
      stability: roundTo(roundedAfter.stability - before.stability),
      budget: roundTo(roundedAfter.budget - before.budget),
      emissions: roundTo(roundedAfter.emissions - before.emissions),
      resilience: roundTo(roundedAfter.resilience - before.resilience),
      satisfaction: roundTo(roundedAfter.satisfaction - before.satisfaction),
    };
    const summary = this.createSummary(unserved, impactRisk, action);
    const historyItem = {
      round: state.round,
      eventId: event.id,
      actionId: action.id,
      district: event.district,
      before,
      after: roundedAfter,
      supply: {
        demand: roundTo(demand),
        renewable: roundTo(renewable),
        dispatchable: roundTo(dispatchable),
        imports: roundTo(action.effect.importEnergy),
        storage: roundTo(usableStorage),
        actionSupply: roundTo(effectiveActionSupply),
        available: roundTo(available),
        unserved: roundTo(unserved),
        operationalStability: roundTo(operationalStability),
      },
      risk: {
        preparedness: roundTo(preparedness, 2),
        actionFit: roundTo(actionFit, 2),
        impactRisk: roundTo(impactRisk, 2),
        avoidedLoss: roundTo(avoidedLoss),
        realizedLoss: roundTo(realizedLoss),
      },
      summary,
    };

    const failures = state.failures + (roundedAfter.stability < 42 ? 1 : 0);
    const nextState: GameState = {
      ...state,
      metrics: roundedAfter,
      infrastructure: nextInfrastructure,
      history: [...state.history, historyItem],
      failures,
      currentEventId: undefined,
      currentEventStartedAt: undefined,
    };
    const isTerminal = roundedAfter.stability < 24 || roundedAfter.budget < -30 || failures >= 2;
    const terminalReason = isTerminal
      ? localized(
          '城市连续触及供能或财政红线，关键服务已无法维持。',
          'The city crossed repeated supply or fiscal red lines and can no longer sustain critical services.',
        )
      : undefined;

    return {
      state: nextState,
      historyItem,
      deltas,
      advisor: this.createAdvisorFeedback(event, action, unserved, impactRisk, nextState),
      isTerminal,
      terminalReason,
    };
  }

  evaluateOutcome(state: GameState): Outcome {
    if (state.failures >= 2 || state.metrics.stability < 35 || state.metrics.budget < -15) {
      return OUTCOMES.unstable;
    }
    if (state.metrics.emissions >= 330 && state.metrics.stability >= 58) {
      return OUTCOMES['high-carbon'];
    }
    if (
      state.metrics.emissions < 285 &&
      (state.metrics.stability < 58 || state.metrics.budget < 10 || state.metrics.resilience < 55)
    ) {
      return OUTCOMES['green-fragile'];
    }
    return OUTCOMES.balanced;
  }

  getCounterfactual(state: GameState): LocalizedText {
    const pivotal = [...state.history].sort((a, b) => b.risk.realizedLoss - a.risk.realizedLoss)[0];
    if (!pivotal) {
      return localized('尚无可比较的决策。', 'No decision is available for comparison.');
    }
    const event = this.getEvent(pivotal.eventId);
    const alternative = event?.actions.find((action) => action.id !== pivotal.actionId);
    if (!event || !alternative) {
      return localized('没有可用的替代方案。', 'No alternative is available.');
    }
    return localized(
      `第 ${pivotal.round} 回合若改选“${alternative.title.zh}”，可能以 ${alternative.effect.cost} EcoCredits 的成本换取不同的供能—韧性组合；这是反事实教学比较，不是确定预测。`,
      `In round ${pivotal.round}, “${alternative.title.en}” could have traded ${alternative.effect.cost} EcoCredits for a different supply–resilience mix. This is a learning counterfactual, not a prediction.`,
    );
  }

  private eventWeight(event: BaseCrisisEvent, state: GameState): number {
    let weight = 1;
    if (event.id === 'flood') weight += (1 - state.infrastructure.drainage) * 0.8;
    if (event.id === 'heatwave') weight += (1 - state.infrastructure.efficiency) * 0.45;
    if (event.id === 'renewable-fault') weight += state.infrastructure.renewableShare * 0.65;
    if (event.id === 'grid-overload') weight += (1 - state.infrastructure.gridRedundancy) * 0.7;
    if (event.id === 'cold-snap') weight += (1 - state.infrastructure.cleanHeat) * 0.5;
    if (state.round >= 6) weight += 0.2;
    return weight;
  }

  private createSummary(unserved: number, impactRisk: number, action: GameAction): LocalizedText {
    if (unserved <= 2 && impactRisk < 0.18) {
      return localized(
        `“${action.title.zh}”覆盖了关键缺口，现场风险保持可控。`,
        `“${action.title.en}” covered the critical gap and kept field risk manageable.`,
      );
    }
    if (unserved > 12) {
      return localized(
        `供电缺口仍有 ${roundTo(unserved)} MWh；当前方案需要与储能、需求响应或电网投资形成组合。`,
        `${roundTo(unserved)} MWh remains unserved; pair this measure with storage, demand response or grid investment.`,
      );
    }
    return localized(
      '危机压力有所缓解，但地方核查与长期基础设施仍决定下一轮风险。',
      'Immediate pressure eased, but field verification and long-term infrastructure still shape the next risk.',
    );
  }

  private createAdvisorFeedback(
    event: BaseCrisisEvent,
    action: GameAction,
    unserved: number,
    impactRisk: number,
    state: GameState,
  ): LocalizedText {
    const budgetWarning = state.metrics.budget < 25;
    const carbonWarning = state.metrics.emissions > 260;
    return localized(
      `本地顾问复盘：在“${event.title.zh}”中，“${action.title.zh}”的行动匹配度受到现场核查和地方知识共同影响。${
        unserved > 5 ? `仍有 ${roundTo(unserved)} MWh 未满足需求。` : '关键供需缺口已基本覆盖。'
      }${impactRisk > 0.25 ? ' 灾害影响风险仍偏高。' : ' 灾害影响风险已被压低。'}${
        budgetWarning ? ' 下一回合应优先保护预算余量。' : carbonWarning ? ' 累积排放正在收窄平衡转型空间。' : ''
      }`,
      `Local advisor review: during “${event.title.en}”, the fit of “${action.title.en}” depended on field verification and local knowledge. ${
        unserved > 5 ? `${roundTo(unserved)} MWh remains unserved.` : 'The critical supply gap is largely covered.'
      } ${impactRisk > 0.25 ? 'Impact risk remains elevated.' : 'Impact risk has been reduced.'}${
        budgetWarning ? ' Protect fiscal headroom next round.' : carbonWarning ? ' Cumulative emissions are narrowing the balanced pathway.' : ''
      }`,
    );
  }
}
