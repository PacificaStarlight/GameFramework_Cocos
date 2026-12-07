import { BlockInputEvents, instantiate, js, Layers, Node, Prefab, SafeArea, UITransform } from 'cc';
import { GameFramework } from '../Core/GameFramework';
import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { Log } from '../Core/Log';
import { NodePoolAdapter } from '../Pool/NodePoolAdapter';
import { AssetHandle } from '../Resource/AssetHandle';
import { ResourceLocation } from '../Resource/ResourceLocation';
import { ResourceManager } from '../Resource/ResourceManager';
import { UIView } from './UIView';

export interface UIOptions {
    /** Defaults to "Normal". Layers are created in first-use order. */
    layer?: string;
    userData?: unknown;
    /** Full-screen views should block input; default true. */
    blockInput?: boolean;
    safeArea?: boolean;
}

interface ViewRecord {
    readonly prefabHandle: AssetHandle<Prefab>;
    readonly pool: NodePoolAdapter;
}

interface ActiveView {
    readonly view: UIView;
    readonly layer: string;
    readonly record: ViewRecord;
}

/** Readable in release builds too: class names may be minified there. */
function viewTypeName(viewType: new () => UIView): string {
    return js.getClassName(viewType) || viewType.name;
}

/** Prefab UI views with named layers, one open instance per view type, input blocking and pooling. */
export class UIManager extends GameFrameworkModule {
    readonly id = 'UIManager';
    readonly dependencies = ['ResourceManager'];

    private resource!: ResourceManager;
    private root: Node | null = null;
    private readonly layers = new Map<string, Node>();
    private readonly records = new Map<string, ViewRecord>();
    private readonly recordPromises = new Map<string, Promise<ViewRecord>>();
    private readonly active = new Map<string, ActiveView>();
    private readonly opening = new Map<string, Promise<UIView>>();
    private epoch = 0;

    initialize(): void {
        this.resource = GameFramework.instance.getModule<ResourceManager>('ResourceManager');
        Log.info('UIManager', 'Ready.');
    }

    setRoot(root: Node): void {
        this.root = root;
    }

    addLayer(name: string, siblingIndex?: number): Node {
        const existing = this.layers.get(name);
        if (existing) {
            return existing;
        }
        if (!this.root) {
            throw new FrameworkError(FrameworkErrorCode.UI_ROOT_MISSING, 'Call setRoot before adding a UI layer.');
        }
        const layer = new Node(`UI_${name}`);
        layer.layer = Layers.Enum.UI_2D;
        layer.addComponent(UITransform);
        this.root.addChild(layer);
        if (siblingIndex !== undefined) {
            layer.setSiblingIndex(siblingIndex);
        }
        this.layers.set(name, layer);
        return layer;
    }

    getLayer(name = 'Normal'): Node {
        return this.layers.get(name) ?? this.addLayer(name);
    }

    async openView<T extends UIView>(
        viewType: new () => T,
        location: ResourceLocation<Prefab>,
        options: UIOptions = {},
    ): Promise<T> {
        const layerName = options.layer ?? 'Normal';
        const viewName = viewTypeName(viewType);
        const key = `${layerName}|${viewName}`;
        const active = this.active.get(key);
        if (active) {
            throw new FrameworkError(
                FrameworkErrorCode.UI_DUPLICATE_OPEN,
                `UI view "${viewName}" is already open in layer "${layerName}".`,
            );
        }
        const pending = this.opening.get(key);
        if (pending) {
            return pending as Promise<T>;
        }

        const promise = this.openInternal(viewType, location, layerName, options);
        this.opening.set(key, promise as Promise<UIView>);
        try {
            return await promise;
        } finally {
            this.opening.delete(key);
        }
    }

    getView<T extends UIView>(viewType: new () => T, layer = 'Normal'): T | undefined {
        const record = this.active.get(`${layer}|${viewTypeName(viewType)}`);
        return record?.view as T | undefined;
    }

    closeView(view: UIView): void {
        const key = `${view.layerName}|${view.viewName}`;
        const active = this.active.get(key);
        if (!active || active.view !== view) {
            return;
        }
        this.active.delete(key);
        try {
            view.onClose();
        } finally {
            view.endLifecycle();
            active.record.pool.put(view.node);
        }
    }

    closeViewByName(viewType: new () => UIView, layer = 'Normal'): boolean {
        const record = this.active.get(`${layer}|${viewTypeName(viewType)}`);
        if (!record) {
            return false;
        }
        this.closeView(record.view);
        return true;
    }

