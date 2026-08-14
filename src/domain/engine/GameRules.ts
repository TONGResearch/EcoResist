import type { BaseCrisisEvent } from '../models/BaseCrisisEvent';
import type { GameAction } from '../models/GameAction';
import type {
  GameState,
  InfrastructureState,
  MetricSnapshot,
  RiskBreakdown,
  SupplyBreakdown,
} from '../models/types';
import { clamp, roundTo } from '../../utils/math';

export interface GameRuleSet {
  version: string;
  durationHours: number;
  responseWindowSeconds: number;
  minimumDemand: number;
  baseDemand: number;
  baseDispatchableSupply: number;
  municipalRevenue: number;
  emergencyCreditLimit: number;
  terminalBudget: number;
  terminalStability: number;
  failureStability: number;
  maxFailures: number;
}

export const DEFAULT_GAME_RULES: Readonly<GameRuleSet> = Object.freeze({
  version: '2026.1',
  durationHours: 4,
  responseWindowSeconds: 60,
  minimumDemand: 55,
  baseDemand: 106,
  baseDispatchableSupply: 58,
  municipalRevenue: 9,
  emergencyCreditLimit: -40,
  terminalBudget: -30,
  terminalStability: 24,
  failureStability: 42,
  maxFailures: 2,
});

export interface RoundCalculation {
  metrics: MetricSnapshot;
  infrastructure: InfrastructureState;
  supply: SupplyBreakdown;
  risk: RiskBreakdown;
}

export function clampInfrastructure(infrastructure: InfrastructureState): InfrastructureState {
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
  for (const key of Object.keys(upgrades) as Array<keyof InfrastructureState>) {
    next[key] += upgrades[key] ?? 0;
  }
  return clampInfrastructure(next);
}

/** Pure, deterministic round calculator. It has no clock, random or persistence side effects. */
export function calculateRound(
  state: GameState,
  event: BaseCrisisEvent,
  action: GameAction,
  delaySeconds: number,
  rules: Readonly<GameRuleSet> = DEFAULT_GAME_RULES,
): RoundCalculation {
  const before = state.metrics;
  const infrastructureWithSignals = clampInfrastructure({
    ...state.infrastructure,
    preparedness: state.infrastructure.preparedness + action.effect.preparedness,
    fieldVerification: state.infrastructure.fieldVerification + action.effect.fieldVerification,
    localKnowledge: state.infrastructure.localKnowledge + action.effect.localKnowledge,
  });
  let infrastructure = applyUpgrades(infrastructureWithSignals, action.effect.upgrades);

  const timeEscalation = clamp(delaySeconds / rules.responseWindowSeconds, 0, 2);
  const demandEfficiency = 1 - infrastructure.efficiency * 0.24;
  const heatAdjustment = event.id === 'cold-snap' ? 1 - infrastructure.cleanHeat * 0.08 : 1;
  const demand = Math.max(
    rules.minimumDemand,
    rules.baseDemand * event.profile.demandMultiplier * (1 + timeEscalation * 0.08) * demandEfficiency * heatAdjustment - action.effect.demandReduction,
  );
  const renewable =
    (infrastructure.solarCapacity * 0.22 + infrastructure.windCapacity * 0.34) *
    rules.durationHours *
    event.profile.renewableMultiplier;
  const dispatchable = rules.baseDispatchableSupply * (0.94 + infrastructure.gridRedundancy * 0.06);
  const usableStorage = Math.min(action.effect.storageUse, infrastructure.storageCharge);
  const actionSupply = Math.max(0, action.effect.supply - action.effect.storageUse) + usableStorage;
  const available = renewable + dispatchable + actionSupply;
  const unserved = Math.max(0, demand - available);
  const operationalStability = clamp(100 * (1 - unserved / demand), 0, 100);

  const preparedness = clamp(
    0.3 * infrastructure.preparedness +
      0.35 * infrastructure.fieldVerification +
      0.35 * infrastructure.localKnowledge,
    0,
    1,
  );
  const actionFit = clamp(
    action.effect.actionFit *
      (0.55 + 0.25 * infrastructure.fieldVerification + 0.2 * infrastructure.localKnowledge),
    0,
    1,
  );
  const vulnerability = clamp(
    0.66 - before.resilience * 0.0032 + (100 - before.stability) * 0.0018,
    0.22,
    0.82,
  );
  const infrastructureMitigation =
    event.id === 'flood' ? infrastructure.drainage * 0.2 : infrastructure.gridRedundancy * 0.08;
  const impactRisk = clamp(
    event.profile.hazard * event.profile.exposure * vulnerability * (1 - preparedness) +
      timeEscalation * 0.14 - infrastructureMitigation,
    0,
    1,
  );
  const avoidedLoss = event.profile.baseLoss * preparedness * actionFit;
  const realizedLoss = Math.max(
    0,
    event.profile.baseLoss - avoidedLoss + unserved * 0.12 + impactRisk * 10 +
      event.profile.baseLoss * timeEscalation * 0.28,
  );

  const persistentSavings = infrastructure.efficiency * 2.4;
  const dispatchUsed = Math.max(9, Math.min(dispatchable, demand - renewable - actionSupply));
  const roundEmissions = Math.max(
    2,
    dispatchUsed * 0.46 + action.effect.fossilEnergy * 0.72 + action.effect.importEnergy * 0.3 +
      event.profile.carbonPressure + action.effect.emissions -
      renewable * infrastructure.renewableShare * 0.035,
  );

  const metrics: MetricSnapshot = {
    stability: roundTo(clamp(
      before.stability * 0.42 + operationalStability * 0.58 + action.effect.stability +
        infrastructure.gridRedundancy * 2 - realizedLoss * 0.15,
      0,
      100,
    )),
    budget: roundTo(
      before.budget - action.effect.cost - realizedLoss + rules.municipalRevenue +
        action.effect.longTermSavings + persistentSavings,
    ),
    emissions: roundTo(before.emissions + roundEmissions),
    resilience: roundTo(clamp(
      before.resilience + action.effect.resilience + preparedness * 3 - impactRisk * 13 -
        realizedLoss * 0.08 + infrastructure.gridRedundancy,
      0,
      100,
    )),
    satisfaction: roundTo(clamp(
      before.satisfaction + action.effect.satisfaction - (unserved / demand) * 24 - impactRisk * 5 -
        Math.max(0, -before.budget) * 0.02,
      0,
      100,
    )),
  };

  infrastructure = clampInfrastructure({
    ...infrastructure,
    storageCharge: infrastructure.storageCharge - usableStorage + Math.max(0, available - demand) * 0.22 + 1.5,
  });

  return {
    metrics,
    infrastructure,
    supply: {
      demand: roundTo(demand),
      renewable: roundTo(renewable),
      dispatchable: roundTo(dispatchable),
      imports: roundTo(action.effect.importEnergy),
      storage: roundTo(usableStorage),
      actionSupply: roundTo(actionSupply),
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
  };
}
