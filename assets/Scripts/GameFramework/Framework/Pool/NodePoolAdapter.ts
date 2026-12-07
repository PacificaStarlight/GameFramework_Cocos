import { Node, NodePool, Tween, UIOpacity } from 'cc';

export interface NodePoolAdapterOptions {
    create: () => Node;
    reset?: (node: Node) => void;
    maxSize?: number;
}

/**
 * Cocos NodePool storage + explicit instantiation. NodePool alone needs a PoolHandler component;
 * this adapter keeps the factory in code and resets the state that is easy to leak on reuse.
 */
export class NodePoolAdapter {
    private readonly pool = new NodePool();
    private readonly create: () => Node;
    private readonly reset?: (node: Node) => void;
    private readonly maxSize: number;

    constructor(options: NodePoolAdapterOptions) {
        this.create = options.create;
        this.reset = options.reset;
        this.maxSize = Math.max(0, options.maxSize ?? 0);
    }

    get size(): number {
        return this.pool.size();
    }

    get(): Node {
        const node = this.pool.get();
        if (node) {
            node.active = true;
            return node;
        }
        return this.create();
    }

    put(node: Node): void {
        this.resetNode(node);
        if (this.maxSize > 0 && this.pool.size() >= this.maxSize) {
            node.destroy();
            return;
        }
        this.pool.put(node);
    }

    clear(): void {
        this.pool.clear();
    }

    private resetNode(node: Node): void {
        Tween.stopAllByTarget(node);
        for (const component of node.components) {
            const maybeScheduler = component as unknown as { unscheduleAllCallbacks?: () => void };
            maybeScheduler.unscheduleAllCallbacks?.();
        }
        node.removeFromParent();
        node.active = false;
        node.setPosition(0, 0, 0);
        node.setRotationFromEuler(0, 0, 0);
        node.setScale(1, 1, 1);
        const opacity = node.getComponent(UIOpacity);
        if (opacity) {
            opacity.opacity = 255;
        }
        this.reset?.(node);
    }
}
