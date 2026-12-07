import { instantiate, Layers, Node, Prefab } from 'cc';
import { GameFramework } from '../Core/GameFramework';
import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { Log } from '../Core/Log';
import { NodePoolAdapter } from '../Pool/NodePoolAdapter';
import { AssetHandle } from '../Resource/AssetHandle';
import { ResourceLocation } from '../Resource/ResourceLocation';
import { ResourceManager } from '../Resource/ResourceManager';
import { Entity } from './Entity';

export interface EntityInfo {
    readonly name: string;
    readonly entityType: new () => Entity;
    readonly prefab: ResourceLocation<Prefab>;
    readonly group?: string;
    readonly maxPoolSize?: number;
}

interface EntityGroup {
    readonly name: string;
    readonly root: Node;
    readonly ownedRoot: boolean;
    readonly entities: Set<Entity>;
}

interface EntityPoolRecord {
    readonly info: EntityInfo;
    readonly pool: NodePoolAdapter;
    readonly prefabHandle: AssetHandle<Prefab>;
}

/** Prefab-backed entities with per-entity groups and node pools. */
export class EntityManager extends GameFrameworkModule {
    readonly id = 'EntityManager';
    readonly dependencies = ['ResourceManager'];

    private resource!: ResourceManager;
    private root: Node | null = null;
    private readonly infos = new Map<string, EntityInfo>();
    private readonly groups = new Map<string, EntityGroup>();
    private readonly pools = new Map<string, EntityPoolRecord>();
    private readonly poolPromises = new Map<string, Promise<EntityPoolRecord>>();
    private readonly shownEntities = new Set<Entity>();
    private epoch = 0;

    initialize(): void {
        this.resource = GameFramework.instance.getModule<ResourceManager>('ResourceManager');
        Log.info('EntityManager', 'Ready.');
    }

    setRoot(root: Node): void {
        this.root = root;
        if (!this.groups.has('default')) {
            this.createGroup('default', root);
        }
    }

    addEntityGroup(name: string, root?: Node): void {
        if (this.groups.has(name)) {
            throw new FrameworkError(FrameworkErrorCode.ENTITY_DUPLICATE, `Entity group "${name}" already exists.`);
        }
        if (!root && !this.root) {
            throw new FrameworkError(FrameworkErrorCode.ENTITY_ROOT_MISSING, 'Call setRoot before adding an entity group.');
        }
        this.createGroup(name, root ?? this.root!);
    }

    addEntityInfo(info: EntityInfo): void {
        if (this.infos.has(info.name)) {
            throw new FrameworkError(FrameworkErrorCode.ENTITY_DUPLICATE, `Entity "${info.name}" is already registered.`);
        }
        this.infos.set(info.name, info);
    }

    getEntityInfo(name: string): EntityInfo | undefined {
        return this.infos.get(name);
    }

    get rootNode(): Node | null {
        return this.root;
    }

    async showEntity<T extends Entity>(entityName: string, userData?: unknown): Promise<T> {
        const info = this.infos.get(entityName);
        if (!info) {
            throw new FrameworkError(FrameworkErrorCode.ENTITY_NOT_FOUND, `Entity "${entityName}" is not registered.`);
        }
        const group = this.groups.get(info.group ?? 'default');
        if (!group) {
            throw new FrameworkError(FrameworkErrorCode.ENTITY_GROUP_MISSING, `Entity group "${info.group ?? 'default'}" is missing.`);
        }
        const record = await this.getPoolRecord(info);
        if (this.root === null || this.groups.get(group.name) !== group) {
            throw new FrameworkError(
                FrameworkErrorCode.MODULE_NOT_INITIALIZED,
                'EntityManager has been shut down.',
            );
        }
        const node = record.pool.get();
        node.name = entityName;
        group.root.addChild(node);
        node.active = true;

        const entityType = info.entityType;
        const entity = node.getComponent(entityType) ?? node.addComponent(entityType);
        try {
            entity.bindEntity(entityName, group.name, this);
            entity.initializeEntity(userData);
            entity.showEntity(userData);
        } catch (error) {
            // Half-initialized entities must not return to the pool.
            node.destroy();
            throw error;
        }
        group.entities.add(entity);
        this.shownEntities.add(entity);
        return entity as T;
    }

    /** Hides the entity and returns its node to the group pool. */
    hideEntity(entity: Entity): void {
        if (!this.shownEntities.has(entity)) {
            return;
        }
        this.destroyEntity(entity);
    }

    hideAll(): void {
        for (const entity of [...this.shownEntities]) {
            this.hideEntity(entity);
        }
    }

