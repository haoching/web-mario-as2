import AssetLibrary, {AtlasMap, SpriteFrameMap} from "./AssetLibrary";
import AudioManager from "./AudioManager";
import CameraFollow from "./CameraFollow";
import EnemyController from "./EnemyController";
import FirebaseService, {CheckpointData} from "./FirebaseService";
import {createDefaultLevelMap, LevelGoalData, LevelMapData, LevelQuestionBlockData, LevelTerrainData} from "./LevelMapData";
import {LevelSelectState} from "./LevelSelect";
import PlayerController from "./PlayerController";
import PowerUp from "./PowerUp";
import QuestionBlock from "./QuestionBlock";
import UIController, {UIAssets} from "./UIController";

const {ccclass} = cc._decorator;

enum GameState {
    Loading,
    Playing,
    Paused,
    Clear,
    GameOver
}

@ccclass
export default class GameManager extends cc.Component {
    private state: GameState = GameState.Loading;
    private world: cc.Node = null;
    private ui: UIController = null;
    private audio: AudioManager = null;
    private loadingLabel: cc.Label = null;
    private cameraNode: cc.Node = null;
    private player: PlayerController = null;
    private playerNode: cc.Node = null;
    private goalFlagBanner: cc.Node = null;
    private goalFlagBottomY: number = 0;
    private spawnPoint: cc.Vec2 = cc.v2(-380, -120);
    private lives: number = 3;
    private score: number = 0;
    private timer: number = 300;
    private worldWidth: number = 4200;
    private levelMap: LevelMapData = createDefaultLevelMap();
    private tileSprites: cc.Sprite[] = [];
    private whiteFont: cc.BitmapFont = null;
    private yellowFont: cc.BitmapFont = null;
    private uiAssets: UIAssets = null;
    private atlases: AtlasMap = {};
    private frames: SpriteFrameMap = {};
    private backgroundLayer: cc.Node = null;
    private overlayLayer: cc.Node = null;
    private endScreen: cc.Node = null;
    private autoSaveInterval: number = 0;

    async onLoad() {
        this.hideDebugStats();
        cc.director.getPhysicsManager().enabled = true;
        cc.director.getPhysicsManager().gravity = cc.v2(0, -900);
        cc.director.getCollisionManager().enabled = true;

        this.node.setContentSize(960, 640);
        this.node.color = cc.color(93, 148, 252);

        this.buildLoadingLabel();
        await this.preloadAssets();
        await this.loadLevelMap("maps/world1");
        this.node.removeAllChildren();
        this.buildGame();
        this.startGame();
    }

    update(dt: number) {
        if (this.cameraNode && this.overlayLayer) {
            this.overlayLayer.x = this.cameraNode.x;
        }
        if (this.state !== GameState.Playing) return;
        this.timer -= dt;
        this.ui.updateTimer(this.timer);
        if (this.timer <= 0) this.playerFallOut();
    }

    isPlaying() {
        return this.state === GameState.Playing;
    }

    isPaused() {
        return this.state === GameState.Paused;
    }

    addScore(points: number) {
        this.score += points;
        if (this.ui) this.ui.updateScore(this.score);
    }

    playSound(name: string) {
        if (this.audio) this.audio.play(name);
    }

    playerHurt() {
        if (this.state !== GameState.Playing) return;
        this.lives--;
        this.ui.updateLives(this.lives);
        this.audio.play("loseLife");
        if (this.lives <= 0) this.gameOver();
        else this.respawn();
    }

    playerFallOut() {
        if (this.state !== GameState.Playing) return;
        this.playerHurt();
    }

    respawn() {
        if (!this.player) return;
        this.player.setBig(false);
        this.player.resetAt(this.spawnPoint);
    }

    collectMushroom() {
        if (!this.player) return;
        this.player.setBig(true);
        this.addScore(1000);
        this.audio.play("powerUp");
    }

    spawnMushroom(x: number, y: number) {
        const node = new cc.Node("SuperMushroom");
        node.parent = this.world;
        node.zIndex = 18;
        node.setPosition(x, y);
        node.setContentSize(30, 30);

        AssetLibrary.setSprite(node, this.getItemFrame(3), cc.color(239, 66, 54));
        AssetLibrary.addBoxPhysics(node, cc.RigidBodyType.Dynamic, node.getContentSize());
        const powerUp = node.addComponent(PowerUp);
        powerUp.init(this);
    }

    levelClear(flagX: number) {
        if (this.state !== GameState.Playing) return;
        this.state = GameState.Clear;
        this.stopAutoSave();
        if (this.player) this.player.finishLevelClear(flagX, this.goalFlagBottomY);
        this.addScore(Math.ceil(this.timer) * 10);
        this.ui.showMessage("");
        this.ui.showClear(false);
        this.audio.play("levelClear");
        this.dropGoalFlag();
        
        // Save checkpoint on level clear
        this.saveCheckpoint();
        
        // Wait for player to slide down and walk into castle before showing clear screen
        this.scheduleOnce(() => {
            this.showLevelClearScreen();
        }, 2.5);
    }

