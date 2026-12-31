/* Count Binface: The Unfair Race to Westminster
   content.js - palettes, pixel sprites, level and boss data, music, copy */
(function () {
  'use strict';
  var CB = window.CB;
  var mk = CB.makeSprite;

  /* ======================================================= palettes ==== */
  /* Municipal greys for Binface. Each rival owns exactly one saturated hue,
     so the screen reads at a glance even when three of them are firing. */
  var PAL = {
    /* The bin is municipal dark green, the suit is blue-black: two near-dark
       tones that still separate from each other and from the night bank. */
    bin: {
      /* Galvanised steel, lit from one side: specular, light, mid, shadow.
         C/c are the long silver cape, e the little green lamp on his lug. */
      L: '#f2f6fb', S: '#c3ccd8', G: '#95a0ae', D: '#616b78',
      N: '#3a424d', n: '#222932',
      V: '#06090c', E: '#7fe0ff', e: '#86f09a',
      C: '#d2d9e2', c: '#8f98a6',
      B: '#242b38', b: '#141a24', W: '#e8ebf0',
      T: '#39445a', t: '#202738',
      R: '#c8323c', Y: '#e8c35a',
      H: '#c9a68a', K: '#0a0c10'
    },
    johnson: {
      Y: '#e8d27a', y: '#c4a94e',
      P: '#e8b89a', p: '#c4906f',
      N: '#2b3550', n: '#1c2338',
      W: '#e6e9ee', R: '#c0303a', K: '#0e1116'
    },
    sunak: {
      H: '#1a1a1f', h: '#3a3a44',
      P: '#c98e68', p: '#a06f4f',
      C: '#262b33', c: '#171a20',
      W: '#f0f2f5', G: '#d4a93c', K: '#0e1116'
    },
    farage: {
      I: '#c2cad3', i: '#79828d',
      M: '#8f98a3', m: '#5a626c',
      P: '#dba487', V: '#12151a',
      W: '#eef0f3', R: '#c8202c', K: '#15181d'
    },
    speaker: {
      B: '#16181d', b: '#2b2f38',
      W: '#e4e6ea', w: '#b4b8c0',
      P: '#d9ab8c', K: '#0e1116'
    }
  };
  CB.PAL = PAL;

  /* The one palette the whole game is graded against. */
  CB.C = {
    sky1: '#2a1e3c', sky2: '#52305a', sky3: '#9c5544',
    sodium: '#e8894a', sodiumDim: '#8c4f33',
    stone: '#6b6358', stoneDark: '#443f38', stoneLight: '#8f877a',
    water: '#1d3a52', waterLit: '#2f5a7a', waterFoam: '#8fc4dd',
    plank: '#a8763e', plankDark: '#6d4a24',
    ink: '#11131a', inkSoft: '#1b1f2a',
    paper: '#e8e4d8',
    meter: '#7fe0ff', meterDim: '#2a6b80',
    health: '#5fd16f', healthDim: '#2a5c33',
    chest: '#d4a93c', chestDim: '#5c4a1c',
    bench: '#2f5a3a', benchDark: '#1e3a26',
    wood: '#6b4a2a', woodDark: '#43301c',
    teletext: '#f0f0a0', teleBlue: '#2040c0', teleCyan: '#40d0d0',
    white: '#f2f4f7', grey: '#8b8f98', dim: '#4a4e58',
    warn: '#e8544a'
  };

  var BLANK9 = [
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................'
  ];

  /* ====================================================== Binface ===== */
  /* 32 x 54, drawn from photographs of the man rather than from a generic
     bin. He wears a galvanised steel dustbin, not a wheelie bin: a tapered
     cylinder, twenty pixels at the lip and fourteen at the base, lit down one
     side. The lid is a domed plate with a thin wire handle and a rim that
     overhangs by two; it comes off his head for the shield. The face is a
     letterbox visor set high under the lid, two pressed bosses above it,
     carry lugs at the sides with a green lamp on one, and a square grille low
     down. Under all that: a black high-collared uniform with gauntlets, and
     the long silver cape, which is what widens the shoulders. */

  var BIN_LID_ON = [
    '...............LL...............',
    '..............L..L..............',
    '..............L..L..............',
    '..........LLLLLLLLLLLL..........',
    '........SLLLLLLLLLLLLLLS........',
    '.......SGGGGGGGGGGGGGGGGS.......',
    '.....SLLLLLLLLLLLLLLLLLLLLS.....',
    '....LLLLLLLLLLLLLLLLLLLLLLLL....',
    '....SGGGGGGGGGGGGGGGGGGGGGGS....',
    '....NDDDDDDDDDDDDDDDDDDDDDDN....'
  ];

  /* lid off: the bin is open at the top, which is the shield pose */
  var BIN_LID_OFF = [
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '......SGGGGGGGGGGGGGGGGGGS......',
    '......SnnnnnnnnnnnnnnnnnnS......'
  ];

  var BIN_CRANIUM = [
    '......NLLLLLLLLLLLLLLLLLLN......',
    '......NGGGGGGGGGGGGGGGGGGN......',
    '......NDGLLDDSSSSSSDDSGGDN......',
    '......NDGLLDDSSSSSSDDSGGDN......',
    '.....eNDGLLLSSSSSSSSSSGGDNG.....',
    '.......NDVVVVVVVVVVVVVVDN.......',
    '.......NDVEEEEEEEEEEEEVDN.......',
    '.......NDVVVVVVVVVVVVVVDN.......',
    '.......NDGLLLSSSSSSSSGGDN.......',
    '.......NDGLLLSSSSSSSSGGDN.......',
    '........NDGLLLSSSSSSGGDN........',
    '........NDGLLLSSSSSSGGDN........',
    '........NDGLLDDDDDDSGGDN........',
    '........NDGLLDVVVVDSGGDN........',
    '........NDGLLDVVVVDSGGDN........',
    '.........NDGLDVVVVDGGDN.........',
    '.........NDGLDDDDDDGGDN.........',
    '.........NDGLLLSSSSGGDN.........',
    '.........NDGLLLSSSSGGDN.........',
    '.........NDDDDDDDDDDDDN.........'
  ];

  /* the visor at full glare, for the pledge */
  var BIN_CRANIUM_LIT = [
    '......NLLLLLLLLLLLLLLLLLLN......',
    '......NGGGGGGGGGGGGGGGGGGN......',
    '......NDGLLDDSSSSSSDDSGGDN......',
    '......NDGLLDDSSSSSSDDSGGDN......',
    '.....eNDGLLLSSSSSSSSSSGGDNG.....',
    '.......NDVEEEEEEEEEEEEVDN.......',
    '.......NDVEEEEEEEEEEEEVDN.......',
    '.......NDVEEEEEEEEEEEEVDN.......',
    '.......NDGLLLSSSSSSSSGGDN.......',
    '.......NDGLLLSSSSSSSSGGDN.......',
    '........NDGLLLSSSSSSGGDN........',
    '........NDGLLLSSSSSSGGDN........',
    '........NDGLLDDDDDDSGGDN........',
    '........NDGLLDVVVVDSGGDN........',
    '........NDGLLDVVVVDSGGDN........',
    '.........NDGLDVVVVDGGDN.........',
    '.........NDGLDDDDDDGGDN.........',
    '.........NDGLLLSSSSGGDN.........',
    '.........NDGLLLSSSSGGDN.........',
    '.........NDDDDDDDDDDDDN.........'
  ];

  /* A small body under all that, and the cape that widens the silhouette */
  var BIN_TORSO = [
    '...........GSSSSSSSSG...........',
    '.......cCbBbBBBBBBBBbBbCc.......',
    '......cCCbBbBBBBBBBBbBbCCc......',
    '.....cCCCbBbBRYRBBBBbBbCCCc.....',
    '.....cCCCKKbBRRRBBBBbKKCCCc.....',
    '.....cCCCKKbBBBBBBBBbKKCCCc.....',
    '.....cCCCKKbBBBWWBBBbKKCCCc.....',
    '.....cCCCbBbBBBWWBBBbBbCCCc.....',
    '....cCCCCbBbBBBBBBBBbBbCCCCc....',
    '....cCCCCbBbBBBBBBBBbBbCCCCc....',
    '....cCCCCbBbBBBBBBBBbBbCCCCc....',
    '...cCCCCCbBbBBBBBBBBbBbCCCCCc...',
    '...cCCCCCbBbBBBBBBBBbBbCCCCCc...'
  ];

  /* arms thrown wide */
  var BIN_TORSO_WIDE = [
    '...........GSSSSSSSSG...........',
    '.......cCbBbBBBBBBBBbBbCc.......',
    '......cCCbBbBBBBBBBBbBbCCc......',
    '.KKKKcCCCbBbBRYRBBBBbBbCCCcKKKK.',
    '.GKKKcCCCKKbBRRRBBBBbKKCCCcKKKG.',
    '.KKKKcCCCKKbBBBBBBBBbKKCCCcKKKK.',
    '.....cCCCKKbBBBWWBBBbKKCCCc.....',
    '.....cCCCbBbBBBWWBBBbBbCCCc.....',
    '....cCCCCbBbBBBBBBBBbBbCCCCc....',
    '....cCCCCbBbBBBBBBBBbBbCCCCc....',
    '....cCCCCbBbBBBBBBBBbBbCCCCc....',
    '...cCCCCCbBbBBBBBBBBbBbCCCCCc...',
    '...cCCCCCbBbBBBBBBBBbBbCCCCCc...'
  ];

  var LEGS_IDLE = [
    '.........TTTTTT..TTTTTT.........',
    '.........TTTTT....TTTTT.........',
    '..........TTTT....TTTT..........',
    '..........TTTT....TTTT..........',
    '..........TTTT....TTTT..........',
    '..........tTTT....TTTt..........',
    '..........tTTT....TTTt..........',
    '..........TTTT....TTTT..........',
    '.........KKKKK....KKKKK.........',
    '.........KKKKK....KKKKK.........',
    '.........KKKKK....KKKKK.........'
  ];

  var LEGS_RUN_A = [
    '........TTTTTT..TTTTTT..........',
    '.......TTTTTT.....TTTTT.........',
    '......TTTTT.........TTTTT.......',
    '.....TTTTT...........TTTT.......',
    '....TTTTT.............TTTT......',
    '....tTTT...............TTTt.....',
    '...tTTT................TTTt.....',
    '...TTTT................TTTT.....',
    '..KKKKK................KKKKK....',
    '..KKKKK................KKKKK....',
    '..KKKKK................KKKKK....'
  ];

  var LEGS_RUN_B = [
    '.........TTTTTT..TTTTTT.........',
    '..........TTTTT..TTTTTT.........',
    '..........TTTT....TTTTT.........',
    '...........TTT....TTTTT.........',
    '...........TTT.....TTTT.........',
    '..........tTTT.....TTTt.........',
    '.........tTTT......TTTt.........',
    '.........TTTT......TTTT.........',
    '........KKKKK.....KKKKK.........',
    '........KKKKK.....KKKKK.........',
    '........KKKKK.....KKKKK.........'
  ];

  var LEGS_JUMP = [
    '.........TTTTTT..TTTTTT.........',
    '........TTTTTT....TTTTTT........',
    '.......TTTTT........TTTTT.......',
    '......TTTTT..........TTTTT......',
    '......KKKKK..........KKKKK......',
    '......KKKKK..........KKKKK......',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................'
  ];

  /* folded down: the same bin over a body that has disappeared into itself */
  var TORSO_SQUAT = [
    '...........GSSSSSSSSG...........',
    '.....cCCCKKbBRYRBBBBbKKCCCc.....',
    '.....cCCCKKbBRRRBBBBbKKCCCc.....',
    '....cCCCCbBbBBBWWBBBbBbCCCCc....',
    '....cCCCCbBbBBBBBBBBbBbCCCCc....',
    '....cCCCCbBbBBBBBBBBbBbCCCCc....',
    '.....cCCCBBBBBBBBBBBBBBCCCc.....'
  ];

  var LEGS_SQUAT = [
    '......TTTTTT........TTTTTT......',
    '.....TTTTT............TTTTT.....',
    '....TTTTT..............TTTTT....',
    '....tTTT................TTTt....',
    '....TTTT................TTTT....',
    '...KKKKKK..............KKKKKK...',
    '...KKKKKK..............KKKKKK...',
    '...KKKKKK..............KKKKKK...'
  ];

  var BIN_IDLE = BIN_LID_ON.concat(BIN_CRANIUM, BIN_TORSO, LEGS_IDLE);
  var BIN_RUN_A = BIN_LID_ON.concat(BIN_CRANIUM, BIN_TORSO, LEGS_RUN_A);
  var BIN_RUN_B = BIN_LID_ON.concat(BIN_CRANIUM, BIN_TORSO, LEGS_RUN_B);
  var BIN_JUMP = BIN_LID_ON.concat(BIN_CRANIUM, BIN_TORSO, LEGS_JUMP);
  var BIN_SHIELD = BIN_LID_OFF.concat(BIN_CRANIUM, BIN_TORSO, LEGS_IDLE);
  var BIN_PLEDGE = BIN_LID_ON.concat(BIN_CRANIUM_LIT, BIN_TORSO_WIDE, LEGS_IDLE);
  /* bottom-aligned in the same 54-row frame, so his feet stay put */
  var BIN_CROUCH = BLANK9.concat(BIN_LID_ON, BIN_CRANIUM, TORSO_SQUAT, LEGS_SQUAT);

  /* The lid itself, held out as a shield: the one off his head. 30 x 14. */
  var BIN_LID = [
    '..............LL..............',
    '.............L..L.............',
    '.............L..L.............',
    '.........LLLLLLLLLLLL.........',
    '.......SLLLLLLLLLLLLLLS.......',
    '......SGGGGGGGGGGGGGGGGS......',
    '...SLLLLLLLLLLLLLLLLLLLLLLS...',
    '.SLLLLLLLLLLLLLLLLLLLLLLLLLLS.',
    'LLLLLLLLLLLLLLLLLLLLLLLLLLLLLL',
    'SSSSSSSSSSSSSSSSSSSSSSSSSSSSSS',
    'NGGGGGGGGGGGGGGGGGGGGGGGGGGGGN',
    '.NDDDDDDDDDDDDDDDDDDDDDDDDDDN.',
    '...DDDDDDDDDDDDDDDDDDDDDDDD...',
    '.......DDDDDDDDDDDDDDDD.......'
  ];

  /* ======================================================== rivals ==== */
  var JOHNSON = [
    '......YYYYYYYY......',
    '.....YYYYYYYYYY.....',
    '....YYYYYYYYYYYY....',
    '....YyYYYYYYYYyY....',
    '....YYYYYYYYYYYY....',
    '....YYPPPPPPPPYY....',
    '....YPPPPPPPPPPY....',
    '....PPKPPPPKPPPP....',
    '....PPPPPPPPPPPP....',
    '....pPPPPPPPPPPp....',
    '.....PPPPPPPPPP.....',
    '......pPPPPPPp......',
    '......WWWWWWWW......',
    '.....NWWRRRRWWN.....',
    '....NNWWRRRRWWNN....',
    '...NNNWWRRRRWWNNN...',
    '...NNNNWWRRWWNNNN...',
    '...nNNNNWWWWNNNNn...',
    '...nNNNNNNNNNNNNn...',
    '....NNNNNNNNNNNN....',
    '....NNNNNNNNNNNN....',
    '.....NNNN..NNNN.....',
    '.....nNNN..NNNn.....',
    '.....nNNN..NNNn.....',
    '....KKKKK..KKKKK....',
    '....KKKKK..KKKKK....'
  ];
  var SUNAK = [
    '......HHHHHHHH......',
    '.....HHHHHHHHHH.....',
    '.....HhhHHHHhhH.....',
    '.....HHHHHHHHHH.....',
    '......PPPPPPPP......',
    '......PPPPPPPP......',
    '......PKPPPPKP......',
    '......PPPPPPPP......',
    '......pPPPPPPp......',
    '.......PPPPPP.......',
    '.......pPPPPp.......',
    '.......WWWWWW.......',
    '......CWWWWWWC......',
    '.....CCWWGGWWCC.....',
    '....CCCWWGGWWCCC....',
    '....cCCCWWWWCCCc....',
    '....cCCCCWWCCCCc....',
    '....cCCCCCCCCCCc....',
    '.....CCCCCCCCCC.....',
    '.....CCCCCCCCCC.....',
    '.....CCCCCCCCCC.....',
    '.....CCCC..CCCC.....',
    '.....cCCC..CCCc.....',
    '.....cCCC..CCCc.....',
    '....KKKKK..KKKKK....',
    '....KKKKK..KKKKK....'
  ];
  var FARAGE = [
    '......IIIIIIII......',
    '.....IIIIIIIIII.....',
    '....IIIIIIIIIIII....',
    '....IiiIIIIIIiiI....',
    '....IIIIIIIIIIII....',
    '....IVVVVVVVVVVI....',
    '....IIIIIIIIIIII....',
    '....IiPPPPPPPPiI....',
    '....IiPPPPPPPPiI....',
    '.....IIIIIIIIII.....',
    '......MMMMMMMM......',
    '.....WWWWRRWWWW.....',
    '....WWWWWRRWWWWW....',
    '...MWWWWWRRWWWWWM...',
    '...MWRRRRRRRRRRWM...',
    '...MWRRRRRRRRRRWM...',
    '...mWWWWWRRWWWWWm...',
    '....WWWWWRRWWWWW....',
    '....WWWWWRRWWWWW....',
    '.....MMMMMMMMMM.....',
    '.....MMMM..MMMM.....',
    '.....mMMM..MMMm.....',
    '.....mMMM..MMMm.....',
    '.....mMMM..MMMm.....',
    '....KKKKK..KKKKK....',
    '....KKKKK..KKKKK....'
  ];
  var SPEAKER = [
    '.....WWWWWWWW.....',
    '....WWWWWWWWWW....',
    '....WWwWWWWwWW....',
    '....WWPPPPPPWW....',
    '....WWPPPPPPWW....',
    '....WwPKPPKPwW....',
    '....WWPPPPPPWW....',
    '....WWwPPPPwWW....',
    '.....WWWWWWWW.....',
    '......PPPPPP......',
    '.....WWWWWWWW.....',
    '....BBWWWWWWBB....',
    '...BBBWWWWWWBBB...',
    '...BBBBWWWWBBBB...',
    '...bBBBBWWBBBBb...',
    '...bBBBBBBBBBBb...',
    '..bBBBBBBBBBBBBb..',
    '..bBBBBBBBBBBBBb..',
    '..BBBBBBBBBBBBBB..',
    '..BBBBBBBBBBBBBB..',
    '.BBBBBBBBBBBBBBBB.',
    '.BBBBBBBBBBBBBBBB.',
    '.bBBBBBBBBBBBBBBb.',
    '.bBBBBBBBBBBBBBBb.',
    'BBBBBBBBBBBBBBBBBB',
    'BBBBBBBBBBBBBBBBBB',
    'bbBBBBBBBBBBBBBBbb',
    'bbbbbbbbbbbbbbbbbb'
  ];

  /* ======================================================= sprites ==== */
  var S = {};
  CB.S = S;
  CB.buildSprites = function () {
    S.binIdle = mk(BIN_IDLE, PAL.bin, 'bi');
    S.binRunA = mk(BIN_RUN_A, PAL.bin, 'bra');
    S.binRunB = mk(BIN_RUN_B, PAL.bin, 'brb');
    S.binJump = mk(BIN_JUMP, PAL.bin, 'bj');
    S.binCrouch = mk(BIN_CROUCH, PAL.bin, 'bc');
    S.binShield = mk(BIN_SHIELD, PAL.bin, 'bs');
    S.binPledge = mk(BIN_PLEDGE, PAL.bin, 'bp');
    S.lid = mk(BIN_LID, PAL.bin, 'lid');
    /* The rivals are pixel-doubled to 40x52 so they stand level with
       Binface's new 28x44 frame. */
    var dbl = CB.scaleSprite;
    S.johnson = dbl(mk(JOHNSON, PAL.johnson, 'bj1'), 2);
    S.sunak = dbl(mk(SUNAK, PAL.sunak, 'bs1'), 2);
    S.farage = dbl(mk(FARAGE, PAL.farage, 'bf1'), 2);
    S.speaker = dbl(mk(SPEAKER, PAL.speaker, 'sp1'), 2);
    S.flashBin = CB.tintSprite(S.binIdle, '#ffffff');
    S.flashJohnson = CB.tintSprite(S.johnson, '#ffffff');
    S.flashSunak = CB.tintSprite(S.sunak, '#ffffff');
    S.flashFarage = CB.tintSprite(S.farage, '#ffffff');
    S.bossOf = { johnson: S.johnson, sunak: S.sunak, farage: S.farage };
    S.flashOf = { johnson: S.flashJohnson, sunak: S.flashSunak, farage: S.flashFarage };
  };

  /* ========================================================= bosses === */
  /* Reflect value is tuned so every chest falls in about 27 clean parries.
     The absolute figures grow stage to stage; the work does not. */
  CB.BOSSES = [
    {
      id: 'johnson', name: 'BORIS JOHNSON',
      blurb: 'Disheveled classic-revival styling',
      chest: 4000000, reflect: 150000, hue: '#e8d27a', dim: '#8a7c3e',
      speed: 26, fireRate: 1.15,
      patterns: ['pie', 'pie', 'headline', 'pie', 'headline'],
      taunts: [
        'A footbridge? In THIS fiscal climate?',
        'Let me be absolutely clear. No.',
        'Sunlit uplands, old chap.',
        'I have a plan. It is somewhere.'
      ]
    },
    {
      id: 'sunak', name: 'RISHI SUNAK',
      blurb: 'Bespoke-suited technocrat',
      chest: 6500000, reflect: 240000, hue: '#d4a93c', dim: '#7a6222',
      speed: 34, fireRate: 0.85,
      patterns: ['cash', 'cash', 'envelope', 'cash', 'cash', 'envelope'],
      taunts: [
        'The numbers simply do not add up.',
        'I have modelled this outcome.',
        'We are deploying resource at pace.',
        'That is not a costed footbridge.'
      ]
    },
    {
      id: 'farage', name: 'NIGEL FARAGE',
      blurb: 'Extreme traditionalist crusader',
      chest: 9000000, reflect: 330000, hue: '#c8202c', dim: '#73161e',
      speed: 30, fireRate: 0.72,
      patterns: ['star', 'star', 'lance', 'star', 'star', 'star', 'lance'],
      taunts: [
        'You are not a serious candidate!',
        'The establishment fears the tabard.',
        'I have never lost an argument. Ever.',
        'This bridge is an affront to tradition.'
      ]
    }
  ];

  /* ========================================================= levels == */
  /* Ground chunks at the same y; every gap between them is water, and every
     gap is wider than a jump. That is the design: you build or you drown. */
  CB.LEVELS = [
    {
      id: 'thames', title: 'STAGE 1 - THE THAMES CHASE',
      sub: 'He is getting away on a boat. Of course he is.',
      w: 1180, groundY: 182, waterY: 196,
      ground: [[0, 176], [268, 436], [548, 700], [812, 1002], [1086, 1180]],
      platforms: [
        { x: 196, y: 130, w: 46, h: 8 },
        { x: 470, y: 118, w: 52, h: 8 },
        { x: 742, y: 126, w: 44, h: 8 },
        { x: 1024, y: 112, w: 48, h: 8 }
      ],
      anchors: [[110, 70], [340, 58], [620, 66], [900, 54], [1130, 62]],
      boxes: [[120, 168], [330, 168], [620, 168], [900, 168]],
      scene: 'river'
    },
    {
      id: 'city', title: 'STAGE 2 - THE SQUARE MILE',
      sub: 'The money leaves by the back door. Cut it off.',
      w: 1240, groundY: 182, waterY: 196,
      ground: [[0, 190], [292, 418], [520, 652], [756, 900], [1012, 1240]],
      platforms: [
        { x: 150, y: 142, w: 40, h: 8 },
        { x: 224, y: 104, w: 40, h: 8 },
        { x: 452, y: 132, w: 44, h: 8 },
        { x: 586, y: 96, w: 44, h: 8 },
        { x: 690, y: 134, w: 40, h: 8 },
        { x: 940, y: 110, w: 46, h: 8 },
        { x: 1090, y: 128, w: 50, h: 8 }
      ],
      anchors: [[120, 52], [360, 64], [600, 46], [850, 60], [1140, 54]],
      boxes: [[160, 168], [380, 168], [600, 168], [1060, 168]],
      scene: 'city'
    },
    {
      id: 'rally', title: 'STAGE 3 - THE RED WALL RALLY',
      sub: 'A marquee, a flag, and a great deal of shouting.',
      w: 1300, groundY: 182, waterY: 196,
      ground: [[0, 200], [310, 452], [566, 702], [820, 960], [1070, 1300]],
      platforms: [
        { x: 160, y: 136, w: 42, h: 8 },
        { x: 246, y: 100, w: 42, h: 8 },
        { x: 490, y: 120, w: 46, h: 8 },
        { x: 628, y: 92, w: 44, h: 8 },
        { x: 760, y: 130, w: 42, h: 8 },
        { x: 880, y: 104, w: 46, h: 8 },
        { x: 1006, y: 124, w: 44, h: 8 },
        { x: 1160, y: 98, w: 50, h: 8 }
      ],
      anchors: [[130, 48], [390, 60], [630, 44], [890, 56], [1200, 50]],
      boxes: [[140, 168], [400, 168], [640, 168], [1140, 168]],
      scene: 'rally'
    }
  ];

  /* ===================================================== pickups ===== */
  CB.PICKUPS = [
    { id: 'freddo', label: 'FREDDO', note: 'Health restored' },
    { id: 'ceefax', label: 'CEEFAX PAGE', note: 'Projectiles frozen' },
    { id: 'stamp', label: 'SECOND CLASS STAMP', note: 'It will arrive' },
    { id: 'deposit', label: 'LOST DEPOSIT', note: 'Extra life' },
    { id: 'rosette', label: 'ROSETTE', note: 'Double damage' },
    { id: 'wheelie', label: 'WHEELIE BIN DASH', note: 'Invincible, no steering' }
  ];
  /* The Freddo price rises with the stage. It is the only honest index
     in British public life. */
  CB.FREDDO_PRICE = ['10p', '25p', '50p', '\u00A31'];

  /* ===================================================== pledges ===== */
  CB.PLEDGES = [
    'FREDDOS CAPPED AT TEN PENCE',
    'CEEFAX RESTORED BY CHRISTMAS',
    'HORSE GUARDS PARADE RENAMED HORSE GUARDS CAR PARK',
    'THE SPEAKING CLOCK RENATIONALISED',
    'ALL DIVISIONS HELD ON CEEFAX PAGE 302',
    'LONDON BRIDGE RENAMED LONDON FOOTBRIDGE',
    'A STATUTORY RIGHT TO A SECOND-CLASS STAMP',
    'THE SHIPPING FORECAST EXTENDED TO CROYDON'
  ];

  /* ================================================== media blitz ==== */
  CB.SHOWS = [
    { name: 'THE REST IS SHOUTING', kind: 'PODCAST', host: 'Two men, one microphone, four hours' },
    { name: 'QUESTION HOUR', kind: 'TV PANEL', host: 'An audience in Dudley, and they have notes' },
    { name: 'THE LATE DIVISION', kind: 'TV PANEL', host: 'Broadcast after the watershed, regrettably' },
    { name: 'BINS AND BALLOTS', kind: 'PODCAST', host: 'Sponsored by a mattress company' }
  ];

  /* Lane 0 = QUIP, lane 1 = RETORT, lane 2 = ZINGER. */
  CB.LINES = {
    quip: [
      'My manifesto is fully costed. In Freddos.',
      'I have read the report. All of it. Twice.',
      'The bins go out Tuesday. That is a promise.',
      'I am the only candidate with a deposit receipt.',
      'Croydon deserves a tram museum. I have said this.',
      'My campaign bus is a bus. Just a bus.',
      'I decline to comment, at length.',
      'I have costed the footbridge. It is fine.'
    ],
    retort: [
      'OUDEN OIDA - I know nothing, and I say so.',
      'MEDEN AGAN - nothing in excess, including excess.',
      'GNOTHI SAUTON - know thyself, and then declare it.',
      'The classics are free at the library. Page 302.',
      'You quote Thucydides. I quote the bus timetable.',
      'I too can say a thing in Greek. Observe.',
      'That is Latin, and it was also wrong.'
    ],
    zinger: [
      'Your war chest is nine million. Mine is a bin.',
      'I have never lost an argument I did not start.',
      'You promised a bridge. I built four. Just now.',
      'My deposit is five hundred pounds. Yours is a donor.',
      'The establishment fears a man with a lid.',
      'I will cap the Freddo. You will cap nothing.',
      'That was a very long way of saying no.',
      'Second-class post: slow, but it arrives.'
    ]
  };
  CB.LANE_NAMES = ['QUIP', 'RETORT', 'ZINGER'];
  CB.LANE_KEYS = ['Z', 'X', 'C'];

  /* ======================================================== ballot ==== */
  CB.CANDIDATES = [
    { name: 'THE ESTABLISHMENT', party: 'Incumbent', col: '#5b6b8c' },
    { name: 'COUNT BINFACE', party: 'Independent Cosmic', col: '#d8dde3' },
    { name: 'A MAN WITH A CLIPBOARD', party: 'Residents Assn.', col: '#7a8c5b' },
    { name: 'NONE OF THE ABOVE', party: 'Spoilt Ballot', col: '#8b8f98' }
  ];
  CB.OFFICER_LINES = [
    'I, the returning officer for the',
    'constituency of Westminster Central,',
    'do hereby give notice that the number',
    'of votes recorded was as follows.'
  ];

  /* ========================================================= music ==== */
  /* 16-step patterns, MIDI note numbers, 0 = rest. drum: 1 kick, 2 hat,
     3 snare. */
  function T(o) { return o; }
  CB.MUSIC = {
    title: T({
      bpm: 112, lo: 0, leadType: 'square', fm: 0.3,
      lead: [69, 0, 76, 0, 74, 0, 72, 0, 69, 0, 72, 74, 76, 0, 0, 0],
      bass: [45, 0, 45, 0, 40, 0, 40, 0, 43, 0, 43, 0, 45, 0, 45, 0],
      drum: [1, 0, 2, 0, 3, 0, 2, 0, 1, 0, 2, 0, 3, 0, 2, 2]
    }),
    thames: T({
      bpm: 132, leadType: 'square', fm: 0.4,
      lead: [
        69, 72, 76, 72, 74, 0, 72, 69, 67, 0, 69, 72, 74, 0, 0, 0,
        69, 72, 76, 79, 76, 0, 74, 72, 71, 0, 72, 74, 69, 0, 0, 0
      ],
      bass: [45, 45, 0, 45, 40, 40, 0, 40, 43, 43, 0, 43, 45, 45, 0, 0],
      drum: [1, 0, 2, 0, 3, 0, 2, 1, 1, 0, 2, 0, 3, 0, 2, 2]
    }),
    city: T({
      bpm: 146, leadType: 'square', fm: 0.25, leadLen: 0.5,
      lead: [
        74, 74, 0, 74, 77, 0, 74, 0, 72, 72, 0, 72, 69, 0, 72, 0,
        74, 74, 0, 74, 81, 0, 79, 0, 77, 0, 74, 0, 72, 0, 0, 0
      ],
      bass: [38, 38, 38, 0, 38, 38, 0, 38, 36, 36, 36, 0, 36, 0, 36, 36],
      drum: [1, 2, 2, 0, 3, 2, 0, 2, 1, 2, 2, 0, 3, 2, 2, 2]
    }),
    /* Rule Britannia, a semitone wrong and never resolved. It climbs to the
       fifth and stops there, every bar, for as long as you can stand it. */
    rally: T({
      bpm: 126, leadType: 'sawtooth', fm: 0.5, leadLen: 0.8,
      lead: [
        66, 0, 73, 0, 71, 0, 69, 0, 71, 0, 73, 0, 73, 0, 0, 0,
        66, 0, 73, 0, 75, 0, 73, 0, 71, 0, 73, 0, 73, 0, 0, 0
      ],
      bass: [42, 0, 42, 42, 37, 0, 37, 37, 39, 0, 39, 39, 42, 42, 42, 0],
      drum: [1, 0, 3, 0, 1, 0, 3, 0, 1, 0, 3, 0, 1, 3, 1, 3]
    }),
    media: T({
      bpm: 120, leadType: 'triangle', fm: 0.2,
      lead: [
        72, 0, 75, 77, 0, 75, 72, 0, 70, 0, 72, 0, 67, 0, 0, 0,
        72, 0, 75, 77, 0, 79, 77, 0, 75, 0, 72, 0, 70, 0, 0, 0
      ],
      bass: [48, 0, 48, 0, 46, 0, 46, 0, 43, 0, 43, 0, 41, 0, 41, 0],
      drum: [1, 0, 2, 2, 3, 0, 2, 0, 1, 0, 2, 2, 3, 0, 2, 2]
    }),
    parliament: T({
      bpm: 100, leadType: 'sawtooth', fm: 0.7, leadLen: 1.2,
      lead: [
        57, 0, 0, 0, 58, 0, 0, 0, 60, 0, 0, 0, 58, 0, 0, 0,
        57, 0, 0, 0, 56, 0, 0, 0, 53, 0, 0, 0, 0, 0, 0, 0
      ],
      bass: [33, 0, 33, 0, 33, 0, 34, 0, 36, 0, 36, 0, 34, 0, 33, 0],
      drum: [1, 0, 0, 0, 3, 0, 0, 2, 1, 0, 0, 0, 3, 0, 2, 0]
    }),
    ballot: T({
      bpm: 76, leadType: 'triangle', fm: 0.15, leadLen: 1.4,
      lead: [
        64, 0, 0, 0, 0, 0, 0, 0, 62, 0, 0, 0, 0, 0, 0, 0,
        60, 0, 0, 0, 0, 0, 0, 0, 59, 0, 0, 0, 0, 0, 0, 0
      ],
      bass: [40, 0, 0, 0, 40, 0, 0, 0, 38, 0, 0, 0, 38, 0, 0, 0],
      drum: [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0]
    })
  };
})();
