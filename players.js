// 世界杯球星卡数据库 - 4-2-3-1 阵容系统
// 每轮4张卡，评分梯度：95/90/85/80 左右拉开差距
// 每张卡包含：位置、俱乐部（用于羁绊）、搞笑梗

const ROUNDS_CONFIG = [
  { pos: 'GK',  label: '🧤 门将',     slot: 'GK'  },
  { pos: 'RB',  label: '🛡️ 右后卫',   slot: 'RB'  },
  { pos: 'CB',  label: '🛡️ 中后卫',   slot: 'CB1' },
  { pos: 'CB',  label: '🛡️ 中后卫',   slot: 'CB2' },
  { pos: 'LB',  label: '🛡️ 左后卫',   slot: 'LB'  },
  { pos: 'CDM', label: '⚙️ 后腰',     slot: 'CDM1'},
  { pos: 'CDM', label: '⚙️ 后腰',     slot: 'CDM2'},
  { pos: 'RW',  label: '⚡ 右边锋',   slot: 'RW'  },
  { pos: 'CAM', label: '🎯 前腰',     slot: 'CAM' },
  { pos: 'LW',  label: '⚡ 左边锋',   slot: 'LW'  },
  { pos: 'ST',  label: '🔥 中锋',     slot: 'ST'  },
];

