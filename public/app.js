const socket = io();
const $ = s => document.querySelector(s);
const app = $('#app');

let state = {
  screen:'home', roomCode:'', myId:'', myName:'',
  players:[], round:0, totalRounds:11, posLabel:'',
  cards:[], timeLeft:20, hasBid:false, selectedCard:0,
  bidders:new Set(), roundResults:null, battleData:null,
  rankings:null, revealedRanks:[],
};

function render() {
  const m = {home:renderHome, lobby:renderLobby, 'waiting-start':renderWaitingStart,
    auction:renderAuction, 'round-result':renderRoundResult,
    'battle-semi':renderBattleSemi, 'battle-final':renderBattleFinal,
    'reveal-rank':renderRevealRank, rankings:renderRankings};
  (m[state.screen]||renderHome)();
}

// ====== 阵容4-2-3-1 HTML ======
function formationHtml(cards, small) {
  const sz = small ? 'font-size:10px' : 'font-size:12px';
  const pad = small ? 'padding:3px 6px' : 'padding:6px 10px';
  const slotMap = {};
  const slots = ['GK','RB','CB1','CB2','LB','CDM1','CDM2','RW','CAM','LW','ST'];
  cards.forEach((c,i) => { if(i < slots.length) slotMap[slots[i]] = c; });

  function cell(key, label) {
    const c = slotMap[key];
    if (!c) return `<div style="${sz};${pad};background:#f1f5f9;border-radius:8px;text-align:center;min-width:${small?'50px':'60px'}"><div style="color:#ccc">${label}</div></div>`;
    return `<div style="${sz};${pad};background:#fff;border-radius:8px;text-align:center;border:1.5px solid rgba(27,138,74,0.3);min-width:${small?'50px':'60px'};box-shadow:0 2px 8px rgba(0,0,0,0.06)">
      <div style="font-weight:800">${c.country}${c.name}</div>
      <div style="color:var(--gold-dark);font-weight:800">${c.rating}</div>
      ${!small?`<div style="color:var(--text-sub);font-size:10px">${c.club}</div>`:''}
    </div>`;
  }

  return `<div style="background:linear-gradient(180deg,#2d8a4e,#1a6b3a);border-radius:14px;padding:${small?'10px 6px':'16px 10px'};display:flex;flex-direction:column;gap:${small?'6px':'10px'};align-items:center">
    <div style="display:flex;gap:6px;justify-content:center">${cell('ST','ST')}</div>
    <div style="display:flex;gap:4px;justify-content:center">${cell('LW','LW')}${cell('CAM','CAM')}${cell('RW','RW')}</div>
    <div style="display:flex;gap:6px;justify-content:center">${cell('CDM1','CDM')}${cell('CDM2','CDM')}</div>
    <div style="display:flex;gap:3px;justify-content:center">${cell('LB','LB')}${cell('CB1','CB')}${cell('CB2','CB')}${cell('RB','RB')}</div>
    <div style="display:flex;gap:6px;justify-content:center">${cell('GK','GK')}</div>
  </div>`;
}

// ====== 羁绊检测 ======
function getChemHighlights(card, myCards) {
  const hits = [];
  for (const c of myCards) {
    if (c.club === card.club) hits.push(`🏟️ 同队${c.name}`);
    if (c.country === card.country) hits.push(`🏳️ 同国${c.name}`);
  }
  return hits;
}

// ====== 首页 ======
const MANAGERS = ['弗格森','瓜迪奥拉','穆里尼奥','克洛普','安切洛蒂','齐达内','温格','里皮','西蒙尼','图赫尔','孔蒂','滕哈赫'];
let selectedMgr = '';

