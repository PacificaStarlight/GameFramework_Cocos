import { sys } from 'cc';
import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { Log } from '../Core/Log';
import { FileSystemAdapter, LocalStorageFileSystem } from './FileSystemAdapter';

/**
 * Minimal file facade. The default adapter uses localStorage and therefore is not suitable for
 * large files; a native adapter can be injected with setAdapter().
 */
export class FileSystemManager extends GameFrameworkModule {
    readonly id = 'FileSystemManager';
    private adapter: FileSystemAdapter;

    constructor() {
        super();
        this.adapter = new LocalStorageFileSystem();
        try {
            if (!sys.localStorage) {
                Log.warn('FileSystemManager', 'localStorage is unavailable; file operations will fail.');
            }
        } catch {
            // The adapter reports the failure on use.
        }
    }

    initialize(): void {
        Log.info('FileSystemManager', 'Ready.');
    }

    setAdapter(adapter: FileSystemAdapter): void {
        this.adapter = adapter;
    }

    exists(path: string): boolean {
        return this.adapter.exists(path);
    }

    readText(path: string): string | null {
        return this.adapter.readText(path);
    }

    writeText(path: string, content: string): void {
        this.adapter.writeText(path, content);
    }

    remove(path: string): boolean {
        return this.adapter.remove(path);
    }

    requireText(path: string): string {
        const value = this.readText(path);
        if (value === null) {
            throw new FrameworkError(FrameworkErrorCode.FILE_READ_FAILED, `File "${path}" does not exist.`);
        }
        return value;
    }
}