    gameOver() {
        if (this.state === GameState.GameOver) return;
        this.state = GameState.GameOver;
        this.stopAutoSave();
        this.ui.showMessage("GAME OVER");
        this.audio.play("gameOver");
        // Clear checkpoint on game over, but keep bestScore
        FirebaseService.instance.clearCheckpoint();
        this.scheduleOnce(() => cc.director.loadScene("StartMenu"), 2.2);
    }

    togglePause() {
        if (this.state === GameState.Playing) {
            this.state = GameState.Paused;
            if (this.player) this.player.clearInput();
            this.ui.showMessage("");
            this.ui.showPause(true, this.frames.pause || null);
            cc.director.getPhysicsManager().enabled = false;
            // Save checkpoint on pause
            this.saveCheckpoint();
        } else if (this.state === GameState.Paused) {
            this.state = GameState.Playing;
            this.ui.showMessage("");
            this.ui.showPause(false);
            cc.director.getPhysicsManager().enabled = true;
            this.focusGameCanvas();
        }
    }

    applyPlayerSpriteState(big: boolean, player: PlayerController) {
        const sprite = player.node.getComponent(cc.Sprite) || player.node.addComponent(cc.Sprite);
        const frame = big ?
            AssetLibrary.frame(this.atlases.marioBig, "mario_big_0") :
            AssetLibrary.frame(this.atlases.marioSmall, "mario_small_0");
        if (frame) sprite.spriteFrame = frame;
    }

    private async preloadAssets() {
        this.audio = this.node.addComponent(AudioManager);
        const [marioSmall, marioBig, goomba, turtle, flower, tiles, items, menuBg, flag, whiteFont, yellowFont, worldIcon, lifeIcon, timerIcon, multipleIcon, panelFrame, pauseFrame] = await Promise.all([
            AssetLibrary.loadAtlas("source/player/mario_small"),
            AssetLibrary.loadAtlas("source/player/mario_big"),
            AssetLibrary.loadAtlas("source/enemies/Goomba"),
            AssetLibrary.loadAtlas("source/enemies/Turtle"),
            AssetLibrary.loadAtlas("source/enemies/Flower"),
            AssetLibrary.loadAtlas("source/effects_UI_tiles/tiles"),
            AssetLibrary.loadAtlas("source/effects_UI_tiles/items"),
            AssetLibrary.loadSpriteFrame("source/pictures/menu_bg"),
            AssetLibrary.loadSpriteFrame("source/pictures/flag"),
            AssetLibrary.loadBitmapFont("source/fonts/white_font"),
            AssetLibrary.loadBitmapFont("source/fonts/yellow_font"),
            AssetLibrary.loadSpriteFrame("source/pictures/world"),
            AssetLibrary.loadSpriteFrame("source/pictures/life"),
            AssetLibrary.loadSpriteFrame("source/pictures/timer"),
            AssetLibrary.loadSpriteFrame("source/pictures/multiple"),
            AssetLibrary.loadSpriteFrame("source/pictures/text_area_1"),
            AssetLibrary.loadSpriteFrame("source/pictures/pause")
        ]);

        this.atlases.marioSmall = marioSmall;
        this.atlases.marioBig = marioBig;
        this.atlases.goomba = goomba;
        this.atlases.turtle = turtle;
        this.atlases.flower = flower;
        this.atlases.tiles = tiles;
        this.atlases.items = items;
        this.whiteFont = whiteFont;
        this.yellowFont = yellowFont;
        if (menuBg) this.frames.menuBg = menuBg;
        if (flag) this.frames.flag = flag;
        if (worldIcon) this.frames.worldIcon = worldIcon;
        if (lifeIcon) this.frames.lifeIcon = lifeIcon;
        if (timerIcon) this.frames.timerIcon = timerIcon;
        if (multipleIcon) this.frames.multipleIcon = multipleIcon;
        if (panelFrame) this.frames.panelFrame = panelFrame;
        if (pauseFrame) this.frames.pause = pauseFrame;

        this.uiAssets = {
            whiteFont: this.whiteFont,
            yellowFont: this.yellowFont,
            worldFrame: this.frames.worldIcon || null,
            lifeFrame: this.frames.lifeIcon || null,
            timerFrame: this.frames.timerIcon || null,
            multipleFrame: this.frames.multipleIcon || null,
            panelFrame: this.frames.panelFrame || null
        };

        await this.audio.preload();
    }

    private async loadLevelMap(path: string) {
        const data = await AssetLibrary.loadJson(path);
        if (this.isValidLevelMap(data)) {
            this.levelMap = data as LevelMapData;
            return;
        }

        this.levelMap = createDefaultLevelMap();
        this.showLoadingMessage("Map load failed. Using built-in fallback.");
    }

    private isValidLevelMap(data: any): boolean {
        return !!data &&
            typeof data.worldWidth === "number" &&
            typeof data.timer === "number" &&
            !!data.spawn &&
            typeof data.spawn.x === "number" &&
            typeof data.spawn.y === "number" &&
            Array.isArray(data.terrain) &&
            Array.isArray(data.questionBlocks) &&
            Array.isArray(data.enemies) &&
            !!data.goal;
    }

