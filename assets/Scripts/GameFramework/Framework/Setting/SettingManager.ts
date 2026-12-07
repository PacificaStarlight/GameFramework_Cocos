import { sys } from 'cc';
import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { Log } from '../Core/Log';

const PREFIX = 'GameFramework.Setting.';

/** Persistent key/value settings on sys.localStorage. Missing reads return the caller's default. */
export class SettingManager extends GameFrameworkModule {
    readonly id = 'SettingManager';
    private storageAvailable = false;

    initialize(): void {
        try {
            this.storageAvailable = typeof sys.localStorage?.getItem === 'function';
        } catch {
            this.storageAvailable = false;
        }
        Log.info('SettingManager', `Storage ${this.storageAvailable ? 'available' : 'unavailable'}.`);
    }

    get isStorageAvailable(): boolean {
        return this.storageAvailable;
    }

    has(key: string): boolean {
        try {
            return this.storageAvailable && sys.localStorage.getItem(this.key(key)) !== null;
        } catch {
            return false;
        }
    }

    setString(key: string, value: string): void {
        this.write(key, value);
    }

    getString(key: string, defaultValue = ''): string {
        try {
            return this.storageAvailable ? sys.localStorage.getItem(this.key(key)) ?? defaultValue : defaultValue;
        } catch (error) {
            Log.warn('SettingManager', `Read failed for "${key}".`, error);
            return defaultValue;
        }
    }

    setInt(key: string, value: number): void {
        this.setString(key, String(Math.trunc(value)));
    }

    getInt(key: string, defaultValue = 0): number {
        const parsed = Number.parseInt(this.getString(key), 10);
        return Number.isFinite(parsed) ? parsed : defaultValue;
    }

    setFloat(key: string, value: number): void {
        this.setString(key, String(value));
    }

    getFloat(key: string, defaultValue = 0): number {
        const parsed = Number.parseFloat(this.getString(key));
        return Number.isFinite(parsed) ? parsed : defaultValue;
    }

    setBool(key: string, value: boolean): void {
        this.setString(key, value ? '1' : '0');
    }

    getBool(key: string, defaultValue = false): boolean {
        const value = this.getString(key, defaultValue ? '1' : '0');
        return value === '1' || value === 'true';
    }

    setObject<T>(key: string, value: T): void {
        this.setString(key, JSON.stringify(value));
    }

    getObject<T>(key: string, defaultValue?: T): T | undefined {
        const raw = this.getString(key);
        if (!raw) {
            return defaultValue;
        }
        try {
            return JSON.parse(raw) as T;
        } catch (error) {
            Log.warn('SettingManager', `Invalid JSON for "${key}".`, error);
            return defaultValue;
        }
    }

    remove(key: string): void {
        if (!this.storageAvailable) {
            return;
        }
        try {
            sys.localStorage.removeItem(this.key(key));
        } catch (error) {
            Log.warn('SettingManager', `Remove failed for "${key}".`, error);
        }
    }

    clear(): void {
        if (!this.storageAvailable) {
            return;
        }
        const keys: string[] = [];
        try {
            for (let i = 0; i < sys.localStorage.length; i += 1) {
                const key = sys.localStorage.key(i);
                if (key?.startsWith(PREFIX)) {
                    keys.push(key);
                }
            }
            for (const key of keys) {
                sys.localStorage.removeItem(key);
            }
        } catch (error) {
            Log.warn('SettingManager', 'Clear failed.', error);
        }
    }

    private write(key: string, value: string): void {
        if (!this.storageAvailable) {
            throw new FrameworkError(
                FrameworkErrorCode.SETTING_STORAGE_UNAVAILABLE,
                'sys.localStorage is unavailable.',
            );
        }
        try {
            sys.localStorage.setItem(this.key(key), value);
        } catch (error) {
            throw new FrameworkError(
                FrameworkErrorCode.SETTING_STORAGE_UNAVAILABLE,
                `Failed to persist setting "${key}".`,
                error,
            );
        }
    }

    private key(key: string): string {
        return `${PREFIX}${key}`;
    }
}
