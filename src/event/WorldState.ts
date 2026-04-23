import type { Condition } from './EventScript';

/**
 * 전역 플래그/변수 저장소. 이벤트 인터프리터가 읽고 쓰며,
 * 세이브 파일로 직렬화될 예정 (Phase 6).
 *
 *   flags: boolean 상태 (스위치) — "열쇠 획득", "촌장과 대화함" 등
 *   vars : number 상태 (카운터) — "잡은 슬라임 수", "소지금" 등
 */
export interface WorldStateSnapshot {
  flags: Record<string, boolean>;
  variables: Record<string, number>;
}

export class WorldState {
  private readonly flags = new Map<string, boolean>();
  private readonly vars = new Map<string, number>();

  getFlag(key: string): boolean {
    return this.flags.get(key) ?? false;
  }

  setFlag(key: string, value: boolean): void {
    this.flags.set(key, value);
  }

  getVar(key: string): number {
    return this.vars.get(key) ?? 0;
  }

  setVar(key: string, value: number): void {
    this.vars.set(key, value);
  }

  addVar(key: string, delta: number): void {
    this.vars.set(key, this.getVar(key) + delta);
  }

  evaluate(cond: Condition): boolean {
    switch (cond.type) {
      case 'flag':
        return this.getFlag(cond.key) === (cond.equals ?? true);
      case 'varEq':
        return this.getVar(cond.key) === cond.value;
      case 'varGte':
        return this.getVar(cond.key) >= cond.value;
      case 'varLte':
        return this.getVar(cond.key) <= cond.value;
      case 'not':
        return !this.evaluate(cond.of);
      case 'and':
        return cond.of.every((c) => this.evaluate(c));
      case 'or':
        return cond.of.some((c) => this.evaluate(c));
    }
  }

  snapshot(): WorldStateSnapshot {
    return {
      flags: Object.fromEntries(this.flags),
      variables: Object.fromEntries(this.vars),
    };
  }

  restore(snap: WorldStateSnapshot): void {
    this.flags.clear();
    this.vars.clear();
    for (const [k, v] of Object.entries(snap.flags)) this.flags.set(k, v);
    for (const [k, v] of Object.entries(snap.variables)) this.vars.set(k, v);
  }

  clear(): void {
    this.flags.clear();
    this.vars.clear();
  }
}
