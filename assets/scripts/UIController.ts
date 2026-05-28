import AssetLibrary from "./AssetLibrary";

const {ccclass} = cc._decorator;

export interface UIAssets {
    whiteFont: cc.BitmapFont | null;
    yellowFont: cc.BitmapFont | null;
    worldFrame: cc.SpriteFrame | null;
    lifeFrame: cc.SpriteFrame | null;
    timerFrame: cc.SpriteFrame | null;
    multipleFrame: cc.SpriteFrame | null;
    panelFrame: cc.SpriteFrame | null;
}

@ccclass
export default class UIController extends cc.Component {
    private livesLabel: cc.Label = null;
    private scoreLabel: cc.Label = null;
    private timerLabel: cc.Label = null;
    private stateLabel: cc.Label = null;
    private pauseCard: cc.Node = null;
    private pauseIcon: cc.Node = null;
    private clearCard: cc.Node = null;
    private hudFont: cc.BitmapFont = null;
    private accentFont: cc.BitmapFont = null;

    build(parent: cc.Node, assets: UIAssets) {
        this.hudFont = assets.whiteFont || null;
        this.accentFont = assets.yellowFont || assets.whiteFont || null;

        const bar = new cc.Node("HUD");
        bar.parent = parent;
        bar.zIndex = 400;
        bar.setPosition(0, 290);
        bar.setContentSize(930, 54);

        const panel = new cc.Node("HUDPanel");
        panel.parent = bar;
        panel.zIndex = -1;
        panel.setContentSize(930, 54);
        AssetLibrary.setSprite(panel, assets.panelFrame, cc.color(34, 55, 92), false);
        panel.opacity = assets.panelFrame ? 226 : 210;

        this.makeSprite(bar, "WorldIcon", assets.worldFrame, -386, 0, 94, 18);
        this.makeSprite(bar, "LifeIcon", assets.lifeFrame, -134, 0, 30, 16);
        this.makeSprite(bar, "LifeMultiply", assets.multipleFrame, -102, 0, 14, 16);
        this.makeSprite(bar, "TimerIcon", assets.timerFrame, 96, 0, 24, 28);
        this.makeSprite(bar, "TimerMultiply", assets.multipleFrame, 130, 0, 14, 16);

        this.livesLabel = this.makeLabel(bar, "3", -72, 0, 20, cc.Color.WHITE, this.hudFont, 2.35, cc.Label.HorizontalAlign.LEFT, 76, 40);
        this.scoreLabel = this.makeLabel(bar, "000000", 362, 0, 20, cc.Color.WHITE, this.hudFont, 2.35, cc.Label.HorizontalAlign.RIGHT, 220, 40);
        this.timerLabel = this.makeLabel(bar, "300", 158, 0, 20, cc.Color.WHITE, this.hudFont, 2.35, cc.Label.HorizontalAlign.LEFT, 128, 40);

        this.stateLabel = this.makeLabel(parent, "", 0, 80, 54, cc.color(255, 234, 74), this.accentFont, 1.15, cc.Label.HorizontalAlign.CENTER, 720, 64);
        this.stateLabel.node.zIndex = 450;
        this.stateLabel.node.opacity = 0;

        this.pauseCard = new cc.Node("PauseCard");
        this.pauseCard.parent = parent;
        this.pauseCard.zIndex = 445;
        this.pauseCard.setPosition(0, 10);
        this.pauseCard.setContentSize(400, 140);
        AssetLibrary.setSprite(this.pauseCard, assets.panelFrame, cc.color(35, 55, 94), false);
        this.pauseCard.opacity = 236;
        this.pauseCard.active = false;

        this.pauseIcon = new cc.Node("PauseIcon");
        this.pauseIcon.parent = this.pauseCard;
        this.pauseIcon.setPosition(0, 14);
        this.pauseIcon.setContentSize(200, 48);
        AssetLibrary.setSprite(this.pauseIcon, assets.timerFrame, cc.Color.WHITE, false);
        this.pauseIcon.active = false;

        this.makeLabel(this.pauseCard, "PAUSED", 0, -28, 38, cc.color(255, 234, 74), this.accentFont, 1.0, cc.Label.HorizontalAlign.CENTER, 360, 50);

        this.clearCard = new cc.Node("ClearCard");
        this.clearCard.parent = parent;
        this.clearCard.zIndex = 460;
        this.clearCard.setPosition(0, 26);
        this.clearCard.setContentSize(620, 210);
        AssetLibrary.setSprite(this.clearCard, assets.panelFrame, cc.color(34, 55, 92), false);
        this.clearCard.opacity = 0;
        this.clearCard.active = true;

        this.makeLabel(this.clearCard, "LEVEL CLEAR", 0, 48, 60, cc.color(255, 234, 74), this.accentFont, 1.28, cc.Label.HorizontalAlign.CENTER, 560, 80);
        this.makeLabel(this.clearCard, "TIME BONUS", 0, -28, 30, cc.Color.WHITE, this.hudFont, 1.65, cc.Label.HorizontalAlign.CENTER, 480, 52);
    }

