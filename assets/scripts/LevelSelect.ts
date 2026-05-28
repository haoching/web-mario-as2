import AssetLibrary from "./AssetLibrary";
import FirebaseService, {LeaderboardEntry} from "./FirebaseService";

const {ccclass} = cc._decorator;

/** Static flags shared with GameManager. */
export class LevelSelectState {
    static continueMode: boolean = false;
    static checkpointData: any = null;
}

@ccclass
export default class LevelSelect extends cc.Component {
    private whiteFont: cc.BitmapFont = null;
    private yellowFont: cc.BitmapFont = null;
    private panelFrame: cc.SpriteFrame = null;
    private buttonFrame: cc.SpriteFrame = null;
    private buttonHoverFrame: cc.SpriteFrame = null;
    private continueButton: cc.Node = null;
    private bestScoreLabel: cc.Label = null;
    private leaderboardPanel: cc.Node = null;

    async onLoad() {
        this.node.setContentSize(960, 640);
        this.node.color = cc.color(93, 148, 252);
        // Remove auth overlay from StartMenu if it lingers
        if (typeof document !== "undefined") {
            const stale = document.getElementById("mario-auth-overlay");
            if (stale) stale.remove();
        }
        await this.build();
    }

    private async build() {
        const [background, button, buttonHover, arrow, worldFrame, whiteFont, yellowFont, panel] = await Promise.all([
            AssetLibrary.loadSpriteFrame("source/pictures/menu_bg"),
            AssetLibrary.loadSpriteFrame("source/pictures/button_blue"),
            AssetLibrary.loadSpriteFrame("source/pictures/button_blue_hover"),
            AssetLibrary.loadSpriteFrame("source/pictures/arrow"),
            AssetLibrary.loadSpriteFrame("source/pictures/world"),
            AssetLibrary.loadBitmapFont("source/fonts/white_font"),
            AssetLibrary.loadBitmapFont("source/fonts/yellow_font"),
            AssetLibrary.loadSpriteFrame("source/pictures/text_area_1")
        ]);

        this.whiteFont = whiteFont;
        this.yellowFont = yellowFont || whiteFont;
        this.panelFrame = panel;
        this.buttonFrame = button;
        this.buttonHoverFrame = buttonHover;

        this.buildBackdrop(background);
        this.makeBitmapLabel("SELECT LEVEL", 0, 260, 52, this.yellowFont, cc.color(255, 237, 102), 1.8);
        this.makeSprite("WorldIcon", worldFrame, -150, 140, 215, 40, cc.Color.WHITE, 8, 255).scale = 1.4;
        this.makeBitmapLabel("1 1", 150, 140, 34, this.whiteFont, cc.Color.WHITE, 1.8);
        this.makeSprite("Arrow", arrow, -345, 140, 46, 52, cc.Color.WHITE, 8);

        // Best score label
        const bestNode = new cc.Node("BestScoreLabel");
        bestNode.parent = this.node;
        bestNode.zIndex = 12;
        bestNode.setPosition(0, 80);
        bestNode.setContentSize(400, 36);
        bestNode.color = cc.Color.WHITE;
        const bestLabel = bestNode.addComponent(cc.Label);
        bestLabel.string = "";
        bestLabel.fontSize = 22;
        bestLabel.lineHeight = 36;
        bestLabel.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
        bestLabel.verticalAlign = cc.Label.VerticalAlign.CENTER;
        if (this.whiteFont) {
            bestLabel.font = this.whiteFont;
            bestNode.scale = 1.4;
        }
        this.bestScoreLabel = bestLabel;

        // PLAY button
        this.makeButton("PLAY", button, buttonHover, 0, 10, () => {
            LevelSelectState.continueMode = false;
            LevelSelectState.checkpointData = null;
            cc.director.loadScene("Game");
        });

        // CONTINUE button — hidden by default, shown only if logged in + checkpoint exists
        this.continueButton = this.makeButtonNode("CONTINUE", button, buttonHover, 0, -90, () => {
            LevelSelectState.continueMode = true;
            cc.director.loadScene("Game");
        });
        this.continueButton.active = false;

        // LEADERBOARD button
        this.makeButton("LEADERBOARD", button, buttonHover, 0, -190, () => this.showLeaderboard());

        // BACK button
        this.makeButton("BACK", button, buttonHover, 0, -290, () => cc.director.loadScene("StartMenu"));

        // Load Firebase data (non-blocking)
        this.loadFirebaseData();
    }

