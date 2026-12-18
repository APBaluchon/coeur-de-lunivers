import { ITEMS } from '../data/items.js?v=112';
import { BIOMES } from '../data/universe.js?v=112';

export const Atlas = {
  tex: {},

  mk(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  },

  init() {
    // 1. Richer Planetary Terrain Tiles for EVERY Biome (8 variations each)
    for (const biome of Object.values(BIOMES)) {
      const palettes = biome.groundPalettes;
      for (let v = 0; v < 8; v++) {
        const c = this.mk(32, 32);
        const g = c.getContext('2d');
        const p = palettes[v % 4];
        g.fillStyle = p[0];
        g.fillRect(0, 0, 32, 32);

        for (let i = 0; i < 28; i++) {
          const px = (v * 13 + i * 17) % 30;
          const py = (v * 9 + i * 23) % 30;
          const sz = (i % 5 === 0) ? 3 : 2;
          g.fillStyle = p[1 + (i % 3)];
          g.fillRect(px, py, sz, sz === 3 ? 2 : sz);
        }
        // Biome-specific surface detail
        if (biome.id === 'volcanic' && v % 3 === 0) {
          g.fillStyle = 'rgba(232, 104, 56, 0.32)';
          g.fillRect(6 + (v * 3) % 14, 10 + (v * 5) % 12, 6, 1.5);
        } else if (biome.id === 'cryo' && v % 2 === 0) {
          g.fillStyle = 'rgba(180, 232, 255, 0.14)';
          g.fillRect(4 + (v * 5) % 16, 6 + (v * 7) % 16, 7, 1.5);
        } else if (biome.id === 'threshold' && v % 3 === 0) {
          g.fillStyle = 'rgba(182, 128, 245, 0.2)';
          g.fillRect(8 + (v * 4) % 14, 8 + (v * 7) % 14, 3, 3);
        } else if (v % 2 === 0) {
          const rx = 5 + ((v * 7) % 18);
          const ry = 6 + ((v * 11) % 16);
          g.fillStyle = 'rgba(0,0,0,0.25)';
          g.fillRect(rx + 1, ry + 1, 4, 3);
          g.fillStyle = p[3];
          g.fillRect(rx, ry, 4, 2);
        }
        g.fillStyle = 'rgba(255,255,255,0.025)';
        g.fillRect(0, 0, 32, 1);
        g.fillRect(0, 0, 1, 32);
        g.fillStyle = 'rgba(0,0,0,0.16)';
        g.fillRect(0, 31, 32, 1);
        g.fillRect(31, 0, 1, 32);
        this.tex[`ground_${biome.id}_${v}`] = c;
        if (biome.id === 'temperate') this.tex['ground_' + v] = c;
      }
    }

    // 2. Bespoke Resource Deposit Sprites (distinct visual silhouette per resource!)
    const drawRockDeposit = (id, rocks, accent = null) => {
      const it = ITEMS[id];
      const c = this.mk(32, 32);
      const g = c.getContext('2d');
      // Soft dark ore bed halo
      g.fillStyle = 'rgba(10, 12, 16, 0.36)';
      g.beginPath();
      g.ellipse(16, 17, 13, 12, 0, 0, Math.PI * 2);
      g.fill();

      for (const [x, y, w, h] of rocks) {
        g.fillStyle = 'rgba(0,0,0,0.48)';
        g.fillRect(x + 1, y + 2, w, h);
        g.fillStyle = it.color;
        g.fillRect(x, y, w, h);
        g.fillStyle = it.hi;
        g.fillRect(x + 1, y + 1, Math.max(2, w - 3), 2);
        g.fillRect(x + 1, y + 1, 2, Math.max(2, h - 4));
        if (accent) {
          g.fillStyle = accent;
          g.fillRect(x + w - 3, y + h - 3, 2, 2);
        }
      }
      this.tex['ore_' + id] = c;
    };

    // Iron: heavy metallic ore chunks with dark steel shading
    drawRockDeposit('fe', [[3, 6, 10, 8], [15, 4, 11, 9], [6, 16, 11, 10], [18, 16, 10, 9], [11, 11, 9, 8]], '#687687');
    // Copper: warm reddish ore with subtle verdigris patina flecks
    drawRockDeposit('cu', [[4, 5, 9, 8], [16, 5, 10, 8], [5, 16, 11, 9], [18, 15, 9, 10], [12, 10, 8, 8]], '#5ea38c');
    // Coal: sharp glossy anthracite veins
    drawRockDeposit('c', [[4, 6, 9, 7], [15, 5, 11, 8], [6, 15, 10, 9], [17, 17, 10, 8], [11, 11, 8, 7]], '#26282e');
    // Titanium (Volcanic exclusive): bright silver-blue angular slabs
    drawRockDeposit('ti', [[4, 5, 11, 7], [16, 6, 11, 8], [5, 16, 12, 8], [18, 16, 9, 9], [11, 11, 9, 7]], '#6bb8e0');

    // Uranium (Cryo exclusive): luminous emerald-green radioactive crystals!
    {
      const it = ITEMS.u;
      const c = this.mk(32, 32);
      const g = c.getContext('2d');
      const glow = g.createRadialGradient(16, 16, 2, 16, 16, 14);
      glow.addColorStop(0, 'rgba(110, 224, 104, 0.42)');
      glow.addColorStop(1, 'rgba(110, 224, 104, 0)');
      g.fillStyle = glow;
      g.beginPath(); g.arc(16, 16, 14, 0, Math.PI * 2); g.fill();
      const shards = [
        [8, 25, 11, 6, 15, 25],
        [14, 26, 18, 4, 22, 26],
        [19, 24, 25, 11, 27, 24],
        [5, 23, 8, 12, 11, 23]
      ];
      for (const [x1, y1, tx, ty, x2, y2] of shards) {
        g.fillStyle = it.color;
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(tx, ty); g.lineTo(x2, y2); g.closePath(); g.fill();
        g.fillStyle = it.hi;
        g.beginPath(); g.moveTo(x1 + 1, y1 - 1); g.lineTo(tx, ty + 1); g.lineTo((x1 + x2) / 2, y2 - 1); g.closePath(); g.fill();
      }
      this.tex.ore_u = c;
    }

    // Silicon: crystalline quartz/silicon spires jutting diagonally
    {
      const it = ITEMS.si;
      const c = this.mk(32, 32);
      const g = c.getContext('2d');
      g.fillStyle = 'rgba(10, 12, 16, 0.34)';
      g.beginPath();
      g.ellipse(16, 19, 13, 9, 0, 0, Math.PI * 2);
      g.fill();
      const crystals = [
        [7, 24, 11, 8, 14, 24],
        [13, 25, 17, 4, 21, 25],
        [19, 24, 24, 10, 27, 24],
        [4, 22, 7, 12, 10, 22]
      ];
      for (const [x1, y1, tx, ty, x2, y2] of crystals) {
        g.fillStyle = it.color;
        g.beginPath();
        g.moveTo(x1, y1); g.lineTo(tx, ty); g.lineTo(x2, y2); g.closePath();
        g.fill();
        g.fillStyle = it.hi;
        g.beginPath();
        g.moveTo(x1 + 1, y1 - 1); g.lineTo(tx, ty + 1); g.lineTo((x1 + x2) / 2, y2 - 1); g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(20, 22, 28, 0.55)';
        g.lineWidth = 1;
        g.stroke();
      }
      this.tex.ore_si = c;
    }

    // Water (H2O): seamless layered water surface swatch with wave crests (preview icon)
    {
      const c = this.mk(32, 32);
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 0, 32);
      grad.addColorStop(0, '#2a7da3');
      grad.addColorStop(0.5, '#1c6082');
      grad.addColorStop(1, '#144966');
      g.fillStyle = grad;
      g.fillRect(0, 0, 32, 32);
      g.strokeStyle = 'rgba(175, 232, 255, 0.55)';
      g.lineWidth = 1.6;
      for (const [wy, ox] of [[8, 2], [17, 7], [25, 3]]) {
        g.beginPath();
        g.moveTo(ox, wy);
        g.quadraticCurveTo(ox + 5, wy - 2.2, ox + 10, wy);
        g.quadraticCurveTo(ox + 15, wy + 2.2, ox + 20, wy);
        g.stroke();
      }
      g.strokeStyle = 'rgba(124, 210, 245, 0.35)';
      g.lineWidth = 1;
      g.strokeRect(0.5, 0.5, 31, 31);
      this.tex.ore_h2o = c;
    }

    // Crude Oil (HC): viscous glossy bitumen basin swatch with iridescent sheen bands (preview icon)
    {
      const c = this.mk(32, 32);
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 32, 32);
      grad.addColorStop(0, '#1c1a24');
      grad.addColorStop(0.55, '#121118');
      grad.addColorStop(1, '#1b1826');
      g.fillStyle = grad;
      g.fillRect(0, 0, 32, 32);
      g.strokeStyle = 'rgba(136, 98, 188, 0.5)';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(3, 12);
      g.quadraticCurveTo(14, 7, 27, 13);
      g.stroke();
      g.strokeStyle = 'rgba(78, 160, 174, 0.45)';
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(5, 22);
      g.quadraticCurveTo(16, 26, 29, 20);
      g.stroke();
      g.strokeStyle = 'rgba(210, 195, 235, 0.22)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(8, 16);
      g.quadraticCurveTo(16, 14, 24, 17);
      g.stroke();
      this.tex.ore_oil = c;
    }

    // Exotic & Bio Ores (bio, plasma_ore, ether_ore, neutronium_ore)
    for (const exId of ['bio', 'plasma_ore', 'ether_ore', 'neutronium_ore']) {
      const it = ITEMS[exId];
      if (!it) continue;
      const c = this.mk(32, 32);
      const g = c.getContext('2d');
      const isBio = exId === 'bio';
      const nodes = [[10, 12, 6], [21, 10, 5], [16, 21, 7], [24, 22, 4.5], [8, 23, 4]];
      for (const [nx, ny, nr] of nodes) {
        g.fillStyle = it.color;
        g.beginPath();
        if (isBio) {
          g.ellipse(nx, ny, nr, nr * 0.72, 0.4, 0, Math.PI * 2);
        } else {
          g.moveTo(nx, ny - nr);
          g.lineTo(nx + nr * 0.75, ny);
          g.lineTo(nx, ny + nr);
          g.lineTo(nx - nr * 0.75, ny);
          g.closePath();
        }
        g.fill();
        g.fillStyle = it.hi;
        g.beginPath();
        g.arc(nx - nr * 0.22, ny - nr * 0.22, nr * 0.32, 0, Math.PI * 2);
        g.fill();
      }
      this.tex['ore_' + exId] = c;
    }

    // 3. Detailed 32x32 Graphical Dock & Inspector Icons
    const tierColors = {
      1: { bg: '#21252d', trim: '#b8c0cc', accent: '#edf1f7', badge: '#9aa4b2' },
      2: { bg: '#1b2833', trim: '#6cc0e8', accent: '#c9f0ff', badge: '#6cc0e8' },
      3: { bg: '#2e2518', trim: '#e0ab4f', accent: '#ffe1a6', badge: '#e0ab4f' },
      4: { bg: '#271b36', trim: '#c78cff', accent: '#f5e3ff', badge: '#c78cff' }
    };

    const mkFrame = (bg, trim, tier = 0, drawFn) => {
      const c = this.mk(32, 32);
      const g = c.getContext('2d');
      g.fillStyle = bg;
      g.fillRect(2, 2, 28, 28);
      // Top bevel highlight
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(3, 3, 26, 2);
      g.strokeStyle = trim;
      g.lineWidth = 1.5;
      g.strokeRect(2.5, 2.5, 27, 27);
      drawFn(g);
      if (tier >= 2) {
        for (let i = 0; i < tier; i++) {
          g.fillStyle = '#111317';
          g.fillRect(25 - i * 4, 4, 3, 4);
          g.fillStyle = trim;
          g.fillRect(26 - i * 4, 5, 1.5, 2.5);
        }
      }
      return c;
    };

    // Belts MK1-3
    for (const tier of [1, 2, 3]) {
      const tc = tierColors[tier];
      this.tex['icon_belt' + tier] = mkFrame(tc.bg, tc.trim, tier, g => {
        g.fillStyle = '#14161b';
        g.fillRect(4, 9, 24, 14);
        g.fillStyle = tc.trim;
        g.fillRect(4, 8, 24, 2);
        g.fillRect(4, 22, 24, 2);
        g.strokeStyle = tc.accent;
        g.lineWidth = 2;
        for (const x of [10, 17, 24]) {
          g.beginPath();
          g.moveTo(x - 4, 12); g.lineTo(x, 16); g.lineTo(x - 4, 20);
          g.stroke();
        }
      });
    }

    // Sorters MK1-3
    for (const tier of [1, 2, 3]) {
      const tc = tierColors[tier];
      this.tex['icon_sorter' + tier] = mkFrame(tc.bg, tc.trim, tier, g => {
        g.fillStyle = '#181b22';
        g.fillRect(5, 12, 22, 8);
        g.strokeStyle = tc.trim;
        g.lineWidth = 1.5;
        g.strokeRect(5.5, 12.5, 21, 7);
        g.fillStyle = '#6f7785';
        g.beginPath(); g.arc(8, 16, 2.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = tc.accent;
        g.beginPath(); g.arc(24, 16, 2.5, 0, Math.PI * 2); g.fill();
        g.beginPath();
        g.moveTo(14, 13); g.lineTo(19, 16); g.lineTo(14, 19);
        g.closePath();
        g.fill();
      });
    }

    // Miners MK1-4
    for (const tier of [1, 2, 3, 4]) {
      const tc = tierColors[tier];
      const key = tier === 1 ? 'icon_miner' : 'icon_miner' + tier;
      this.tex[key] = mkFrame(tc.bg, tc.trim, tier, g => {
        g.fillStyle = '#15181f';
        g.fillRect(6, 6, 20, 20);
        g.strokeStyle = tc.trim;
        g.lineWidth = 2;
        g.save();
        g.translate(16, 16);
        g.rotate(Math.PI / 4);
        g.strokeRect(-6, -6, 12, 12);
        g.restore();
        g.fillStyle = tc.accent;
        g.beginPath(); g.arc(16, 16, 3.2, 0, Math.PI * 2); g.fill();
      });
    }

    // Hydraulic Pumps MK1-4
    for (const tier of [1, 2, 3, 4]) {
      const tc = tierColors[tier];
      const key = tier === 1 ? 'icon_pump' : 'icon_pump' + tier;
      this.tex[key] = mkFrame('#182834', tier === 1 ? '#5cb3db' : tc.trim, tier, g => {
        // Side hydraulic intake/discharge pipes
        g.fillStyle = '#6c7c8c';
        g.fillRect(5, 13, 22, 6);
        g.fillStyle = '#9db4c7';
        g.fillRect(5, 14, 22, 2);
        // Central cylindrical pump housing
        g.fillStyle = '#11222e';
        g.beginPath(); g.arc(16, 16, 7.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = tier === 3 ? '#e0ab4f' : '#7cd2f5';
        g.lineWidth = 1.8;
        g.beginPath(); g.arc(16, 16, 7.2, 0, Math.PI * 2); g.stroke();
        // Impeller blades
        g.strokeStyle = '#bceeff';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(11.5, 16); g.lineTo(20.5, 16);
        g.moveTo(16, 11.5); g.lineTo(16, 20.5);
        g.stroke();
        g.fillStyle = '#4ea1c9';
        g.beginPath(); g.arc(16, 16, 2.4, 0, Math.PI * 2); g.fill();
      });
    }

    // Furnaces MK1-4
    for (const tier of [1, 2, 3, 4]) {
      const tc = tierColors[tier];
      const key = tier === 1 ? 'icon_furnace' : 'icon_furnace' + tier;
      this.tex[key] = mkFrame(tc.bg, tc.trim, tier, g => {
        g.fillStyle = '#17151a';
        g.fillRect(6, 6, 20, 20);
        const grad = g.createRadialGradient(16, 16, 1, 16, 16, 8);
        grad.addColorStop(0, '#fff2bd');
        grad.addColorStop(0.5, '#f09b42');
        grad.addColorStop(1, 'rgba(201, 78, 40, 0.1)');
        g.fillStyle = grad;
        g.beginPath(); g.arc(16, 16, 8, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#3e3a42';
        g.lineWidth = 1.5;
        g.strokeRect(6.5, 6.5, 19, 19);
      });
    }

    // Assemblers MK1-4
    for (const tier of [1, 2, 3, 4]) {
      const tc = tierColors[tier];
      const key = tier === 1 ? 'icon_assembler' : 'icon_assembler' + tier;
      this.tex[key] = mkFrame(tc.bg, tc.trim, tier, g => {
        g.fillStyle = '#14191e';
        g.fillRect(6, 6, 20, 20);
        g.strokeStyle = tc.trim;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(6, 16); g.lineTo(26, 16);
        g.moveTo(16, 6); g.lineTo(16, 26);
        g.stroke();
        g.fillStyle = tc.accent;
        g.fillRect(12, 12, 8, 8);
        g.fillStyle = '#14191e';
        g.fillRect(14, 14, 4, 4);
      });
    }

    // Chemical Plants MK1-4
    for (const tier of [1, 2, 3, 4]) {
      const tc = tierColors[tier];
      const key = tier === 1 ? 'icon_chemplant' : 'icon_chemplant' + tier;
      this.tex[key] = mkFrame('#172928', tier === 1 ? '#5ec9b0' : tc.trim, tier, g => {
        // Overhead steel transfer pipe
        g.strokeStyle = '#9db4c0';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(11, 9); g.lineTo(11, 7); g.lineTo(21, 7); g.lineTo(21, 9);
        g.stroke();
        // Twin glass reaction vats
        for (const [vx, col, hi] of [[7, '#58c9b5', '#b8fff2'], [17, '#64b8e6', '#c9f0ff']]) {
          g.fillStyle = '#101d1d';
          g.fillRect(vx, 9, 8, 16);
          g.fillStyle = col;
          g.fillRect(vx + 1, 14, 6, 10);
          g.fillStyle = hi;
          g.fillRect(vx + 1.5, 11, 1.5, 12);
          g.strokeStyle = '#90a6ad';
          g.lineWidth = 1;
          g.strokeRect(vx + 0.5, 9.5, 7, 15);
        }
      });
    }

    // Hub icon (for Inspector)
    this.tex.icon_hub = mkFrame('#1e2430', '#a8d8f0', 0, g => {
      g.strokeStyle = '#7cd2f5';
      g.lineWidth = 1.8;
      g.beginPath(); g.arc(16, 16, 8, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#d9f4ff';
      g.beginPath(); g.arc(16, 16, 3.5, 0, Math.PI * 2); g.fill();
    });

    // Splitter icon
    this.tex.icon_splitter = mkFrame('#202630', '#7ecbf2', 0, g => {
      g.fillStyle = '#141820';
      g.fillRect(5, 5, 22, 22);
      g.strokeStyle = '#7ecbf2';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(16, 25); g.lineTo(16, 8);
      g.moveTo(16, 17); g.lineTo(9, 11);
      g.moveTo(16, 17); g.lineTo(23, 11);
      g.stroke();
      g.fillStyle = '#e8f6ff';
      g.beginPath(); g.arc(16, 17, 2.4, 0, Math.PI * 2); g.fill();
    });

    // Bridge icon
    this.tex.icon_bridge = mkFrame('#21252d', '#b8c0cc', 0, g => {
      g.fillStyle = '#14161b';
      g.fillRect(3, 11, 26, 10);
      g.fillStyle = '#333945';
      g.fillRect(10, 3, 12, 26);
      g.strokeStyle = '#d8dee8';
      g.lineWidth = 1.5;
      g.strokeRect(10.5, 3.5, 11, 25);
    });

    // Pylon
    this.tex.icon_pylon = mkFrame('#1e212a', '#e0ab4f', 0, g => {
      g.strokeStyle = '#7c8496';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(9, 25); g.lineTo(16, 11); g.lineTo(23, 25);
      g.moveTo(11, 20); g.lineTo(21, 20);
      g.stroke();
      const grad = g.createRadialGradient(16, 10, 1, 16, 10, 6);
      grad.addColorStop(0, '#fff2b8');
      grad.addColorStop(0.55, '#e0ab4f');
      grad.addColorStop(1, 'rgba(224,171,79,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(16, 10, 6, 0, Math.PI * 2); g.fill();
    });

    // Wind Turbine
    this.tex.icon_wind = mkFrame('#1b2633', '#9be2f5', 0, g => {
      // Base pad & mast
      g.fillStyle = '#475466';
      g.fillRect(10, 24, 12, 3);
      g.fillStyle = '#cfd9e6';
      g.fillRect(15, 13, 2, 12);
      // 3 aerodynamic blades around hub (16, 13)
      g.save();
      g.translate(16, 13);
      g.strokeStyle = '#e8f6ff';
      g.lineWidth = 2;
      g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * 9, Math.sin(a) * 9);
        g.stroke();
      }
      g.fillStyle = '#7cd2f5';
      g.beginPath(); g.arc(0, 0, 2.4, 0, Math.PI * 2); g.fill();
      g.restore();
    });

    // Coal Generator
    this.tex.icon_coalgen = mkFrame('#252328', '#e0ab4f', 0, g => {
      g.fillStyle = '#17161a';
      g.fillRect(6, 6, 20, 20);
      g.strokeStyle = '#e0ab4f';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(9, 16); g.lineTo(23, 16);
      g.moveTo(16, 9); g.lineTo(16, 23);
      g.stroke();
      g.fillStyle = '#fff0b8';
      g.beginPath(); g.arc(16, 16, 3, 0, Math.PI * 2); g.fill();
    });

    // Solar Panel
    this.tex.icon_solar = mkFrame('#182a42', '#7cc0eb', 0, g => {
      g.fillStyle = '#1f4470';
      g.fillRect(5, 5, 22, 22);
      g.strokeStyle = '#9fd8fa';
      g.lineWidth = 1;
      for (const p of [11, 16, 21]) {
        g.beginPath();
        g.moveTo(5, p); g.lineTo(27, p);
        g.moveTo(p, 5); g.lineTo(p, 27);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.beginPath();
      g.moveTo(5, 5); g.lineTo(17, 5); g.lineTo(5, 17); g.closePath();
      g.fill();
    });

    // Accumulator icon
    this.tex.icon_accumulator = mkFrame('#1b2626', '#6be09a', 0, g => {
      g.fillStyle = '#13191c';
      g.fillRect(6, 7, 20, 19);
      g.fillStyle = '#7c8a96';
      g.fillRect(11, 4, 10, 3);
      for (let i = 0; i < 3; i++) {
        g.fillStyle = i === 0 ? '#6be09a' : i === 1 ? '#5bc896' : '#42a88c';
        g.fillRect(9, 20 - i * 5, 14, 3.5);
      }
      g.strokeStyle = '#9be8bc';
      g.lineWidth = 1.2;
      g.strokeRect(6.5, 7.5, 19, 18);
    });

    // Geothermal Plant
    this.tex.icon_geothermal = mkFrame('#2c1a18', '#f07b42', 0, g => {
      g.fillStyle = '#191112';
      g.fillRect(6, 6, 20, 20);
      const grad = g.createRadialGradient(16, 17, 2, 16, 17, 9);
      grad.addColorStop(0, '#fff2b0');
      grad.addColorStop(0.45, '#f27c38');
      grad.addColorStop(1, 'rgba(195, 52, 24, 0.1)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(16, 17, 9, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#c8c0c4';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(9, 23); g.lineTo(13, 9); g.lineTo(19, 9); g.lineTo(23, 23);
      g.stroke();
    });

    // Nuclear Reactor
    this.tex.icon_nuclear = mkFrame('#142622', '#64f2a8', 0, g => {
      g.fillStyle = '#101818';
      g.fillRect(5, 5, 22, 22);
      const grad = g.createRadialGradient(16, 16, 1, 16, 16, 9);
      grad.addColorStop(0, '#e6fff4');
      grad.addColorStop(0.45, '#5ef0a5');
      grad.addColorStop(1, 'rgba(38, 170, 120, 0.05)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(16, 16, 9, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#7cd2f5';
      g.lineWidth = 1.6;
      g.beginPath(); g.arc(16, 16, 7.5, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#101818';
      g.beginPath(); g.arc(16, 16, 2.2, 0, Math.PI * 2); g.fill();
    });

    // Radiator
    this.tex.icon_radiator = mkFrame('#1e242c', '#9fd8f5', 0, g => {
      for (let i = 0; i < 5; i++) {
        g.fillStyle = i % 2 === 0 ? '#a8b8c9' : '#738599';
        g.fillRect(6 + i * 4.5, 6, 2.5, 20);
      }
      g.fillStyle = '#cf8555';
      g.fillRect(5, 14.5, 22, 3);
    });

    // Dyson Receiver (golden-amber parabolic collector dish)
    this.tex.icon_dyson_receiver = mkFrame('#2a2116', '#f5c96b', 0, g => {
      g.strokeStyle = '#d9a441';
      g.lineWidth = 1.8;
      g.beginPath(); g.arc(16, 16, 10, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#fae19b';
      g.lineWidth = 1.4;
      g.beginPath(); g.arc(16, 16, 6.2, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#fff3c4';
      g.beginPath(); g.arc(16, 16, 3.2, 0, Math.PI * 2); g.fill();
    });

    // Beacon (Surcadencement / Amplification Tower)
    this.tex.icon_beacon = mkFrame('#1b2434', '#7cd2f5', 0, g => {
      g.strokeStyle = 'rgba(124, 210, 245, 0.55)';
      g.lineWidth = 1.4;
      g.beginPath(); g.arc(16, 16, 11, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#31425c';
      g.fillRect(10, 10, 12, 12);
      g.strokeStyle = '#7cd2f5';
      g.lineWidth = 1.6;
      g.strokeRect(10.5, 10.5, 11, 11);
      g.fillStyle = '#a8e6ff';
      g.beginPath(); g.arc(16, 16, 3.6, 0, Math.PI * 2); g.fill();
    });

    // Defense: Wall, Ballistic Turret, Laser Turret
    this.tex.icon_wall = mkFrame('#22262e', '#8e99ab', 0, g => {
      g.fillStyle = '#3b424f';
      g.fillRect(5, 7, 22, 18);
      g.strokeStyle = '#b4bfd0';
      g.lineWidth = 1.5;
      g.strokeRect(5.5, 7.5, 21, 17);
      g.fillStyle = '#252a33';
      g.fillRect(6, 15, 20, 2);
      g.fillRect(15, 8, 2, 7);
      g.fillRect(10, 17, 2, 7);
      g.fillRect(20, 17, 2, 7);
    });
    this.tex.icon_turret_gun = mkFrame('#2a231c', '#e0a34a', 0, g => {
      g.fillStyle = '#3a332b';
      g.beginPath(); g.arc(16, 17, 8, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#e0a34a';
      g.lineWidth = 1.5;
      g.stroke();
      g.fillStyle = '#d4dce6';
      g.fillRect(12, 5, 3, 12);
      g.fillRect(17, 5, 3, 12);
      g.fillStyle = '#ffd875';
      g.beginPath(); g.arc(16, 17, 3, 0, Math.PI * 2); g.fill();
    });
    this.tex.icon_turret_laser = mkFrame('#1b2233', '#66e6ff', 0, g => {
      g.fillStyle = '#25314a';
      g.beginPath(); g.arc(16, 17, 8, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#66e6ff';
      g.lineWidth = 1.6;
      g.stroke();
      g.strokeStyle = '#ff66c4';
      g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(16, 15); g.lineTo(16, 4); g.stroke();
      g.fillStyle = '#ccf8ff';
      g.beginPath(); g.arc(16, 17, 3.5, 0, Math.PI * 2); g.fill();
    });

    this.tex.icon_wall2 = mkFrame('#2a231c', '#f0a943', 2, g => {
      g.fillStyle = '#4c4239';
      g.fillRect(5, 7, 22, 18);
      g.strokeStyle = '#f0a943';
      g.lineWidth = 1.6;
      g.strokeRect(5.5, 7.5, 21, 17);
      g.fillStyle = '#241e19';
      g.fillRect(6, 15, 20, 2);
      g.fillStyle = '#ffd48a';
      g.fillRect(8, 10, 16, 2);
    });
    this.tex.icon_turret_cryo = mkFrame('#172b36', '#7ce8ff', 0, g => {
      g.fillStyle = '#1d3a4a';
      g.beginPath(); g.arc(16, 16, 9, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#7ce8ff';
      g.lineWidth = 1.6;
      g.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        g.beginPath(); g.moveTo(16, 16); g.lineTo(16 + Math.cos(a) * 8, 16 + Math.sin(a) * 8); g.stroke();
      }
      g.fillStyle = '#e0fbff';
      g.beginPath(); g.arc(16, 16, 3, 0, Math.PI * 2); g.fill();
    });
    this.tex.icon_turret_plasma = mkFrame('#2e1926', '#ff6b9d', 0, g => {
      g.fillStyle = '#3d2233';
      g.beginPath(); g.arc(16, 17, 8, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ff6b9d';
      g.lineWidth = 1.6;
      g.stroke();
      g.fillStyle = '#ff9c47';
      g.fillRect(13, 4, 6, 12);
      g.fillStyle = '#ffe6b8';
      g.beginPath(); g.arc(16, 6, 3.2, 0, Math.PI * 2); g.fill();
    });
    this.tex.icon_shield_gen = mkFrame('#162436', '#5ec9f2', 0, g => {
      g.fillStyle = 'rgba(94, 201, 242, 0.22)';
      g.beginPath(); g.arc(16, 16, 11, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#5ec9f2';
      g.lineWidth = 1.8;
      g.stroke();
      g.fillStyle = '#d6f5ff';
      g.beginPath(); g.arc(16, 16, 4, 0, Math.PI * 2); g.fill();
    });
    this.tex.icon_combat_hangar = mkFrame('#1b2530', '#6be09a', 0, g => {
      g.fillStyle = '#131a22';
      g.fillRect(5, 8, 22, 16);
      g.strokeStyle = '#6be09a';
      g.lineWidth = 1.4;
      g.strokeRect(5.5, 8.5, 21, 15);
      g.fillStyle = '#7cd2f5';
      g.beginPath(); g.moveTo(16, 10); g.lineTo(22, 21); g.lineTo(16, 18); g.lineTo(10, 21); g.closePath(); g.fill();
    });

    // Silo
    this.tex.icon_silo = mkFrame('#22262e', '#cfd6e0', 0, g => {
      g.fillStyle = '#363c47';
      g.fillRect(7, 6, 18, 20);
      g.strokeStyle = '#c2cad6';
      g.lineWidth = 1.5;
      g.strokeRect(7.5, 6.5, 17, 19);
      g.fillStyle = '#16191f';
      g.fillRect(10, 10, 12, 12);
      g.fillStyle = '#7cc0eb';
      g.fillRect(11, 15, 10, 6);
    });

    // Orbital Relay (Relais Orbital)
    this.tex.icon_orbital_hub = mkFrame('#1b2233', '#9e88f5', 0, g => {
      g.strokeStyle = '#7cd2f5';
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(16, 16, 9, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#c4a8ff';
      g.beginPath(); g.arc(16, 16, 5, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#edf6ff';
      g.beginPath(); g.arc(16, 16, 2.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#7cd2f5';
      g.fillRect(15, 4, 2, 5);
    });

    // Inspect & Decon
    this.tex.icon_inspect = mkFrame('#1e2128', '#d9e0ea', 0, g => {
      g.strokeStyle = '#edf1f7';
      g.lineWidth = 1.8;
      g.beginPath(); g.arc(14, 14, 6, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(19, 19); g.lineTo(25, 25); g.stroke();
    });

    this.tex.icon_decon = mkFrame('#2b1c1e', '#d96666', 0, g => {
      g.strokeStyle = '#f28585';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(9, 9); g.lineTo(23, 23);
      g.moveTo(23, 9); g.lineTo(9, 23);
      g.stroke();
    });
  }
};
