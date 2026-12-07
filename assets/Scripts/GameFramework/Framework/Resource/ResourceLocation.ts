import type { Asset } from 'cc';

export type AssetType<T extends Asset = Asset> = new (...args: any[]) => T;

export interface ResourceLocation<T extends Asset = Asset> {
    /** Defaults to the built-in `resources` bundle. */
    bundle?: string;
    path: string;
    type?: AssetType<T>;
}

export interface ResourceLoadOptions {
    group?: string;
    timeout?: number;
    cancelToken?: import('../Core/Lifecycle').CancelToken;
}
