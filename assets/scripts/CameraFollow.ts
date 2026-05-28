const {ccclass, property} = cc._decorator;

@ccclass
export default class CameraFollow extends cc.Component {
    @property(cc.Node)
    target: cc.Node = null;

    @property(cc.Node)
    world: cc.Node = null;

    @property(cc.Node)
    cameraNode: cc.Node = null;

    @property()
    worldWidth: number = 4200;

    @property()
    viewWidth: number = 960;

    @property()
    minY: number = 0;

    @property()
    deadZoneLeft: number = -260;

    @property()
    deadZoneRight: number = 160;

    lateUpdate() {
        if (!this.target || !this.cameraNode) return;
        let nextCameraX = this.cameraNode.x;
        const targetScreenX = this.target.x - nextCameraX;

        if (targetScreenX > this.deadZoneRight) {
            nextCameraX += targetScreenX - this.deadZoneRight;
        } else if (targetScreenX < this.deadZoneLeft) {
            nextCameraX += targetScreenX - this.deadZoneLeft;
        }

        const maxCameraX = Math.max(0, this.worldWidth - this.viewWidth);
        this.cameraNode.x = Math.max(0, Math.min(maxCameraX, nextCameraX));
        this.cameraNode.y = this.minY;

        if (this.world) {
            this.world.x = 0;
            this.world.y = 0;
        }
    }
}
