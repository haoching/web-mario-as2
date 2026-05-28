const {ccclass} = cc._decorator;

export type AtlasMap = {[name: string]: cc.SpriteAtlas};
export type SpriteFrameMap = {[name: string]: cc.SpriteFrame};
export type AudioClipMap = {[name: string]: cc.AudioClip};

export interface PhysicsBoxOptions {
    sensor?: boolean;
    friction?: number;
    restitution?: number;
    density?: number;
}

@ccclass
export default class AssetLibrary extends cc.Component {
    static loadAsset<T extends cc.Asset>(path: string, type: any): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            cc.resources.load(path, type, (err: Error, asset: cc.Asset) => {
                if (err || !asset) {
                    reject(err || new Error("Missing asset: " + path));
                    return;
                }
                resolve(asset as T);
            });
        });
    }

    static async loadAtlas(path: string): Promise<cc.SpriteAtlas | null> {
        try {
            return await AssetLibrary.loadAsset<cc.SpriteAtlas>(path, cc.SpriteAtlas);
        } catch (err) {
            cc.warn("[AssetLibrary] atlas load failed", path, err);
            return null;
        }
    }

    static async loadSpriteFrame(path: string): Promise<cc.SpriteFrame | null> {
        try {
            return await AssetLibrary.loadAsset<cc.SpriteFrame>(path, cc.SpriteFrame);
        } catch (err) {
            try {
                return await AssetLibrary.loadAsset<cc.SpriteFrame>(path + "/spriteFrame", cc.SpriteFrame);
            } catch (err2) {
                cc.warn("[AssetLibrary] sprite frame load failed", path, err2);
                return null;
            }
        }
    }

    static async loadAudio(path: string): Promise<cc.AudioClip | null> {
        try {
            return await AssetLibrary.loadAsset<cc.AudioClip>(path, cc.AudioClip);
        } catch (err) {
            cc.warn("[AssetLibrary] audio load failed", path, err);
            return null;
        }
    }

    static async loadBitmapFont(path: string): Promise<cc.BitmapFont | null> {
        try {
            return await AssetLibrary.loadAsset<cc.BitmapFont>(path, cc.BitmapFont);
        } catch (err) {
            cc.warn("[AssetLibrary] bitmap font load failed", path, err);
            return null;
        }
    }

    static async loadJson(path: string): Promise<any | null> {
        try {
            const asset = await AssetLibrary.loadAsset<cc.JsonAsset>(path, cc.JsonAsset);
            return asset.json;
        } catch (err) {
            cc.warn("[AssetLibrary] json load failed", path, err);
            return null;
        }
    }

    static frame(atlas: cc.SpriteAtlas | null, name: string): cc.SpriteFrame | null {
        if (!atlas) return null;
        return atlas.getSpriteFrame(name);
    }

    static sortedFrames(atlas: cc.SpriteAtlas | null, prefix: string, indexes: number[]): cc.SpriteFrame[] {
        if (!atlas) return [];
        const frames: cc.SpriteFrame[] = [];
        indexes.forEach((index) => {
            const frame = atlas.getSpriteFrame(prefix + "_" + index);
            if (frame) frames.push(frame);
        });
        return frames;
    }

    static makeAnimation(name: string, frames: cc.SpriteFrame[], sample: number, loop: boolean): cc.AnimationClip | null {
        if (!frames.length) return null;
        const clip = cc.AnimationClip.createWithSpriteFrames(frames, sample);
        clip.name = name;
        clip.wrapMode = loop ? cc.WrapMode.Loop : cc.WrapMode.Normal;
        return clip;
    }

    static setSprite(node: cc.Node, frame: cc.SpriteFrame | null, color: cc.Color, tiled: boolean = false) {
        const intendedSize = node.getContentSize();
        const sprite = node.getComponent(cc.Sprite) || node.addComponent(cc.Sprite);
        const graphics = node.getComponent(cc.Graphics) || node.addComponent(cc.Graphics);
        if (frame) {
            sprite.spriteFrame = frame;
            sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
            sprite.type = tiled ? cc.Sprite.Type.TILED : cc.Sprite.Type.SIMPLE;
            sprite.enabled = true;
            node.setContentSize(intendedSize);
            graphics.clear();
            node.color = cc.Color.WHITE;

            setTimeout(() => {
                if (cc.isValid(sprite) && sprite.spriteFrame === frame) {
                    sprite.enabled = false;
                    sprite.spriteFrame = null;
                    sprite.enabled = true;
                    sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
                    sprite.type = tiled ? cc.Sprite.Type.TILED : cc.Sprite.Type.SIMPLE;
                    sprite.spriteFrame = frame;
                    sprite.node.setContentSize(intendedSize);
                }
            }, 50);
        } else {
            sprite.enabled = false;
            node.color = color;
            graphics.clear();
            graphics.fillColor = color;
            const size = intendedSize;
            graphics.rect(-size.width * 0.5, -size.height * 0.5, size.width, size.height);
            graphics.fill();
        }
    }

    static addBoxPhysics(node: cc.Node, bodyType: cc.RigidBodyType, size: cc.Size, sensorOrOptions: boolean | PhysicsBoxOptions = false) {
        const options: PhysicsBoxOptions = typeof sensorOrOptions === "boolean" ? {sensor: sensorOrOptions} : sensorOrOptions;
        const body = node.getComponent(cc.RigidBody) || node.addComponent(cc.RigidBody);
        body.type = bodyType;
        body.enabledContactListener = true;
        body.fixedRotation = true;

        const collider = node.getComponent(cc.PhysicsBoxCollider) || node.addComponent(cc.PhysicsBoxCollider);
        collider.size = size;
        collider.sensor = !!options.sensor;
        if (options.friction !== undefined) collider.friction = options.friction;
        if (options.restitution !== undefined) collider.restitution = options.restitution;
        if (options.density !== undefined) collider.density = options.density;
        collider.apply();
        return {body, collider};
    }
}
