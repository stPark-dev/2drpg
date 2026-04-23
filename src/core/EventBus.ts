export type Handler<T> = (payload: T) => void;
type AnyHandler = Handler<unknown>;

/**
 * 타입 안전 pub/sub. 이벤트 맵을 제네릭으로 받아 각 이벤트의 payload 타입을 보장한다.
 */
export class EventBus<Events extends Record<string, unknown>> {
  private readonly handlers = new Map<keyof Events, Set<AnyHandler>>();

  on<K extends keyof Events>(event: K, handler: Handler<Events[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as AnyHandler);
    return () => this.off(event, handler);
  }

  off<K extends keyof Events>(event: K, handler: Handler<Events[K]>): void {
    this.handlers.get(event)?.delete(handler as AnyHandler);
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const h of [...set]) (h as Handler<Events[K]>)(payload);
  }

  clear(): void {
    this.handlers.clear();
  }
}

/**
 * 엔진 전체에서 공유하는 글로벌 이벤트 맵. Phase가 진행되면서 채워진다.
 */
export type GameEvents = {
  ready: void;
};

export const gameBus = new EventBus<GameEvents>();
