import { GameFramework } from '../Core/GameFramework';
import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { Log } from '../Core/Log';
import { ResourceLocation } from '../Resource/ResourceLocation';
import { ResourceManager } from '../Resource/ResourceManager';

/** Named JSON config documents. A config is parsed once and kept until unloaded. */
export class ConfigManager extends GameFrameworkModule {
    readonly id = 'ConfigManager';
    readonly dependencies = ['ResourceManager'];

    private resource!: ResourceManager;
    private readonly configs = new Map<string, unknown>();

    initialize(): void {
        this.resource = GameFramework.instance.getModule<ResourceManager>('ResourceManager');
        Log.info('ConfigManager', 'Ready.');
    }

    async load<T>(name: string, location: Omit<ResourceLocation, 'type'>): Promise<T> {
        const value = await this.resource.loadJson<T>(location);
        this.configs.set(name, value);
        return value;
    }

    has(name: string): boolean {
        return this.configs.has(name);
    }

    get<T>(name: string): T {
        if (!this.configs.has(name)) {
            throw new FrameworkError(FrameworkErrorCode.CONFIG_NOT_FOUND, `Config "${name}" is not loaded.`);
        }
        return this.configs.get(name) as T;
    }

    remove(name: string): boolean {
        return this.configs.delete(name);
    }

    clear(): void {
        this.configs.clear();
    }
}
