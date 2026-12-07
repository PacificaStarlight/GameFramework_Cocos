import { FsmState } from '../Fsm/FsmState';
import type { ProcedureManager } from './ProcedureManager';

/** Project procedures extend this class. Keep transitions synchronous and load async inside onEnter. */
export abstract class ProcedureBase extends FsmState<ProcedureManager> {
    abstract readonly procedureName: string;

    protected get manager(): ProcedureManager {
        return this.fsm.owner;
    }
}
