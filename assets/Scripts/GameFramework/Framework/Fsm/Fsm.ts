import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { Log } from '../Core/Log';
import type { FsmState } from './FsmState';

export type FsmStateType<T> = new (fsm: Fsm<T>) => FsmState<T>;

interface PendingTransition<T> {
    readonly stateType: FsmStateType<T>;
    readonly data?: unknown;
}

/**
 * Synchronous FSM with reentrancy protection. A transition requested inside onEnter/onLeave
 * is queued and applied after the current transition finishes.
 */
export class Fsm<T> {
    private readonly states = new Map<FsmStateType<T>, FsmState<T>>();
    private currentState: FsmState<T> | undefined;
    private currentStateType: FsmStateType<T> | undefined;
    private pending: PendingTransition<T> | undefined;
    private changing = false;
    private destroyed = false;
    onStateChanged: ((previous: FsmState<T> | undefined, current: FsmState<T>) => void) | null = null;

    readonly owner: T;

    constructor(owner: T) {
        this.owner = owner;
    }

    addState(stateType: FsmStateType<T>): void {
        if (this.destroyed) {
            throw new FrameworkError(FrameworkErrorCode.FSM_STATE_MISSING, 'Cannot add a state to a destroyed FSM.');
        }
        if (this.states.has(stateType)) {
            throw new FrameworkError(
                FrameworkErrorCode.FSM_STATE_MISSING,
                `State "${stateType.name}" is already registered.`,
            );
        }
        this.states.set(stateType, new stateType(this));
    }

    hasState(stateType: FsmStateType<T>): boolean {
        return this.states.has(stateType);
    }

    getState<S extends FsmState<T>>(stateType: FsmStateType<T>): S | undefined {
        return this.states.get(stateType) as S | undefined;
    }

    get current(): FsmState<T> | undefined {
        return this.currentState;
    }

    get currentType(): FsmStateType<T> | undefined {
        return this.currentStateType;
    }

    get isChanging(): boolean {
        return this.changing;
    }

    start(stateType: FsmStateType<T>, data?: unknown): void {
        if (this.currentStateType === stateType) {
            return;
        }
        this.changeState(stateType, data);
    }

    changeState(stateType: FsmStateType<T>, data?: unknown): void {
        if (this.destroyed) {
            throw new FrameworkError(FrameworkErrorCode.FSM_STATE_MISSING, 'Cannot change state on a destroyed FSM.');
        }
        if (this.changing) {
            this.pending = { stateType, data };
            return;
        }
        this.transition(stateType, data);
        while (this.pending) {
            const pending = this.pending;
            this.pending = undefined;
            this.transition(pending.stateType, pending.data);
        }
    }

    update(dt: number): void {
        if (this.destroyed || this.changing) {
            return;
        }
        this.currentState?.onUpdate(dt);
    }

    shutdown(): void {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.pending = undefined;
        const previous = this.currentState;
        this.currentState = undefined;
        this.currentStateType = undefined;
        try {
            previous?.onLeave();
        } catch (error) {
            Log.error('Fsm', 'State leave failed during shutdown.', error);
        } finally {
            for (const state of this.states.values()) {
                try {
                    state.onDestroy();
                } catch (error) {
                    Log.error('Fsm', 'State destroy failed during shutdown.', error);
                }
            }
            this.states.clear();
        }
    }

    private transition(stateType: FsmStateType<T>, data?: unknown): void {
        const next = this.states.get(stateType);
        if (!next) {
            throw new FrameworkError(
                FrameworkErrorCode.FSM_STATE_MISSING,
                `State "${stateType.name}" is not registered.`,
            );
        }

        const previous = this.currentState;
        this.changing = true;
        try {
            if (previous) {
                previous.onLeave();
            }
            this.currentState = next;
            this.currentStateType = stateType;
            next.onEnter(data);
        } finally {
            this.changing = false;
        }
        this.onStateChanged?.(previous, next);
    }
}
