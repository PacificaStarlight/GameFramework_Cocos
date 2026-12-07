import { assetManager, AssetManager, Asset, JsonAsset } from 'cc';
import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { Log } from '../Core/Log';
import { AssetHandle } from './AssetHandle';
import { ResourceLoadOptions, ResourceLocation } from './ResourceLocation';

interface AssetRecord {
    readonly asset: Asset;
    readonly handles: Set<AssetHandle>;
}

const DEFAULT_BUNDLE = 'resources';
const BUILTIN_BUNDLES = new Set([DEFAULT_BUNDLE, 'internal']);

/**
 * Cocos assetManager/Bundle wrapper: merged requests, per-caller handles, logical cancellation,
 * groups and release. It deliberately does not build a version list/updater/verifier.
 */
export class ResourceManager extends GameFrameworkModule {
    readonly id = 'ResourceManager';

    private readonly bundles = new Map<string, AssetManager.Bundle>();
    private readonly bundlePromises = new Map<string, Promise<AssetManager.Bundle>>();
    private readonly assetPromises = new Map<string, Promise<Asset>>();
    private readonly assetRecords = new Map<string, AssetRecord>();
    private readonly groups = new Map<string, Set<AssetHandle>>();
    private disposed = false;
    private epoch = 0;

    initialize(): void {
        this.disposed = false;
        Log.info('ResourceManager', 'Ready.');
    }

    async loadBundle(nameOrUrl: string): Promise<AssetManager.Bundle> {
        this.assertActive();
        const epoch = this.epoch;
        const cached = this.bundles.get(nameOrUrl) ?? assetManager.getBundle(nameOrUrl);
        if (cached) {
            this.bundles.set(nameOrUrl, cached);
            return cached;
        }
        const pending = this.bundlePromises.get(nameOrUrl);
        if (pending) {
            return pending;
        }
        const promise = new Promise<AssetManager.Bundle>((resolve, reject) => {
            assetManager.loadBundle(nameOrUrl, (error, bundle) => {
                if (this.disposed || epoch !== this.epoch) {
                    // Leave the late bundle in the engine cache; another session may already use it.
                    this.bundlePromises.delete(nameOrUrl);
                    reject(new FrameworkError(
                        FrameworkErrorCode.MODULE_NOT_INITIALIZED,
                        'ResourceManager has been shut down.',
                    ));
                    return;
                }
                if (error || !bundle) {
                    this.bundlePromises.delete(nameOrUrl);
                    reject(new FrameworkError(
                        FrameworkErrorCode.BUNDLE_LOAD_FAILED,
                        `Failed to load bundle "${nameOrUrl}".`,
                        error,
                    ));
                    return;
                }
                this.bundles.set(nameOrUrl, bundle);
                this.bundlePromises.delete(nameOrUrl);
                resolve(bundle);
            });
        });
        this.bundlePromises.set(nameOrUrl, promise);
        return promise;
    }

