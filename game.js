const { ROUNDS_CONFIG, CARD_POOL, CHEMISTRY } = require('./players');

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function genRoomCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

const rooms = new Map();

class Room {
  constructor(hostId, hostName) {
    this.code = genRoomCode();
    while (rooms.has(this.code)) this.code = genRoomCode();

    this.players = [{
      id: hostId,
      name: hostName,
      budget: 2000,
      cards: [],
      ready: false,
      connected: true,
    }];
    this.state = 'waiting';
    this.round = 0;
    this.totalRounds = 11;
    this.roundCards = [];
    this.bids = new Map();
    this.timer = null;
    this.roundTime = 20;
    this.history = [];
    this.battleResults = null;
  }

  addPlayer(playerId, playerName) {
    if (this.players.length >= 4) return { ok: false, msg: '房间已满' };
    if (this.state !== 'waiting') return { ok: false, msg: '游戏已开始' };
    if (this.players.find(p => p.id === playerId)) return { ok: false, msg: '已在房间中' };
    this.players.push({
      id: playerId, name: playerName, budget: 2000,
      cards: [], ready: false, connected: true,
    });
    return { ok: true };
  }

  fillWithBots() {
    const botNames = ['🤖 弗格森', '🤖 瓜迪奥拉', '🤖 安切洛蒂'];
    let i = 0;
    while (this.players.length < 4) {
      this.players.push({
        id: 'bot-' + Math.random().toString(36).slice(2, 8),
        name: botNames[i] || '🤖 Bot',
        budget: 2000, cards: [], ready: true, connected: true, isBot: true,
      });
      i++;
    }
  }

  removePlayer(playerId) {
    this.players = this.players.filter(p => p.id !== playerId);
    if (this.players.length === 0) { this.cleanup(); rooms.delete(this.code); }
  }

  getPlayersInfo() {
    return this.players.map(p => ({
      id: p.id, name: p.name, budget: p.budget,
      cardCount: p.cards.length, cards: p.cards,
      hasBid: this.bids.has(p.id), isBot: !!p.isBot,
    }));
  }

  startGame() {
    if (this.players.length !== 4) return false;
    this.state = 'auction';
    this.round = 0;
    return true;
  }

  // 获取当前轮的配置和卡牌
  nextRound() {
    this.round++;
    if (this.round > this.totalRounds) {
      this.startBattle();
      return null;
    }

    const config = ROUNDS_CONFIG[this.round - 1];
    const cards = CARD_POOL[config.slot];
    // 卡牌按评分从高到低排
    this.roundCards = [...cards].sort((a, b) => b.rating - a.rating);
    this.bids.clear();

    return {
      round: this.round,
      totalRounds: this.totalRounds,
      posLabel: config.label,
      posSlot: config.slot,
      cards: this.roundCards,
    };
  }

  // 玩家选卡+出价（cardIdx: 选择的卡牌索引0-3, amount: 出价）
  placeBid(playerId, cardIdx, amount) {
    const player = this.players.find(p => p.id === playerId);
    if (!player) return { ok: false, msg: '玩家不存在' };
    if (this.state !== 'auction') return { ok: false, msg: '非竞拍阶段' };
    if (this.bids.has(playerId)) return { ok: false, msg: '已出价' };
    const bid = Math.max(0, Math.floor(amount));
    if (bid > player.budget) return { ok: false, msg: '超出预算' };
    const idx = Math.min(3, Math.max(0, Math.floor(cardIdx)));
    this.bids.set(playerId, { bid, cardIdx: idx });
    return { ok: true, allBid: this.bids.size === 4 };
  }

  // 结算：按出价排序，优先选卡
  resolveRound() {
    // 未出价的自动出价0选最差卡
    for (const p of this.players) {
      if (!this.bids.has(p.id)) this.bids.set(p.id, { bid: 0, cardIdx: 3 });
    }

    // 按出价从高到低排序（同价随机）
    const bidList = this.players.map(p => {
      const b = this.bids.get(p.id);
      return { playerId: p.id, playerName: p.name, bid: b.bid, cardIdx: b.cardIdx, rand: Math.random() };
    });
    bidList.sort((a, b) => b.bid - a.bid || b.rand - a.rand);

    // 按优先级分配卡牌
    const taken = new Set(); // 已分配的卡牌索引
    const results = [];

    for (const entry of bidList) {
      const player = this.players.find(p => p.id === entry.playerId);
      let gotIdx = entry.cardIdx;
      let gotFirst = true;

      // 如果想要的卡已被拿走，随机分配剩余的
      if (taken.has(gotIdx)) {
        gotFirst = false;
        const remaining = [0,1,2,3].filter(i => !taken.has(i));
        gotIdx = remaining[Math.floor(Math.random() * remaining.length)];
      }

      taken.add(gotIdx);
      const card = this.roundCards[gotIdx];
      player.cards.push(card);
      player.budget -= entry.bid;

      results.push({
        playerId: player.id, playerName: player.name,
        bid: entry.bid, card, gotFirst,
        wantedCard: this.roundCards[entry.cardIdx]?.name,
      });
    }

    this.history.push({ round: this.round, results });
    return results;
  }

