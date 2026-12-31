// engine.js — Mahjong Ways 2 Engine
export class SlotEngine {
    constructor(config, callbacks) {
        this.config = config;
        this.callbacks = callbacks || {};

        this.state = {
            credit: 100000,
            bet: 100,
            currentWin: 0,
            isFreeGame: false,
            freeSpinsLeft: 0,
            isSpinning: false,
            gridData: [],       // gridData[c][r] = { id: number, isGold: boolean }
            cascadeStep: 0      // 當局連消次數 (0, 1, 2, 3+)
        };

        this.poolBase = [];
        this.totalWeightBase = 0;
        this.poolFree = [];
        this.totalWeightFree = 0;

        this.initPools();
    }

    initPools() {
        this.poolBase = [];
        this.totalWeightBase = 0;
        this.poolFree = [];
        this.totalWeightFree = 0;

        for (let id in this.config.symbols) {
            let s = this.config.symbols[id];
            let numId = parseInt(id);
            if (s.weightBase && s.weightBase > 0) {
                this.poolBase.push({ id: numId, weight: s.weightBase });
                this.totalWeightBase += s.weightBase;
            }
            let wf = (s.weightFree !== undefined) ? s.weightFree : s.weightBase;
            if (wf && wf > 0) {
                this.poolFree.push({ id: numId, weight: wf });
                this.totalWeightFree += wf;
            }
        }
    }

    getWeightedSymbolId() {
        let pool = this.state.isFreeGame ? this.poolFree : this.poolBase;
        let total = this.state.isFreeGame ? this.totalWeightFree : this.totalWeightBase;
        let r = Math.random() * total;
        let sum = 0;
        for (let item of pool) {
            sum += item.weight;
            if (r <= sum) return item.id;
        }
        return 9;
    }

    createCell(colIndex, id) {
        let isGold = false;
        // 只有一般麻將 (1~9) 且在第 2, 3, 4 軸 (index 1, 2, 3) 才會有金色麻將
        if (id >= 1 && id <= 9 && colIndex >= 1 && colIndex <= 3) {
            if (this.state.isFreeGame && colIndex === 2) {
                isGold = true; // 免費遊戲第 3 軸全程強制金色麻將
            } else {
                let chance = this.state.isFreeGame
                    ? this.config.mechanics.goldChanceFree
                    : this.config.mechanics.goldChanceBase;
                isGold = Math.random() < chance;
            }
        }
        return { id, isGold };
    }

    generateRandomGrid(isBuyFeature = false) {
        const { cols, rowsPerCol } = this.config.mechanics;
        let newGrid = [];

        // 購買特色遊戲：隨機挑選 3 個不同卷軸強制放入 SCATTER (11)
        let forceScatterCols = [];
        if (isBuyFeature) {
            let availableCols = [0, 1, 2, 3, 4];
            for (let i = 0; i < 3; i++) {
                let randIdx = Math.floor(Math.random() * availableCols.length);
                forceScatterCols.push(availableCols.splice(randIdx, 1)[0]);
            }
        }

        for (let c = 0; c < cols; c++) {
            let rows = rowsPerCol[c];
            newGrid[c] = [];
            let hasScatterInCol = false;
            let forcedScatterRow = forceScatterCols.includes(c) ? Math.floor(Math.random() * rows) : -1;

            for (let r = 0; r < rows; r++) {
                let id;
                if (r === forcedScatterRow) {
                    id = 11;
                    hasScatterInCol = true;
                } else {
                    while (true) {
                        id = this.getWeightedSymbolId();
                        // 每軸最多 1 個 Scatter
                        if (id === 11 && hasScatterInCol) continue;
                        if (id === 11) hasScatterInCol = true;
                        break;
                    }
                }
                newGrid[c].push(this.createCell(c, id));
            }
        }
        return newGrid;
    }

    getCurrentMultiplier() {
        const list = this.state.isFreeGame
            ? this.config.mechanics.freeMultipliers
            : this.config.mechanics.baseMultipliers;
        let idx = Math.min(this.state.cascadeStep, list.length - 1);
        return list[idx];
    }

