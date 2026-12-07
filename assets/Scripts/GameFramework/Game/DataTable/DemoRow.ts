import { FrameworkError, FrameworkErrorCode } from '../../Framework/Core/FrameworkError';
import { DataRow } from '../../Framework/DataTable/DataTable';

export interface DemoRow extends DataRow {
    readonly id: number;
    readonly name: string;
    readonly speed: number;
}

export function createDemoRow(raw: Record<string, unknown>): DemoRow {
    const id = Number(raw.id);
    const name = raw.name;
    const speed = Number(raw.speed);

    if (!Number.isFinite(id) || typeof name !== 'string' || !Number.isFinite(speed)) {
        throw new FrameworkError(FrameworkErrorCode.DATA_TABLE_INVALID, 'Invalid demo row.', raw);
    }
    return { id, name, speed };
}
