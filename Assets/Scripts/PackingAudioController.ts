// PackingAudioController
// Contract: plays the four SFX (record, click, door fail, ready). Touches only its own component.
// API: static instance; playRecord/playClick/playDoorFail/playReady(); setVolume(v);
//      public counters recordCount/clickCount/doorFailCount/readyCount (incremented before playback).

const RECORD_TRACK = requireAsset('../GeneratedSFX/RecordChime.wav') as AudioTrackAsset;
const CLICK_TRACK = requireAsset('../GeneratedSFX/ButtonClick.wav') as AudioTrackAsset;
const DOOR_FAIL_TRACK = requireAsset('../GeneratedSFX/DoorFailChime.wav') as AudioTrackAsset;
const READY_TRACK = requireAsset('../GeneratedSFX/ReadyChime.wav') as AudioTrackAsset;

@component
export class PackingAudioController extends BaseScriptComponent {
    static instance: PackingAudioController;

    @input
    @hint("Playback volume for all sound effects (0-1)")
    @widget(new SliderWidget(0, 1, 0.05))
    volume: number = 1.0;

    recordCount: number = 0;
    clickCount: number = 0;
    doorFailCount: number = 0;
    readyCount: number = 0;

    private recordAudio: AudioComponent;
    private clickAudio: AudioComponent;
    private doorFailAudio: AudioComponent;
    private readyAudio: AudioComponent;

    onAwake() {
        PackingAudioController.instance = this;
        this.recordAudio = this.makeAudio("RecordSfx", RECORD_TRACK);
        this.clickAudio = this.makeAudio("ClickSfx", CLICK_TRACK);
        this.doorFailAudio = this.makeAudio("DoorFailSfx", DOOR_FAIL_TRACK);
        this.readyAudio = this.makeAudio("ReadySfx", READY_TRACK);
    }

    private makeAudio(name: string, track: AudioTrackAsset): AudioComponent {
        const obj = global.scene.createSceneObject(name);
        obj.setParent(this.getSceneObject());
        const audio = obj.createComponent("Component.AudioComponent") as AudioComponent;
        audio.audioTrack = track;
        audio.playbackMode = Audio.PlaybackMode.LowLatency;
        audio.volume = this.volume;
        return audio;
    }

    private fire(audio: AudioComponent): void {
        if (isNull(audio)) {
            return;
        }
        try {
            audio.stop(true);
            audio.play(1);
        } catch (e) {
            print("PackingAudioController: playback failed: " + e);
        }
    }

    playRecord(): void { this.recordCount++; this.fire(this.recordAudio); }
    playClick(): void { this.clickCount++; this.fire(this.clickAudio); }
    playDoorFail(): void { this.doorFailCount++; this.fire(this.doorFailAudio); }
    playReady(): void { this.readyCount++; this.fire(this.readyAudio); }

    setVolume(v: number): void {
        this.volume = Math.max(0, Math.min(1, v));
        for (const a of [this.recordAudio, this.clickAudio, this.doorFailAudio, this.readyAudio]) {
            if (!isNull(a)) {
                a.volume = this.volume;
            }
        }
    }
}
