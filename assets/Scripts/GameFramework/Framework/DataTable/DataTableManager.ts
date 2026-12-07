import { GameFramework } from '../Core/GameFramework';
import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { Log } from '../Core/Log';
import { ResourceLocation } from '../Resource/ResourceLocation';
import { ResourceManager } from '../Resource/ResourceManager';
import { DataTable } from './DataTable';
import type { DataRow } from './DataTable';

export type DataRowFactory<T extends DataRow> = (raw: Record<string, unknown>) => T;

/** Loads JSON arrays of rows into validated DataTable instances. */
export class DataTableManager extends GameFrameworkModule {
    readonly id = 'DataTableManager';
    readonly dependencies = ['ResourceManager'];

    private resource!: ResourceManager;
    private readonly tables = new Map<string, DataTable<DataRow>>();

    initialize(): void {
        this.resource = GameFramework.instance.getModule<ResourceManager>('ResourceManager');
        Log.info('DataTableManager', 'Ready.');
    }

    async load<T extends DataRow>(
        name: string,
        location: Omit<ResourceLocation, 'type'>,
        createRow: DataRowFactory<T>,
    ): Promise<DataTable<T>> {
        const raw = await this.resource.loadJson<unknown>(location);
        if (!Array.isArray(raw)) {
            throw new FrameworkError(
                FrameworkErrorCode.DATA_TABLE_INVALID,
                `Data table "${name}" must be a JSON array.`,
            );
        }

        const table = new DataTable<T>(name);
        for (const item of raw) {
            if (typeof item !== 'object' || item === null || Array.isArray(item)) {
                throw new FrameworkError(
                    FrameworkErrorCode.DATA_TABLE_INVALID,
                    `Data table "${name}" contains a non-object row.`,
                );
            }
            table.addRow(createRow(item as Record<string, unknown>));
        }
        this.tables.set(name, table as DataTable<DataRow>);
        return table;
    }

    has(name: string): boolean {
        return this.tables.has(name);
    }

    get<T extends DataRow>(name: string): DataTable<T> {
        const table = this.tables.get(name);
        if (!table) {
            throw new FrameworkError(FrameworkErrorCode.DATA_TABLE_NOT_FOUND, `Data table "${name}" is not loaded.`);
        }
        return table as DataTable<T>;
    }

    remove(name: string): boolean {
        return this.tables.delete(name);
    }

    clear(): void {
        this.tables.clear();
    }
}
