import { Component } from 'cc';
import { Owner } from '../Core/Lifecycle';

/** Base for prefab-root UI views. The manager owns instantiation, input blocking and pooling. */
export abstract class UIView extends Component {
    private viewNameValue = '';
    private layerNameValue = '';
    private ownerRef: Owner | null = null;

    get viewName(): string {
        return this.viewNameValue;
    }

    get layerName(): string {
        return this.layerNameValue;
    }

    bindView(name: string, layer: string): void {
        this.viewNameValue = name;
        this.layerNameValue = layer;
    }

    /** Register node/timer/event cleanup here; it runs after onClose and on open failure. */
    protected get owner(): Owner {
        if (!this.ownerRef) {
            this.ownerRef = new Owner();
        }
        return this.ownerRef;
    }

    /** @internal UIManager calls this before onOpen. */
    beginLifecycle(): void {
        this.ownerRef?.dispose();
        this.ownerRef = new Owner();
    }

    /** @internal UIManager calls this after onClose and on open failure. */
    endLifecycle(): void {
        this.ownerRef?.dispose();
        this.ownerRef = null;
    }

    onOpen(_userData?: unknown): void { }
    onClose(): void { }
    onUpdateView(_dt: number): void { }
}