    closeAll(): void {
        for (const active of [...this.active.values()]) {
            try {
                this.closeView(active.view);
            } catch (error) {
                Log.error('UIManager', `Failed to close view "${active.view.viewName}".`, error);
            }
        }
    }

    update(dt: number): void {
        for (const active of this.active.values()) {
            active.view.onUpdateView(dt);
        }
    }

    shutdown(): void {
        this.epoch += 1;
        this.closeAll();
        this.active.clear();
        for (const record of this.records.values()) {
            try {
                record.pool.clear();
            } catch (error) {
                Log.error('UIManager', 'Failed to clear a view pool.', error);
            } finally {
                record.prefabHandle.release();
            }
        }
        this.records.clear();
        this.recordPromises.clear();
        this.opening.clear();
        for (const layer of this.layers.values()) {
            try {
                layer.destroy();
            } catch (error) {
                Log.error('UIManager', 'Failed to destroy a UI layer.', error);
            }
        }
        this.layers.clear();
        this.root = null;
    }

    private async openInternal<T extends UIView>(
        viewType: new () => T,
        location: ResourceLocation<Prefab>,
        layerName: string,
        options: UIOptions,
    ): Promise<T> {
        if (!this.root) {
            throw new FrameworkError(FrameworkErrorCode.UI_ROOT_MISSING, 'Call setRoot before opening a UI view.');
        }
        const epoch = this.epoch;
        const viewName = viewTypeName(viewType);
        const record = await this.getViewRecord(viewType, location);
        if (epoch !== this.epoch || !this.root) {
            throw new FrameworkError(
                FrameworkErrorCode.MODULE_NOT_INITIALIZED,
                'UIManager has been shut down.',
            );
        }
        const layer = this.getLayer(layerName);
        const node = record.pool.get();
        node.name = viewName;
        layer.addChild(node);
        node.active = true;

        const view = node.getComponent(viewType) ?? node.addComponent(viewType);
        view.bindView(viewName, layerName);
        view.beginLifecycle();

        if (options.blockInput !== false) {
            const blockInput = node.getComponent(BlockInputEvents) ?? node.addComponent(BlockInputEvents);
            blockInput.enabled = true;
        } else {
            const blockInput = node.getComponent(BlockInputEvents);
            if (blockInput) {
                blockInput.enabled = false;
            }
        }
        if (options.safeArea) {
            const safeArea = node.getComponent(SafeArea) ?? node.addComponent(SafeArea);
            safeArea.enabled = true;
        } else {
            const safeArea = node.getComponent(SafeArea);
            if (safeArea) {
                safeArea.enabled = false;
            }
        }

        try {
            view.onOpen(options.userData);
        } catch (error) {
            // A partially opened view must not return to the pool; its children/state are unknown.
            view.endLifecycle();
            node.destroy();
            throw error instanceof FrameworkError
                ? error
                : new FrameworkError(
                    FrameworkErrorCode.UI_NOT_FOUND,
                    `UI view "${viewName}" failed to open.`,
                    error,
                );
        }
        this.active.set(`${layerName}|${viewName}`, { view, layer: layerName, record });
        return view;
    }

    private getViewRecord(viewType: new () => UIView, location: ResourceLocation<Prefab>): Promise<ViewRecord> {
        const viewName = viewTypeName(viewType);
        const key = viewName;
        const cached = this.records.get(key);
        if (cached) {
            return Promise.resolve(cached);
        }
        const pending = this.recordPromises.get(key);
        if (pending) {
            return pending;
        }
        const epoch = this.epoch;
        const promise = this.resource.loadAsset<Prefab>(location).then((handle) => {
            if (epoch !== this.epoch || !this.root) {
                handle.release();
                throw new FrameworkError(
                    FrameworkErrorCode.MODULE_NOT_INITIALIZED,
                    'UIManager has been shut down.',
                );
            }
            const record: ViewRecord = {
                prefabHandle: handle,
                pool: new NodePoolAdapter({ create: () => instantiate(handle.asset), maxSize: 4 }),
            };
            this.records.set(key, record);
            this.recordPromises.delete(key);
            return record;
        }).catch((error: unknown) => {
            this.recordPromises.delete(key);
            throw error instanceof FrameworkError
                ? error
                : new FrameworkError(
                    FrameworkErrorCode.RESOURCE_LOAD_FAILED,
                    `Failed to prepare UI view "${viewName}".`,
                    error,
                );
        });
        this.recordPromises.set(key, promise);
        return promise;
    }
}