function renderHome() {
  const code = new URLSearchParams(location.search).get('room')||'';
  const mgrBtns = MANAGERS.map(n=>{
    const sel = n===selectedMgr;
    return `<button onclick="pickMgr('${n}')" style="padding:8px 12px;border-radius:10px;border:2px solid ${sel?'var(--green)':'rgba(0,0,0,0.06)'};background:${sel?'rgba(27,138,74,0.1)':'#fff'};font-size:13px;font-weight:${sel?'800':'600'};color:${sel?'var(--green)':'var(--text)'};cursor:pointer;transition:all .2s">${n}</button>`;
  }).join('');

  app.innerHTML = `<div class="home fade-in">
    <div class="home-icon">⚽</div>
    <div class="home-title">世界杯球星竞拍赛</div>
    <div class="home-sub">4-2-3-1阵容 · 11轮选卡 · 羁绊加成</div>
    <div style="font-size:13px;color:var(--text-sub);margin-bottom:8px">选择你的教练身份</div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:340px;margin-bottom:16px">${mgrBtns}</div>
    <input type="hidden" id="nameInput" value="${selectedMgr}">
    <button class="btn btn-primary btn-block" style="max-width:280px" onclick="createRoom()">🏟️ 创建房间</button>
    <div class="home-or">— 或加入好友 —</div>
    <input class="home-input" id="codeInput" placeholder="房间号" maxlength="4" value="${code}">
    <button class="btn btn-gold btn-block" style="max-width:280px" onclick="joinRoom()">🎯 加入房间</button>
    <div class="home-or">— 或 —</div>
    <button class="btn btn-outline btn-block" style="max-width:280px" onclick="soloPlay()">🤖 单人模式</button>
  </div>`;
}

function pickMgr(name) { selectedMgr = name; renderHome(); }

function renderLobby() {
  const av = ['⚽','🏆','🥇','🎯'];
  let s = '';
  for (let i=0;i<4;i++) {
    const p = state.players[i];
    s += p ? `<div class="lobby-player"><div class="lp-avatar">${av[i]}</div><div class="lp-name">${p.name}${p.id===state.myId?' (我)':''}</div></div>`
      : `<div class="lobby-player empty"><div class="lp-avatar">❓</div><div class="lp-name">等待中</div></div>`;
  }
  const url=`${location.origin}${location.pathname}?room=${state.roomCode}`;
  app.innerHTML = `<div class="lobby fade-in">
    <div style="font-size:14px;color:var(--text-sub)">房间号</div>
    <div class="lobby-code">${state.roomCode}</div>
    <div class="lobby-players">${s}</div>
    <button class="btn btn-primary btn-sm" onclick="copyLink('${url}')">📋 复制邀请链接</button>
    <div class="lobby-waiting">等待 (${state.players.length}/4)</div>
  </div>`;
}

function renderWaitingStart() {
  app.innerHTML = `<div class="battle fade-in"><div style="font-size:64px">⚽</div><div class="battle-title">开始组建你的梦之队！</div><div style="color:var(--text-sub)">11轮竞拍 · 4-2-3-1阵容</div></div>`;
}

