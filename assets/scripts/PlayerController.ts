import EnemyController from "./EnemyController";
import GameManager from "./GameManager";
import QuestionBlock from "./QuestionBlock";
import PowerUp from "./PowerUp";
import AssetLibrary from "./AssetLibrary";

const {ccclass, property} = cc._decorator;

@ccclass
export default class PlayerController extends cc.Component {
    @property()
    moveSpeed: number = 220;

    @property()
    jumpSpeed: number = 550;

    manager: GameManager = null;

    private body: cc.RigidBody = null;
    private animation: cc.Animation = null;
    private moveAxis: number = 0;
    private leftDown: boolean = false;
    private rightDown: boolean = false;
    private groundedCount: number = 0;
    private groundedContacts: {[key: string]: boolean} = {};
    private invincibleTime: number = 0;
    private isBig: boolean = false;

    init(manager: GameManager) {
        this.manager = manager;
    }

    onLoad() {
        cc.systemEvent.on(cc.SystemEvent.EventType.KEY_DOWN, this.onKeyDown, this);
        cc.systemEvent.on(cc.SystemEvent.EventType.KEY_UP, this.onKeyUp, this);
    }

    onDestroy() {
        cc.systemEvent.off(cc.SystemEvent.EventType.KEY_DOWN, this.onKeyDown, this);
        cc.systemEvent.off(cc.SystemEvent.EventType.KEY_UP, this.onKeyUp, this);
    }

    start() {
        this.body = this.getComponent(cc.RigidBody);
        this.animation = this.getComponent(cc.Animation);
    }

    update(dt: number) {
        if (!this.body || !this.manager || (!this.manager.isPlaying() && !this.manager.isClear())) return;

        const velocity = this.body.linearVelocity;
        velocity.x = this.moveAxis * this.moveSpeed;
        this.body.linearVelocity = velocity;

        if (this.moveAxis !== 0) this.node.scaleX = this.moveAxis > 0 ? 1 : -1;
        if (this.invincibleTime > 0) {
            this.invincibleTime -= dt;
            this.node.opacity = Math.floor(this.invincibleTime * 12) % 2 === 0 ? 120 : 255;
        } else {
            this.node.opacity = 255;
        }

        this.playMotionAnimation();

        if (this.node.y < -520 || this.node.x < -900) {
            this.manager.playerFallOut();
        }
    }

    setBig(value: boolean) {
        this.isBig = value;
        this.node.setContentSize(value ? 38 : 28, value ? 58 : 38);
        const collider = this.getComponent(cc.PhysicsBoxCollider);
        if (collider) {
            collider.size = this.node.getContentSize();
            collider.apply();
        }
        if (this.manager) this.manager.applyPlayerSpriteState(value, this);
    }

    isPoweredUp() {
        return this.isBig;
    }

    setAnimationClips(smallAtlas: cc.SpriteAtlas | null, bigAtlas: cc.SpriteAtlas | null) {
        this.animation = this.node.getComponent(cc.Animation) || this.node.addComponent(cc.Animation);
        this.addClip("small_idle", AssetLibrary.sortedFrames(smallAtlas, "mario_small", [0, 1]), 4, true);
        this.addClip("small_walk", AssetLibrary.sortedFrames(smallAtlas, "mario_small", [2, 3, 4]), 10, true);
        this.addClip("small_jump", AssetLibrary.sortedFrames(smallAtlas, "mario_small", [5]), 1, false);
        this.addClip("small_hurt", AssetLibrary.sortedFrames(smallAtlas, "mario_small", [10, 11]), 8, true);
        this.addClip("big_idle", AssetLibrary.sortedFrames(bigAtlas, "mario_big", [0, 1]), 4, true);
        this.addClip("big_walk", AssetLibrary.sortedFrames(bigAtlas, "mario_big", [2, 3, 4]), 10, true);
        this.addClip("big_jump", AssetLibrary.sortedFrames(bigAtlas, "mario_big", [5]), 1, false);
        this.addClip("big_hurt", AssetLibrary.sortedFrames(bigAtlas, "mario_big", [10, 11]), 8, true);
    }

