import GameManager from "./GameManager";

const {ccclass} = cc._decorator;

@ccclass
export default class QuestionBlock extends cc.Component {
    manager: GameManager = null;
    used: boolean = false;
    item: string = "coin";

    init(manager: GameManager, item: string = "coin") {
        this.manager = manager;
        this.item = item;
    }

    hitFromBelow() {
        if (this.used) return;
        this.used = true;
        this.node.color = cc.color(120, 120, 120);

        const originalY = this.node.y;
        cc.tween(this.node)
            .to(0.06, {y: originalY + 12})
            .to(0.08, {y: originalY})
            .start();

        if (this.manager) {
            if (this.item === "mushroom") {
                this.manager.spawnMushroom(this.node.x, this.node.y + 48);
                this.manager.playSound("powerUpAppear");
            } else {
                this.manager.spawnCoinBounce(this.node.x, this.node.y);
            }
            this.manager.addScore(100);
            this.manager.setEmptyBlock(this.node);
        }
    }
}
