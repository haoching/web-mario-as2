import AssetLibrary from "./AssetLibrary";
import FirebaseService from "./FirebaseService";

const {ccclass} = cc._decorator;

@ccclass
export default class StartMenu extends cc.Component {
    private whiteFont: cc.BitmapFont = null;
    private yellowFont: cc.BitmapFont = null;
    private panelFrame: cc.SpriteFrame = null;
    private authOverlay: HTMLDivElement = null;
    private authUnsubscribe: () => void = null;

    async onLoad() {
        this.node.setContentSize(960, 640);
        this.node.color = cc.color(93, 148, 252);
        if (typeof window !== "undefined" && (window.location.search.indexOf("autostart") >= 0 || (window.parent && window.parent.location.search.indexOf("autostart") >= 0))) {
            cc.director.loadScene("Game");
            return;
        }
        // Start Firebase init in background (don't block menu)
        FirebaseService.instance.init();
        await this.build();
    }

    onDestroy() {
        this.removeAuthOverlay();
        if (this.authUnsubscribe) {
            this.authUnsubscribe();
            this.authUnsubscribe = null;
        }
    }

    private async build() {
        const [background, title0, button, buttonHover, whiteFont, yellowFont, world, panel] = await Promise.all([
            AssetLibrary.loadSpriteFrame("source/pictures/menu_bg"),
            AssetLibrary.loadSpriteFrame("source/pictures/title_0"),
            AssetLibrary.loadSpriteFrame("source/pictures/button_orange"),
            AssetLibrary.loadSpriteFrame("source/pictures/button_orange_hover"),
            AssetLibrary.loadBitmapFont("source/fonts/white_font"),
            AssetLibrary.loadBitmapFont("source/fonts/yellow_font"),
            AssetLibrary.loadSpriteFrame("source/pictures/world"),
            AssetLibrary.loadSpriteFrame("source/pictures/text_area_0")
        ]);
        this.whiteFont = whiteFont;
        this.yellowFont = yellowFont || whiteFont;
        this.panelFrame = panel;

        this.buildBackdrop(background);
        this.makeSprite("WorldStrip", world, -340, 234, 258, 48, cc.Color.WHITE, 7, 236);
        this.makeSprite("TitleMain", title0, 0, 160, 471, 195, cc.Color.WHITE, 8);
        this.makeBitmapLabel("PRESS START", 0, 20, 60, this.yellowFont, cc.color(255, 240, 112), 1.8);
        this.makeInstructionPanel();
        this.makeButton("START", button, buttonHover, 0, -86, () => cc.director.loadScene("LevelSelect"));

        // Build auth overlay after Firebase init resolves
        this.buildAuthOverlay();
    }

    private buildBackdrop(frame: cc.SpriteFrame | null) {
        const bg = new cc.Node("Background");
        bg.parent = this.node;
        bg.zIndex = -20;
        bg.setPosition(0, 0);
        bg.setContentSize(960, 640);
        AssetLibrary.setSprite(bg, frame, cc.color(117, 177, 255), false);
    }

    private makeInstructionPanel() {
        const panel = new cc.Node("InstructionPanel");
        panel.parent = this.node;
        panel.zIndex = 12;
        panel.setPosition(0, -220);
        panel.setContentSize(788, 104);
        panel.opacity = 236;
        AssetLibrary.setSprite(panel, this.panelFrame, cc.color(38, 56, 94), false);
        this.makeTextLabel(panel, "ARROW / A D  MOVE", 0, 18, 32, cc.Color.WHITE);
        this.makeTextLabel(panel, "SPACE / W / UP  JUMP   P  PAUSE", 0, -16, 32, cc.Color.WHITE);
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
        const button = this.makeSprite(text + "Button", frame, x, y, 250, 96, cc.Color.WHITE, 14);
        const buttonComp = button.addComponent(cc.Button);
        buttonComp.transition = cc.Button.Transition.SPRITE;
        buttonComp.normalSprite = frame;
        buttonComp.hoverSprite = hover || frame;
        buttonComp.pressedSprite = hover || frame;
        buttonComp.target = button;
        button.on(cc.Node.EventType.TOUCH_END, () => handler(), this);
        const labelNode = this.makeBitmapLabel(text, 0, 0, 44, this.whiteFont, cc.Color.WHITE, 1.22);
        labelNode.parent = button;
    }