    damage() {
        if (!this.manager || this.invincibleTime > 0) return;
        if (this.isBig) {
            this.setBig(false);
            this.invincibleTime = 1.4;
            this.manager.playSound("powerDown");
            return;
        }
        this.invincibleTime = 1.4;
        this.manager.playerHurt();
    }

    bounceAfterStomp() {
        if (!this.body) return;
        this.body.linearVelocity = cc.v2(this.body.linearVelocity.x, 350);
        this.clearGroundContacts();
    }

    resetAt(position: cc.Vec2) {
        this.node.setPosition(position);
        this.node.opacity = 255;
        this.clearInput();
        this.clearGroundContacts();
        this.invincibleTime = 1.0;
        if (this.body) this.body.linearVelocity = cc.v2();
    }

    finishLevelClear(flagX: number, bottomY: number) {
        this.clearInput();
        this.clearGroundContacts();
        this.invincibleTime = 0;
        this.node.opacity = 255;
        if (this.body) {
            this.body.linearVelocity = cc.v2();
            this.scheduleOnce(() => {
                if (this.body) this.body.type = cc.RigidBodyType.Static;
            }, 0);
        }

        cc.tween(this.node)
            .to(0.75, {x: flagX - 10, y: bottomY + 20}, {easing: "sineInOut"})
            .delay(0.2)
            .call(() => {
                this.node.scaleX = -1;
            })
            .delay(0.2)
            .call(() => {
                this.node.x = flagX + 14;
                this.node.scaleX = 1;
                if (this.body) {
                    this.body.type = cc.RigidBodyType.Dynamic;
                    this.body.linearVelocity = cc.v2(this.moveSpeed * 0.6, 0);
                    this.moveAxis = 1;
                }
            })
            .start();
    }

    clearInput() {
        this.leftDown = false;
        this.rightDown = false;
        this.moveAxis = 0;
        if (this.body) this.body.linearVelocity = cc.v2(0, this.body.linearVelocity.y);
    }

    onBeginContact(contact: cc.PhysicsContact, selfCollider: cc.PhysicsCollider, otherCollider: cc.PhysicsCollider) {
        const other = otherCollider.node;
        const enemy = other.getComponent(EnemyController);
        const questionBlock = other.getComponent(QuestionBlock);
        const powerUp = other.getComponent(PowerUp);

        if (powerUp) {
            powerUp.collect();
            return;
        }

        if (enemy) {
            const falling = !this.body || this.body.linearVelocity.y <= 60;
            const aboveEnemy = this.node.y > other.y + other.height * 0.45;
            if (falling && aboveEnemy && enemy.canBeStomped()) {
                const stomped = enemy.stomp(this.node.x);
                this.bounceAfterStomp();
                if (this.manager) {
                    if (stomped) this.manager.addScore(200);
                    this.manager.playSound("stomp");
                }
            } else if (enemy.isKickableShell()) {
                enemy.kickFrom(this.node.x);
                if (this.manager) this.manager.playSound("stomp");
            } else {
                this.damage();
            }
            return;
        }

        if (questionBlock) {
            const rising = this.body && this.body.linearVelocity.y > 0;
            const belowBlock = this.node.y < other.y - other.height * 0.45;
            if (rising && belowBlock) questionBlock.hitFromBelow();
        }

        if (other.name === "GoalFlag") {
            if (this.manager && this.manager.isPlaying()) this.manager.levelClear(other.x);
            return;
        }

        if (this.isGroundContact(contact, other)) {
            this.addGroundContact(other);
        }
    }

    onEndContact(contact: cc.PhysicsContact, selfCollider: cc.PhysicsCollider, otherCollider: cc.PhysicsCollider) {
        this.removeGroundContact(otherCollider.node);
    }