// ====== 竞拍界面（选卡+出价）======
function renderAuction() {
  const s = state;
  const me = s.players.find(p=>p.id===s.myId);
  const myBudget = me ? me.budget : 0;
  const myCards = me?.cards || [];
  const timerCls = s.timeLeft<=5?'danger':s.timeLeft<=10?'warn':'';

  // 玩家条
  const pBar = s.players.map(p=>`<div class="pb-item ${p.id===s.myId?'me':''}">
    <div class="pb-name">${p.name}</div><div class="pb-budget">💰${p.budget}</div><div class="pb-cards">🃏${p.cardCount||0}/11</div>
  </div>`).join('');

  // 球星卡（可选择，带羁绊提示）
  const cardsHtml = s.cards.map((c,i)=>{
    const sel = i===s.selectedCard;
    const chems = getChemHighlights(c, myCards);
    const chemHtml = chems.length ? `<div style="font-size:10px;color:#f59e0b;font-weight:700;margin-top:3px;background:rgba(245,158,11,0.1);border-radius:4px;padding:1px 4px">${chems.join(' ')}</div>` : '';
    return `<div class="star-card ${sel?'gold':''}" onclick="selectCard(${i})" style="cursor:pointer;${sel?'transform:scale(1.03);box-shadow:0 6px 24px rgba(241,196,15,0.3)':''}">
      <div class="sc-pos" style="background:${sel?'var(--gold-dark)':'var(--green)'}">${c.rating}</div>
      <div class="sc-country">${c.country}</div>
      <div class="sc-name">${c.name}</div>
      <div class="sc-nameen">${c.nameEn} · ${c.club}</div>
      <div style="font-size:9px;color:var(--text-sub);margin-top:3px;font-style:italic;line-height:1.3">"${c.meme}"</div>
      ${chemHtml}
    </div>`;
  }).join('');

  // 出价状态
  const dots = s.players.map(p=>`<div class="bid-dot ${s.bidders.has(p.id)?'done':''} ${p.id===s.myId?'me':''}">${s.bidders.has(p.id)?'✓':p.name.charAt(0)}</div>`).join('');

  let bidHtml;
  if (s.hasBid) {
    bidHtml = `<div class="bid-sent">✅ 已选择 ${s.cards[s.selectedCard]?.name}，等待其他玩家...</div>`;
  } else {
    const quicks = [0,50,100,200,300,500].filter(v=>v<=myBudget);
    bidHtml = `
      <div style="text-align:center;font-size:12px;color:var(--green);font-weight:700;margin-bottom:6px">已选：${s.cards[s.selectedCard]?.name} (${s.cards[s.selectedCard]?.rating}分)</div>
      <div class="bid-input-row">
        <input class="bid-input" id="bidInput" type="number" min="0" max="${myBudget}" placeholder="出价0-${myBudget}">
        <button class="btn btn-primary" onclick="submitBid()">确认</button>
      </div>
      <div class="bid-quick">${quicks.map(v=>`<button onclick="quickBid(${v})">${v===0?'放弃竞争':v+'万'}</button>`).join('')}</div>`;
  }

  // 当前阵容（4-2-3-1小阵型）
  const squadHtml = myCards.length > 0 ? `<div style="margin-bottom:8px">${formationHtml(myCards, true)}</div>` : '';

  app.innerHTML = `<div class="auction fade-in">
    <div class="au-header">
      <div class="au-round">${s.posLabel} (${s.round}/${s.totalRounds})</div>
      <div class="au-timer ${timerCls}">${s.timeLeft}s</div>
      <div class="au-budget">💰${myBudget}万</div>
    </div>
    <div class="players-bar">${pBar}</div>
    ${squadHtml}
    <div style="text-align:center;font-size:11px;color:var(--text-sub);margin-bottom:4px">👆 点击选择你想要的球星，然后出价</div>
    <div class="cards-row">${cardsHtml}</div>
    <div class="bid-area">
      <div class="bid-status">${dots}</div>
      ${bidHtml}
    </div>
  </div>`;

  if (!s.hasBid) {
    const inp=$('#bidInput');
    if(inp){inp.focus();inp.addEventListener('keydown',e=>{if(e.key==='Enter')submitBid();});}
  }
}

// ====== 轮结果 ======
function renderRoundResult() {
  const res = state.roundResults;
  if(!res)return;
  const items = res.map(r=>{
    const me = r.playerId===state.myId;
    const status = r.gotFirst ? '✅ 如愿以偿' : `❌ 没抢到${r.wantedCard}`;
    return `<div class="rr-item" style="${me?'border-color:var(--green)':''}">
      <div class="rr-info" style="flex:1">
        <div class="rr-name">${r.playerName}${me?' (我)':''}</div>
        <div class="rr-bid">出价${r.bid}万 ${status}</div>
      </div>
      <div class="rr-card">
        <div class="rr-card-name">${r.card.country} ${r.card.name}</div>
        <div class="rr-card-rating">⭐${r.card.rating} · ${r.card.club}</div>
      </div>
    </div>`;
  }).join('');

  app.innerHTML = `<div class="round-res fade-in">
    <div class="rr-title">📋 ${state.posLabel} 结果</div>
    <div class="rr-list">${items}</div>
    <div style="margin-top:12px;font-size:12px;color:var(--text-sub)">${state.round<state.totalRounds?'下一轮即将开始...':'竞拍结束！进入淘汰赛！'}</div>
  </div>`;
}

// ====== 对战 ======
function matchHtml(m,label) {
  const w=m.winner===m.player1.id;
  return `<div style="margin-bottom:16px">
    <div style="font-size:13px;font-weight:700;color:var(--text-sub);margin-bottom:6px">${label}</div>
    <div class="battle-vs">
      <div class="bv-player ${w?'bv-winner':'bv-loser'}">
        <div class="bv-name">${m.player1.name}</div><div class="bv-rating">${m.player1.final}</div>
        <div class="bv-dice">${m.player1.baseRating}+${m.player1.chemBonus}羁绊+🎲${m.player1.dice}</div>
      </div>
      <div class="bv-vs">VS</div>
      <div class="bv-player ${!w?'bv-winner':'bv-loser'}">
        <div class="bv-name">${m.player2.name}</div><div class="bv-rating">${m.player2.final}</div>
        <div class="bv-dice">${m.player2.baseRating}+${m.player2.chemBonus}羁绊+🎲${m.player2.dice}</div>
      </div>
    </div>
  </div>`;
}
function renderBattleSemi() {
  const d=state.battleData; if(!d)return;
  app.innerHTML = `<div class="battle fade-in"><div class="battle-title">⚔️ 半决赛</div>${matchHtml(d.semi1,'半决赛1')}${matchHtml(d.semi2,'半决赛2')}</div>`;
}
function renderBattleFinal() {
  const d=state.battleData; if(!d)return;
  app.innerHTML = `<div class="battle fade-in"><div class="battle-title">🏆 决赛 & 季军赛</div>${matchHtml(d.final,'🏆 决赛')}${matchHtml(d.thirdPlace,'🥉 三四名')}</div>`;
}