    private buildGame() {
        this.worldWidth = this.levelMap.worldWidth || 4200;
        this.spawnPoint = cc.v2(this.levelMap.spawn.x, this.levelMap.spawn.y);
        this.tileSprites = [];
        this.goalFlagBanner = null;
        this.cameraNode = this.findMainCameraNode();
        if (this.cameraNode) this.cameraNode.setPosition(0, 0);

        this.backgroundLayer = new cc.Node("BackgroundDecor");
        this.backgroundLayer.parent = this.node;
        this.backgroundLayer.zIndex = -200;
        this.backgroundLayer.setPosition(0, 0);
        this.backgroundLayer.setContentSize(this.worldWidth, 640);

        this.world = new cc.Node("World");
        this.world.parent = this.node;
        this.world.zIndex = 10;
        this.world.setPosition(0, 0);
        this.world.setContentSize(this.worldWidth, 640);

        this.buildBackground();

        this.overlayLayer = new cc.Node("Overlay");
        this.overlayLayer.parent = this.node;
        this.overlayLayer.zIndex = 300;
        this.overlayLayer.setPosition(0, 0);
        this.overlayLayer.setContentSize(960, 640);

        this.buildTerrain(this.levelMap.terrain);
        this.buildQuestionBlocks(this.levelMap.questionBlocks);
        this.buildEnemies(this.levelMap.enemies);
        this.buildGoalFlag(this.levelMap.goal);
        this.buildPlayer();

        this.ui = this.node.addComponent(UIController);
        this.ui.build(this.overlayLayer, this.uiAssets);

        const follow = this.node.addComponent(CameraFollow);
        follow.target = this.playerNode;
        follow.world = this.world;
        follow.cameraNode = this.cameraNode;
        follow.worldWidth = this.worldWidth;
        follow.viewWidth = 960;
        follow.minY = 0;
    }

    private findMainCameraNode(): cc.Node | null {
        if (!this.node.parent) return null;
        return this.node.parent.getChildByName("Main Camera");
    }

    private startGame() {
        this.state = GameState.Playing;
        this.lives = 3;
        this.score = 0;
        this.timer = this.levelMap.timer || 300;

        // Restore from checkpoint if continue mode
        if (LevelSelectState.continueMode && LevelSelectState.checkpointData) {
            const cp = LevelSelectState.checkpointData;
            this.lives = cp.lives || 3;
            this.score = cp.score || 0;
            this.timer = cp.timer || this.timer;
            if (this.player && typeof cp.playerX === "number" && typeof cp.playerY === "number") {
                this.player.resetAt(cc.v2(cp.playerX, cp.playerY));
                if (cp.isBig) this.player.setBig(true);
            }
            LevelSelectState.continueMode = false;
            LevelSelectState.checkpointData = null;
        }

        this.ui.updateLives(this.lives);
        this.ui.updateScore(this.score);
        this.ui.updateTimer(this.timer);
        this.ui.showMessage("");
        this.ui.showPause(false);
        this.ui.showClear(false);
        this.hideEndScreen();
        this.audio.startBgm();
        this.focusGameCanvas();
        this.scheduleOnce(() => this.hideDebugStats(), 0.2);

        // Start auto-save every 15 seconds for logged-in users
        this.startAutoSave();
    }

    private focusGameCanvas() {
        if (typeof document === "undefined") return;
        const canvas = document.getElementById("GameCanvas") as HTMLCanvasElement;
        if (!canvas) return;
        canvas.tabIndex = 1;
        canvas.focus();
    }

    private hideDebugStats() {
        if (cc.debug && cc.debug.setDisplayStats) cc.debug.setDisplayStats(false);
    }

    private buildLoadingLabel() {
        const labelNode = new cc.Node("Loading");
        labelNode.parent = this.node;
        labelNode.setContentSize(600, 80);
        const label = labelNode.addComponent(cc.Label);
        label.string = "Loading Web Mario...";
        label.fontSize = 30;
        label.lineHeight = 36;
        label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
        label.verticalAlign = cc.Label.VerticalAlign.CENTER;
        this.loadingLabel = label;
    }

    private showLoadingMessage(text: string) {
        if (this.loadingLabel) this.loadingLabel.string = text;
    }

    isClear() {
        return this.state === GameState.Clear;
    }

