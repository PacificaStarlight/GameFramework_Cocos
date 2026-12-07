import { Log } from '../../Framework/Core/Log';
import { ProcedureBase } from '../../Framework/Procedure/ProcedureBase';
import { ProcedurePreload } from './ProcedurePreload';

export class ProcedureLaunch extends ProcedureBase {
    readonly procedureName = 'Launch';

    onEnter(): void {
        Log.info('ProcedureLaunch', 'Startup complete, moving to preload.');
        this.manager.changeProcedure(ProcedurePreload);
    }
}
