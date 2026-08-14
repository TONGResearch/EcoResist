import type { GameState, LocalizedText } from '../domain/models/types';

export interface GameRepository {
  load(): Promise<GameState | null>;
  save(state: GameState): Promise<void>;
  clear(): Promise<void>;
}

export interface AnonymousEvent {
  sessionId: string;
  name: 'session_started' | 'quiz_completed' | 'decision_confirmed' | 'game_completed';
  round?: number;
  eventId?: string;
  actionId?: string;
}

export interface AnalyticsPort {
  record(event: AnonymousEvent): void;
  list(): readonly AnonymousEvent[];
}

export interface AdvisorContext {
  state: GameState;
  eventId: string;
}

export interface AdvisorPort {
  getRoundBrief(context: AdvisorContext): LocalizedText;
}