// ====== 逐个揭晓排名（阵容展示）======
function renderRevealRank() {
  const revealed = state.revealedRanks;
  if(!revealed.length)return;
  const latest = revealed[revealed.length-1];
  const placeEmoji = {1:'🏆',2:'🥈',3:'🥉',4:'4️⃣'};
  const chemInfo = latest.chemPairs?.length ? `<div style="margin-top:8px;font-size:12px;color:var(--gold-dark)">🔗 羁绊加成：${latest.chemPairs.map(cp=>`${cp.a}+${cp.b}(+${cp.val})`).join('  ')}</div>` : '';
  const isMe = latest.playerId === state.myId;

  app.innerHTML = `<div class="rankings fade-in" style="align-items:center">
    <div style="font-size:16px;color:var(--text-sub);margin-bottom:4px">第${latest.place}名揭晓</div>
    <div style="font-size:48px">${placeEmoji[latest.place]}</div>
    <div style="font-size:22px;font-weight:900;margin:4px 0;${isMe?'color:var(--green)':''}">${latest.playerName}${isMe?' (我!)':''}</div>
    <div style="font-size:14px;color:var(--text-sub);margin-bottom:10px">总评${latest.baseRating} + 羁绊${latest.chemBonus} = <b style="color:var(--gold-dark)">${latest.total}</b></div>
    ${chemInfo}
    <div style="width:100%;max-width:360px;margin-top:8px">${formationHtml(latest.cards, false)}</div>
    <div style="margin-top:10px;font-size:13px;color:var(--text-sub)">${latest.place>1?'下一名即将揭晓...':'全部揭晓完毕！'}</div>
    <button class="btn btn-outline btn-sm" style="margin-top:12px" onclick="skipReveal()">⏭️ 跳过，直接看最终排名</button>
  </div>`;
}

// ====== 最终排名总览 ======
function renderRankings() {
  const r = state.rankings; if(!r)return;
  const items = r.map((p,i)=>{
    const me=p.playerId===state.myId;
    const cards=(p.cards||[]).map(c=>`<span class="rank-mini" style="background:var(--green)">${c.name}${c.rating}</span>`).join('');
    const chem=p.chemPairs?.length?`<div style="font-size:10px;color:var(--gold-dark);margin-top:2px">🔗 ${p.chemPairs.map(cp=>`${cp.a}+${cp.b}`).join(' ')}</div>`:'';
    return `<div class="rank-item ${i===0?'champion':''}" style="${me?'border:2px solid var(--green)':''}">
      <div class="rank-place">${['🏆','🥈','🥉','4️⃣'][i]}</div>
      <div class="rank-info">
        <div class="rank-name">${p.playerName}${me?' (我)':''}</div>
        <div class="rank-rating">总评${p.baseRating}+羁绊${p.chemBonus}=<b>${p.total}</b></div>
        <div class="rank-cards">${cards}</div>
        ${chem}
      </div>
      <div style="font-size:13px;font-weight:800;color:${i===0?'var(--gold-dark)':'var(--text-sub)'}">${p.title}</div>
    </div>`;
  }).join('');

  app.innerHTML = `<div class="rankings fade-in">
    <div class="rank-title">🏆 最终排名</div>
    <div class="rank-list">${items}</div>
    <div class="rank-actions">
      <button class="btn btn-primary" onclick="location.reload()">🔄 再来一局</button>
      <button class="btn btn-outline" onclick="shareResult()">📤 分享</button>
    </div>
  </div>`;
}

