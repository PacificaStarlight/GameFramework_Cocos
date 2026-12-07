import { FrameworkError, FrameworkErrorCode } from './FrameworkError';
import { GameFrameworkModule } from './GameFrameworkModule';
import { Log } from './Log';

function compareModules(
    a: GameFrameworkModule,
    b: GameFrameworkModule,
    registrationOrder: ReadonlyMap<string, number>,
): number {
    const priority = a.priority - b.priority;
    if (priority !== 0) {
        return priority;
    }
    return (registrationOrder.get(a.id) ?? 0) - (registrationOrder.get(b.id) ?? 0);
}

/** Singleton module registry. GameEntry owns the Cocos lifecycle; this class owns module lifecycle. */
export class GameFramework {
    private static _instance: GameFramework | null = null;

    static get instance(): GameFramework {
        if (GameFramework._instance === null) {
            GameFramework._instance = new GameFramework();
        }
        return GameFramework._instance;
    }

    private readonly moduleMap = new Map<string, GameFrameworkModule>();
    private readonly registrationOrder = new Map<string, number>();
    private moduleOrder: GameFrameworkModule[] = [];
    private initialized = false;
    private nextRegistrationOrder = 0;

    get isInitialized(): boolean {
        return this.initialized;
    }

    get modules(): readonly GameFrameworkModule[] {
        return this.moduleOrder;
    }

    register(module: GameFrameworkModule): void {
        if (this.initialized) {
            throw new FrameworkError(
                FrameworkErrorCode.MODULE_ALREADY_INITIALIZED,
                `Cannot register module "${module.id}" after initialization.`,
            );
        }
        if (this.moduleMap.has(module.id)) {
            throw new FrameworkError(
                FrameworkErrorCode.MODULE_DUPLICATE,
                `Module "${module.id}" is already registered.`,
            );
        }
        this.moduleMap.set(module.id, module);
        this.registrationOrder.set(module.id, this.nextRegistrationOrder);
        this.nextRegistrationOrder += 1;
    }

    initialize(): void {
        if (this.initialized) {
            return;
        }
        this.moduleOrder = this.sortModules();
        const initializedModules: GameFrameworkModule[] = [];
        try {
            for (const module of this.moduleOrder) {
                initializedModules.push(module);
                module.initialize();
            }
            this.initialized = true;
            Log.info('GameFramework', `Initialized ${this.moduleOrder.length} module(s).`);
        } catch (error) {
            for (let i = initializedModules.length - 1; i >= 0; i -= 1) {
                try {
                    initializedModules[i].shutdown();
                } catch (shutdownError) {
                    Log.error('GameFramework', `Rollback shutdown failed: ${initializedModules[i].id}`, shutdownError);
                }
            }
            this.moduleOrder = [];
            this.initialized = false;
            if (error instanceof FrameworkError) {
                throw error;
            }
            throw new FrameworkError(FrameworkErrorCode.MODULE_NOT_INITIALIZED, 'Module initialization failed.', error);
        }
    }

    update(dt: number, realDt: number = dt): void {
        if (!this.initialized) {
            return;
        }
        for (const module of this.moduleOrder) {
            try {
                module.update(dt, realDt);
            } catch (error) {
                Log.error('GameFramework', `Module update failed: ${module.id}`, error);
            }
        }
    }

    shutdown(): void {
        const modules = this.moduleOrder;
        this.moduleOrder = [];
        this.initialized = false;
        for (let i = modules.length - 1; i >= 0; i -= 1) {
            try {
                modules[i].shutdown();
            } catch (error) {
                Log.error('GameFramework', `Module shutdown failed: ${modules[i].id}`, error);
            }
        }
        this.moduleMap.clear();
        this.registrationOrder.clear();
        this.nextRegistrationOrder = 0;
        Log.info('GameFramework', 'Shutdown complete.');
    }

    getModule<T extends GameFrameworkModule>(id: string): T;
    getModule<T extends GameFrameworkModule>(type: new (...args: any[]) => T): T;
    getModule<T extends GameFrameworkModule>(idOrType: string | (new (...args: any[]) => T)): T {
        if (typeof idOrType === 'string') {
            const module = this.moduleMap.get(idOrType);
            if (!module) {
                throw new FrameworkError(
                    FrameworkErrorCode.MODULE_NOT_REGISTERED,
                    `Module "${idOrType}" is not registered.`,
                );
            }
            return module as T;
        }
        for (const module of this.moduleMap.values()) {
            if (module instanceof idOrType) {
                return module;
            }
        }
        throw new FrameworkError(
            FrameworkErrorCode.MODULE_NOT_REGISTERED,
            `Module of type "${idOrType.name}" is not registered.`,
        );
    }

    private sortModules(): GameFrameworkModule[] {
        const indegree = new Map<string, number>();
        const dependents = new Map<string, string[]>();

        for (const [id, module] of this.moduleMap) {
            indegree.set(id, 0);
            for (const dependencyId of module.dependencies) {
                const dependency = this.moduleMap.get(dependencyId);
                if (!dependency) {
                    throw new FrameworkError(
                        FrameworkErrorCode.MODULE_DEPENDENCY_MISSING,
                        `Module "${id}" depends on missing module "${dependencyId}".`,
                    );
                }
                indegree.set(id, (indegree.get(id) ?? 0) + 1);
                const list = dependents.get(dependencyId) ?? [];
                list.push(id);
                dependents.set(dependencyId, list);
            }
        }

        const ready: GameFrameworkModule[] = [];
        for (const [id, degree] of indegree) {
            if (degree === 0) {
                const module = this.moduleMap.get(id);
                if (module) {
                    ready.push(module);
                }
            }
        }
        ready.sort((a, b) => compareModules(a, b, this.registrationOrder));

        const order: GameFrameworkModule[] = [];
        while (ready.length > 0) {
            const module = ready.shift()!;
            order.push(module);
            for (const dependentId of dependents.get(module.id) ?? []) {
                const degree = (indegree.get(dependentId) ?? 0) - 1;
                indegree.set(dependentId, degree);
                if (degree === 0) {
                    const dependent = this.moduleMap.get(dependentId);
                    if (dependent) {
                        let index = 0;
                        while (index < ready.length
                            && compareModules(ready[index], dependent, this.registrationOrder) <= 0) {
                            index += 1;
                        }
                        ready.splice(index, 0, dependent);
                    }
                }
            }
        }

        if (order.length !== this.moduleMap.size) {
            throw new FrameworkError(
                FrameworkErrorCode.MODULE_DEPENDENCY_CYCLE,
                'Module dependency cycle detected.',
            );
        }
        return order;
    }
}
