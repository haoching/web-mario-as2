import AssetLibrary from "./AssetLibrary";
import GameManager from "./GameManager";

const {ccclass, property} = cc._decorator;

@ccclass
export default class EnemyController extends cc.Component {
    @property()
    enemyType: string = "goomba";

    @property()
    speed: number = 55;

    @property()
    patrolLeft: number = 0;

    @property()
    patrolRight: number = 0;

    manager: GameManager = null;

    private body: cc.RigidBody = null;
    private direction: number = -1;
    private dead: boolean = false;
    private shelled: boolean = false;
    private shellMoving: boolean = false;
    private shellFrame: cc.SpriteFrame = null;
    private baseY: number = 0;
    private flowerTimer: number = 0;
    private dirChangeCooldown: number = 0;

    init(manager: GameManager, type: string, left: number, right: number) {
        this.manager = manager;
        this.enemyType = type;
        this.patrolLeft = left;
        this.patrolRight = right;
    }

    start() {
        this.body = this.getComponent(cc.RigidBody);
        this.baseY = this.node.y;
    }

    update(dt: number) {
        if (this.dead || !this.body) return;

        if (this.enemyType === "flower") {
            this.flowerTimer += dt;
            const phase = (Math.sin(this.flowerTimer * 1.1) + 1) * 0.5;
            this.node.y = this.baseY - (1 - phase) * 54;
            return;
        }

        if (this.shelled) {
            const shellVelocity = this.body.linearVelocity;
            shellVelocity.x = this.shellMoving ? this.direction * 260 : 0;
            this.body.linearVelocity = shellVelocity;
            return;
        }

        if (this.dirChangeCooldown > 0) this.dirChangeCooldown -= dt;

        if (this.node.x < this.patrolLeft) {
            if (this.dirChangeCooldown <= 0) { this.direction = 1; this.dirChangeCooldown = 0.3; }
        }
        if (this.node.x > this.patrolRight) {
            if (this.dirChangeCooldown <= 0) { this.direction = -1; this.dirChangeCooldown = 0.3; }
        }

        const velocity = this.body.linearVelocity;
        velocity.x = this.direction * this.speed;
        this.body.linearVelocity = velocity;
        this.node.scaleX = this.direction < 0 ? 1 : -1;
    }

    applyAtlasAnimation(atlas: cc.SpriteAtlas | null, prefix: string, frameIndexes: number[], sample: number = 6) {
        this.shellFrame = AssetLibrary.frame(atlas, prefix + "_5");
        const frames = AssetLibrary.sortedFrames(atlas, prefix, frameIndexes);
        const clip = AssetLibrary.makeAnimation(this.enemyType + "_walk", frames, sample, true);
        if (!clip) return;

        const animation = this.node.getComponent(cc.Animation) || this.node.addComponent(cc.Animation);
        animation.addClip(clip);
        animation.play(clip.name);
    }

    canBeStomped() {
        return this.enemyType !== "flower";
    }

    isKickableShell() {
        return this.enemyType === "turtle" && this.shelled && !this.shellMoving && !this.dead;
    }

    kickFrom(x: number) {
        if (!this.isKickableShell()) return;
        this.direction = this.node.x >= x ? 1 : -1;
        this.shellMoving = true;
    }

    stomp(stomperX: number = this.node.x) {
        if (this.dead || !this.canBeStomped()) return false;

        if (this.enemyType === "turtle") {
            if (this.shelled) {
                this.kickFrom(stomperX);
            } else {
                this.enterShell();
            }
            return true;
        }

        this.dead = true;
        this.speed = 0;
        const collider = this.getComponent(cc.PhysicsBoxCollider);
        if (collider) collider.enabled = false;
        if (this.body) this.body.linearVelocity = cc.v2();

        cc.tween(this.node)
            .to(0.08, {scaleY: 0.35})
            .delay(0.25)
            .call(() => this.node.destroy())
            .start();
        return true;
    }

    private enterShell() {
        this.shelled = true;
        this.shellMoving = false;
        this.speed = 0;
        const animation = this.getComponent(cc.Animation);
        if (animation) animation.stop();
        const sprite = this.getComponent(cc.Sprite);
        if (sprite && this.shellFrame) sprite.spriteFrame = this.shellFrame;
        this.node.setContentSize(34, 26);
        const collider = this.getComponent(cc.PhysicsBoxCollider);
        if (collider) {
            collider.size = this.node.getContentSize();
            collider.apply();
        }
        if (this.body) this.body.linearVelocity = cc.v2();
    }

    onBeginContact(contact: cc.PhysicsContact, selfCollider: cc.PhysicsCollider, otherCollider: cc.PhysicsCollider) {
        if (this.dead) return;
        const otherName = otherCollider.node.name;
        if (otherName.indexOf("Wall") >= 0 || otherName.indexOf("Block") >= 0 || otherName.indexOf("Pipe") >= 0) {
            if (this.dirChangeCooldown > 0) return;
            const manifold = contact.getWorldManifold();
            const normal = manifold && manifold.normal ? manifold.normal : cc.v2(1, 0);
            if (Math.abs(normal.x) > 0.5) {
                const wallIsToTheRight = otherCollider.node.x > this.node.x;
                if (wallIsToTheRight && this.direction > 0) {
                    this.direction = -1;
                    this.dirChangeCooldown = 0.3;
                } else if (!wallIsToTheRight && this.direction < 0) {
                    this.direction = 1;
                    this.dirChangeCooldown = 0.3;
                }
            }
        }
    }
}
