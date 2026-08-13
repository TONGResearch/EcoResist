export function createSessionId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `eco-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `eco-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
