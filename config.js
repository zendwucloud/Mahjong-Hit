// config.js — Mahjong Ways 2 (4-5-5-5-4, 2000 Ways)
const GameConfig = {
    gameId: "mahjong_ways_2",
    mechanics: {
        cols: 5,
        rowsPerCol: [4, 5, 5, 5, 4], // 4-5-5-5-4 排列
        enableCascading: true,
        ways: 2000,
        featureBuyCostMulti: 75,     // 購買特色遊戲倍數
        baseMultipliers: [1, 2, 3, 5],
        freeMultipliers: [2, 4, 6, 10],
        goldChanceBase: 0.25,        // 一般遊戲 2~4 軸金色麻將機率
        goldChanceFree: 0.35,        // 免費遊戲 2、4 軸金色麻將機率 (第 3 軸強制 100%)
        freeSpinsBase: 10,           // 3 個 Scatter 給 10 局
        freeSpinsExtraPerScatter: 2  // 每多 1 個 Scatter 加 2 局
    },
    assets: {
        images: {
            bg: `background.jpg`,
            symbols: {
                1: `s1.png`, // 發財
                2: `s2.png`, // 紅中
                3: `s3.png`, // 白板
                4: `s4.png`, // 八萬
                5: `s5.png`, // 五筒
                6: `s6.png`, // 五條
                7: `s7.png`, // 二筒
                8: `s8.png`, // 二條
                9: `s9.png`, // 一筒
                10: `WILD.png`,    // 金元寶百搭
                11: `SCATTER.png`  // 胡 (免費遊戲)
            }
        },
        audio: {
            bgmMain: `bgm_main.mp3`,
            bgmFree: `bgm_free.mp3`,
            sfxSpin: `sfx_spin.mp3`,
            sfxStop: `sfx_stop.mp3`
        }
    },
    symbols: {
        // payouts 對應由左至右連續 3 / 4 / 5 軸的基礎賠率 (以 bet / 20 為單位)
        1: { type: 'high', payouts: { 3: 10, 4: 25, 5: 50 }, weightBase: 4,  weightFree: 5,  inFree: true },
        2: { type: 'high', payouts: { 3: 8,  4: 20, 5: 40 }, weightBase: 5,  weightFree: 6,  inFree: true },
        3: { type: 'high', payouts: { 3: 6,  4: 15, 5: 30 }, weightBase: 6,  weightFree: 7,  inFree: true },
        4: { type: 'mid',  payouts: { 3: 5,  4: 10, 5: 20 }, weightBase: 8,  weightFree: 9,  inFree: true },
        5: { type: 'mid',  payouts: { 3: 4,  4: 8,  5: 15 }, weightBase: 10, weightFree: 10, inFree: true },
        6: { type: 'low',  payouts: { 3: 2,  4: 5,  5: 12 }, weightBase: 13, weightFree: 12, inFree: true },
        7: { type: 'low',  payouts: { 3: 2,  4: 5,  5: 10 }, weightBase: 15, weightFree: 13, inFree: true },
        8: { type: 'low',  payouts: { 3: 1,  4: 3,  5: 8  }, weightBase: 17, weightFree: 15, inFree: true },
        9: { type: 'low',  payouts: { 3: 1,  4: 3,  5: 6  }, weightBase: 19, weightFree: 16, inFree: true },
        10: { type: 'wild', weightBase: 0, weightFree: 0, inFree: true }, // 僅由金色麻將消除轉化產生
        11: { type: 'scatter', weightBase: 2.2, weightFree: 1.5, inFree: true }
    }
};

export default GameConfig;