    private async loadFirebaseData() {
        const svc = FirebaseService.instance;
        await svc.init();

        if (!svc.currentUser()) return;

        // Load best score
        try {
            const best = await svc.loadBestScore();
            if (best > 0 && this.bestScoreLabel) {
                this.bestScoreLabel.string = "BEST  " + ("000000" + best.toString()).slice(-6);
            }
        } catch (e) { /* ignore */ }

        // Load checkpoint
        try {
            const userData = await svc.loadProgress();
            if (userData && userData.checkpoint) {
                LevelSelectState.checkpointData = userData.checkpoint;
                if (this.continueButton) this.continueButton.active = true;
            } else {
                LevelSelectState.checkpointData = null;
            }
        } catch (e) { /* ignore */ }
    }

    private async showLeaderboard() {
        if (this.leaderboardPanel) return; // already showing

        const svc = FirebaseService.instance;
        let entries: LeaderboardEntry[] = [];
        try {
            entries = await svc.loadLeaderboardTop10();
        } catch (e) { /* ignore */ }

        const screen = new cc.Node("LeaderboardScreen");
        screen.parent = this.node;
        screen.zIndex = 500;
        screen.setPosition(0, 0);
        screen.setContentSize(960, 640);
        screen.addComponent(cc.BlockInputEvents);

        // Dim background
        const dim = new cc.Node("LeaderboardDim");
        dim.parent = screen;
        dim.zIndex = 0;
        dim.setContentSize(960, 640);
        const dimG = dim.addComponent(cc.Graphics);
        dimG.fillColor = cc.color(0, 0, 0, 160);
        dimG.rect(-480, -320, 960, 640);
        dimG.fill();

        // Panel
        const panel = new cc.Node("LeaderboardPanel");
        panel.parent = screen;
        panel.zIndex = 1;
        panel.setPosition(0, 10);
        panel.setContentSize(520, 420);
        AssetLibrary.setSprite(panel, this.panelFrame, cc.color(25, 45, 85), false);
        panel.opacity = 248;

        // Title
        this.makePanelLabel(panel, "LEADERBOARD", 0, 175, 38, cc.color(255, 234, 74), this.yellowFont, 1.1);

        // Header
        this.makePanelLabel(panel, "RANK", -190, 138, 18, cc.color(160, 200, 255), this.whiteFont, 1.3);
        this.makePanelLabel(panel, "NAME", -50, 138, 18, cc.color(160, 200, 255), this.whiteFont, 1.3);
        this.makePanelLabel(panel, "SCORE", 165, 138, 18, cc.color(160, 200, 255), this.whiteFont, 1.3);

        // Entries
        if (entries.length === 0) {
            this.makePanelLabel(panel, "NO SCORES YET", 0, 30, 22, cc.Color.WHITE, this.whiteFont, 1.3);
        } else {
            for (let i = 0; i < entries.length; i++) {
                const y = 105 - i * 28;
                const entry = entries[i];
                const rank = (i + 1).toString();
                const name = entry.displayName.length > 12 ? entry.displayName.substring(0, 12) : entry.displayName;
                const score = ("000000" + entry.bestScore.toString()).slice(-6);

                this.makePanelLabel(panel, rank, -190, y, 16, cc.Color.WHITE, this.whiteFont, 1.3);
                this.makePanelLabel(panel, name, -50, y, 16, cc.Color.WHITE, this.whiteFont, 1.3);
                this.makePanelLabel(panel, score, 165, y, 16, cc.Color.WHITE, this.whiteFont, 1.3);
            }
        }

        // Close button
        const closeBtn = new cc.Node("CloseLeaderboard");
        closeBtn.parent = panel;
        closeBtn.zIndex = 4;
        closeBtn.setPosition(0, -175);
        closeBtn.setContentSize(200, 52);
        AssetLibrary.setSprite(closeBtn, this.panelFrame, cc.color(43, 112, 199), false);
        const closeBtnComp = closeBtn.addComponent(cc.Button);
        closeBtnComp.transition = cc.Button.Transition.NONE;
        closeBtnComp.target = closeBtn;
        closeBtn.on(cc.Node.EventType.TOUCH_END, () => {
            screen.destroy();
            this.leaderboardPanel = null;
        }, this);
        closeBtn.on(cc.Node.EventType.MOUSE_ENTER, () => closeBtn.color = cc.color(255, 238, 104), this);
        closeBtn.on(cc.Node.EventType.MOUSE_LEAVE, () => closeBtn.color = cc.Color.WHITE, this);
        this.makePanelLabel(closeBtn, "CLOSE", 0, 0, 22, cc.Color.WHITE, this.whiteFont, 1.2);

        this.leaderboardPanel = screen;
    }

