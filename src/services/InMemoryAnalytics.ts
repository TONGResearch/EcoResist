import type { AnalyticsPort, AnonymousEvent } from './contracts';

export class InMemoryAnalytics implements AnalyticsPort {
  private readonly events: AnonymousEvent[] = [];

  record(event: AnonymousEvent): void {
    this.events.push({ ...event });
  }

  list(): readonly AnonymousEvent[] {
    return this.events;
  }
}