    destroyEntity(entity: Entity): void {
        const info = this.infos.get(entity.entityName);
        if (!info) {
            throw new FrameworkError(
                FrameworkErrorCode.ENTITY_NOT_FOUND,
                `Entity "${entity.entityName}" is not registered.`,
            );
        }
        const record = this.pools.get(entity.entityName);
        const group = this.groups.get(entity.entityGroup);
        if (!record) {
            throw new FrameworkError(
                FrameworkErrorCode.ENTITY_NOT_FOUND,
                `Entity "${entity.entityName}" has no pool record.`,
            );
        }
        this.shownEntities.delete(entity);
        try {
            entity.recycleEntity();
        } finally {
            group?.entities.delete(entity);
            record.pool.put(entity.node);
        }
    }

    getShownCount(): number {
        let count = 0;
        for (const entity of this.shownEntities) {
            if (entity.isShown) {
                count += 1;
            }
        }
        return count;
    }

    getShownEntities(entityName?: string): Entity[] {
        const entities = [...this.shownEntities].filter((entity) => entity.isShown);
        return entityName === undefined
            ? entities
            : entities.filter((entity) => entity.entityName === entityName);
    }

    getShownEntitiesByType<T extends Entity>(entityType: new () => T): T[] {
        return [...this.shownEntities]
            .filter((entity): entity is T => entity.isShown && entity instanceof entityType);
    }

    getShownEntitiesByGroup(groupName: string): Entity[] {
        return [...this.shownEntities]
            .filter((entity) => entity.isShown && entity.entityGroup === groupName);
    }

    update(dt: number): void {
        for (const entity of this.shownEntities) {
            entity.updateEntity(dt);
        }
    }

    shutdown(): void {
        this.epoch += 1;
        for (const group of [...this.groups.values()]) {
            for (const entity of [...group.entities]) {
                try {
                    entity.recycleEntity();
                } catch (error) {
                    Log.error('EntityManager', `Failed to recycle entity "${entity.entityName}".`, error);
                    if (entity.node.isValid) {
                        entity.node.destroy();
                    }
                } finally {
                    group.entities.delete(entity);
                }
            }
        }
        this.shownEntities.clear();
        for (const [name, record] of [...this.pools]) {
            try {
                record.pool.clear();
            } catch (error) {
                Log.error('EntityManager', `Failed to clear pool "${name}".`, error);
            } finally {
                record.prefabHandle.release();
                this.pools.delete(name);
            }
        }
        this.poolPromises.clear();
        this.infos.clear();
        for (const group of this.groups.values()) {
            if (group.ownedRoot) {
                try {
                    group.root.destroy();
                } catch (error) {
                    Log.error('EntityManager', `Failed to destroy group "${group.name}".`, error);
                }
            }
        }
        this.groups.clear();
        this.root = null;
    }

    private createGroup(name: string, root: Node): void {
        const ownedRoot = root === this.root;
        if (ownedRoot) {
            const node = new Node(name);
            node.layer = Layers.Enum.UI_2D;
            root.addChild(node);
            this.groups.set(name, { name, root: node, ownedRoot: true, entities: new Set() });
            return;
        }
        this.groups.set(name, { name, root, ownedRoot: false, entities: new Set() });
    }

    private getPoolRecord(info: EntityInfo): Promise<EntityPoolRecord> {
        const cached = this.pools.get(info.name);
        if (cached) {
            return Promise.resolve(cached);
        }
        const pending = this.poolPromises.get(info.name);
        if (pending) {
            return pending;
        }

        const epoch = this.epoch;
        const promise = this.resource.loadAsset<Prefab>(info.prefab).then((handle) => {
            if (epoch !== this.epoch || this.root === null) {
                handle.release();
                throw new FrameworkError(
                    FrameworkErrorCode.MODULE_NOT_INITIALIZED,
                    'EntityManager has been shut down.',
                );
            }
            const pool = new NodePoolAdapter({
                create: () => instantiate(handle.asset),
                maxSize: info.maxPoolSize ?? 8,
            });
            const record: EntityPoolRecord = { info, pool, prefabHandle: handle };
            this.pools.set(info.name, record);
            this.poolPromises.delete(info.name);
            return record;
        }).catch((error: unknown) => {
            this.poolPromises.delete(info.name);
            throw error instanceof FrameworkError
                ? error
                : new FrameworkError(
                    FrameworkErrorCode.ENTITY_NOT_FOUND,
                    `Failed to prepare entity "${info.name}".`,
                    error,
                );
        });
        this.poolPromises.set(info.name, promise);
        return promise;
    }
}