// ====== 操作 ======
function skipReveal() { socket.emit('skip-reveal'); }
function selectCard(idx) { if(!state.hasBid) { state.selectedCard=idx; render(); } }
function getMyName() {
  if(selectedMgr) return selectedMgr;
  return MANAGERS[Math.floor(Math.random()*MANAGERS.length)];
}
function soloPlay() { const n=getMyName(); selectedMgr=n; socket.emit('solo-play',{playerName:n}); }
function createRoom() { const n=getMyName(); if(!selectedMgr){toast('请先选择教练');return;} socket.emit('create-room',{playerName:n}); }
function joinRoom() {
  const code=$('#codeInput')?.value.trim();
  if(!code||code.length!==4)return toast('请输入4位房间号');
  const n=getMyName(); if(!selectedMgr){toast('请先选择教练');return;}
  socket.emit('join-room',{code,playerName:n});
}
function submitBid() {
  const inp=$('#bidInput'); if(!inp)return;
  const amount=parseInt(inp.value)||0;
  const me=state.players.find(p=>p.id===state.myId);
  if(me&&amount>me.budget)return toast('超出预算！');
  socket.emit('place-bid',{cardIdx:state.selectedCard, amount});
  state.hasBid=true; render();
}
function quickBid(amount) {
  socket.emit('place-bid',{cardIdx:state.selectedCard, amount});
  state.hasBid=true; render();
}
function copyLink(url) { if(navigator.clipboard) navigator.clipboard.writeText(url).then(()=>toast('✅ 链接已复制！')); }
function shareResult() {
  const r=state.rankings; if(!r)return;
  const my=r.find(p=>p.playerId===state.myId);
  const t=`⚽世界杯球星竞拍赛⚽\n${r.map(p=>`${p.title} ${p.playerName}(${p.total}分)`).join('\n')}\n\n我获得${my?.title}！\n${location.href}`;
  if(navigator.clipboard) navigator.clipboard.writeText(t).then(()=>toast('✅ 已复制！'));
}
function toast(msg) {
  const t=document.createElement('div'); t.className='toast'; t.textContent=msg;
  document.body.appendChild(t); setTimeout(()=>t.remove(),2500);
}

// ====== Socket ======
socket.on('connect',()=>{state.myId=socket.id;render();});
socket.on('room-created',d=>{state.roomCode=d.code;state.players=d.players;state.screen='lobby';history.replaceState(null,'',`?room=${d.code}`);render();});
socket.on('player-joined',d=>{state.players=d.players;if(state.screen==='home')state.screen='lobby';render();});
socket.on('game-start',()=>{state.screen='waiting-start';render();});
socket.on('round-start',d=>{
  state.screen='auction';state.round=d.round;state.totalRounds=d.totalRounds;
  state.posLabel=d.posLabel;state.cards=d.cards;state.players=d.players;
  state.timeLeft=20;state.hasBid=false;state.selectedCard=0;state.bidders.clear();render();
});
socket.on('timer-tick',d=>{
  state.timeLeft=d.timeLeft;
  const t=$('.au-timer');
  if(t){t.textContent=d.timeLeft+'s';t.className='au-timer '+(d.timeLeft<=5?'danger':d.timeLeft<=10?'warn':'');}
});
socket.on('bid-placed',d=>{
  state.bidders.add(d.playerId);
  const dots=document.querySelectorAll('.bid-dot');
  state.players.forEach((p,i)=>{if(dots[i]&&state.bidders.has(p.id)){dots[i].classList.add('done');dots[i].textContent='✓';}});
});
socket.on('round-result',d=>{state.screen='round-result';state.round=d.round;state.roundResults=d.results;state.players=d.players;render();});
socket.on('battle-start',()=>{
  app.innerHTML=`<div class="battle fade-in"><div style="font-size:64px">⚔️</div><div class="battle-title">竞拍结束！淘汰赛开始！</div><div style="color:var(--text-sub)">阵容总评 + 羁绊加成 + 骰子...</div></div>`;
});
socket.on('battle-semi',d=>{state.screen='battle-semi';state.battleData=d;render();});
socket.on('battle-final',d=>{state.screen='battle-final';state.battleData={...state.battleData,...d};render();});
socket.on('reveal-rank',d=>{state.screen='reveal-rank';state.revealedRanks.push(d.rank);render();});
socket.on('game-over',d=>{state.screen='rankings';state.rankings=d.rankings;render();});
socket.on('error-msg',d=>{toast('❌ '+d.msg);});

render();
