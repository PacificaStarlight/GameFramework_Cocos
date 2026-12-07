import { _decorator, AudioClip, Color, Graphics, Label, Layers, Node, UITransform, Vec3 } from 'cc';
import { AudioManager } from '../../Framework/Audio/AudioManager';
import { GameFramework } from '../../Framework/Core/GameFramework';
import { Log } from '../../Framework/Core/Log';
import { EntityManager } from '../../Framework/Entity/EntityManager';
import { LocalizationManager } from '../../Framework/Localization/LocalizationManager';
import { UIView } from '../../Framework/UI/UIView';
import { DemoEntity } from '../Entity/DemoEntity';

const { ccclass } = _decorator;
@ccclass('MainView')
export class MainView extends UIView {

    onOpen(userData?: unknown): void {

    }

    onClose(): void {
        // The prefab node is pooled. Keep the built children and reuse them on the next open.
    }
}
