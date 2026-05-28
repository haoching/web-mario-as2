export interface LevelPointData {
    x: number;
    y: number;
}

export interface LevelTerrainData {
    name: string;
    x: number;
    y: number;
    w: number;
    h: number;
    style: string;
    tiled: boolean;
}

export interface LevelQuestionBlockData {
    x: number;
    y: number;
    item: string;
}

export interface LevelEnemyData {
    type: string;
    x: number;
    y: number;
    patrolLeft: number;
    patrolRight: number;
}

export interface LevelGoalData {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface LevelMapData {
    version: number;
    worldWidth: number;
    timer: number;
    spawn: LevelPointData;
    terrain: LevelTerrainData[];
    questionBlocks: LevelQuestionBlockData[];
    enemies: LevelEnemyData[];
    goal: LevelGoalData;
}

export function createDefaultLevelMap(): LevelMapData {
    return {
        version: 1,
        worldWidth: 4200,
        timer: 300,
        spawn: {x: -380, y: -120},
        terrain: [
            {name: "GroundBlock_0", x: -420, y: -270, w: 1100, h: 96, style: "ground", tiled: true},
            {name: "GroundBlock_1", x: 650, y: -270, w: 760, h: 96, style: "ground", tiled: true},
            {name: "GroundBlock_2", x: 1640, y: -270, w: 1000, h: 96, style: "ground", tiled: true},
            {name: "GroundBlock_3", x: 2940, y: -270, w: 1500, h: 96, style: "ground", tiled: true},
            {name: "Platform_0", x: 390, y: -110, w: 240, h: 44, style: "platform", tiled: true},
            {name: "Platform_1", x: 1030, y: 20, w: 210, h: 44, style: "platform", tiled: true},
            {name: "Platform_2", x: 1490, y: -70, w: 260, h: 44, style: "platform", tiled: true},
            {name: "Platform_3", x: 2120, y: 20, w: 260, h: 44, style: "platform", tiled: true},
            {name: "Platform_4", x: 2680, y: -95, w: 280, h: 44, style: "platform", tiled: true},
            {name: "Platform_5", x: 3230, y: -10, w: 360, h: 44, style: "platform", tiled: true},
            {name: "LeftWall", x: -850, y: -30, w: 40, h: 430, style: "wall", tiled: true},
            {name: "PipeWall_1", x: 780, y: -158, w: 96, h: 128, style: "pipe", tiled: true},
            {name: "PipeWall_2", x: 1820, y: -142, w: 96, h: 160, style: "pipe", tiled: true},
            {name: "PipeWall_3", x: 2850, y: -142, w: 96, h: 160, style: "pipe", tiled: true}
        ],
        questionBlocks: [
            {x: 220, y: 30, item: "coin"},
            {x: 950, y: 160, item: "mushroom"},
            {x: 2050, y: 170, item: "coin"}
        ],
        enemies: [
            {type: "goomba", x: 610, y: -160, patrolLeft: 500, patrolRight: 900},
            {type: "turtle", x: 1570, y: -160, patrolLeft: 1360, patrolRight: 1740},
            {type: "flower", x: 2850, y: -28, patrolLeft: 2820, patrolRight: 2890}
        ],
        goal: {x: 3600, y: -35, w: 80, h: 330}
    };
}