    async startSpin(isBuyFeature = false) {
        if (this.state.isSpinning) return;
        let cost = isBuyFeature ? this.state.bet * this.config.mechanics.featureBuyCostMulti : this.state.bet;

        if (!this.state.isFreeGame && this.state.credit < cost) {
            if (this.callbacks.onError) this.callbacks.onError("餘額不足！");
            return;
        }

        this.state.isSpinning = true;
        this.state.cascadeStep = 0;

        if (!this.state.isFreeGame) {
            this.state.currentWin = 0;
            this.state.credit -= cost;
            if (this.callbacks.onBalanceChange) this.callbacks.onBalanceChange(this.state.credit);
        } else {
            this.state.freeSpinsLeft--;
            if (this.callbacks.onFreeSpinUpdate) this.callbacks.onFreeSpinUpdate(this.state.freeSpinsLeft);
        }

        if (this.callbacks.onSpinStart) this.callbacks.onSpinStart(isBuyFeature);

        this.state.gridData = this.generateRandomGrid(isBuyFeature);

        if (this.callbacks.playSpinAnimation) {
            await this.callbacks.playSpinAnimation(this.state.gridData);
        }

        await this.checkLogic();
    }

    async checkLogic() {
        const { matches, roundScore, scatterCount, transformToWilds } = this.calculateWins();

        if (matches.size > 0 && roundScore > 0) {
            let currentMul = this.getCurrentMultiplier();
            let finalWin = roundScore * currentMul;

            // Max Win 保護機制 (麻將胡了 2 最大 25,000 倍)
            const MAX_PAYOUT_MULTIPLIER = 25000;
            const MAX_WIN_AMOUNT = this.state.bet * MAX_PAYOUT_MULTIPLIER;
            let isMaxWin = false;

            if (this.state.currentWin + finalWin >= MAX_WIN_AMOUNT) {
                finalWin = MAX_WIN_AMOUNT - this.state.currentWin;
                this.state.currentWin = MAX_WIN_AMOUNT;
                isMaxWin = true;
            } else {
                this.state.currentWin += finalWin;
            }

            if (this.callbacks.playWinAnimation) {
                await this.callbacks.playWinAnimation(
                    matches, finalWin, currentMul, this.state.currentWin, this.state.cascadeStep, transformToWilds
                );
            }

            if (isMaxWin) {
                if (this.callbacks.onMaxWin) await this.callbacks.onMaxWin(this.state.currentWin);
                this.state.freeSpinsLeft = 0;
                this.endSpin(0);
                return;
            }

            if (this.config.mechanics.enableCascading) {
                this.state.cascadeStep++;
                await this.doRefill(matches, transformToWilds);
            } else {
                this.endSpin(scatterCount);
            }
        } else {
            this.endSpin(scatterCount);
        }
    }

    async doRefill(matches, transformToWilds) {
        const { cols, rowsPerCol } = this.config.mechanics;
        let newGridData = [];

        for (let c = 0; c < cols; c++) {
            let rows = rowsPerCol[c];
            let oldCol = this.state.gridData[c];
            let survivors = [];

            for (let r = 0; r < rows; r++) {
                let key = `${c},${r}`;
                if (transformToWilds.has(key)) {
                    // 金色麻將中獎：原地翻轉成百搭 (WILD = 10)
                    survivors.push({ id: 10, isGold: false, justTransformed: true });
                } else if (!matches.has(key)) {
                    survivors.push({ id: oldCol[r].id, isGold: oldCol[r].isGold });
                }
            }

            let missingCount = rows - survivors.length;
            let hasScatterInCol = survivors.some(cell => cell.id === 11);

            for (let k = 0; k < missingCount; k++) {
                let id;
                while (true) {
                    id = this.getWeightedSymbolId();
                    if (id === 11 && hasScatterInCol) continue;
                    if (id === 11) hasScatterInCol = true;
                    break;
                }
                survivors.push(this.createCell(c, id));
            }

            newGridData[c] = survivors;
        }

        this.state.gridData = newGridData;

        if (this.callbacks.playRefillAnimation) {
            await this.callbacks.playRefillAnimation(this.state.gridData, matches, transformToWilds);
        }

        // 清除 justTransformed 標記
        for (let c = 0; c < cols; c++) {
            this.state.gridData[c].forEach(cell => delete cell.justTransformed);
        }

        await this.checkLogic();
    }

