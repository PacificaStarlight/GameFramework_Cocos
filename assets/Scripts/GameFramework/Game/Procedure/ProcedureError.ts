import { Color, Label, Layers, Node, UITransform } from 'cc';
import { GameFramework } from '../../Framework/Core/GameFramework';
import { Log } from '../../Framework/Core/Log';
import { ProcedureBase } from '../../Framework/Procedure/ProcedureBase';
import { UIManager } from '../../Framework/UI/UIManager';

/** Terminal screen for a failed preload: without it the game would sit on an empty screen. */
export class ProcedureError extends ProcedureBase {
    readonly procedureName = 'Error';
    private node: Node | null = null;

    onEnter(data?: unknown): void {
        const ui = GameFramework.instance.getModule<UIManager>('UIManager');
        const node = new Node('ProcedureError');
        node.layer = Layers.Enum.UI_2D;
        node.addComponent(UITransform).setContentSize(640, 320);
        const label = node.addComponent(Label);
        label.fontSize = 26;
        label.lineHeight = 34;
        label.color = new Color(255, 120, 120, 255);
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.RESIZE_HEIGHT;
        label.string = `资源预加载失败\n${data instanceof Error ? data.message : String(data ?? '')}\n请查看控制台日志`;
        ui.getLayer('Normal').addChild(node);
        this.node = node;
        Log.error('ProcedureError', 'Preload failed; showing the error screen.', data);
    }

    onLeave(): void {
        if (this.node?.isValid) {
            this.node.destroy();
        }
        this.node = null;
    }
}
