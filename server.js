const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { Room, rooms } = require('./game');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static('public'));

const PORT = process.env.PORT || 3000;

// Socket 连接映射：socketId -> { roomCode, playerId }
const socketMap = new Map();

io.on('connection', (socket) => {
  console.log(`[连接] ${socket.id}`);

  // ====== 创建房间 ======
  socket.on('create-room', ({ playerName }) => {
    const room = new Room(socket.id, playerName || '玩家1');
    rooms.set(room.code, room);
    socketMap.set(socket.id, { roomCode: room.code, playerId: socket.id });

    socket.join(room.code);
    socket.emit('room-created', {
      code: room.code,
      players: room.getPlayersInfo(socket.id),
    });
    console.log(`[建房] ${playerName} 创建房间 ${room.code}`);
  });

  // ====== 加入房间 ======
  socket.on('join-room', ({ code, playerName }) => {
    const room = rooms.get(code);
    if (!room) return socket.emit('error-msg', { msg: '房间不存在' });

    const result = room.addPlayer(socket.id, playerName || `玩家${room.players.length + 1}`);
    if (!result.ok) return socket.emit('error-msg', { msg: result.msg });

    socketMap.set(socket.id, { roomCode: code, playerId: socket.id });
    socket.join(code);

    // 通知所有人
    io.to(code).emit('player-joined', {
      players: room.getPlayersInfo(null),
      playerCount: room.players.length,
    });
    console.log(`[加入] ${playerName} 加入房间 ${code} (${room.players.length}/4)`);

    // 4人到齐自动开始
    if (room.players.length === 4) {
      setTimeout(() => startGame(room), 1500);
    }
  });

  // ====== 单人模式（AI填充） ======
  socket.on('solo-play', ({ playerName }) => {
    const room = new Room(socket.id, playerName || '玩家');
    room.fillWithBots();
    rooms.set(room.code, room);
    socketMap.set(socket.id, { roomCode: room.code, playerId: socket.id });

    socket.join(room.code);
    socket.emit('room-created', {
      code: room.code,
      players: room.getPlayersInfo(socket.id),
    });

    io.to(room.code).emit('player-joined', {
      players: room.getPlayersInfo(null),
      playerCount: 4,
    });

    console.log(`[单人] ${playerName} 创建单人模式 ${room.code}`);
    setTimeout(() => startGame(room), 1500);
  });

  // ====== 出价（含选卡）======
  socket.on('place-bid', ({ cardIdx, amount }) => {
    const info = socketMap.get(socket.id);
    if (!info) return;
    const room = rooms.get(info.roomCode);
    if (!room) return;

    const result = room.placeBid(socket.id, cardIdx, amount);
    if (!result.ok) return socket.emit('error-msg', { msg: result.msg });

    // 通知所有人谁已出价（不透露金额）
    io.to(room.code).emit('bid-placed', {
      playerId: socket.id,
      bidCount: room.bids.size,
    });

    // 全员出价完毕，提前结算
    if (result.allBid) {
      clearTimerForRoom(room);
      setTimeout(() => resolveRound(room), 800);
    }
  });

  // ====== 跳过揭晓 ======
  socket.on('skip-reveal', () => {
    const info = socketMap.get(socket.id);
    if (!info) return;
    const room = rooms.get(info.roomCode);
    if (room && room.battleResults) {
      io.to(room.code).emit('game-over', { rankings: room.battleResults.rankings });
    }
  });

  // ====== 断线 ======
  socket.on('disconnect', () => {
    const info = socketMap.get(socket.id);
    if (info) {
      const room = rooms.get(info.roomCode);
      if (room) {
        if (room.state === 'waiting') {
          room.removePlayer(socket.id);
          if (rooms.has(room.code)) {
            io.to(room.code).emit('player-joined', {
              players: room.getPlayersInfo(null),
              playerCount: room.players.length,
            });
          }
        } else {
          // 游戏中断线标记
          const p = room.players.find(p => p.id === socket.id);
          if (p) p.connected = false;
        }
      }
      socketMap.delete(socket.id);
    }
    console.log(`[断开] ${socket.id}`);
  });
});