// 按轮次排列，每轮4张卡（评分从高到低）
const CARD_POOL = {
  // ===== 第1轮：门将 GK =====
  GK: [
    { id:1,  name:'库尔图瓦', nameEn:'Courtois',    country:'🇧🇪', club:'皇马', rating:94, meme:'身高1米99，站着不动就挡半个球门' },
    { id:2,  name:'阿利松',   nameEn:'Alisson',     country:'🇧🇷', club:'利物浦', rating:89, meme:'门将里最帅的，帅哥里扑救最好的' },
    { id:3,  name:'多纳鲁马', nameEn:'Donnarumma',  country:'🇮🇹', club:'巴黎',  rating:83, meme:'18岁逼退布冯，脸上写着人生赢家' },
    { id:4,  name:'奥纳纳',   nameEn:'Onana',       country:'🇨🇲', club:'曼联',  rating:78, meme:'有时世界级，有时世界未解之谜' },
  ],

  // ===== 第2轮：右后卫 RB =====
  RB: [
    { id:5,  name:'阿诺德',   nameEn:'Alexander-Arnold', country:'🏴󠁧󠁢󠁥󠁮󠁧󠁿', club:'皇马', rating:93, meme:'右脚传球堪比导弹精确制导' },
    { id:6,  name:'哈基米',   nameEn:'Hakimi',      country:'🇲🇦', club:'巴黎',  rating:88, meme:'速度快到连VAR都拍不清楚' },
    { id:7,  name:'沃克',     nameEn:'Walker',      country:'🏴󠁧󠁢󠁥󠁮󠁧󠁿', club:'曼城', rating:82, meme:'35岁还能跑赢姆巴佩的老妖' },
    { id:8,  name:'帕瓦尔',   nameEn:'Pavard',      country:'🇫🇷', club:'国米',  rating:77, meme:'世界杯决赛进过神仙球的男人' },
  ],

  // ===== 第3轮：中后卫 CB（第一组）=====
  CB1: [
    { id:9,  name:'迪亚斯',   nameEn:'Rúben Dias',  country:'🇵🇹', club:'曼城', rating:93, meme:'铲球像拥抱，紧紧不放手' },
    { id:10, name:'范戴克',   nameEn:'Van Dijk',    country:'🇳🇱', club:'利物浦', rating:88, meme:'你根本过不了我，不信你试试' },
    { id:11, name:'巴斯托尼', nameEn:'Bastoni',     country:'🇮🇹', club:'国米',  rating:82, meme:'防守稳如老狗，发型帅如偶像' },
    { id:12, name:'科纳特',   nameEn:'Konaté',      country:'🇫🇷', club:'利物浦', rating:77, meme:'身体素质外星级，一对一不讲道理' },
  ],

  // ===== 第4轮：中后卫 CB（第二组）=====
  CB2: [
    { id:13, name:'萨利巴',   nameEn:'Saliba',      country:'🇫🇷', club:'阿森纳', rating:92, meme:'看着憨厚，断球比切菜还利索' },
    { id:14, name:'阿劳霍',   nameEn:'Araújo',      country:'🇺🇾', club:'巴萨',  rating:87, meme:'硬度堪比诺坎普的水泥地' },
    { id:15, name:'金玟哉',   nameEn:'Kim Min-jae', country:'🇰🇷', club:'拜仁',  rating:81, meme:'亚洲墙，头球能把飞机顶下来' },
    { id:16, name:'格瓦迪奥尔',nameEn:'Gvardiol',   country:'🇭🇷', club:'曼城', rating:76, meme:'22岁就花了9000万，贵有贵的道理' },
  ],

  // ===== 第5轮：左后卫 LB =====
  LB: [
    { id:17, name:'阿方索',   nameEn:'A. Davies',   country:'🇨🇦', club:'拜仁', rating:92, meme:'百米速度碾压短跑选手的节奏' },
    { id:18, name:'门迪',     nameEn:'Mendy',       country:'🇫🇷', club:'皇马',  rating:87, meme:'左路坦克，拿球就是一个字：莽' },
    { id:19, name:'特奥',     nameEn:'Theo H.',     country:'🇫🇷', club:'米兰',  rating:81, meme:'后卫里最像前锋的存在' },
    { id:20, name:'库库雷利亚',nameEn:'Cucurella',   country:'🇪🇸', club:'切尔西', rating:76, meme:'那一头卷毛比他球技还有名' },
  ],

  // ===== 第6轮：后腰 CDM（第一组）=====
  CDM1: [
    { id:21, name:'罗德里',   nameEn:'Rodri',       country:'🇪🇸', club:'曼城', rating:94, meme:'金球先生，全世界最强节拍器' },
    { id:22, name:'赖斯',     nameEn:'Rice',        country:'🏴󠁧󠁢󠁥󠁮󠁧󠁿', club:'阿森纳', rating:89, meme:'中场绞肉机，优雅版坎特' },
    { id:23, name:'巴雷拉',   nameEn:'Barella',     country:'🇮🇹', club:'国米',  rating:83, meme:'跑动量全队第一，永动机本机' },
    { id:24, name:'帕利尼亚', nameEn:'Palhinha',    country:'🇵🇹', club:'拜仁',  rating:78, meme:'铲球和犯规之间，只差裁判的心情' },
  ],

  // ===== 第7轮：后腰 CDM（第二组）=====
  CDM2: [
    { id:25, name:'巴尔韦德', nameEn:'Valverde',    country:'🇺🇾', club:'皇马', rating:93, meme:'能攻能守，中场瑞士军刀' },
    { id:26, name:'卡马文加', nameEn:'Camavinga',   country:'🇫🇷', club:'皇马',  rating:87, meme:'17岁踢国家队，你17岁在干嘛？' },
    { id:27, name:'阿姆拉巴特',nameEn:'Amrabat',    country:'🇲🇦', club:'费内巴切', rating:81, meme:'世界杯一战封神的摩洛哥铁腰' },
    { id:28, name:'麦卡利斯特',nameEn:'Mac Allister',country:'🇦🇷', club:'利物浦', rating:76, meme:'安静得像影子，但抢断从不手软' },
  ],

  // ===== 第8轮：右边锋 RW =====
  RW: [
    { id:29, name:'萨拉赫',   nameEn:'Salah',       country:'🇪🇬', club:'利物浦', rating:94, meme:'内切射门永远同一招，你就是防不住' },
    { id:30, name:'萨卡',     nameEn:'Saka',        country:'🏴󠁧󠁢󠁥󠁮󠁧󠁿', club:'阿森纳', rating:89, meme:'左脚右脚都是惯用脚的六边形战士' },
    { id:31, name:'登贝莱',   nameEn:'Dembélé',     country:'🇫🇷', club:'巴黎',  rating:83, meme:'盘活对方整条防线，偶尔盘活自己' },
    { id:32, name:'拉菲尼亚', nameEn:'Raphinha',    country:'🇧🇷', club:'巴萨',  rating:78, meme:'巴萨开心果，带球像跳桑巴' },
  ],

  // ===== 第9轮：前腰 CAM =====
  CAM: [
    { id:33, name:'贝林厄姆', nameEn:'Bellingham',  country:'🏴󠁧󠁢󠁥󠁮󠁧󠁿', club:'皇马', rating:95, meme:'20岁征服伯纳乌，简历比你人生精彩' },
    { id:34, name:'德布劳内', nameEn:'De Bruyne',   country:'🇧🇪', club:'曼城',  rating:90, meme:'传球只有两种：助攻，和差点助攻' },
    { id:35, name:'穆西亚拉', nameEn:'Musiala',     country:'🇩🇪', club:'拜仁',  rating:84, meme:'过人像跳舞，后卫只能当观众' },
    { id:36, name:'佩德里',   nameEn:'Pedri',       country:'🇪🇸', club:'巴萨',  rating:79, meme:'哈维说他像自己，这评价够吹一辈子' },
  ],

  // ===== 第10轮：左边锋 LW =====
  LW: [
    { id:37, name:'维尼修斯', nameEn:'Vinícius Jr', country:'🇧🇷', club:'皇马', rating:95, meme:'过你就像过清晨的马路，随便遛' },
    { id:38, name:'莱奥',     nameEn:'Rafael Leão', country:'🇵🇹', club:'米兰',  rating:89, meme:'速度拉满但偶尔脑子没跟上脚步' },
    { id:39, name:'福登',     nameEn:'Foden',       country:'🏴󠁧󠁢󠁥󠁮󠁧󠁿', club:'曼城',  rating:83, meme:'瓜迪奥拉钦定的曼城太子爷' },
    { id:40, name:'迪亚斯',   nameEn:'Luis Díaz',   country:'🇨🇴', club:'利物浦', rating:78, meme:'快乐足球代言人，带球比过年还开心' },
  ],

  // ===== 第11轮：中锋 ST =====
  ST: [
    { id:41, name:'姆巴佩',   nameEn:'Mbappé',      country:'🇫🇷', club:'皇马', rating:96, meme:'速度堪比跑车，工资也是跑车级别' },
    { id:42, name:'哈兰德',   nameEn:'Haaland',     country:'🇳🇴', club:'曼城',  rating:94, meme:'进球机器，维京战神，地球装不下他' },
    { id:43, name:'劳塔罗',   nameEn:'Lautaro',     country:'🇦🇷', club:'国米',  rating:87, meme:'梅西的好搭档，小个子大能量' },
    { id:44, name:'努涅斯',   nameEn:'Núñez',       country:'🇺🇾', club:'利物浦', rating:80, meme:'要么世界波要么打飞机，没有中间值' },
  ],
};

// 羁绊规则
const CHEMISTRY = {
  // 同俱乐部：每对+3
  club: 3,
  // 同国籍：每对+2
  nation: 2,
};

module.exports = { ROUNDS_CONFIG, CARD_POOL, CHEMISTRY };