    private showLevelClearScreen() {
        this.hideEndScreen();

        // Submit leaderboard score
        const finalScore = this.score;
        FirebaseService.instance.submitLeaderboardScore(finalScore).then((isNewRecord) => {
            if (isNewRecord && this.endScreen) {
                const panel = this.endScreen.getChildByName("EndScreenPanel");
                if (panel) {
                    this.makeEndLabel(panel, "NEW RECORD", 0, -70, 30, cc.color(255, 100, 100), this.yellowFont, 1.2, 400, 48);
                }
            }
        });

        const screen = new cc.Node("LevelClearScreen");
        screen.parent = this.overlayLayer;
        screen.zIndex = 10000;
        screen.setPosition(0, 0);
        screen.setContentSize(960, 640);
        screen.addComponent(cc.BlockInputEvents);

        const dim = new cc.Node("EndScreenDim");
        dim.parent = screen;
        dim.zIndex = 0;
        dim.setContentSize(960, 640);
        const dimGraphics = dim.addComponent(cc.Graphics);
        dimGraphics.fillColor = cc.color(0, 0, 0, 150);
        dimGraphics.rect(-480, -320, 960, 640);
        dimGraphics.fill();

        const panel = new cc.Node("EndScreenPanel");
        panel.parent = screen;
        panel.zIndex = 1;
        panel.setPosition(0, 30);
        panel.setContentSize(640, 340);
        AssetLibrary.setSprite(panel, this.frames.panelFrame || null, cc.color(35, 55, 94), false);
        panel.opacity = 245;

        this.makeEndLabel(panel, "LEVEL CLEAR", 0, 120, 64, cc.color(255, 234, 74), this.yellowFont, 1.28, 580, 84);
        this.makeEndLabel(panel, "SCORE " + ("000000" + this.score.toString()).slice(-6), 0, 48, 28, cc.Color.WHITE, this.whiteFont, 1.7, 560, 56);
        this.makeEndLabel(panel, "TIME BONUS ADDED", 0, 8, 24, cc.Color.WHITE, this.whiteFont, 1.45, 560, 48);

        const button = new cc.Node("BackToLevelSelectButton");
        button.parent = panel;
        button.zIndex = 4;
        button.setPosition(0, -130);
        button.setContentSize(340, 72);
        AssetLibrary.setSprite(button, this.frames.panelFrame || null, cc.color(43, 112, 199), false);
        button.opacity = 255;
        const buttonComp = button.addComponent(cc.Button);
        buttonComp.transition = cc.Button.Transition.NONE;
        buttonComp.target = button;
        button.on(cc.Node.EventType.TOUCH_END, () => cc.director.loadScene("LevelSelect"), this);
        button.on(cc.Node.EventType.MOUSE_ENTER, () => button.color = cc.color(255, 238, 104), this);
        button.on(cc.Node.EventType.MOUSE_LEAVE, () => button.color = cc.Color.WHITE, this);
        this.makeEndLabel(button, "BACK TO LEVELS", 0, 0, 26, cc.Color.WHITE, this.whiteFont, 1.45, 320, 54);

        this.endScreen = screen;
    }

    private hideEndScreen() {
        if (!this.endScreen) return;
        this.endScreen.destroy();
        this.endScreen = null;
    }