// ====== 游戏流程控制 ======

function startGame(room) {
  if (!room.startGame()) return;

  io.to(room.code).emit('game-start', {
    message: '游戏开始！准备竞拍！',
  });

  // 1秒后开始第一轮
  setTimeout(() => nextRound(room), 1500);
}

function nextRound(room) {
  const roundInfo = room.nextRound();

  if (!roundInfo) {
    // 竞拍结束，进入对战
    const battleResults = room.battleResults;
    io.to(room.code).emit('battle-start', { message: '竞拍结束！进入淘汰赛！' });

    // 依次发送半决赛、决赛结果
    setTimeout(() => {
      io.to(room.code).emit('battle-semi', {
        semi1: battleResults.semi1,
        semi2: battleResults.semi2,
      });
    }, 2000);

    setTimeout(() => {
      io.to(room.code).emit('battle-final', {
        final: battleResults.final,
        thirdPlace: battleResults.thirdPlace,
      });
    }, 6000);

    // 逐个揭晓排名：第4名→第3名→第2名→冠军
    const r = battleResults.rankings;
    setTimeout(() => { io.to(room.code).emit('reveal-rank', { rank: r[3], place: 4, total: 4 }); }, 9000);
    setTimeout(() => { io.to(room.code).emit('reveal-rank', { rank: r[2], place: 3, total: 4 }); }, 12000);
    setTimeout(() => { io.to(room.code).emit('reveal-rank', { rank: r[1], place: 2, total: 4 }); }, 15000);
    setTimeout(() => { io.to(room.code).emit('reveal-rank', { rank: r[0], place: 1, total: 4 }); }, 18000);
    setTimeout(() => { io.to(room.code).emit('game-over', { rankings: battleResults.rankings }); }, 22000);

    return;
  }

  // 发送本轮信息
  io.to(room.code).emit('round-start', {
    ...roundInfo,
    players: room.getPlayersInfo(null),
  });

  // AI机器人自动出价（延迟1-3秒随机）
  room.players.filter(p => p.isBot).forEach(bot => {
    const delay = 1000 + Math.floor(Math.random() * 2000);
    setTimeout(() => {
      if (room.state !== 'auction' || room.bids.has(bot.id)) return;
      const { cardIdx, bid } = room.getBotBid(bot);
      const result = room.placeBid(bot.id, cardIdx, bid);
      if (result.ok) {
        io.to(room.code).emit('bid-placed', { playerId: bot.id, bidCount: room.bids.size });
        if (result.allBid) {
          clearTimerForRoom(room);
          setTimeout(() => resolveRound(room), 800);
        }
      }
    }, delay);
  });

  // 启动倒计时
  let timeLeft = room.roundTime;
  room.timer = setInterval(() => {
    timeLeft--;
    io.to(room.code).emit('timer-tick', { timeLeft });
    if (timeLeft <= 0) {
      clearTimerForRoom(room);
      resolveRound(room);
    }
  }, 1000);
}

function resolveRound(room) {
  const results = room.resolveRound();

  io.to(room.code).emit('round-result', {
    round: room.round,
    results,
    players: room.getPlayersInfo(null),
  });

  // 2.5秒后下一轮
  setTimeout(() => nextRound(room), 3000);
}

function clearTimerForRoom(room) {
  if (room.timer) {
    clearInterval(room.timer);
    room.timer = null;
  }
}

// ====== 启动 ======
server.listen(PORT, () => {
  console.log(`\n⚽ 世界杯球星竞拍赛服务器已启动`);
  console.log(`🌐 http://localhost:${PORT}`);
  console.log(`📱 分享链接给好友一起玩！\n`);
});
