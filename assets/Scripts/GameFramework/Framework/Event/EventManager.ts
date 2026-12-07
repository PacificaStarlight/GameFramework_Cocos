import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { Log } from '../Core/Log';
import { Owner } from '../Core/Lifecycle';

export interface EventArgs {
    clear?(): void;
}

export abstract class BaseEventArgs implements EventArgs {
    abstract clear(): void;
}

export type EventHandler<T extends EventArgs = EventArgs> = (eventArgs: T) => void;

export interface EventOptions {
    /** Throw when an event is emitted with no listener. Default false. */
    allowNoHandler?: boolean;
    /** Allow more than one listener. Default true. */
    allowMultiHandler?: boolean;
    /** Allow the same function to subscribe twice. Default false. */
    allowDuplicateHandler?: boolean;
}

interface ListenerRecord {
    readonly handler: EventHandler<any>;
    readonly once: boolean;
}

const DEFAULT_OPTIONS: Required<EventOptions> = {
    allowNoHandler: false,
    allowMultiHandler: true,
    allowDuplicateHandler: false,
};

/**
 * Typed event hub. Event IDs are strings; the type parameter on on/emit keeps payloads honest.
 * Listener exceptions are isolated and the args can clear themselves after dispatch.
 */
export class EventManager extends GameFrameworkModule {
    readonly id = 'EventManager';
    private readonly listeners = new Map<string, ListenerRecord[]>();
    private readonly options = new Map<string, Required<EventOptions>>();

    setEventOptions(eventId: string, options: EventOptions): void {
        this.options.set(eventId, { ...DEFAULT_OPTIONS, ...options });
    }

    getEventOptions(eventId: string): Readonly<Required<EventOptions>> {
        return this.options.get(eventId) ?? DEFAULT_OPTIONS;
    }

    on<T extends EventArgs>(eventId: string, handler: EventHandler<T>, owner?: Owner): () => void {
        return this.addListener(eventId, handler, false, owner);
    }

    once<T extends EventArgs>(eventId: string, handler: EventHandler<T>, owner?: Owner): () => void {
        return this.addListener(eventId, handler, true, owner);
    }

    off<T extends EventArgs>(eventId: string, handler?: EventHandler<T>): void {
        const records = this.listeners.get(eventId);
        if (!records) {
            return;
        }
        if (!handler) {
            this.listeners.delete(eventId);
            return;
        }
        const next = records.filter((record) => record.handler !== handler);
        if (next.length === 0) {
            this.listeners.delete(eventId);
        } else {
            this.listeners.set(eventId, next);
        }
    }

    emit<T extends EventArgs>(eventId: string, eventArgs: T): number {
        const options = this.getEventOptions(eventId);
        const records = this.listeners.get(eventId);
        if (!records || records.length === 0) {
            if (!options.allowNoHandler) {
                throw new FrameworkError(
                    FrameworkErrorCode.EVENT_HANDLER_MISSING,
                    `Event "${eventId}" has no listener.`,
                );
            }
            return 0;
        }

        const snapshot = options.allowMultiHandler ? records.slice() : records.slice(0, 1);
        let handled = 0;
        for (const record of snapshot) {
            if (record.once) {
                this.removeRecord(eventId, record);
            }
            try {
                record.handler(eventArgs);
                handled += 1;
            } catch (error) {
                Log.error('EventManager', `Listener for "${eventId}" failed.`, error);
            }
        }

        try {
            eventArgs.clear?.();
        } catch (error) {
            Log.error('EventManager', `Event args clear for "${eventId}" failed.`, error);
        }
        return handled;
    }

    clear(): void {
        this.listeners.clear();
        this.options.clear();
    }

    getListenerCount(eventId: string): number {
        return this.listeners.get(eventId)?.length ?? 0;
    }

    private addListener<T extends EventArgs>(
        eventId: string,
        handler: EventHandler<T>,
        once: boolean,
        owner?: Owner,
    ): () => void {
        const options = this.getEventOptions(eventId);
        const records = this.listeners.get(eventId) ?? [];
        if (!options.allowMultiHandler && records.length > 0) {
            throw new FrameworkError(
                FrameworkErrorCode.EVENT_HANDLER_DUPLICATE,
                `Event "${eventId}" allows only one listener.`,
            );
        }
        if (!options.allowDuplicateHandler && records.some((record) => record.handler === handler)) {
            throw new FrameworkError(
                FrameworkErrorCode.EVENT_HANDLER_DUPLICATE,
                `Event "${eventId}" already has this listener.`,
            );
        }

        const record: ListenerRecord = { handler, once };
        records.push(record);
        this.listeners.set(eventId, records);
        const unsubscribe = (): void => {
            this.removeRecord(eventId, record);
        };
        owner?.add(unsubscribe);
        return unsubscribe;
    }

    private removeRecord(eventId: string, record: ListenerRecord): void {
        const records = this.listeners.get(eventId);
        if (!records) {
            return;
        }
        const index = records.indexOf(record);
        if (index >= 0) {
            records.splice(index, 1);
        }
        if (records.length === 0) {
            this.listeners.delete(eventId);
        }
    }
}
