import { AudioClip, AudioSource, input, Input, Node } from 'cc';
import { GameFramework } from '../Core/GameFramework';
import { FrameworkError, FrameworkErrorCode } from '../Core/FrameworkError';
import { GameFrameworkModule } from '../Core/GameFrameworkModule';
import { Log } from '../Core/Log';
import { AssetHandle } from '../Resource/AssetHandle';
import { ResourceLocation } from '../Resource/ResourceLocation';
import { ResourceManager } from '../Resource/ResourceManager';

export interface AudioOptions {
    volume?: number;
    loop?: boolean;
}

interface EffectChannel {
    readonly source: AudioSource;
    handle: AssetHandle<AudioClip> | null;
    timer: ReturnType<typeof setTimeout> | null;
}

const EFFECT_CHANNEL_COUNT = 4;

/**
 * BGM and pooled effect channels. Browsers suspend audio before a gesture; the engine retries on the
 * next gesture, and unlock() provides an explicit hook from a platform login button.
 */
export class AudioManager extends GameFrameworkModule {
    readonly id = 'AudioManager';
    readonly dependencies = ['ResourceManager'];

    private resource!: ResourceManager;
    private root: Node | null = null;
    private musicSource: AudioSource | null = null;
    private readonly effectChannels: EffectChannel[] = [];
    private nextEffectChannel = 0;
    private musicHandle: AssetHandle<AudioClip> | null = null;
    private musicGeneration = 0;
    private effectGeneration = 0;
    private musicVolume = 1;
    private musicTrackVolume = 1;
    private effectVolume = 1;
    private unlocked = false;

    initialize(): void {
        this.resource = GameFramework.instance.getModule<ResourceManager>('ResourceManager');
        input.on(Input.EventType.TOUCH_START, this.onUserGesture, this);
        Log.info('AudioManager', 'Ready.');
    }

    setRoot(root: Node): void {
        this.root = root;
    }

    unlock(): void {
        if (this.unlocked) {
            return;
        }
        this.unlocked = true;
        if (this.musicSource?.clip && !this.musicSource.playing) {
            this.musicSource.play();
        }
    }

    async playMusic(location: ResourceLocation<AudioClip>, options: AudioOptions = {}): Promise<void> {
        const root = this.requireRoot();
        const source = this.ensureMusicSource(root);
        const generation = ++this.musicGeneration;
        const handle = await this.resource.loadAsset<AudioClip>(location);
        if (generation !== this.musicGeneration) {
            handle.release();
            return;
        }

        this.musicHandle?.release();
        this.musicHandle = handle;
        this.musicTrackVolume = options.volume ?? 1;
        source.stop();
        source.clip = handle.asset;
        source.loop = options.loop ?? true;
        source.volume = clamp01(this.musicTrackVolume * this.musicVolume);
        source.play();
    }

    stopMusic(): void {
        this.musicGeneration += 1;
        this.musicSource?.stop();
        if (this.musicSource) {
            this.musicSource.clip = null;
        }
        this.musicHandle?.release();
        this.musicHandle = null;
    }

    setMusicVolume(volume: number): void {
        this.musicVolume = clamp01(volume);
        if (this.musicSource) {
            this.musicSource.volume = clamp01(this.musicTrackVolume * this.musicVolume);
        }
    }

    setEffectVolume(volume: number): void {
        this.effectVolume = clamp01(volume);
    }

    async playEffect(location: ResourceLocation<AudioClip>, volume = 1): Promise<void> {
        const root = this.requireRoot();
        const generation = this.effectGeneration;
        const handle = await this.resource.loadAsset<AudioClip>(location);
        if (generation !== this.effectGeneration) {
            handle.release();
            return;
        }
        const channel = this.getEffectChannel(root);
        this.stopChannel(channel);
        channel.handle = handle;
        channel.source.clip = handle.asset;
        channel.source.loop = false;
        channel.source.volume = clamp01(volume * this.effectVolume);
        channel.source.play();
        channel.timer = setTimeout(() => {
            if (channel.handle !== handle) {
                return;
            }
            channel.timer = null;
            this.stopChannel(channel);
        }, Math.max(0, handle.asset.getDuration() + 0.5) * 1000);
    }

    stopAllEffects(): void {
        this.effectGeneration += 1;
        for (const channel of this.effectChannels) {
            try {
                this.stopChannel(channel);
            } catch (error) {
                Log.error('AudioManager', 'Failed to stop an effect channel.', error);
            }
        }
        this.nextEffectChannel = 0;
    }

    shutdown(): void {
        input.off(Input.EventType.TOUCH_START, this.onUserGesture, this);
        this.stopMusic();
        this.stopAllEffects();
        try {
            this.musicSource?.node.destroy();
        } catch (error) {
            Log.error('AudioManager', 'Failed to destroy the music source.', error);
        }
        for (const channel of this.effectChannels) {
            try {
                channel.source.node.destroy();
            } catch (error) {
                Log.error('AudioManager', 'Failed to destroy an effect source.', error);
            }
        }
        this.effectChannels.length = 0;
        this.nextEffectChannel = 0;
        this.musicSource = null;
        this.root = null;
    }

    private onUserGesture(): void {
        this.unlock();
    }

    private ensureMusicSource(root: Node): AudioSource {
        if (!this.musicSource) {
            this.musicSource = this.createSource(root, 'MusicSource');
        }
        return this.musicSource;
    }

    private getEffectChannel(root: Node): EffectChannel {
        while (this.effectChannels.length < EFFECT_CHANNEL_COUNT) {
            const source = this.createSource(root, `EffectSource${this.effectChannels.length}`);
            this.effectChannels.push({ source, handle: null, timer: null });
        }
        const channel = this.effectChannels[this.nextEffectChannel];
        this.nextEffectChannel = (this.nextEffectChannel + 1) % EFFECT_CHANNEL_COUNT;
        return channel;
    }

    private stopChannel(channel: EffectChannel): void {
        if (channel.timer !== null) {
            clearTimeout(channel.timer);
            channel.timer = null;
        }
        channel.source.stop();
        channel.source.clip = null;
        channel.handle?.release();
        channel.handle = null;
    }

    private createSource(root: Node, name: string): AudioSource {
        const node = new Node(name);
        root.addChild(node);
        const source = node.addComponent(AudioSource);
        source.playOnAwake = false;
        return source;
    }

    private requireRoot(): Node {
        if (!this.root) {
            throw new FrameworkError(FrameworkErrorCode.AUDIO_ROOT_MISSING, 'Call setRoot before playing audio.');
        }
        return this.root;
    }
}

function clamp01(value: number): number {
    return Math.min(1, Math.max(0, value));
}
