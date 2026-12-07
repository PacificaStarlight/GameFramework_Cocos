import { _decorator, Component, Layers, Node, UITransform } from 'cc';
import { AudioManager } from '../Framework/Audio/AudioManager';
import { ConfigManager } from '../Framework/Config/ConfigManager';
import { GameFramework } from '../Framework/Core/GameFramework';
import { Log } from '../Framework/Core/Log';
import { DataNodeManager } from '../Framework/DataNode/DataNodeManager';
import { DataTableManager } from '../Framework/DataTable/DataTableManager';
import { EntityManager } from '../Framework/Entity/EntityManager';
import { EventManager } from '../Framework/Event/EventManager';
import { FileSystemManager } from '../Framework/FileSystem/FileSystemManager';
import { LocalizationManager } from '../Framework/Localization/LocalizationManager';
import { ProcedureManager } from '../Framework/Procedure/ProcedureManager';
import { ResourceManager } from '../Framework/Resource/ResourceManager';
import { SceneManager } from '../Framework/Scene/SceneManager';
import { SettingManager } from '../Framework/Setting/SettingManager';
import { UIManager } from '../Framework/UI/UIManager';
import { DemoEntity } from './Entity/DemoEntity';
import { ProcedureError } from './Procedure/ProcedureError';
import { ProcedureLaunch } from './Procedure/ProcedureLaunch';
import { ProcedureMain } from './Procedure/ProcedureMain';
import { ProcedurePreload } from './Procedure/ProcedurePreload';

const { ccclass, property } = _decorator;

/** Scene entry. One instance owns the framework lifecycle and the demo roots. */
@ccclass('GameEntry')
export class GameEntry extends Component {
    static current: GameEntry | null = null;

    @property(Node)
    uiRoot: Node | null = null;

    @property(Node)
    entityRoot: Node | null = null;

    @property(Node)
    audioRoot: Node | null = null;

    private started = false;

    onLoad(): void {
        if (GameEntry.current) {
            Log.error('GameEntry', 'A GameEntry already exists in this scene.');
            this.enabled = false;
            this.node.destroy();
            return;
        }
        GameEntry.current = this;

        try {
            this.registerModules();
            GameFramework.instance.initialize();
            this.prepareRoots();
            this.registerGameContent();
            this.startProcedures();
            this.started = true;
        } catch (error) {
            Log.error('GameEntry', 'Startup failed.', error);
            GameFramework.instance.shutdown();
            GameEntry.current = null;
            this.started = false;
        }
    }

    update(dt: number): void {
        if (this.started) {
            GameFramework.instance.update(dt, dt);
        }
    }

    onDestroy(): void {
        if (GameEntry.current !== this) {
            return;
        }
        this.started = false;
        GameFramework.instance.shutdown();
        GameEntry.current = null;
    }

    private registerModules(): void {
        const framework = GameFramework.instance;
        framework.register(new EventManager());
        framework.register(new SettingManager());
        framework.register(new FileSystemManager());
        framework.register(new DataNodeManager());
        framework.register(new ResourceManager());
        framework.register(new ConfigManager());
        framework.register(new DataTableManager());
        framework.register(new LocalizationManager());
        framework.register(new SceneManager());
        framework.register(new AudioManager());
        framework.register(new EntityManager());
        framework.register(new UIManager());
        framework.register(new ProcedureManager());
    }

    private prepareRoots(): void {
        // Entities and audio are below the UI layer; the demo view uses a translucent background
        // so entities remain visible through it. UI root is moved to the last sibling explicitly.
        if (!this.entityRoot) {
            this.entityRoot = this.createRoot('EntityRoot');
        }
        if (!this.audioRoot) {
            this.audioRoot = this.createRoot('AudioRoot');
        }
        if (!this.uiRoot) {
            this.uiRoot = this.createRoot('UIRoot');
        }
        this.uiRoot.setSiblingIndex(this.node.children.length - 1);

        const ui = GameFramework.instance.getModule<UIManager>('UIManager');
        ui.setRoot(this.uiRoot);
        ui.addLayer('Background', 0);
        ui.addLayer('Normal', 1);
        ui.addLayer('Popup', 2);
        ui.addLayer('Top', 3);

        GameFramework.instance.getModule<EntityManager>('EntityManager').setRoot(this.entityRoot);
        GameFramework.instance.getModule<AudioManager>('AudioManager').setRoot(this.audioRoot);
    }

    private registerGameContent(): void {
        GameFramework.instance.getModule<EntityManager>('EntityManager').addEntityInfo({
            name: 'DemoEntity',
            entityType: DemoEntity,
            prefab: { path: 'entity/DemoEntity' },
            maxPoolSize: 8,
        });
    }

    private startProcedures(): void {
        const procedures = GameFramework.instance.getModule<ProcedureManager>('ProcedureManager');
        procedures.addProcedure(ProcedureLaunch);
        procedures.addProcedure(ProcedurePreload);
        procedures.addProcedure(ProcedureMain);
        procedures.addProcedure(ProcedureError);
        procedures.startProcedure(ProcedureLaunch);
    }

    private createRoot(name: string): Node {
        const node = new Node(name);
        node.layer = Layers.Enum.UI_2D;
        node.addComponent(UITransform);
        this.node.addChild(node);
        return node;
    }
}
