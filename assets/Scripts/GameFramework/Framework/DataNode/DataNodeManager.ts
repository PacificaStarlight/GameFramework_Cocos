import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { Log } from '../Core/Log';
import { DataNode } from './DataNode';

/** Runtime data tree; transient and saved data both live here. Persistence is the caller's job. */
export class DataNodeManager extends GameFrameworkModule {
    readonly id = 'DataNodeManager';
    private readonly rootNode = new DataNode('Root');

    initialize(): void {
        Log.info('DataNodeManager', 'Ready.');
    }

    get root(): DataNode {
        return this.rootNode;
    }

    getNode(path: string): DataNode | undefined {
        return this.rootNode.find(path);
    }

    getOrAddNode(path: string): DataNode {
        let node = this.rootNode;
        for (const segment of path.split('/').filter(Boolean)) {
            node = node.getOrAddChild(segment);
        }
        return node;
    }

    hasNode(path: string): boolean {
        return this.rootNode.find(path) !== undefined;
    }

    setData(path: string, value: unknown): void {
        this.getOrAddNode(path).setData(value);
    }

    getData<T>(path: string, defaultValue?: T): T {
        const node = this.getNode(path);
        if (!node) {
            if (defaultValue !== undefined) {
                return defaultValue;
            }
            throw new FrameworkError(FrameworkErrorCode.DATA_NODE_NOT_FOUND, `Data node "${path}" does not exist.`);
        }
        const value = node.getData<T>();
        if (value === undefined && defaultValue !== undefined) {
            return defaultValue;
        }
        return value;
    }

    removeNode(path: string): boolean {
        const segments = path.split('/').filter(Boolean);
        if (segments.length === 0) {
            this.rootNode.clear();
            return true;
        }
        const parentPath = segments.slice(0, -1).join('/');
        const parent = this.rootNode.find(parentPath);
        return parent?.removeChild(segments[segments.length - 1]) ?? false;
    }

    clear(): void {
        this.rootNode.clear();
    }
}
