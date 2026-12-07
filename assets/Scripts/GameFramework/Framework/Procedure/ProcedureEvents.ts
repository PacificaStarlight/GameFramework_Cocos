import type { EventArgs } from '../Event/EventManager';

export const ProcedureEvent = {
    Changed: 'Procedure.Changed',
} as const;

export class ProcedureChangedEventArgs implements EventArgs {
    previousName: string;
    currentName: string;

    constructor(previousName: string, currentName: string) {
        this.previousName = previousName;
        this.currentName = currentName;
    }

    clear(): void {
        this.previousName = '';
        this.currentName = '';
    }
}