    endSpin(scatterCount) {
        this.state.isSpinning = false;

        // 3 個以上 SCATTER 觸發或再觸發免費遊戲
        if (scatterCount >= 3) {
            let spins = this.config.mechanics.freeSpinsBase +
                (scatterCount - 3) * this.config.mechanics.freeSpinsExtraPerScatter;

            if (!this.state.isFreeGame) {
                this.state.isFreeGame = true;
                this.state.freeSpinsLeft = spins;
                if (this.callbacks.onFreeGameTrigger) this.callbacks.onFreeGameTrigger(spins, scatterCount);
                return;
            } else {
                // 免費遊戲內再觸發 (Retrigger)
                this.state.freeSpinsLeft += spins;
                if (this.callbacks.onFreeGameRetrigger) this.callbacks.onFreeGameRetrigger(spins, this.state.freeSpinsLeft);
            }
        }

        if (this.state.isFreeGame && this.state.freeSpinsLeft <= 0) {
            this.state.credit += this.state.currentWin;
            let totalWin = this.state.currentWin;
            this.state.currentWin = 0;
            this.state.isFreeGame = false;
            if (this.callbacks.onBalanceChange) this.callbacks.onBalanceChange(this.state.credit);
            if (this.callbacks.onFreeGameEnd) this.callbacks.onFreeGameEnd(totalWin);
        } else {
            if (!this.state.isFreeGame && this.state.currentWin > 0) {
                this.state.credit += this.state.currentWin;
                this.state.currentWin = 0;
                if (this.callbacks.onBalanceChange) this.callbacks.onBalanceChange(this.state.credit);
            }
            if (this.callbacks.onSpinComplete) this.callbacks.onSpinComplete(scatterCount);
        }
    }

    calculateWins(gridData = this.state.gridData) {
        const { cols, rowsPerCol } = this.config.mechanics;
        const symbolsConfig = this.config.symbols;

        let matches = new Set();
        let transformToWilds = new Set();
        let roundScore = 0;
        let scatterCount = 0;

        // 1. 統計 Scatter 數量
        for (let c = 0; c < cols; c++) {
            for (let r = 0; r < rowsPerCol[c]; r++) {
                if (gridData[c][r].id === 11) scatterCount++;
            }
        }

        // 2. 2,000 路 (Ways) 判定：從第 1 軸起連續 3 軸以上相同符號 (含 WILD=10)
        for (let targetId = 1; targetId <= 9; targetId++) {
            let symInfo = symbolsConfig[targetId];
            if (!symInfo || !symInfo.payouts) continue;

            let colCoords = [];
            for (let c = 0; c < cols; c++) {
                let matchedInCol = [];
                for (let r = 0; r < rowsPerCol[c]; r++) {
                    let cellId = gridData[c][r].id;
                    if (cellId === targetId || cellId === 10) {
                        matchedInCol.push(`${c},${r}`);
                    }
                }
                if (matchedInCol.length > 0) {
                    colCoords.push(matchedInCol);
                } else {
                    break; // 必須由左至右連續
                }
            }

            let matchLen = colCoords.length;
            if (matchLen >= 3 && symInfo.payouts[matchLen]) {
                let ways = colCoords.reduce((acc, arr) => acc * arr.length, 1);
                let winAmount = symInfo.payouts[matchLen] * ways * (this.state.bet / 20);
                roundScore += winAmount;

                colCoords.forEach(arr => {
                    arr.forEach(key => {
                        matches.add(key);
                        let [c, r] = key.split(',').map(Number);
                        if (gridData[c][r].isGold) {
                            transformToWilds.add(key);
                        }
                    });
                });
            }
        }

        return { matches, roundScore, scatterCount, transformToWilds };
    }
}