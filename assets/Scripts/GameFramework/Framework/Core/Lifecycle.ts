import { Log } from './Log';

export interface Disposable {
    dispose(): void;
}

export type DisposeFn = () => void;

function disposeItem(item: Disposable | DisposeFn): void {
    try {
        if (typeof item === 'function') {
            item();
        } else {
            item.dispose();
        }
    } catch (error) {
        Log.error('Owner', 'dispose failed', error);
    }
}

/** Cooperative cancellation. It does not abort Cocos asset requests; callers must drop late results. */
export class CancelToken {
    private cancelledFlag = false;
    private readonly listeners = new Set<DisposeFn>();

    get cancelled(): boolean {
        return this.cancelledFlag;
    }

    cancel(): void {
        if (this.cancelledFlag) {
            return;
        }
        this.cancelledFlag = true;
        for (const listener of this.listeners) {
            try {
                listener();
            } catch (error) {
                Log.error('CancelToken', 'cancel listener failed', error);
            }
        }
        this.listeners.clear();
    }

    onCancel(listener: DisposeFn): DisposeFn {
        if (this.cancelledFlag) {
            listener();
            return () => undefined;
        }
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

}

/** Small cleanup bag used by events and UI views. Dispose order is reverse. */
export class Owner {
    private disposed = false;
    private readonly items: Array<Disposable | DisposeFn> = [];

    add(item: Disposable | DisposeFn): void {
        if (this.disposed) {
            disposeItem(item);
            return;
        }
        this.items.push(item);
    }

    dispose(): void {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        for (let i = this.items.length - 1; i >= 0; i -= 1) {
            disposeItem(this.items[i]);
        }
        this.items.length = 0;
    }
}
