import type { AnalyticsPort, AnonymousEvent } from './contracts';
import { GameApiClient } from './GameApiClient';
import { InMemoryAnalytics } from './InMemoryAnalytics';

export class SyncedAnalytics implements AnalyticsPort {
  private readonly local = new InMemoryAnalytics();

  constructor(private readonly api: GameApiClient) {}

  record(event: AnonymousEvent): void {
    this.local.record(event);
    this.api.recordEvent(event);
  }

  list(): readonly AnonymousEvent[] {
    return this.local.list();
  }
}