    private makePanelLabel(parent: cc.Node, text: string, x: number, y: number, size: number, color: cc.Color, font: cc.BitmapFont | null, scale: number) {
        const node = new cc.Node(text);
        node.parent = parent;
        node.zIndex = 5;
        node.setPosition(x, y);
        node.setContentSize(240, 28);
        node.color = color;
        const label = node.addComponent(cc.Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = 28;
        label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
        label.verticalAlign = cc.Label.VerticalAlign.CENTER;
        if (font) {
            label.font = font;
            node.scale = scale;
        }
        return label;
    }

    private buildBackdrop(frame: cc.SpriteFrame | null) {
        const bg = new cc.Node("Background");
        bg.parent = this.node;
        bg.zIndex = -20;
        bg.setPosition(0, 0);
        bg.setContentSize(960, 640);
        AssetLibrary.setSprite(bg, frame, cc.color(117, 177, 255), false);

        const strip = new cc.Node("SelectionStrip");
        strip.parent = this.node;
        strip.zIndex = 1;
        strip.setPosition(0, 140);
        strip.setContentSize(750, 112);
        AssetLibrary.setSprite(strip, this.panelFrame, cc.color(35, 55, 94), false);
        strip.opacity = 232;
    }

    private makeSprite(name: string, frame: cc.SpriteFrame | null, x: number, y: number, w: number, h: number, color: cc.Color, zIndex: number = 0, opacity: number = 255) {
        const node = new cc.Node(name);
        node.parent = this.node;
        node.zIndex = zIndex;
        node.opacity = opacity;
        node.setPosition(x, y);
        node.setContentSize(w, h);
        AssetLibrary.setSprite(node, frame, color);
        return node;
    }

    private makeButton(text: string, frame: cc.SpriteFrame | null, hover: cc.SpriteFrame | null, x: number, y: number, handler: Function) {
        this.makeButtonNode(text, frame, hover, x, y, handler);
    }

    private makeButtonNode(text: string, frame: cc.SpriteFrame | null, hover: cc.SpriteFrame | null, x: number, y: number, handler: Function): cc.Node {
        const button = this.makeSprite(text + "Button", frame, x, y, 246, 72, cc.color(70, 130, 235), 10);
        button.on(cc.Node.EventType.TOUCH_END, () => handler(), this);
        const buttonComp = button.addComponent(cc.Button);
        buttonComp.transition = cc.Button.Transition.NONE;
        buttonComp.target = button;
        button.on(cc.Node.EventType.MOUSE_ENTER, () => AssetLibrary.setSprite(button, hover || frame, cc.color(70, 130, 235)), this);
        button.on(cc.Node.EventType.MOUSE_LEAVE, () => AssetLibrary.setSprite(button, frame, cc.color(70, 130, 235)), this);
        AssetLibrary.setSprite(button, frame, cc.color(70, 130, 235));
        const label = this.makeBitmapLabel(text, 0, 0, 28, this.whiteFont, cc.Color.WHITE, 1.18);
        label.parent = button;
        return button;
    }

    private makeBitmapLabel(text: string, x: number, y: number, size: number, font: cc.BitmapFont | null, color: cc.Color, scale: number = 1): cc.Node {
        const node = new cc.Node(text);
        node.parent = this.node;
        node.zIndex = 12;
        node.setPosition(x, y);
        node.setContentSize(760, 64);
        node.color = color;
        const label = node.addComponent(cc.Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = size + 8;
        label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
        label.verticalAlign = cc.Label.VerticalAlign.CENTER;
        if (font) {
            label.font = font;
            node.scale = scale;
        }
        return node;
    }
}
