import { ConfigManager } from '../../Framework/Config/ConfigManager';
import { GameFramework } from '../../Framework/Core/GameFramework';
import { Log } from '../../Framework/Core/Log';
import { DataTableManager } from '../../Framework/DataTable/DataTableManager';
import { LocalizationManager } from '../../Framework/Localization/LocalizationManager';
import { ProcedureBase } from '../../Framework/Procedure/ProcedureBase';
import { createDemoRow } from '../DataTable/DemoRow';
import { ProcedureError } from './ProcedureError';
import { ProcedureMain } from './ProcedureMain';

interface GameConfig {
    gameName: string;
    defaultLanguage: string;
    bgm: string;
}

/** Loads demo config, dictionaries, the demo table and warms audio. Async work stays here. */
export class ProcedurePreload extends ProcedureBase {
    readonly procedureName = 'Preload';
    private active = false;

    onEnter(): void {
        this.active = true;
        void this.preload();
    }

    onLeave(): void {
        this.active = false;
    }

    private async preload(): Promise<void> {
        try {
            const framework = GameFramework.instance;
            const configs = framework.getModule<ConfigManager>('ConfigManager');
            const localization = framework.getModule<LocalizationManager>('LocalizationManager');
            const tables = framework.getModule<DataTableManager>('DataTableManager');

            const config = await configs.load<GameConfig>('game', { path: 'data/game-config' });
            await Promise.all([
                localization.loadDictionary('zh', { path: 'i18n/zh' }),
                localization.loadDictionary('en', { path: 'i18n/en' }),
            ]);
            localization.setFallbackLanguage('en');
            localization.setLanguage(config.defaultLanguage);

            // The demo table only exercises the load path; its rows are not consumed yet.
            await tables.load('demo-rows', { path: 'data/demo-rows' }, createDemoRow);

            if (!this.active) {
                return;
            }
            Log.info('ProcedurePreload', `Loaded "${config.gameName}".`);
            this.manager.changeProcedure(ProcedureMain);
        } catch (error) {
            Log.error('ProcedurePreload', 'Preload failed.', error);
            if (!this.active) {
                return;
            }
            try {
                this.manager.changeProcedure(ProcedureError, error);
            } catch (transitionError) {
                Log.error('ProcedurePreload', 'Failed to enter the error procedure.', transitionError);
            }
        }
    }
}
