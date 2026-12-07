export interface ObjectPoolOptions<T> {
    create: () => T;
    reset?: (item: T) => void;
    destroy?: (item: T) => void;
    maxSize?: number;
}

/** Generic object pool. Keeps the hot path allocation-free; exceeding maxSize destroys. */
export class ObjectPool<T> {
    private readonly items: T[] = [];
    private readonly create: () => T;
    private readonly reset?: (item: T) => void;
    private readonly destroy?: (item: T) => void;
    private readonly maxSize: number;

    constructor(options: ObjectPoolOptions<T>) {
        this.create = options.create;
        this.reset = options.reset;
        this.destroy = options.destroy;
        this.maxSize = Math.max(0, options.maxSize ?? 0);
    }

    get size(): number {
        return this.items.length;
    }

    get(): T {
        const item = this.items.pop();
        if (item !== undefined) {
            return item;
        }
        return this.create();
    }

    put(item: T): void {
        this.reset?.(item);
        if (this.maxSize > 0 && this.items.length >= this.maxSize) {
            this.destroy?.(item);
            return;
        }
        this.items.push(item);
    }

    clear(): void {
        for (const item of this.items) {
            this.destroy?.(item);
        }
        this.items.length = 0;
    }
}
