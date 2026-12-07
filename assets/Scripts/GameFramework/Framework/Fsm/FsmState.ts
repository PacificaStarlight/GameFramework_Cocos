import type { Fsm } from './Fsm';

/** A state owns no global data; its Fsm and owner are injected. Transitions are synchronous. */
export abstract class FsmState<T> {
    protected readonly fsm: Fsm<T>;

    constructor(fsm: Fsm<T>) {
        this.fsm = fsm;
    }

    onEnter(_data?: unknown): void {}
    onUpdate(_dt: number): void {}
    onLeave(): void {}
    onDestroy(): void {}
}