    private makeEndLabel(parent: cc.Node, text: string, x: number, y: number, size: number, color: cc.Color, font: cc.BitmapFont | null, scale: number, width: number, height: number) {
        const node = new cc.Node(text);
        node.parent = parent;
        node.zIndex = 5;
        node.setPosition(x, y);
        node.setContentSize(width, height);
        node.color = color;
        const label = node.addComponent(cc.Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = Math.max(height, size + 8);
        label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
        label.verticalAlign = cc.Label.VerticalAlign.CENTER;
        if (font) {
            label.font = font;
            node.scale = scale;
        } else {
            const outline = node.addComponent(cc.LabelOutline);
            outline.color = cc.Color.BLACK;
            outline.width = 3;
        }
        return label;
    }

    private buildBackground() {
        const bg = new cc.Node("SkyBackground");
        bg.parent = this.node;
        bg.zIndex = -40;
        bg.setPosition(this.worldWidth * 0.5 - 480, 0);
        bg.setContentSize(this.worldWidth, 640);
        const graphics = bg.addComponent(cc.Graphics);
        graphics.fillColor = cc.color(93, 148, 252);
        graphics.rect(-this.worldWidth * 0.5, -320, this.worldWidth, 640);
        graphics.fill();

        const cloudFrame = this.getTileFrame(636);
        const hillFrame = this.getTileFrame(49);

        const decorLayer = new cc.Node("DecorLayer");
        decorLayer.parent = this.world;
        decorLayer.zIndex = -5;
        let count = 0;
        for (let i = -400; i < this.worldWidth; i += 600) {
            const cloud = new cc.Node("Cloud");
            cloud.parent = decorLayer;
            cloud.setPosition(i + (count % 3) * 100, 100 + (count % 2) * 80);
            AssetLibrary.setSprite(cloud, cloudFrame, cc.Color.WHITE, false);
            cloud.scale = 2;
            const cloudSprite = cloud.getComponent(cc.Sprite);
            if (cloudSprite && cloudFrame) this.tileSprites.push(cloudSprite);

            const hill = new cc.Node("Hill_" + i);
            hill.parent = decorLayer;
            hill.setPosition(i + 300, -238);
            AssetLibrary.setSprite(hill, hillFrame, cc.color(100, 200, 100), false);
            hill.scale = 2;
            const hillSprite = hill.getComponent(cc.Sprite);
            if (hillSprite && hillFrame) this.tileSprites.push(hillSprite);

            count++;
        }
    }

    private buildTerrain(terrain: LevelTerrainData[]) {
        terrain.forEach((block, index) => {
            this.createBlock(block.name || "Terrain_" + index, block.x, block.y, block.w, block.h, block.tiled, block.style || "ground");
        });
    }

    private buildQuestionBlocks(blocks: LevelQuestionBlockData[]) {
        blocks.forEach((block) => this.createQuestionBlock(block));
    }

    private buildEnemies(enemies: {type: string; x: number; y: number; patrolLeft: number; patrolRight: number}[]) {
        enemies.forEach((enemy, index) => this.createEnemy("Enemy_" + index + "_" + enemy.type, enemy.type, enemy.x, enemy.y, enemy.patrolLeft, enemy.patrolRight));
    }

    private buildGoalFlag(goal: LevelGoalData) {
        const sensor = new cc.Node("GoalFlag");
        sensor.parent = this.world;
        sensor.zIndex = 16;
        sensor.setPosition(goal.x, goal.y);
        sensor.setContentSize(goal.w, goal.h);
        AssetLibrary.addBoxPhysics(sensor, cc.RigidBodyType.Static, sensor.getContentSize(), true);

        const pole = new cc.Node("GoalFlagPole");
        pole.parent = this.world;
        pole.zIndex = 11;
        pole.setPosition(goal.x, goal.y);
        pole.setContentSize(10, goal.h);
        const poleGraphics = pole.addComponent(cc.Graphics);
        poleGraphics.fillColor = cc.color(238, 238, 238);
        poleGraphics.rect(-3, -goal.h * 0.5, 6, goal.h);
        poleGraphics.fill();
        poleGraphics.fillColor = cc.color(148, 148, 148);
        poleGraphics.rect(3, -goal.h * 0.5, 3, goal.h);
        poleGraphics.fill();

        const top = new cc.Node("GoalFlagTop");
        top.parent = this.world;
        top.zIndex = 13;
        top.setPosition(goal.x, goal.y + goal.h * 0.5 + 10);
        top.setContentSize(24, 24);
        const topGraphics = top.addComponent(cc.Graphics);
        topGraphics.fillColor = cc.color(232, 48, 48);
        topGraphics.circle(0, 0, 11);
        topGraphics.fill();
        topGraphics.lineWidth = 3;
        topGraphics.strokeColor = cc.color(60, 60, 60);
        topGraphics.circle(0, 0, 11);
        topGraphics.stroke();

        const flag = new cc.Node("GoalFlagBanner");
        flag.parent = this.world;
        flag.zIndex = 14;
        flag.setPosition(goal.x - 28, goal.y + goal.h * 0.33);
        flag.setContentSize(54, 42);
        const flagGraphics = flag.addComponent(cc.Graphics);
        flagGraphics.fillColor = cc.color(232, 48, 48);
        flagGraphics.rect(-27, -18, 54, 36);
        flagGraphics.fill();
        flagGraphics.fillColor = cc.Color.WHITE;
        flagGraphics.rect(-13, -8, 8, 8);
        flagGraphics.rect(3, -8, 8, 8);
        flagGraphics.rect(-5, 0, 8, 8);
        flagGraphics.rect(-5, -16, 8, 8);
        flagGraphics.fill();
        this.goalFlagBanner = flag;
        this.goalFlagBottomY = goal.y - goal.h * 0.32;
    }

    private buildPlayer() {
        this.playerNode = new cc.Node("Player");
        this.playerNode.parent = this.world;
        this.playerNode.zIndex = 20;
        this.playerNode.setPosition(this.spawnPoint);
        this.playerNode.setContentSize(28, 38);
        AssetLibrary.setSprite(this.playerNode, AssetLibrary.frame(this.atlases.marioSmall, "mario_small_0"), cc.Color.WHITE);

        AssetLibrary.addBoxPhysics(this.playerNode, cc.RigidBodyType.Dynamic, this.playerNode.getContentSize(), {friction: 0, restitution: 0, density: 1});
        this.player = this.playerNode.addComponent(PlayerController);
        this.player.init(this);
        this.player.setAnimationClips(this.atlases.marioSmall, this.atlases.marioBig);
    }

    private createQuestionBlock(data: LevelQuestionBlockData) {
        const block = this.createBlock("QuestionBlock", data.x, data.y, 42, 42, false, "question");
        block.zIndex = 16;
        block.color = cc.color(232, 171, 56);

        const animFrames = AssetLibrary.sortedFrames(this.atlases.tiles, "tiles", [220, 221, 222, 221]);
        if (animFrames.length > 0) {
            const anim = block.addComponent(cc.Animation);
            const clip = AssetLibrary.makeAnimation("flash", animFrames, 6, true);
            if (clip) {
                anim.addClip(clip);
                anim.play("flash");
            }
        } else {
            if (!this.getTileFrame(this.getTileIndex("question"))) {
                const questionLabelNode = new cc.Node("QuestionMark");
                questionLabelNode.parent = block;
                questionLabelNode.zIndex = 17;
                questionLabelNode.setContentSize(42, 42);
                const label = questionLabelNode.addComponent(cc.Label);
                label.string = "?";
                label.fontSize = 34;
                label.lineHeight = 42;
                label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
                label.verticalAlign = cc.Label.VerticalAlign.CENTER;
            }
        }

        const question = block.addComponent(QuestionBlock);
        question.init(this, data.item || "coin");
    }

    setEmptyBlock(node: cc.Node) {
        const anim = node.getComponent(cc.Animation);
        if (anim) anim.stop();
        // Assuming 223 is the empty block frame, modify if wrong
        const emptyFrame = this.getTileFrame(223);
        if (emptyFrame) {
            AssetLibrary.setSprite(node, emptyFrame, cc.Color.WHITE, false);
        }
    }

    spawnCoinBounce(x: number, y: number) {
        const coin = new cc.Node("BouncingCoin");
        coin.parent = this.world;
        coin.zIndex = 20; // Above blocks
        coin.setPosition(x, y + 16);
        coin.setContentSize(32, 32);

        const frames = AssetLibrary.sortedFrames(this.atlases.items, "coin", [0, 1, 2, 3]);
        if (frames.length > 0) {
            AssetLibrary.setSprite(coin, frames[0], cc.Color.WHITE, false);
            const anim = coin.addComponent(cc.Animation);
            const clip = AssetLibrary.makeAnimation("spin", frames, 15, true);
            if (clip) {
                anim.addClip(clip);
                anim.play("spin");
            }
        } else {
            AssetLibrary.setSprite(coin, null, cc.color(255, 200, 0), false);
        }

        cc.tween(coin)
            .to(0.2, {y: y + 96}, {easing: "quadOut"})
            .to(0.2, {y: y + 32}, {easing: "quadIn"})
            .call(() => {
                coin.destroy();
            })
            .start();
    }

    private createBlock(name: string, x: number, y: number, width: number, height: number, tiled: boolean, style: string): cc.Node {
        const node = new cc.Node(name);
        node.parent = this.world;
        node.zIndex = this.getTerrainZ(style);
        node.setPosition(x, y);
        node.setContentSize(width, height);
        const blockColor = this.getBlockColor(style);
        const frame = this.getTileFrame(this.getTileIndex(style));

        if (tiled) {
            if (style === "pipe") {
                this.addPipeTexture(node, blockColor);
            } else if (style === "platform") {
                this.addPlatformTexture(node, blockColor);
            } else if (style === "ground") {
                this.addGrassyBlockTexture(node, blockColor);
            } else {
                this.addTiledTexture(node, frame, blockColor);
            }
        } else {
            AssetLibrary.setSprite(node, frame, blockColor, false);
            const sprite = node.getComponent(cc.Sprite);
            if (sprite && frame) this.tileSprites.push(sprite);
        }

        AssetLibrary.addBoxPhysics(node, cc.RigidBodyType.Static, node.getContentSize(), {friction: 0, restitution: 0});
        return node;
    }

    private getTerrainZ(style: string): number {
        switch (style) {
            case "question":
                return 16;
            case "pipe":
                return 8;
            case "platform":
                return 9;
            case "wall":
                return 7;
            case "ground":
            default:
                return 6;
        }
    }

    private getTileIndex(style: string): number {
        const frameMap: {[key: string]: number} = {
            ground: 705,
            wall: 2,
            platform: 587,
            pipe: 559,
            question: 24
        };
        return frameMap[style] !== undefined ? frameMap[style] : frameMap.ground;
    }

    private addTiledTexture(node: cc.Node, frame: cc.SpriteFrame | null, fallbackColor: cc.Color) {
        if (!frame) {
            cc.warn("[GameManager] missing tile frame for", node.name);
            AssetLibrary.setSprite(node, null, fallbackColor, false);
            return;
        }

        const size = node.getContentSize();
        const tileSize = this.getVisualTileSize(node.name);
        const columns = Math.ceil(size.width / tileSize);
        const rows = Math.ceil(size.height / tileSize);

        for (let row = 0; row < rows; row++) {
            for (let column = 0; column < columns; column++) {
                const tileWidth = Math.min(tileSize, size.width - column * tileSize);
                const tileHeight = Math.min(tileSize, size.height - row * tileSize);
                this.addTileSprite(
                    node.name + "_TileTexture",
                    frame,
                    node.x - size.width * 0.5 + column * tileSize + tileWidth * 0.5,
                    node.y - size.height * 0.5 + row * tileSize + tileHeight * 0.5,
                    tileWidth,
                    tileHeight,
                    node.zIndex - 1,
                    fallbackColor
                );
            }
        }
    }

    private addPipeTexture(node: cc.Node, fallbackColor: cc.Color) {
        const bodyFrame = this.getTileFrame(559);
        const rimFrame = this.getTileFrame(515);
        const size = node.getContentSize();
        const rimHeight = 32;
        const bodyHeight = Math.max(0, size.height - rimHeight);

        if (bodyFrame && bodyHeight > 0) {
            this.addTileSprite(
                node.name + "_PipeBody",
                bodyFrame,
                node.x,
                node.y - size.height * 0.5 + bodyHeight * 0.5,
                size.width,
                bodyHeight,
                node.zIndex - 1,
                fallbackColor
            );
        }

        if (rimFrame) {
            this.addTileSprite(
                node.name + "_PipeRim",
                rimFrame,
                node.x,
                node.y + size.height * 0.5 - rimHeight * 0.5,
                size.width,
                rimHeight,
                node.zIndex,
                fallbackColor
            );
        }
    }

    private addPlatformTexture(node: cc.Node, fallbackColor: cc.Color) {
        const size = node.getContentSize();
        const tileSize = 32;
        const columns = Math.ceil(size.width / tileSize);

        const topHeight = Math.min(tileSize, size.height);
        const bodyHeight = Math.max(0, size.height - topHeight);
        const bodyRows = Math.ceil(bodyHeight / tileSize);

        for (let row = 0; row < bodyRows; row++) {
            const rowHeight = (row === 0 && bodyHeight % tileSize !== 0) ? (bodyHeight % tileSize) : tileSize;
            let yOffset = 0;
            for (let r = 0; r < row; r++) {
                const prevHeight = (r === 0 && bodyHeight % tileSize !== 0) ? (bodyHeight % tileSize) : tileSize;
                yOffset += prevHeight;
            }
            const yPos = node.y - size.height * 0.5 + yOffset + rowHeight * 0.5;

            for (let column = 0; column < columns; column++) {
                const tileWidth = Math.min(tileSize, size.width - column * tileSize);
                const frame = this.getTileFrame(780); // Platform wood body
                this.addTileSprite(
                    node.name + "_PlatBody_" + row + "_" + column,
                    frame,
                    node.x - size.width * 0.5 + column * tileSize + tileWidth * 0.5,
                    yPos,
                    tileWidth,
                    rowHeight,
                    node.zIndex - 1,
                    fallbackColor
                );
            }
        }

        const topYPos = node.y + size.height * 0.5 - topHeight * 0.5;
        for (let column = 0; column < columns; column++) {
            const tileWidth = Math.min(tileSize, size.width - column * tileSize);
            let frameIndex = 587; // middle wood platform top
            if (column === 0) {
                frameIndex = 586; // left wood platform corner
            } else if (column === columns - 1) {
                frameIndex = 588; // right wood platform corner
            }

            const frame = this.getTileFrame(frameIndex);
            this.addTileSprite(
                node.name + "_PlatTop_" + column,
                frame,
                node.x - size.width * 0.5 + column * tileSize + tileWidth * 0.5,
                topYPos,
                tileWidth,
                topHeight,
                node.zIndex,
                fallbackColor
            );
        }
    }

    private addGrassyBlockTexture(node: cc.Node, fallbackColor: cc.Color) {
        const size = node.getContentSize();
        const tileSize = 32;
        const columns = Math.ceil(size.width / tileSize);

        const topHeight = Math.min(tileSize, size.height);
        const bodyHeight = Math.max(0, size.height - topHeight);
        const bodyRows = Math.ceil(bodyHeight / tileSize);

        for (let row = 0; row < bodyRows; row++) {
            const rowHeight = (row === 0 && bodyHeight % tileSize !== 0) ? (bodyHeight % tileSize) : tileSize;
            let yOffset = 0;
            for (let r = 0; r < row; r++) {
                const prevHeight = (r === 0 && bodyHeight % tileSize !== 0) ? (bodyHeight % tileSize) : tileSize;
                yOffset += prevHeight;
            }
            const yPos = node.y - size.height * 0.5 + yOffset + rowHeight * 0.5;

            for (let column = 0; column < columns; column++) {
                const tileWidth = Math.min(tileSize, size.width - column * tileSize);
                let frameIndex = 747; // middle dirt
                if (column === 0) {
                    frameIndex = 746; // left edge dirt
                } else if (column === columns - 1) {
                    frameIndex = 748; // right edge dirt
                }

                const frame = this.getTileFrame(frameIndex);
                this.addTileSprite(
                    node.name + "_Body_" + row + "_" + column,
                    frame,
                    node.x - size.width * 0.5 + column * tileSize + tileWidth * 0.5,
                    yPos,
                    tileWidth,
                    rowHeight,
                    node.zIndex - 1,
                    fallbackColor
                );
            }
        }

        const topYPos = node.y + size.height * 0.5 - topHeight * 0.5;
        for (let column = 0; column < columns; column++) {
            const tileWidth = Math.min(tileSize, size.width - column * tileSize);
            let frameIndex = 705; // middle grass (straight edge)
            if (column === 0) {
                frameIndex = 704; // left grass corner (straight edge)
            } else if (column === columns - 1) {
                frameIndex = 706; // right grass corner (straight edge)
            }

            const frame = this.getTileFrame(frameIndex);
            this.addTileSprite(
                node.name + "_Top_" + column,
                frame,
                node.x - size.width * 0.5 + column * tileSize + tileWidth * 0.5,
                topYPos,
                tileWidth,
                topHeight,
                node.zIndex,
                fallbackColor
            );
        }
    }

    private addTileSprite(name: string, frame: cc.SpriteFrame | null, x: number, y: number, width: number, height: number, zIndex: number, fallbackColor: cc.Color) {
        const tile = new cc.Node(name);
        tile.parent = this.world;
        tile.zIndex = zIndex;
        tile.setContentSize(width, height);
        tile.setPosition(x, y);
        AssetLibrary.setSprite(tile, frame, fallbackColor, false);
        const sprite = tile.getComponent(cc.Sprite);
        if (sprite) this.tileSprites.push(sprite);
        return tile;
    }

    private refreshTileSprites() {
        this.tileSprites.forEach((sprite) => {
            const frame = sprite.spriteFrame;
            if (!frame) return;
            const size = sprite.node.getContentSize();
            sprite.enabled = false;
            sprite.spriteFrame = null;
            sprite.enabled = true;
            sprite.spriteFrame = frame;
            sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
            sprite.type = cc.Sprite.Type.SIMPLE;
            sprite.node.setContentSize(size);
        });
    }

    private getVisualTileSize(nodeName: string) {
        return nodeName.indexOf("Pipe") >= 0 ? 32 : 32;
    }

    private dropGoalFlag() {
        if (!this.goalFlagBanner) return;
        cc.tween(this.goalFlagBanner)
            .to(0.75, {y: this.goalFlagBottomY}, {easing: "sineInOut"})
            .start();
    }

    private getBlockColor(style: string): cc.Color {
        switch (style) {
            case "question":
                return cc.color(232, 171, 56);
            case "pipe":
                return cc.color(49, 168, 78);
            case "wall":
                return cc.color(95, 58, 36);
            case "platform":
                return cc.color(130, 82, 42);
            case "ground":
            default:
                return cc.color(121, 78, 39);
        }
    }

    private getBlockTopColor(style: string): cc.Color | null {
        switch (style) {
            case "ground":
            case "platform":
                return cc.color(73, 166, 78);
            case "pipe":
                return cc.color(109, 214, 96);
            default:
                return null;
        }
    }

    // Block graphics fill removed

    private createEnemy(name: string, type: string, x: number, y: number, left: number, right: number) {
        const node = new cc.Node(name);
        node.parent = this.world;
        node.zIndex = type === "flower" ? 5 : 20;
        node.setPosition(x, y);
        if (type === "flower") node.setContentSize(40, 68);
        else if (type === "turtle") node.setContentSize(34, 54);
        else node.setContentSize(34, 32);

        const atlas = type === "turtle" ? this.atlases.turtle : (type === "flower" ? this.atlases.flower : this.atlases.goomba);
        const prefix = type === "turtle" ? "turtle" : (type === "flower" ? "flower" : "Goomba");
        AssetLibrary.setSprite(node, AssetLibrary.frame(atlas, prefix + "_0"), cc.Color.WHITE);
        AssetLibrary.addBoxPhysics(
            node,
            type === "flower" ? cc.RigidBodyType.Static : cc.RigidBodyType.Dynamic,
            node.getContentSize(),
            type === "flower" ? {sensor: true, friction: 0, restitution: 0} : {friction: 0, restitution: 0}
        );

        const enemy = node.addComponent(EnemyController);
        enemy.init(this, type, left, right);
        enemy.speed = type === "flower" ? 0 : 55;
        enemy.applyAtlasAnimation(atlas, prefix, type === "turtle" ? [0, 1] : [0, 1], type === "turtle" ? 2 : 5);
    }

    private getTileFrame(index: number): cc.SpriteFrame | null {
        return AssetLibrary.frame(this.atlases.tiles, "tiles_" + index);
    }

    private getItemFrame(index: number): cc.SpriteFrame | null {
        return AssetLibrary.frame(this.atlases.items, "items_" + index);
    }

    // ──────────────────── Firebase: Save / Restore ────────────────────

    private saveCheckpoint() {
        const svc = FirebaseService.instance;
        if (!svc.ready || !svc.currentUser()) return;
        if (!this.playerNode) return;

        const checkpoint: CheckpointData = {
            levelId: "world1",
            mapVersion: 1,
            lives: this.lives,
            score: this.score,
            timer: this.timer,
            playerX: this.playerNode.x,
            playerY: this.playerNode.y,
            isBig: this.player ? this.player.isPoweredUp() : false,
            savedAt: Date.now()
        };
        svc.saveProgress(checkpoint);
    }

    private startAutoSave() {
        this.stopAutoSave();
        const svc = FirebaseService.instance;
        if (!svc.ready || !svc.currentUser()) return;
        this.autoSaveInterval = setInterval(() => {
            if (this.state === GameState.Playing) {
                this.saveCheckpoint();
            }
        }, 15000) as any;
    }

    private stopAutoSave() {
        if (this.autoSaveInterval) {
            clearInterval(this.autoSaveInterval);
            this.autoSaveInterval = 0;
        }
    }
}