    private makeBitmapLabel(text: string, x: number, y: number, size: number, font: cc.BitmapFont | null, color: cc.Color, scale: number = 1): cc.Node {
        const node = new cc.Node(text);
        node.parent = this.node;
        node.zIndex = 16;
        node.setPosition(x, y);
        node.setContentSize(760, 64);
        node.color = color;
        const label = node.addComponent(cc.Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = size + 6;
        label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
        label.verticalAlign = cc.Label.VerticalAlign.CENTER;
        if (font) {
            label.font = font;
            node.scale = scale;
        }
        return node;
    }

    private makeTextLabel(parent: cc.Node, text: string, x: number, y: number, size: number, color: cc.Color) {
        const node = new cc.Node(text);
        node.parent = parent;
        node.setPosition(x, y);
        node.setContentSize(720, 32);
        node.color = color;
        const label = node.addComponent(cc.Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = size + 4;
        label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
        label.verticalAlign = cc.Label.VerticalAlign.CENTER;
        const outline = node.addComponent(cc.LabelOutline);
        outline.color = cc.Color.BLACK;
        outline.width = 2;
        return node;
    }

    // ──────────────────── HTML Auth Overlay ────────────────────

    private buildAuthOverlay() {
        if (typeof document === "undefined") return;

        // Remove any stale overlay
        this.removeAuthOverlay();

        const container = document.getElementById("GameDiv") || document.body;

        const overlay = document.createElement("div");
        overlay.id = "mario-auth-overlay";
        overlay.style.cssText = [
            "position:absolute",
            "right:8px",
            "top:8px",
            "width:220px",
            "background:rgba(20,35,70,0.92)",
            "border:2px solid rgba(100,160,255,0.5)",
            "border-radius:10px",
            "padding:10px 12px",
            "font-family:'Segoe UI',Arial,sans-serif",
            "font-size:12px",
            "color:#fff",
            "z-index:10000",
            "box-shadow:0 2px 12px rgba(0,0,0,0.4)",
            "pointer-events:auto"
        ].join(";");

        overlay.innerHTML = this.getAuthFormHTML();
        container.appendChild(overlay);
        this.authOverlay = overlay;

        // Wire up buttons
        this.wireAuthEvents();

        // Listen for auth state changes
        const svc = FirebaseService.instance;
        svc.init().then(() => {
            this.authUnsubscribe = svc.onAuthChanged((user: any) => {
                this.refreshAuthUI(user);
            });
            // Initial state
            this.refreshAuthUI(svc.currentUser());
        });
    }

    private getAuthFormHTML(): string {
        return [
            '<div id="auth-form-login">',
            '  <div style="text-align:center;font-weight:bold;margin-bottom:6px;color:#ffea4a;font-size:13px">ACCOUNT</div>',
            '  <input id="auth-email" type="email" placeholder="Email" style="' + this.inputStyle() + '" />',
            '  <input id="auth-pass" type="password" placeholder="Password" style="' + this.inputStyle() + 'margin-top:4px" />',
            '  <div style="display:flex;gap:4px;margin-top:6px">',
            '    <button id="auth-btn-login" style="' + this.btnStyle("#3a7bd5") + '">LOGIN</button>',
            '    <button id="auth-btn-signup" style="' + this.btnStyle("#2a9d52") + '">SIGN UP</button>',
            '  </div>',
            '  <div id="auth-error" style="color:#ff6b6b;font-size:11px;margin-top:4px;min-height:14px;word-break:break-word"></div>',
            '</div>',
            '<div id="auth-form-logged" style="display:none">',
            '  <div style="text-align:center;font-weight:bold;margin-bottom:4px;color:#ffea4a;font-size:13px">LOGGED IN</div>',
            '  <div id="auth-user-email" style="text-align:center;font-size:11px;color:#a8c8ff;margin-bottom:6px;word-break:break-all"></div>',
            '  <button id="auth-btn-logout" style="' + this.btnStyle("#c0392b") + 'width:100%">LOGOUT</button>',
            '</div>'
        ].join("\n");
    }

    private inputStyle(): string {
        return "width:100%;box-sizing:border-box;padding:5px 8px;border:1px solid rgba(100,160,255,0.4);border-radius:5px;background:rgba(255,255,255,0.12);color:#fff;font-size:12px;outline:none;";
    }

    private btnStyle(bg: string): string {
        return "flex:1;padding:6px 0;border:none;border-radius:5px;background:" + bg + ";color:#fff;font-weight:bold;font-size:12px;cursor:pointer;";
    }

    private wireAuthEvents() {
        const overlay = this.authOverlay;
        if (!overlay) return;

        const loginBtn = overlay.querySelector("#auth-btn-login") as HTMLButtonElement;
        const signupBtn = overlay.querySelector("#auth-btn-signup") as HTMLButtonElement;
        const logoutBtn = overlay.querySelector("#auth-btn-logout") as HTMLButtonElement;
        const errorEl = overlay.querySelector("#auth-error") as HTMLDivElement;

        const getInputs = () => {
            const email = (overlay.querySelector("#auth-email") as HTMLInputElement).value.trim();
            const pass = (overlay.querySelector("#auth-pass") as HTMLInputElement).value;
            return { email, pass };
        };

        const showError = (msg: string) => {
            if (errorEl) errorEl.textContent = msg;
        };

        if (loginBtn) {
            loginBtn.addEventListener("click", async () => {
                const { email, pass } = getInputs();
                if (!email || !pass) { showError("Enter email and password."); return; }
                showError("");
                loginBtn.disabled = true;
                try {
                    await FirebaseService.instance.login(email, pass);
                } catch (e) {
                    showError(FirebaseService.friendlyError(e));
                }
                loginBtn.disabled = false;
            });
        }

        if (signupBtn) {
            signupBtn.addEventListener("click", async () => {
                const { email, pass } = getInputs();
                if (!email || !pass) { showError("Enter email and password."); return; }
                showError("");
                signupBtn.disabled = true;
                try {
                    await FirebaseService.instance.signUp(email, pass);
                } catch (e) {
                    showError(FirebaseService.friendlyError(e));
                }
                signupBtn.disabled = false;
            });
        }

        if (logoutBtn) {
            logoutBtn.addEventListener("click", async () => {
                await FirebaseService.instance.logout();
            });
        }

        // Prevent keyboard events from propagating to the game canvas
        const inputs = overlay.querySelectorAll("input");
        inputs.forEach((input: HTMLInputElement) => {
            input.addEventListener("keydown", (e: KeyboardEvent) => e.stopPropagation());
            input.addEventListener("keyup", (e: KeyboardEvent) => e.stopPropagation());
        });
    }

    private refreshAuthUI(user: any) {
        const overlay = this.authOverlay;
        if (!overlay) return;

        const loginForm = overlay.querySelector("#auth-form-login") as HTMLDivElement;
        const loggedForm = overlay.querySelector("#auth-form-logged") as HTMLDivElement;
        const emailEl = overlay.querySelector("#auth-user-email") as HTMLDivElement;

        if (user) {
            if (loginForm) loginForm.style.display = "none";
            if (loggedForm) loggedForm.style.display = "block";
            if (emailEl) emailEl.textContent = user.email || "Unknown";
        } else {
            if (loginForm) loginForm.style.display = "block";
            if (loggedForm) loggedForm.style.display = "none";
        }
    }

    private removeAuthOverlay() {
        if (this.authOverlay) {
            this.authOverlay.remove();
            this.authOverlay = null;
        }
        // Also clean up any stale overlay from previous scene loads
        if (typeof document !== "undefined") {
            const stale = document.getElementById("mario-auth-overlay");
            if (stale) stale.remove();
        }
    }
}
