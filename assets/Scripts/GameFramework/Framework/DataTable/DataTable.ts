import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';

export type DataRowId = number | string;

export interface DataRow {
    readonly id: DataRowId;
}

/** One in-memory table. Duplicate ids are rejected; parsing belongs to a DataRowFactory. */
export class DataTable<T extends DataRow> {
    readonly name: string;
    private readonly rows = new Map<DataRowId, T>();

    constructor(name: string) {
        this.name = name;
    }

    get count(): number {
        return this.rows.size;
    }

    addRow(row: T): void {
        if (row.id === undefined || row.id === null || row.id === '') {
            throw new FrameworkError(
                FrameworkErrorCode.DATA_TABLE_INVALID,
                `Table "${this.name}" has a row without id.`,
            );
        }
        if (this.rows.has(row.id)) {
            throw new FrameworkError(
                FrameworkErrorCode.DATA_TABLE_DUPLICATE_ID,
                `Table "${this.name}" already contains id "${String(row.id)}".`,
            );
        }
        this.rows.set(row.id, row);
    }

    getRow(id: DataRowId): T | undefined {
        return this.rows.get(id);
    }

    hasRow(id: DataRowId): boolean {
        return this.rows.has(id);
    }

    removeRow(id: DataRowId): boolean {
        return this.rows.delete(id);
    }

    getAllRows(): readonly T[] {
        return [...this.rows.values()];
    }

    clear(): void {
        this.rows.clear();
    }
}
