import { GameFramework } from '../Core/GameFramework';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { EventManager } from '../Event/EventManager';
import { Fsm } from '../Fsm/Fsm';
import type { FsmStateType } from '../Fsm/Fsm';
import { ProcedureBase } from './ProcedureBase';
import { ProcedureChangedEventArgs, ProcedureEvent } from './ProcedureEvents';

/** Combines the generic FSM with the procedure-specific event/lifecycle. */
export class ProcedureManager extends GameFrameworkModule {
    readonly id = 'ProcedureManager';
    readonly dependencies = ['EventManager'];

    private readonly fsm = new Fsm<ProcedureManager>(this);
    private eventManager!: EventManager;

    initialize(): void {
        this.eventManager = GameFramework.instance.getModule<EventManager>('EventManager');
        this.eventManager.setEventOptions(ProcedureEvent.Changed, { allowNoHandler: true });
        this.fsm.onStateChanged = (previous, current) => {
            const previousName = previous instanceof ProcedureBase ? previous.procedureName : '';
            const currentName = current instanceof ProcedureBase ? current.procedureName : '';
            this.eventManager.emit(
                ProcedureEvent.Changed,
                new ProcedureChangedEventArgs(previousName, currentName),
            );
        };
    }

    addProcedure(procedureType: FsmStateType<ProcedureManager>): void {
        this.fsm.addState(procedureType);
    }

    startProcedure(procedureType: FsmStateType<ProcedureManager>, data?: unknown): void {
        this.fsm.start(procedureType, data);
    }

    changeProcedure(procedureType: FsmStateType<ProcedureManager>, data?: unknown): void {
        this.fsm.changeState(procedureType, data);
    }

    get currentProcedure(): ProcedureBase | undefined {
        return this.fsm.current as ProcedureBase | undefined;
    }

    get currentProcedureName(): string {
        return this.currentProcedure?.procedureName ?? '';
    }

    getProcedure<T extends ProcedureBase>(procedureType: FsmStateType<ProcedureManager>): T | undefined {
        return this.fsm.getState<T>(procedureType);
    }

    update(dt: number): void {
        this.fsm.update(dt);
    }

    shutdown(): void {
        this.fsm.shutdown();
    }
}
