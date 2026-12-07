import { sys } from 'cc';
import { GameFramework } from '../Core/GameFramework';
import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { Log } from '../Core/Log';
import { ResourceLocation } from '../Resource/ResourceLocation';
import { ResourceManager } from '../Resource/ResourceManager';
import { languageVariants, normalizeLanguage } from './Language';

type Dictionary = Record<string, string>;

/** Dictionary-based localization. Keys are formatted with "{0}", "{1}", ... placeholders. */
export class LocalizationManager extends GameFrameworkModule {
    readonly id = 'LocalizationManager';
    readonly dependencies = ['ResourceManager'];

    private resource!: ResourceManager;
    private readonly dictionaries = new Map<string, Map<string, string>>();
    private currentLanguage = 'en';
    private fallbackLanguage = 'en';

    initialize(): void {
        this.resource = GameFramework.instance.getModule<ResourceManager>('ResourceManager');
        this.currentLanguage = normalizeLanguage(sys.languageCode);
        this.fallbackLanguage = this.currentLanguage;
        Log.info('LocalizationManager', `System language: ${sys.languageCode}.`);
    }

    get language(): string {
        return this.currentLanguage;
    }

    get fallback(): string {
        return this.fallbackLanguage;
    }

    setFallbackLanguage(language: string): void {
        this.fallbackLanguage = normalizeLanguage(language);
    }

    async loadDictionary(language: string, location: Omit<ResourceLocation, 'type'>): Promise<void> {
        const normalized = normalizeLanguage(language);
        const raw = await this.resource.loadJson<unknown>(location);
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
            throw new FrameworkError(
                FrameworkErrorCode.DATA_TABLE_INVALID,
                `Localization dictionary for "${normalized}" must be a JSON object.`,
            );
        }
        const entries = raw as Dictionary;
        const map = new Map<string, string>();
        for (const key of Object.keys(entries)) {
            const value = entries[key];
            if (typeof value !== 'string') {
                throw new FrameworkError(
                    FrameworkErrorCode.DATA_TABLE_INVALID,
                    `Localization value for "${key}" is not a string.`,
                );
            }
            map.set(key, value);
        }
        this.dictionaries.set(normalized, map);
    }

    addDictionary(language: string, entries: Dictionary): void {
        const map = new Map<string, string>();
        for (const key of Object.keys(entries)) {
            map.set(key, entries[key]);
        }
        this.dictionaries.set(normalizeLanguage(language), map);
    }

    hasLanguage(language: string): boolean {
        return languageVariants(language).some((code) => this.dictionaries.has(code));
    }

    setLanguage(language: string): void {
        const normalized = normalizeLanguage(language);
        if (!this.hasLanguage(normalized)) {
            throw new FrameworkError(
                FrameworkErrorCode.LOCALIZATION_NOT_FOUND,
                `Localization dictionary "${normalized}" is not loaded.`,
            );
        }
        this.currentLanguage = normalized;
    }

    getString(key: string, ...args: Array<string | number>): string {
        const value = this.lookup(this.currentLanguage, key) ?? this.lookup(this.fallbackLanguage, key);
        if (value === undefined) {
            throw new FrameworkError(
                FrameworkErrorCode.LOCALIZATION_NOT_FOUND,
                `Localization key "${key}" is missing for "${this.currentLanguage}".`,
            );
        }
        return value.replace(/\{(\d+)\}/g, (match, index: string) => {
            const valueAtIndex = args[Number(index)];
            return valueAtIndex === undefined ? match : String(valueAtIndex);
        });
    }

    hasKey(key: string, language = this.currentLanguage): boolean {
        return languageVariants(language).some((code) => this.dictionaries.get(code)?.has(key) === true);
    }

    removeLanguage(language: string): boolean {
        return this.dictionaries.delete(normalizeLanguage(language));
    }

    clear(): void {
        this.dictionaries.clear();
    }

    private lookup(language: string, key: string): string | undefined {
        for (const candidate of languageVariants(language)) {
            const value = this.dictionaries.get(candidate)?.get(key);
            if (value !== undefined) {
                return value;
            }
        }
        return undefined;
    }
}