    private onKeyDown(event: cc.Event.EventKeyboard) {
        if (this.manager && event.keyCode === cc.macro.KEY.p && (this.manager.isPlaying() || this.manager.isPaused())) {
            this.manager.togglePause();
            return;
        }

        if (!this.manager || !this.manager.isPlaying()) return;
        switch (event.keyCode) {
            case cc.macro.KEY.left:
            case cc.macro.KEY.a:
                this.leftDown = true;
                this.refreshMoveAxis();
                break;
            case cc.macro.KEY.right:
            case cc.macro.KEY.d:
                this.rightDown = true;
                this.refreshMoveAxis();
                break;
            case cc.macro.KEY.up:
            case cc.macro.KEY.w:
            case cc.macro.KEY.space:
                this.jump();
                break;
        }
    }

    private onKeyUp(event: cc.Event.EventKeyboard) {
        switch (event.keyCode) {
            case cc.macro.KEY.left:
            case cc.macro.KEY.a:
                this.leftDown = false;
                this.refreshMoveAxis();
                break;
            case cc.macro.KEY.right:
            case cc.macro.KEY.d:
                this.rightDown = false;
                this.refreshMoveAxis();
                break;
        }
    }

    private jump() {
        if (!this.body || this.groundedCount <= 0) return;
        const velocity = this.body.linearVelocity;
        velocity.y = this.jumpSpeed;
        this.body.linearVelocity = velocity;
        this.clearGroundContacts();
        if (this.manager) this.manager.playSound("jump");
    }

    private addGroundContact(other: cc.Node) {
        const key = this.groundKey(other);
        if (this.groundedContacts[key]) return;
        this.groundedContacts[key] = true;
        this.groundedCount++;
    }

    private removeGroundContact(other: cc.Node) {
        const key = this.groundKey(other);
        if (!this.groundedContacts[key]) return;
        delete this.groundedContacts[key];
        this.groundedCount = Math.max(0, this.groundedCount - 1);
    }

    private clearGroundContacts() {
        this.groundedContacts = {};
        this.groundedCount = 0;
    }

    private groundKey(other: cc.Node): string {
        return other.uuid || other.name;
    }

    private isGroundContact(contact: cc.PhysicsContact, other: cc.Node): boolean {
        const playerBottom = this.node.y - this.node.height * 0.5;
        const playerLeft = this.node.x - this.node.width * 0.5;
        const playerRight = this.node.x + this.node.width * 0.5;
        const otherTop = other.y + other.height * 0.5;
        const otherLeft = other.x - other.width * 0.5;
        const otherRight = other.x + other.width * 0.5;

        const horizontalOverlap = Math.min(playerRight, otherRight) - Math.max(playerLeft, otherLeft);
        const bottomIsNearTop = playerBottom >= otherTop - 12 && playerBottom <= otherTop + 18;
        const centeredAbove = this.node.y > other.y;
        const hasUsableOverlap = horizontalOverlap > 4;

        const manifold = contact.getWorldManifold();
        const normal = manifold && manifold.normal ? manifold.normal : cc.v2(0, 1);
        const mostlyVertical = Math.abs(normal.y) > Math.abs(normal.x) * 1.4;

        return bottomIsNearTop && centeredAbove && hasUsableOverlap && mostlyVertical;
    }

    private refreshMoveAxis() {
        if (this.leftDown && !this.rightDown) this.moveAxis = -1;
        else if (this.rightDown && !this.leftDown) this.moveAxis = 1;
        else this.moveAxis = 0;
    }

    private playMotionAnimation() {
        if (!this.animation) return;
        const prefix = this.isBig ? "big" : "small";
        const clipName = this.invincibleTime > 0 ? prefix + "_hurt" :
            (this.groundedCount <= 0 ? prefix + "_jump" : (this.moveAxis === 0 ? prefix + "_idle" : prefix + "_walk"));
        const state = this.animation.getAnimationState(clipName);
        if (state && !state.isPlaying) this.animation.play(clipName);
    }

    private addClip(name: string, frames: cc.SpriteFrame[], sample: number, loop: boolean) {
        const clip = AssetLibrary.makeAnimation(name, frames, sample, loop);
        if (clip && this.animation) this.animation.addClip(clip);
    }
}
