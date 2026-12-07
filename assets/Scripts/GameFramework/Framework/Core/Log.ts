export const LogLevel = {
    Debug: 0,
    Info: 1,
    Warn: 2,
    Error: 3,
    Off: 4,
} as const;

export type LogLevel = (typeof LogLevel)[keyof typeof LogLevel];

export type LogSink = (level: LogLevel, scope: string, message: string, args: readonly unknown[]) => void;

function levelName(level: LogLevel): string {
    switch (level) {
        case LogLevel.Debug: return 'DEBUG';
        case LogLevel.Info: return 'INFO';
        case LogLevel.Warn: return 'WARN';
        case LogLevel.Error: return 'ERROR';
        default: return 'OFF';
    }
}

const consoleSink: LogSink = (level, scope, message, args) => {
    const line = `[${levelName(level)}][${scope}] ${message}`;
    if (level === LogLevel.Error) {
        console.error(line, ...args);
    } else if (level === LogLevel.Warn) {
        console.warn(line, ...args);
    } else {
        console.log(line, ...args);
    }
};

export interface ScopedLog {
    debug(message: string, ...args: unknown[]): void;
    info(message: string, ...args: unknown[]): void;
    warn(message: string, ...args: unknown[]): void;
    error(message: string, ...args: unknown[]): void;
}

class ScopedLogger implements ScopedLog {
    private readonly scope: string;

    constructor(scope: string) {
        this.scope = scope;
    }

    debug(message: string, ...args: unknown[]): void { Log.debug(this.scope, message, ...args); }
    info(message: string, ...args: unknown[]): void { Log.info(this.scope, message, ...args); }
    warn(message: string, ...args: unknown[]): void { Log.warn(this.scope, message, ...args); }
    error(message: string, ...args: unknown[]): void { Log.error(this.scope, message, ...args); }
}

/** Lightweight logging facade. No monitoring panel, only levels/scopes/sinks. */
export class Log {
    private static currentLevel: LogLevel = LogLevel.Info;
    private static readonly sinks: LogSink[] = [consoleSink];

    static setLevel(level: LogLevel): void {
        Log.currentLevel = level;
    }

    static getLevel(): LogLevel {
        return Log.currentLevel;
    }

    static addSink(sink: LogSink): () => void {
        Log.sinks.push(sink);
        return () => {
            const index = Log.sinks.indexOf(sink);
            if (index >= 0) {
                Log.sinks.splice(index, 1);
            }
        };
    }

    static removeSink(sink: LogSink): void {
        const index = Log.sinks.indexOf(sink);
        if (index >= 0) {
            Log.sinks.splice(index, 1);
        }
    }

    static scope(name: string): ScopedLog {
        return new ScopedLogger(name);
    }

    static debug(scope: string, message: string, ...args: unknown[]): void {
        Log.write(LogLevel.Debug, scope, message, args);
    }

    static info(scope: string, message: string, ...args: unknown[]): void {
        Log.write(LogLevel.Info, scope, message, args);
    }

    static warn(scope: string, message: string, ...args: unknown[]): void {
        Log.write(LogLevel.Warn, scope, message, args);
    }

    static error(scope: string, message: string, ...args: unknown[]): void {
        Log.write(LogLevel.Error, scope, message, args);
    }

    private static write(level: LogLevel, scope: string, message: string, args: readonly unknown[]): void {
        if (level < Log.currentLevel) {
            return;
        }
        for (const sink of Log.sinks) {
            try {
                sink(level, scope, message, args);
            } catch {
                // A broken sink must not break the caller.
            }
        }
    }
}