    updateLives(value: number) {
        if (this.livesLabel) this.livesLabel.string = Math.max(0, value).toString();
    }

    updateScore(value: number) {
        if (this.scoreLabel) this.scoreLabel.string = ("000000" + Math.max(0, value).toString()).slice(-6);
    }

    updateTimer(value: number) {
        if (this.timerLabel) this.timerLabel.string = ("000" + Math.max(0, Math.ceil(value)).toString()).slice(-3);
    }

    showMessage(text: string) {
        if (!this.stateLabel) return;
        this.stateLabel.string = text;
        this.stateLabel.node.opacity = text ? 255 : 0;
    }

    showPause(show: boolean, pauseFrame: cc.SpriteFrame | null = null) {
        if (!this.pauseCard) return;
        this.pauseCard.active = show;
        if (this.pauseIcon) {
            this.pauseIcon.active = show && !!pauseFrame;
            if (show && pauseFrame) {
                AssetLibrary.setSprite(this.pauseIcon, pauseFrame, cc.Color.WHITE, false);
            }
        }
    }

    showClear(show: boolean) {
        if (this.clearCard) {
            this.clearCard.opacity = show ? 238 : 0;
            this.clearCard.active = true;
        }
        if (!this.stateLabel) return;
        this.stateLabel.string = show ? "LEVEL CLEAR" : "";
        this.stateLabel.node.opacity = show ? 255 : 0;
    }

    private makeSprite(parent: cc.Node, name: string, frame: cc.SpriteFrame | null, x: number, y: number, w: number, h: number) {
        const node = new cc.Node(name);
        node.parent = parent;
        node.setPosition(x, y);
        node.setContentSize(w, h);
        node.zIndex = 2;
        AssetLibrary.setSprite(node, frame, cc.Color.WHITE, false);
        return node;
    }

    private makeLabel(
        parent: cc.Node,
        text: string,
        x: number,
        y: number,
        size: number,
        color: cc.Color,
        font: cc.BitmapFont | null,
        scale: number = 1,
        align: cc.Label.HorizontalAlign = cc.Label.HorizontalAlign.CENTER,
        width: number = 320,
        height: number = 36
    ): cc.Label {
        const node = new cc.Node(text);
        node.parent = parent;
        node.setPosition(x, y);
        node.zIndex = 3;
        node.setContentSize(width, height);
        node.color = color;

        const label = node.addComponent(cc.Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = Math.max(height, size + 6);
        label.horizontalAlign = align;
        label.verticalAlign = cc.Label.VerticalAlign.CENTER;
        if (font) {
            label.font = font;
            node.scale = scale;
        } else {
            const outline = node.addComponent(cc.LabelOutline);
            outline.color = cc.Color.BLACK;
            outline.width = 2;
        }
        return label;
    }
}
