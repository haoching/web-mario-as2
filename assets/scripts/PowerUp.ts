import GameManager from "./GameManager";

const {ccclass} = cc._decorator;

@ccclass
export default class PowerUp extends cc.Component {
    manager: GameManager = null;
    private body: cc.RigidBody = null;
    private direction: number = 1;

    init(manager: GameManager) {
        this.manager = manager;
    }

    start() {
        this.body = this.getComponent(cc.RigidBody);
        if (this.body) this.body.linearVelocity = cc.v2(80, 160);
    }

    update() {
        if (!this.body) return;
        const velocity = this.body.linearVelocity;
        velocity.x = this.direction * 80;
        this.body.linearVelocity = velocity;
    }

    collect() {
        if (this.manager) this.manager.collectMushroom();
        this.node.destroy();
    }

    onBeginContact(contact: cc.PhysicsContact, selfCollider: cc.PhysicsCollider, otherCollider: cc.PhysicsCollider) {
        const otherName = otherCollider.node.name;
        if (otherName === "Player") {
            this.collect();
            return;
        }
        if (otherName.indexOf("Wall") >= 0 || otherName.indexOf("Block") >= 0) {
            this.direction *= -1;
        }
    }
}
