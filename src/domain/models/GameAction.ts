import type {
  ActionEffect,
  InfrastructureKey,
  InfrastructureState,
  LocalizedText,
} from './types';
import { DEFAULT_GAME_RULES } from '../engine/GameRules';

export interface ActionRequirement {
  key: InfrastructureKey;
  minimum: number;
  label: LocalizedText;
}

const EMPTY_EFFECT: ActionEffect = {
  cost: 0,
  supply: 0,
  demandReduction: 0,
  fossilEnergy: 0,
  importEnergy: 0,
  storageUse: 0,
  stability: 0,
  emissions: 0,
  resilience: 0,
  satisfaction: 0,
  preparedness: 0,
  fieldVerification: 0,
  localKnowledge: 0,
  longTermSavings: 0,
  actionFit: 0.75,
  upgrades: {},
};

export class GameAction {
  readonly effect: ActionEffect;

  constructor(
    readonly id: string,
    readonly title: LocalizedText,
    readonly description: LocalizedText,
    effect: Partial<ActionEffect>,
    readonly tag: LocalizedText,
    readonly requirement?: ActionRequirement,
  ) {
    this.effect = {
      ...EMPTY_EFFECT,
      ...effect,
      upgrades: { ...EMPTY_EFFECT.upgrades, ...effect.upgrades },
    };
  }

  isAvailable(budget: number, infrastructure: InfrastructureState): boolean {
    // The prototype models a limited municipal emergency credit line. It keeps
    // a low-budget crisis actionable, while the engine still ends the game if
    // the resolved balance crosses the fiscal-collapse threshold.
    const meetsBudget = budget - this.effect.cost >= DEFAULT_GAME_RULES.emergencyCreditLimit;
    const meetsInfrastructure = this.requirement
      ? infrastructure[this.requirement.key] >= this.requirement.minimum
      : true;
    return meetsBudget && meetsInfrastructure;
  }
}
