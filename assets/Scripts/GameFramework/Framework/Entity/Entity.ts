import { Component } from 'cc';
import type { EntityManager } from './EntityManager';

/**
 * Base for prefab-root components managed by EntityManager. The manager owns creation,
 * show/hide and pooling; subclasses own gameplay and reset their own state in onRecycle().
 */
export abstract class Entity extends Component {
    private initialized = false;
    private shown = false;
    private managerRef: EntityManager | null = null;

    entityName = '';
    entityGroup = '';

    get isInitialized(): boolean {
        return this.initialized;
    }

    get isShown(): boolean {
        return this.shown;
    }

    get entityManager(): EntityManager {
        if (!this.managerRef) {
            throw new Error('Entity is not attached to an EntityManager.');
        }
        return this.managerRef;
    }

    bindEntity(name: string, group: string, manager: EntityManager): void {
        this.entityName = name;
        this.entityGroup = group;
        this.managerRef = manager;
    }

    initializeEntity(userData?: unknown): void {
        if (this.initialized) {
            return;
        }
        this.initialized = true;
        this.onInit(userData);
    }

    showEntity(userData?: unknown): void {
        if (this.shown) {
            return;
        }
        this.shown = true;
        this.node.active = true;
        this.onShow(userData);
    }

    hideEntity(): void {
        if (!this.shown) {
            return;
        }
        this.shown = false;
        this.onHide();
        this.node.active = false;
    }

    recycleEntity(): void {
        if (this.shown) {
            this.hideEntity();
        }
        this.onRecycle();
    }

    updateEntity(dt: number): void {
        if (this.shown) {
            this.onUpdateEntity(dt);
        }
    }

    protected onInit(_userData?: unknown): void {}
    protected onShow(_userData?: unknown): void {}
    protected onHide(): void {}
    protected onRecycle(): void {}
    protected onUpdateEntity(_dt: number): void {}
}