    async loadAsset<T extends Asset = Asset>(
        location: ResourceLocation<T>,
        options: ResourceLoadOptions = {},
    ): Promise<AssetHandle<T>> {
        this.assertActive();
        const raw = this.loadRaw(location);
        const createHandle = (asset: Asset): AssetHandle<T> => {
            if (this.disposed) {
                throw new FrameworkError(
                    FrameworkErrorCode.MODULE_NOT_INITIALIZED,
                    'ResourceManager has been shut down.',
                );
            }
            const key = this.getKey(location);
            const record = this.assetRecords.get(key);
            if (!record) {
                throw new FrameworkError(
                    FrameworkErrorCode.RESOURCE_LOAD_FAILED,
                    `Asset record missing for "${location.path}".`,
                );
            }
            asset.addRef();
            const handle = new AssetHandle(asset as T, location, this);
            record.handles.add(handle);
            if (options.group) {
                this.addToGroup(options.group, handle);
            }
            return handle;
        };

        if (!options.cancelToken && !options.timeout) {
            return raw.then(createHandle);
        }

        return new Promise<AssetHandle<T>>((resolve, reject) => {
            let settled = false;
            let timer: ReturnType<typeof setTimeout> | undefined;
            let removeCancelListener: (() => void) | undefined;

            const cleanup = (): void => {
                if (timer !== undefined) {
                    clearTimeout(timer);
                    timer = undefined;
                }
                removeCancelListener?.();
                removeCancelListener = undefined;
            };
            const fail = (error: FrameworkError): void => {
                if (settled) {
                    return;
                }
                settled = true;
                cleanup();
                reject(error);
            };
            const succeed = (handle: AssetHandle<T>): void => {
                if (settled) {
                    handle.release();
                    return;
                }
                settled = true;
                cleanup();
                resolve(handle);
            };

            if (options.cancelToken) {
                if (options.cancelToken.cancelled) {
                    fail(new FrameworkError(FrameworkErrorCode.RESOURCE_CANCELLED, 'Resource load cancelled.'));
                    return;
                }
                removeCancelListener = options.cancelToken.onCancel(() => {
                    fail(new FrameworkError(FrameworkErrorCode.RESOURCE_CANCELLED, 'Resource load cancelled.'));
                });
            }
            if (options.timeout !== undefined && options.timeout > 0) {
                timer = setTimeout(() => {
                    fail(new FrameworkError(
                        FrameworkErrorCode.RESOURCE_TIMEOUT,
                        `Resource load timed out: "${location.path}".`,
                    ));
                }, options.timeout);
            }

            raw.then(
                (asset) => {
                    try {
                        succeed(createHandle(asset));
                    } catch (error) {
                        fail(new FrameworkError(
                            FrameworkErrorCode.RESOURCE_LOAD_FAILED,
                            `Failed to create handle for "${location.path}".`,
                            error,
                        ));
                    }
                },
                (error) => fail(new FrameworkError(
                    FrameworkErrorCode.RESOURCE_LOAD_FAILED,
                    `Failed to load "${location.path}".`,
                    error,
                )),
            );
        });
    }

    async loadJson<T>(location: Omit<ResourceLocation, 'type'>, options: ResourceLoadOptions = {}): Promise<T> {
        const handle = await this.loadAsset<JsonAsset>({ ...location, type: JsonAsset }, options);
        try {
            return handle.asset.json as T;
        } finally {
            handle.release();
        }
    }

    /** Loads assets into the bundle cache without creating handles. */
    async preload(locations: ResourceLocation | ResourceLocation[]): Promise<void> {
        this.assertActive();
        const list = Array.isArray(locations) ? locations : [locations];
        const epoch = this.epoch;
        await Promise.all(list.map(async (location) => {
            const bundle = await this.ensureBundle(location.bundle);
            if (this.disposed || epoch !== this.epoch) {
                return;
            }
            await new Promise<void>((resolve, reject) => {
                const onComplete = (error: Error | null): void => {
                    if (this.disposed || epoch !== this.epoch) {
                        resolve();
                        return;
                    }
                    if (error) {
                        reject(new FrameworkError(
                            FrameworkErrorCode.RESOURCE_LOAD_FAILED,
                            `Failed to preload "${location.path}".`,
                            error,
                        ));
                        return;
                    }
                    resolve();
                };
                if (location.type) {
                    bundle.preload(location.path, location.type, onComplete);
                } else {
                    bundle.preload(location.path, onComplete);
                }
            });
        }));
    }

    addToGroup(group: string, handle: AssetHandle): void {
        let set = this.groups.get(group);
        if (!set) {
            set = new Set();
            this.groups.set(group, set);
        }
        set.add(handle);
    }

    releaseGroup(group: string): void {
        const set = this.groups.get(group);
        if (!set) {
            return;
        }
        this.groups.delete(group);
        for (const handle of [...set]) {
            handle.release();
        }
    }

    getGroupCount(group: string): number {
        return this.groups.get(group)?.size ?? 0;
    }

    releaseHandle(handle: AssetHandle): void {
        const key = this.getKey(handle.location);
        const record = this.assetRecords.get(key);
        if (!record) {
            return;
        }
        record.handles.delete(handle);
        handle.asset.decRef(true);
        for (const set of this.groups.values()) {
            set.delete(handle);
        }
        if (record.handles.size === 0) {
            record.asset.decRef(true);
            this.assetRecords.delete(key);
            this.assetPromises.delete(key);
        }
    }

