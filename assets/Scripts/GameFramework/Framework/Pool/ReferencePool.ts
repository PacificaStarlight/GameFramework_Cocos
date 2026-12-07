export interface IReference {
    clear(): void;
}

type ReferenceConstructor<T extends IReference> = new () => T;

/** Static type-based reference pool, matching GameFramework's ReferencePool. */
export class ReferencePool {
    private static readonly pools = new Map<Function, IReference[]>();

    static acquire<T extends IReference>(type: ReferenceConstructor<T>): T {
        const pool = ReferencePool.pools.get(type);
        const reference = pool?.pop();
        if (reference) {
            return reference as T;
        }
        return new type();
    }

    static release(reference: IReference): void {
        reference.clear();
        const type = reference.constructor;
        let pool = ReferencePool.pools.get(type);
        if (!pool) {
            pool = [];
            ReferencePool.pools.set(type, pool);
        }
        pool.push(reference);
    }

    static clearAll(): void {
        ReferencePool.pools.clear();
    }

    static getCount(type?: Function): number {
        if (type) {
            return ReferencePool.pools.get(type)?.length ?? 0;
        }
        let total = 0;
        for (const pool of ReferencePool.pools.values()) {
            total += pool.length;
        }
        return total;
    }
}
