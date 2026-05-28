import AssetLibrary, {AudioClipMap} from "./AssetLibrary";

const {ccclass} = cc._decorator;

@ccclass
export default class AudioManager extends cc.Component {
    private clips: AudioClipMap = {};
    private musicId: number = -1;

    async preload() {
        const audioPaths: {[key: string]: string} = {
            bgm: "source/audio/bgm_1",
            jump: "source/audio/jump",
            coin: "source/audio/coin",
            stomp: "source/audio/stomp",
            kick: "source/audio/kick",
            loseLife: "source/audio/loseOneLife",
            gameOver: "source/audio/Game Over",
            powerUp: "source/audio/PowerUp",
            powerDown: "source/audio/powerDown",
            powerUpAppear: "source/audio/powerUpAppear",
            levelClear: "source/audio/levelClear"
        };

        const keys = Object.keys(audioPaths);
        const loaded = await Promise.all(keys.map((key) => AssetLibrary.loadAudio(audioPaths[key])));
        loaded.forEach((clip, index) => {
            if (clip) this.clips[keys[index]] = clip;
        });
    }

    startBgm() {
        const clip = this.clips.bgm;
        if (!clip) return;
        if (this.musicId >= 0) cc.audioEngine.stop(this.musicId);
        this.musicId = cc.audioEngine.playMusic(clip, true);
    }

    stopBgm() {
        cc.audioEngine.stopMusic();
        this.musicId = -1;
    }

    play(name: string) {
        const clip = this.clips[name];
        if (clip) cc.audioEngine.playEffect(clip, false);
    }
}
