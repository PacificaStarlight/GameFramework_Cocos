import { sys } from 'cc';
import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';

export interface FileSystemAdapter {
    exists(path: string): boolean;
    readText(path: string): string | null;
    writeText(path: string, content: string): void;
    remove(path: string): boolean;
}

/** Cross-platform fallback adapter. Native file access can replace it through setAdapter(). */
export class LocalStorageFileSystem implements FileSystemAdapter {
    private readonly prefix: string;

    constructor(prefix = 'GameFramework.File.') {
        this.prefix = prefix;
    }

    exists(path: string): boolean {
        try {
            return sys.localStorage.getItem(this.key(path)) !== null;
        } catch (error) {
            throw new FrameworkError(FrameworkErrorCode.FILE_READ_FAILED, `Cannot stat "${path}".`, error);
        }
    }

    readText(path: string): string | null {
        try {
            return sys.localStorage.getItem(this.key(path));
        } catch (error) {
            throw new FrameworkError(FrameworkErrorCode.FILE_READ_FAILED, `Cannot read "${path}".`, error);
        }
    }

    writeText(path: string, content: string): void {
        try {
            sys.localStorage.setItem(this.key(path), content);
        } catch (error) {
            throw new FrameworkError(FrameworkErrorCode.FILE_WRITE_FAILED, `Cannot write "${path}".`, error);
        }
    }

    remove(path: string): boolean {
        try {
            const had = sys.localStorage.getItem(this.key(path)) !== null;
            sys.localStorage.removeItem(this.key(path));
            return had;
        } catch (error) {
            throw new FrameworkError(FrameworkErrorCode.FILE_WRITE_FAILED, `Cannot remove "${path}".`, error);
        }
    }

    private key(path: string): string {
        return `${this.prefix}${path}`;
    }
}
