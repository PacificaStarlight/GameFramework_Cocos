import { AudioClip } from 'cc';
import { AudioManager } from '../../Framework/Audio/AudioManager';
import { ConfigManager } from '../../Framework/Config/ConfigManager';
import { GameFramework } from '../../Framework/Core/GameFramework';
import { Log } from '../../Framework/Core/Log';
import { ProcedureBase } from '../../Framework/Procedure/ProcedureBase';
import { UIManager } from '../../Framework/UI/UIManager';
import { MainView } from '../UI/MainView';

interface GameConfig {
    gameName: string;
    bgm: string;
}

export class ProcedureMain extends ProcedureBase {
    readonly procedureName = 'Main';
    private active = false;

    onEnter(): void {
        this.active = true;
        void this.openMainView();
    }

    onLeave(): void {
        this.active = false;
        const ui = GameFramework.instance.getModule<UIManager>('UIManager');
        ui.closeViewByName(MainView, 'Normal');
        const audio = GameFramework.instance.getModule<AudioManager>('AudioManager');
        audio.stopMusic();
    }

    private async openMainView(): Promise<void> {
        try {
            const framework = GameFramework.instance;
            const ui = framework.getModule<UIManager>('UIManager');
            const configs = framework.getModule<ConfigManager>('ConfigManager');
            const config = configs.get<GameConfig>('game');
            const audio = framework.getModule<AudioManager>('AudioManager');

            const view = await ui.openView(MainView, { path: 'ui/MainView' }, {
                layer: 'Normal',
                userData: { title: config.gameName },
            });
            if (!this.active) {
                ui.closeView(view);
                return;
            }
            await audio.playMusic({ path: config.bgm, type: AudioClip }, { volume: 0.6 });
        } catch (error) {
            Log.error('ProcedureMain', 'Opening main view failed.', error);
        }
    }
}