  // ====== 羁绊计算 ======
  calcChemistry(player) {
    const cards = player.cards;
    let bonus = 0;
    const pairs = [];

    for (let i = 0; i < cards.length; i++) {
      for (let j = i + 1; j < cards.length; j++) {
        // 同俱乐部
        if (cards[i].club === cards[j].club) {
          bonus += CHEMISTRY.club;
          pairs.push({ type: 'club', a: cards[i].name, b: cards[j].name, val: CHEMISTRY.club });
        }
        // 同国籍
        if (cards[i].country === cards[j].country) {
          bonus += CHEMISTRY.nation;
          pairs.push({ type: 'nation', a: cards[i].name, b: cards[j].name, val: CHEMISTRY.nation });
        }
      }
    }
    return { bonus, pairs };
  }

  // 计算阵容总战力（评分总和 + 羁绊加成）
  getTeamPower(player) {
    const baseRating = player.cards.reduce((s, c) => s + c.rating, 0);
    const { bonus } = this.calcChemistry(player);
    return { baseRating, chemBonus: bonus, total: baseRating + bonus };
  }

  // 对战（随机性很小：骰子1-5）
  simulateMatch(p1, p2) {
    const t1 = this.getTeamPower(p1);
    const t2 = this.getTeamPower(p2);
    const dice1 = Math.floor(Math.random() * 5) + 1;
    const dice2 = Math.floor(Math.random() * 5) + 1;
    const total1 = t1.total + dice1;
    const total2 = t2.total + dice2;

    return {
      player1: { id: p1.id, name: p1.name, ...t1, dice: dice1, final: total1, cards: p1.cards },
      player2: { id: p2.id, name: p2.name, ...t2, dice: dice2, final: total2, cards: p2.cards },
      winner: total1 >= total2 ? p1.id : p2.id,
    };
  }

  startBattle() {
    this.state = 'battle';

    // 排位：按总战力排序决定对阵
    const ranked = [...this.players].sort((a, b) =>
      this.getTeamPower(b).total - this.getTeamPower(a).total
    );

    // 半决赛：1vs4, 2vs3
    const semi1 = this.simulateMatch(ranked[0], ranked[3]);
    const semi2 = this.simulateMatch(ranked[1], ranked[2]);

    const w1 = this.players.find(p => p.id === semi1.winner);
    const l1 = this.players.find(p => p.id !== semi1.winner && (p.id === semi1.player1.id || p.id === semi1.player2.id));
    const w2 = this.players.find(p => p.id === semi2.winner);
    const l2 = this.players.find(p => p.id !== semi2.winner && (p.id === semi2.player1.id || p.id === semi2.player2.id));

    const final = this.simulateMatch(w1, w2);
    const thirdPlace = this.simulateMatch(l1, l2);

    const champion = final.winner;
    const runnerUp = final.winner === final.player1.id ? final.player2.id : final.player1.id;
    const third = thirdPlace.winner;
    const fourth = thirdPlace.winner === thirdPlace.player1.id ? thirdPlace.player2.id : thirdPlace.player1.id;

    this.battleResults = {
      semi1, semi2, final, thirdPlace,
      rankings: [champion, runnerUp, third, fourth].map((pid, i) => {
        const p = this.players.find(x => x.id === pid);
        const power = this.getTeamPower(p);
        const chem = this.calcChemistry(p);
        return {
          place: i + 1,
          title: ['🏆 冠军', '🥈 亚军', '🥉 季军', '第四名'][i],
          playerId: pid,
          playerName: p.name,
          cards: p.cards,
          ...power,
          chemPairs: chem.pairs,
        };
      }),
    };

    this.state = 'finished';
    return this.battleResults;
  }

  // AI出价+选卡
  getBotBid(botPlayer) {
    const budget = botPlayer.budget;
    // AI偏好选高分卡，偶尔选第2张
    let cardIdx = Math.random() < 0.65 ? 0 : Math.random() < 0.7 ? 1 : 2;

    // 检查羁绊：如果某张卡和已有球员同俱乐部/国籍，优先选
    for (let i = 0; i < this.roundCards.length; i++) {
      const c = this.roundCards[i];
      for (const owned of botPlayer.cards) {
        if (c.club === owned.club || c.country === owned.country) {
          cardIdx = i; break;
        }
      }
    }

    if (budget <= 0) return { cardIdx: 3, bid: 0 };
    const roundsLeft = this.totalRounds - this.round + 1;
    const avgBudget = budget / Math.max(roundsLeft, 1);
    const target = this.roundCards[cardIdx];
    const enthusiasm = (target.rating - 75) / 20;
    const factor = 0.6 + Math.random() * 0.8;
    let bid = Math.floor(avgBudget * enthusiasm * factor);
    if (Math.random() < 0.08) bid = Math.floor(budget * 0.6);
    if (Math.random() < 0.12) bid = 0;
    return { cardIdx, bid: Math.min(Math.max(bid, 0), budget) };
  }

  cleanup() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }
}

module.exports = { Room, rooms };
