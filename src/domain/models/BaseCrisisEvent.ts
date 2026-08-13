import type { CrisisProfile, DistrictId, LocalizedText } from './types';
import type { GameAction } from './GameAction';

export abstract class BaseCrisisEvent {
  constructor(
    readonly id: string,
    readonly district: DistrictId,
    readonly icon: string,
    readonly category: LocalizedText,
    readonly title: LocalizedText,
    readonly description: LocalizedText,
    readonly sourceLabel: LocalizedText,
    readonly profile: CrisisProfile,
    readonly actions: GameAction[],
  ) {}
}
