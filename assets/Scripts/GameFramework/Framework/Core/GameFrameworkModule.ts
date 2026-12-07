/** Base class for every framework module. Keep module logic out of the entry component. */
export abstract class GameFrameworkModule {
    abstract readonly id: string;
    readonly priority: number = 0;
    readonly dependencies: readonly string[] = [];

    initialize(): void {}
    update(_dt: number, _realDt: number): void {}
    shutdown(): void {}
}
