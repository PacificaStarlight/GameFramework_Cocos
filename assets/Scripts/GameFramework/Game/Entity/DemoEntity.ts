import { _decorator, Color, Graphics, Label, Layers, Node, UITransform } from 'cc';
import { Entity } from '../../Framework/Entity/Entity';

const { ccclass } = _decorator;

interface DemoEntityData {
    x?: number;
    y?: number;
    speed?: number;
    name?: string;
}

@ccclass('DemoEntity')
export class DemoEntity extends Entity {
    private readonly radius = 40;
    private elapsed = 0;
    private startX = 0;
    private startY = 0;
    private speed = 1.5;
    private label: Label | null = null;

    protected onShow(userData?: unknown): void {
        const data = (userData ?? {}) as DemoEntityData;
        this.startX = data.x ?? 0;
        this.startY = data.y ?? 0;
        this.speed = data.speed ?? 1.5;
        this.elapsed = 0;
        this.node.setPosition(this.startX, this.startY, 0);

        const transform = this.node.getComponent(UITransform) ?? this.node.addComponent(UITransform);
        transform.setContentSize(this.radius * 2, this.radius * 2);

        const graphics = this.node.getComponent(Graphics) ?? this.node.addComponent(Graphics);
        graphics.clear();
        graphics.fillColor = new Color(88, 166, 255, 255);
        graphics.circle(0, 0, this.radius);
        graphics.fill();

        if (!this.label) {
            const labelNode = new Node('Name');
            labelNode.layer = Layers.Enum.UI_2D;
            labelNode.addComponent(UITransform).setContentSize(200, 40);
            labelNode.setPosition(0, -this.radius - 26, 0);
            this.node.addChild(labelNode);
            this.label = labelNode.addComponent(Label);
            this.label.fontSize = 24;
            this.label.lineHeight = 28;
            this.label.color = new Color(230, 235, 245, 255);
        }
        this.label.string = data.name ?? 'Demo';
    }

    protected onHide(): void {
        if (this.label) {
            this.label.string = '';
        }
    }

    protected onRecycle(): void {
        this.node.setPosition(0, 0, 0);
        this.elapsed = 0;
    }

    protected onUpdateEntity(dt: number): void {
        this.elapsed += dt;
        const offset = Math.sin(this.elapsed * this.speed) * 160;
        this.node.setPosition(this.startX + offset, this.startY, 0);
    }
}
