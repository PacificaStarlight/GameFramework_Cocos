import type { Asset } from 'cc';
import type { ResourceLocation } from './ResourceLocation';
import type { ResourceManager } from './ResourceManager';

export class AssetHandle<T extends Asset = Asset> {
    private releasedFlag = false;

    constructor(
        readonly asset: T,
        readonly location: ResourceLocation<T>,
        private readonly manager: ResourceManager,
    ) {}

    release(): void {
        if (this.releasedFlag) {
            return;
        }
        this.releasedFlag = true;
        this.manager.releaseHandle(this);
    }
}
