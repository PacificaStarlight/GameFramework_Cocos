/** A named, parented data node. Paths are slash-separated, e.g. "player/stats/level". */
export class DataNode {
    readonly name: string;
    parent: DataNode | null = null;
    private readonly children = new Map<string, DataNode>();
    private value: unknown;

    constructor(name = 'Root') {
        this.name = name;
    }

    get childCount(): number {
        return this.children.size;
    }

    getData<T>(): T {
        return this.value as T;
    }

    setData(value: unknown): void {
        this.value = value;
    }

    getChild(name: string): DataNode | undefined {
        return this.children.get(name);
    }

    getOrAddChild(name: string): DataNode {
        const existing = this.children.get(name);
        if (existing) {
            return existing;
        }
        const child = new DataNode(name);
        this.addChild(child);
        return child;
    }

    addChild(child: DataNode): void {
        if (child.parent) {
            child.parent.removeChild(child.name);
        }
        const existing = this.children.get(child.name);
        if (existing && existing !== child) {
            existing.parent = null;
        }
        child.parent = this;
        this.children.set(child.name, child);
    }

    removeChild(name: string): boolean {
        const child = this.children.get(name);
        if (!child) {
            return false;
        }
        child.parent = null;
        this.children.delete(name);
        return true;
    }

    find(path: string): DataNode | undefined {
        let node: DataNode | undefined = this;
        for (const segment of path.split('/').filter(Boolean)) {
            node = node?.getChild(segment);
            if (!node) {
                return undefined;
            }
        }
        return node;
    }

    clear(): void {
        for (const child of this.children.values()) {
            child.parent = null;
        }
        this.children.clear();
        this.value = undefined;
    }
}
