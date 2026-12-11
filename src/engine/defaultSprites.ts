import { SpriteAsset } from '../types/engine';

function renderPixelGrid(grid: string[], palette: Record<string, string>, scale = 1): string {
  if (typeof document === 'undefined') return '';
  const height = grid.length;
  const width = grid[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < height; y++) {
    const row = grid[y];
    for (let x = 0; x < width; x++) {
      const ch = row[x];
      const color = palette[ch];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }
  }
  return canvas.toDataURL('image/png');
}

export function createBuiltInSprites(): SpriteAsset[] {
  const heroPalette: Record<string, string> = {
    b: '#0f172a',
    c: '#478cbf',
    l: '#7dd3fc',
    d: '#1d4ed8',
    w: '#f8fafc',
    e: '#090d16',
    y: '#eab308',
    r: '#ef4444',
  };

  const heroFrame1 = [
    '....bbbbbbbb....',
    '...bllccccccb...',
    '..bllccccccccb..',
    '..bcwwwwwwwwcb..',
    '..bcwwewwwewcb..',
    '..bcwwewwwewcb..',
    '..bcwwwwwwwwcb..',
    '...bddddddddb...',
    '..bbrrrrrrrrbb..',
    '.bcbrryyyyrrbcb.',
    '.bcbccccccccbcb.',
    '..bbccccccccbb..',
    '...bddddddddb...',
    '...bddb..bddb...',
    '...bbbb..bbbb...',
    '................',
  ];

  const heroFrame2 = [
    '................',
    '....bbbbbbbb....',
    '...bllccccccb...',
    '..bllccccccccb..',
    '..bcwwwwwwwwcb..',
    '..bcwwewwwewcb..',
    '..bcwwewwwewcb..',
    '..bcwwwwwwwwcb..',
    '...bddddddddb...',
    '..bbrrrrrrrrbb..',
    '.bcbrryyyyrrbcb.',
    '..bbccccccccbb..',
    '...bddddddddb...',
    '..bddb....bddb..',
    '..bbbb....bbbb..',
    '................',
  ];

  const coinPalette: Record<string, string> = {
    b: '#78350f',
    o: '#d97706',
    y: '#facc15',
    w: '#fef9c3',
  };

  const coinFrame1 = [
    '.....bbbbbb.....',
    '...bboooooobb...',
    '..booyyyyyyoob..',
    '..boywwyyyyyob..',
    '.booywyoooyyyob.',
    '.booywyoyoyyyob.',
    '.booywyoyoyyyob.',
    '.booywyoyoyyyob.',
    '.booywyoyoyyyob.',
    '.booyyyoooyyyob.',
    '..boyyyyyyyyob..',
    '..booyyyyyyoob..',
    '...bboooooobb...',
    '.....bbbbbb.....',
    '................',
    '................',
  ];

  const coinFrame2 = [
    '......bbbb......',
    '.....boooob.....',
    '....boyyyoob....',
    '....boywyyob....',
    '....boywyyob....',
    '....boywyyob....',
    '....boywyyob....',
    '....boywyyob....',
    '....boywyyob....',
    '....boyyyyob....',
    '....boyyyoob....',
    '.....boooob.....',
    '......bbbb......',
    '................',
    '................',
    '................',
  ];

  const cratePalette: Record<string, string> = {
    d: '#451a03',
    m: '#92400e',
    l: '#d97706',
    h: '#fbbf24',
  };

  const crateFrame = [
    'dddddddddddddddd',
    'dhhhhhhhhhhhhhhd',
    'dhllllllllllllmd',
    'dhlmddddddddmlmd',
    'dhlmdhllllmdmlmd',
    'dhlmdlhllmmlmlmd',
    'dhlmdllhlmmlmlmd',
    'dhlmdlllhlmlmlmd',
    'dhlmdllhlmmlmlmd',
    'dhlmdlhllmmlmlmd',
    'dhlmdhllllmdmlmd',
    'dhlmddddddddmlmd',
    'dhmmmmmmmmmmmmmd',
    'dmmmmmmmmmmmmmmd',
    'dddddddddddddddd',
    'dddddddddddddddd',
  ];

  const tntPalette: Record<string, string> = {
    d: '#450a0a',
    r: '#dc2626',
    l: '#f87171',
    w: '#f8fafc',
    b: '#0f172a',
    y: '#facc15',
  };

  const tntFrame = [
    'dddddddddddddddd',
    'drrrrrrrrrrrrrrd',
    'drlrrrrrrrrrrlrd',
    'drrrrrrrrrrrrrrd',
    'dwwwwwwwwwwwwwwd',
    'dwbbbwwbbwbbbwwd',
    'dwwbwwwbbwwbwwwd',
    'dwwbwwbbbbwbwwwd',
    'dwwbwwbwwbwbwwwd',
    'dwwwwwwwwwwwwwwd',
    'drrrrrrrrrrrrrrd',
    'drryyyyyyyyyyrrd',
    'drrrrrrrrrrrrrrd',
    'drlrrrrrrrrrrlrd',
    'dddddddddddddddd',
    'dddddddddddddddd',
  ];

  const slimePalette: Record<string, string> = {
    b: '#064e3b',
    g: '#10b981',
    l: '#6ee7b7',
    w: '#ffffff',
    e: '#0f172a',
  };

  const slimeFrame1 = [
    '................',
    '................',
    '................',
    '.....bbbbbb.....',
    '...bbggggggbb...',
    '..bggllggggggb..',
    '.bggllggggggggb.',
    '.bggggggggggggb.',
    'bggwweggggwweggb',
    'bggwweggggwweggb',
    'bggggggggggggggb',
    'bggggggggggggggb',
    'bggggbbbbbbggggb',
    '.bbbbbbbbbbbbbb.',
    '................',
    '................',
  ];

  const slimeFrame2 = [
    '................',
    '................',
    '................',
    '................',
    '....bbbbbbbb....',
    '..bbggggggggbb..',
    '.bggllggggggggb.',
    'bggllggggggggggb',
    'bggwweggggwweggb',
    'bggwweggggwweggb',
    'bggggggggggggggb',
    'bggggggggggggggb',
    'bggggbbbbbbggggb',
    'bbbbbbbbbbbbbbbb',
    '................',
    '................',
  ];

  const enemyPalette: Record<string, string> = {
    b: '#450a0a',
    r: '#ef4444',
    l: '#fca5a5',
    w: '#ffffff',
    e: '#0f172a',
    y: '#facc15',
  };

  const enemyFrame1 = [
    '................',
    '....bbbbbbbb....',
    '..bbrrrrrrrrbb..',
    '.brrllrrrrrrrrb.',
    '.brrrrrrrrrrrrb.',
    'brryyrrrrrryyrrb',
    'brrwerrrrrwerrrb',
    'brrrrrrrrrrrrrrb',
    'brrrbbbbbbbbrrrb',
    'brrrbwwbwwbbrrrb',
    '.brrrrrrrrrrrrb.',
    '..bbrrbbbbrrbb..',
    '..brrb....brrb..',
    '..bbbb....bbbb..',
    '................',
    '................',
  ];

  const spikePalette: Record<string, string> = {
    b: '#1e293b',
    g: '#94a3b8',
    w: '#f1f5f9',
    r: '#ef4444',
  };

  const spikeFrame = [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '...b........b...',
    '..bwb......bwb..',
    '..bgb..b...bgb..',
    '.bggb.bwb.bggb..',
    '.bggb.bgb.bggb..',
    'bgggb.bggbbgggb.',
    'bgggbbggggbgggb.',
    'brrrbbbbbbbrrrb.',
    'bbbbbbbbbbbbbbbb',
    'bbbbbbbbbbbbbbbb',
  ];

  const flagPalette: Record<string, string> = {
    p: '#e2e8f0',
    d: '#64748b',
    g: '#22c55e',
    l: '#86efac',
    y: '#facc15',
  };

  const flagFrame1 = [
    '...yy...........',
    '...ppgggggg.....',
    '...ppggllgggg...',
    '...ppggggggggg..',
    '...ppggggggg....',
    '...ppgggg.......',
    '...pd...........',
    '...pd...........',
    '...pd...........',
    '...pd...........',
    '...pd...........',
    '...pd...........',
    '...pd...........',
    '..dddd..........',
    '.dddddd.........',
    '................',
  ];

  const flagFrame2 = [
    '...yy...........',
    '...ppgggg.......',
    '...ppggllggggg..',
    '...ppggggggggg..',
    '...ppggggggg....',
    '...ppgggggg.....',
    '...pd...........',
    '...pd...........',
    '...pd...........',
    '...pd...........',
    '...pd...........',
    '...pd...........',
    '...pd...........',
    '..dddd..........',
    '.dddddd.........',
    '................',
  ];

  const shipPalette: Record<string, string> = {
    b: '#0f172a',
    w: '#e2e8f0',
    c: '#38bdf8',
    r: '#f43f5e',
    o: '#fb923c',
  };

  const shipFrame = [
    '.......bb.......',
    '......bwwb......',
    '.....bwwwwb.....',
    '.....bwccwb.....',
    '....bwccccwb....',
    '....bwccccwb....',
    '...bwwwwwwwwb...',
    '..brbwwwwwwbrb..',
    '.brrbwwwwwwbrrb.',
    '.brbwwwwwwwwbrb.',
    'brbwwwwwwwwwwbrb',
    'bbbwwwbbbbwwwbbb',
    '..bboo....oobb..',
    '...bo......ob...',
    '................',
    '................',
  ];

  const orbPalette: Record<string, string> = {
    p: '#0284c7',
    m: '#38bdf8',
    w: '#f0f9ff',
  };

  const orbFrame = [
    '................',
    '.....pppppp.....',
    '...ppmmmmmmpp...',
    '..pmmmmmmmmmmp..',
    '..pmmwwwwmmmmp..',
    '.pmmwwwwwwmmmmp.',
    '.pmmwwwwwwmmmmp.',
    '.pmmwwwwwwmmmmp.',
    '.pmmmwwwwmmmmmp.',
    '..pmmmmmmmmmmp..',
    '..pmmmmmmmmmmp..',
    '...ppmmmmmmpp...',
    '.....pppppp.....',
    '................',
    '................',
    '................',
  ];

  const crownPalette: Record<string, string> = {
    b: '#713f12',
    y: '#facc15',
    h: '#fef08a',
    r: '#ef4444',
  };

  const crownFrame = [
    '................',
    '................',
    '................',
    '................',
    '..b....bb....b..',
    '.byb..byyb..byb.',
    '.byyb.byyb.byyb.',
    '.byyybbyybbyyyb.',
    '.byhyyyyyyyyhyb.',
    '.byyryyryyryyyb.',
    '.byyyyyyyyyyyyb.',
    '..bbbbbbbbbbbb..',
    '................',
    '................',
    '................',
    '................',
  ];

  const gemPalette: Record<string, string> = {
    b: '#164e63',
    c: '#06b6d4',
    l: '#67e8f9',
    w: '#ecfeff',
  };

  const gemFrame = [
    '................',
    '......bbbb......',
    '....bbllllbb....',
    '...bllwwwwllb...',
    '..bllwwccccllb..',
    '..blcccccccccb..',
    '...bccccccccb...',
    '....bccccccb....',
    '.....bccccb.....',
    '......bccb......',
    '.......bb.......',
    '................',
    '................',
    '................',
    '................',
    '................',
  ];

  const keyPalette: Record<string, string> = {
    b: '#713f12',
    y: '#eab308',
    h: '#fef08a',
  };

  const keyFrame = [
    '................',
    '....bbbbbb......',
    '...byhhhhbb.....',
    '..byybbbbyyb....',
    '..byb...bbyb....',
    '..byybbbbyyb....',
    '...bbyyyybb.....',
    '.....byyb.......',
    '.....byyb.......',
    '.....byybbb.....',
    '.....byyyyb.....',
    '.....byybbb.....',
    '.....byyyyb.....',
    '.....bbbbbb.....',
    '................',
    '................',
  ];

  const portalPalette: Record<string, string> = {
    d: '#3b0764',
    p: '#9333ea',
    c: '#38bdf8',
    w: '#f8fafc',
  };

  const portalFrame1 = [
    '....dddddddd....',
    '..ddppppppppdd..',
    '.dppccccccccppd.',
    '.dpccwwwwwwccpd.',
    'dppcwppccppwcppd',
    'dpcwpccccccpwcpd',
    'dpcwpcwwwwcpwcpd',
    'dpcwpcwwwwcpwcpd',
    'dpcwpccccccpwcpd',
    'dppcwppccppwcppd',
    '.dpccwwwwwwccpd.',
    '.dppccccccccppd.',
    '..ddppppppppdd..',
    '....dddddddd....',
    '................',
    '................',
  ];

  const portalFrame2 = [
    '....dddddddd....',
    '..ddccccccccdd..',
    '.dccppppppppccd.',
    '.dcpwwwwwwwwpcd.',
    'dccpwccppccwpccd',
    'dcpwcppppppwcpcd',
    'dcpwpcwwwwcpwpcd',
    'dcpwpcwwwwcpwpcd',
    'dcpwcppppppwcpcd',
    'dccpwccppccwpccd',
    '.dcpwwwwwwwwpcd.',
    '.dccppppppppccd.',
    '..ddccccccccdd..',
    '....dddddddd....',
    '................',
    '................',
  ];

  return [
    {
      id: 'spr_hero',
      name: 'Herói Pixel',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(heroFrame1, heroPalette), renderPixelGrid(heroFrame2, heroPalette)],
    },
    {
      id: 'spr_coin',
      name: 'Moeda Dourada',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(coinFrame1, coinPalette), renderPixelGrid(coinFrame2, coinPalette)],
    },
    {
      id: 'spr_crate',
      name: 'Caixa Madeira',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(crateFrame, cratePalette)],
    },
    {
      id: 'spr_tnt',
      name: 'Barril TNT',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(tntFrame, tntPalette)],
    },
    {
      id: 'spr_slime',
      name: 'Slime Mola',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(slimeFrame1, slimePalette), renderPixelGrid(slimeFrame2, slimePalette)],
    },
    {
      id: 'spr_enemy',
      name: 'Inimigo',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(enemyFrame1, enemyPalette)],
    },
    {
      id: 'spr_spikes',
      name: 'Espinhos',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(spikeFrame, spikePalette)],
    },
    {
      id: 'spr_flag',
      name: 'Bandeira Meta',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(flagFrame1, flagPalette), renderPixelGrid(flagFrame2, flagPalette)],
    },
    {
      id: 'spr_portal',
      name: 'Portal',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(portalFrame1, portalPalette), renderPixelGrid(portalFrame2, portalPalette)],
    },
    {
      id: 'spr_ship',
      name: 'Nave Espacial',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(shipFrame, shipPalette)],
    },
    {
      id: 'spr_orb',
      name: 'Orbe Energia',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(orbFrame, orbPalette)],
    },
    {
      id: 'spr_crown',
      name: 'Coroa',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(crownFrame, crownPalette)],
    },
    {
      id: 'spr_gem',
      name: 'Cristal',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(gemFrame, gemPalette)],
    },
    {
      id: 'spr_key',
      name: 'Chave Dourada',
      width: 16,
      height: 16,
      pixelated: true,
      frames: [renderPixelGrid(keyFrame, keyPalette)],
    },
  ];
}