    async releaseBundle(nameOrUrl: string): Promise<void> {
        const bundle = this.bundles.get(nameOrUrl);
        if (!bundle) {
            return;
        }
        if (BUILTIN_BUNDLES.has(bundle.name)) {
            throw new FrameworkError(
                FrameworkErrorCode.BUNDLE_LOAD_FAILED,
                `Refusing to release built-in bundle "${bundle.name}".`,
            );
        }
        const prefixes = [`${nameOrUrl}|`, `${bundle.name}|`];
        const busy = [...this.assetRecords.keys(), ...this.assetPromises.keys()].some((key) =>
            prefixes.some((prefix) => key.startsWith(prefix)));
        if (busy) {
            throw new FrameworkError(
                FrameworkErrorCode.BUNDLE_RELEASE_BLOCKED,
                `Bundle "${bundle.name}" still has live assets.`,
            );
        }
        bundle.releaseAll();
        assetManager.removeBundle(bundle);
        this.bundles.delete(nameOrUrl);
    }

    getBundle(nameOrUrl: string): AssetManager.Bundle | undefined {
        return this.bundles.get(nameOrUrl);
    }

    shutdown(): void {
        this.disposed = true;
        this.epoch += 1;
        for (const group of [...this.groups.keys()]) {
            try {
                this.releaseGroup(group);
            } catch (error) {
                Log.error('ResourceManager', `Failed to release group "${group}".`, error);
            }
        }
        for (const [key, record] of [...this.assetRecords]) {
            try {
                for (const handle of [...record.handles]) {
                    handle.release();
                }
                if (this.assetRecords.has(key)) {
                    record.asset.decRef(true);
                    this.assetRecords.delete(key);
                }
            } catch (error) {
                Log.error('ResourceManager', `Failed to release asset "${key}".`, error);
            }
        }
        for (const [name, bundle] of this.bundles) {
            try {
                if (!BUILTIN_BUNDLES.has(bundle.name)) {
                    bundle.releaseAll();
                    assetManager.removeBundle(bundle);
                }
            } catch (error) {
                Log.error('ResourceManager', `Failed to release bundle "${name}".`, error);
            } finally {
                this.bundles.delete(name);
            }
        }
        this.bundlePromises.clear();
        this.assetPromises.clear();
        this.assetRecords.clear();
        this.groups.clear();
    }

    private loadRaw(location: ResourceLocation): Promise<Asset> {
        const key = this.getKey(location);
        const existing = this.assetPromises.get(key);
        if (existing) {
            return existing;
        }

        const epoch = this.epoch;
        const promise = this.ensureBundle(location.bundle).then((bundle) => {
            if (this.disposed || epoch !== this.epoch) {
                throw new FrameworkError(FrameworkErrorCode.MODULE_NOT_INITIALIZED, 'ResourceManager has been shut down.');
            }
            return new Promise<Asset>((resolve, reject) => {
                const callback = (error: Error | null, asset: Asset): void => {
                    if (this.disposed || epoch !== this.epoch) {
                        this.assetPromises.delete(key);
                        reject(new FrameworkError(
                            FrameworkErrorCode.MODULE_NOT_INITIALIZED,
                            'ResourceManager has been shut down.',
                        ));
                        return;
                    }
                    if (error || !asset) {
                        this.assetPromises.delete(key);
                        reject(new FrameworkError(
                            FrameworkErrorCode.RESOURCE_LOAD_FAILED,
                            `Failed to load asset "${location.path}".`,
                            error,
                        ));
                        return;
                    }
                    asset.addRef();
                    this.assetRecords.set(key, { asset, handles: new Set() });
                    resolve(asset);
                };
                if (location.type) {
                    bundle.load(location.path, location.type, callback);
                } else {
                    (bundle.load as unknown as (path: string, cb: typeof callback) => void)(location.path, callback);
                }
            });
        });
        this.assetPromises.set(key, promise);
        void promise.catch(() => {
            this.assetPromises.delete(key);
        });
        return promise;
    }

    private assertActive(): void {
        if (this.disposed) {
            throw new FrameworkError(FrameworkErrorCode.MODULE_NOT_INITIALIZED, 'ResourceManager has been shut down.');
        }
    }

    private async ensureBundle(bundleName: string | undefined): Promise<AssetManager.Bundle> {
        return this.loadBundle(bundleName ?? DEFAULT_BUNDLE);
    }

    private getKey(location: ResourceLocation): string {
        return `${location.bundle ?? DEFAULT_BUNDLE}|${location.path}|${location.type?.name ?? ''}`;
    }
}
