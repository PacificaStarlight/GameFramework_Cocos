import { director, Node, Scene } from 'cc';
import { GameFramework } from '../Core/GameFramework';
import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { Log } from '../Core/Log';
import { ResourceManager } from '../Resource/ResourceManager';

export interface SceneLoadOptions {
    /** Empty means the main bundle. */
    bundle?: string;
    onProgress?: (completed: number, total: number) => void;
}

/**
 * Scene loading on top of director/Bundle. A scene that owns GameEntry must not replace itself
 * unless the framework entry is moved to a persistent root node; the demo project keeps one scene.
 */
export class SceneManager extends GameFrameworkModule {
    readonly id = 'SceneManager';
    readonly dependencies = ['ResourceManager'];

    private resource!: ResourceManager;

    initialize(): void {
        this.resource = GameFramework.instance.getModule<ResourceManager>('ResourceManager');
        Log.info('SceneManager', 'Ready.');
    }

    async preloadScene(sceneName: string, options: SceneLoadOptions = {}): Promise<void> {
        if (!options.bundle) {
            await new Promise<void>((resolve, reject) => {
                director.preloadScene(
                    sceneName,
                    (completed, total) => options.onProgress?.(completed, total),
                    (error) => {
                        if (error) {
                            reject(new FrameworkError(
                                FrameworkErrorCode.SCENE_LOAD_FAILED,
                                `Failed to preload scene "${sceneName}".`,
                                error,
                            ));
                            return;
                        }
                        resolve();
                    },
                );
            });
            return;
        }

        const bundle = await this.resource.loadBundle(options.bundle);
        await new Promise<void>((resolve, reject) => {
            bundle.preloadScene(
                sceneName,
                (completed, total) => options.onProgress?.(completed, total),
                (error) => {
                    if (error) {
                        reject(new FrameworkError(
                            FrameworkErrorCode.SCENE_LOAD_FAILED,
                            `Failed to preload scene "${sceneName}" in bundle "${options.bundle}".`,
                            error,
                        ));
                        return;
                    }
                    resolve();
                },
            );
        });
    }

    async loadScene(sceneName: string, options: SceneLoadOptions = {}): Promise<Scene> {
        if (!options.bundle) {
            return new Promise<Scene>((resolve, reject) => {
                const started = director.loadScene(sceneName, (error, scene) => {
                    if (error || !scene) {
                        reject(new FrameworkError(
                            FrameworkErrorCode.SCENE_LOAD_FAILED,
                            `Failed to load scene "${sceneName}".`,
                            error,
                        ));
                        return;
                    }
                    resolve(scene);
                });
                if (!started) {
                    reject(new FrameworkError(
                        FrameworkErrorCode.SCENE_LOAD_FAILED,
                        `Scene "${sceneName}" was not found in the main bundle.`,
                    ));
                }
            });
        }

        const bundle = await this.resource.loadBundle(options.bundle);
        return new Promise<Scene>((resolve, reject) => {
            bundle.loadScene(
                sceneName,
                (completed, total) => options.onProgress?.(completed, total),
                (error, sceneAsset) => {
                    if (error || !sceneAsset) {
                        reject(new FrameworkError(
                            FrameworkErrorCode.SCENE_LOAD_FAILED,
                            `Failed to load scene "${sceneName}" in bundle "${options.bundle}".`,
                            error,
                        ));
                        return;
                    }
                    try {
                        director.runScene(sceneAsset);
                        const scene = director.getScene();
                        if (!scene) {
                            throw new FrameworkError(
                                FrameworkErrorCode.SCENE_LOAD_FAILED,
                                `Scene "${sceneName}" loaded but director has no active scene.`,
                            );
                        }
                        resolve(scene);
                    } catch (runError) {
                        reject(runError instanceof FrameworkError
                            ? runError
                            : new FrameworkError(
                                FrameworkErrorCode.SCENE_LOAD_FAILED,
                                `Failed to run scene "${sceneName}".`,
                                runError,
                            ));
                    }
                },
            );
        });
    }

    getCurrentScene(): Scene | null {
        return director.getScene();
    }

    /** The node must be a direct child of the active scene; useful for framework-owned roots. */
    addPersistRootNode(node: Node): void {
        director.addPersistRootNode(node);
    }

    removePersistRootNode(node: Node): void {
        director.removePersistRootNode(node);
    }
}
