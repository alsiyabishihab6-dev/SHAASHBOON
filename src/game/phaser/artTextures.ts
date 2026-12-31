import Phaser from 'phaser';
import { CHARACTERS } from '../characters/characterRegistry';
import {
  drawMinecraftHeadPortrait2D,
  drawMinecraftUvComposite,
  isLegacyMinecraftSkinImg,
} from '../characters/minecraftSkinUtils';
import { WORLD_THEMES } from '../worlds/worldThemes';
import { WorldBiome } from '../types';

function makeCanvasTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, width, height);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, width, height);
  draw(ctx, width, height);
  tex.refresh();
}

/**
 * Generates high-detail painted cartoon 2D textures:
 * - Separate ground soil + grass caps (zero vertical tiling seams!)
 * - Beveled bricks, glowing ?-blocks, 3D pipes, lush trees & props flush to ground
 * - Detailed fierce monsters + colossal boss titan
 * - Orientation-corrected circular head cutouts for all 18 heroes
 */
export function ensureSharedGameTextures(scene: Phaser.Scene): void {
  makeCanvasTexture(scene, 'particle_glow', 32, 32, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  // Volumetric layered cloud
  makeCanvasTexture(scene, 'cloud_fluffy', 240, 108, (ctx) => {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.beginPath();
    ctx.roundRect(22, 66, 194, 28, 14);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    const blobs = [
      [56, 60, 30],
      [96, 44, 40],
      [142, 48, 34],
      [182, 62, 26],
      [30, 68, 22],
    ];
    for (const [bx, by, r] of blobs) {
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(92, 30, 22, 0, Math.PI * 2);
    ctx.fill();
  });

  // 3D-shaded Green Pipe flush to bottom
  makeCanvasTexture(scene, 'pipe_body', 80, 132, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#064e3b');
    grad.addColorStop(0.18, '#22c55e');
    grad.addColorStop(0.32, '#bbf7d0');
    grad.addColorStop(0.58, '#16a34a');
    grad.addColorStop(0.88, '#14532d');
    grad.addColorStop(1, '#022c22');
    ctx.fillStyle = grad;
    ctx.fillRect(8, 24, w - 16, h - 24);
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 24, w - 16, h - 24);

    // Pipe lip rim
    const rimGrad = ctx.createLinearGradient(0, 0, w, 0);
    rimGrad.addColorStop(0, '#064e3b');
    rimGrad.addColorStop(0.22, '#4ade80');
    rimGrad.addColorStop(0.36, '#dcfce7');
    rimGrad.addColorStop(0.68, '#16a34a');
    rimGrad.addColorStop(1, '#022c22');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.roundRect(1, 2, w - 2, 28, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(2, 44, 34, 0.5)';
    ctx.fillRect(10, 30, w - 20, 6);
  });

  // Rich Embossed Mystery ?-Block
  makeCanvasTexture(scene, 'block_mystery', 48, 48, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 48, 48);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.45, '#f59e0b');
    g.addColorStop(1, '#b45309');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(1, 1, 46, 46, 9);
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(4, 4, 40, 40, 6);
    ctx.stroke();

    ctx.fillStyle = '#fef9c3';
    for (const [rx, ry] of [
      [9, 9],
      [39, 9],
      [9, 39],
      [39, 39],
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#78350f';
    ctx.font = '900 30px Fredoka, Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 25, 27);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('?', 24, 25);
  });

  makeCanvasTexture(scene, 'block_used', 48, 48, (ctx) => {
    ctx.fillStyle = '#57534e';
    ctx.beginPath();
    ctx.roundRect(1, 1, 46, 46, 8);
    ctx.fill();
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#44403c';
    ctx.fillRect(8, 8, 32, 32);
  });

  // Beveled Masonry Brick Tile
  makeCanvasTexture(scene, 'tile_brick', 48, 48, (ctx) => {
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(0, 0, 48, 48);
    const drawBrick = (x: number, y: number, w: number, h: number) => {
      const bg = ctx.createLinearGradient(x, y, x, y + h);
      bg.addColorStop(0, '#f59e0b');
      bg.addColorStop(0.3, '#d97706');
      bg.addColorStop(1, '#9a3412');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 2, y + 1, w - 4, 3);
    };
    drawBrick(2, 2, 21, 19);
    drawBrick(25, 2, 21, 19);
    drawBrick(13, 25, 22, 21);
    drawBrick(0, 25, 11, 21);
    drawBrick(37, 25, 11, 21);
    ctx.strokeStyle = '#431407';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 46, 46);
  });

  // Bounce Spring Pad flush to bottom
  makeCanvasTexture(scene, 'spring_pad', 76, 26, (ctx) => {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(14, 14, 48, 12);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, 48, 12);

    const g = ctx.createLinearGradient(0, 0, 0, 16);
    g.addColorStop(0, '#fda4af');
    g.addColorStop(0.5, '#f43f5e');
    g.addColorStop(1, '#be123c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(2, 1, 72, 14, 7);
    ctx.fill();
    ctx.strokeStyle = '#881337';
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.fillRect(20, 4, 36, 4);
  });

  // Gleaming Gold Coin
  makeCanvasTexture(scene, 'item_coin', 36, 36, (ctx) => {
    const g = ctx.createRadialGradient(13, 12, 2, 18, 18, 16);
    g.addColorStop(0, '#fefce8');
    g.addColorStop(0.45, '#facc15');
    g.addColorStop(1, '#b45309');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(18, 18, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(18, 18, 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#92400e';
    ctx.fillRect(16, 11, 4, 14);
  });

  // Faceted Emerald Secret Gem
  makeCanvasTexture(scene, 'item_gem', 40, 40, (ctx) => {
    const g = ctx.createLinearGradient(0, 4, 40, 36);
    g.addColorStop(0, '#a7f3d0');
    g.addColorStop(0.5, '#10b981');
    g.addColorStop(1, '#065f46');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(20, 2);
    ctx.lineTo(36, 16);
    ctx.lineTo(20, 38);
    ctx.lineTo(4, 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ecfdf5';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.beginPath();
    ctx.moveTo(20, 4);
    ctx.lineTo(28, 16);
    ctx.lineTo(20, 22);
    ctx.lineTo(12, 16);
    ctx.closePath();
    ctx.fill();
  });

  // Razor Spikes flush to y = 26 bottom
  makeCanvasTexture(scene, 'hazard_spikes', 72, 26, (ctx) => {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 22, 72, 4);
    for (let i = 0; i < 3; i++) {
      const sx = i * 24;
      const g = ctx.createLinearGradient(sx, 0, sx + 24, 24);
      g.addColorStop(0, '#f8fafc');
      g.addColorStop(0.48, '#94a3b8');
      g.addColorStop(1, '#334155');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sx + 2, 25);
      ctx.lineTo(sx + 12, 1);
      ctx.lineTo(sx + 22, 25);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  });

  // Detailed Saw Blade
  makeCanvasTexture(scene, 'hazard_blade', 56, 56, (ctx) => {
    ctx.translate(28, 28);
    const g = ctx.createRadialGradient(0, 0, 6, 0, 0, 26);
    g.addColorStop(0, '#f8fafc');
    g.addColorStop(1, '#64748b');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const teeth = 12;
    for (let i = 0; i < teeth; i++) {
      const a1 = (i / teeth) * Math.PI * 2;
      const a2 = ((i + 0.5) / teeth) * Math.PI * 2;
      ctx.lineTo(Math.cos(a1) * 26, Math.sin(a1) * 26);
      ctx.lineTo(Math.cos(a2) * 17, Math.sin(a2) * 17);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // ── Upgraded Detailed Cartoon Monsters (Flush to Bottom Edge!) ──

  // 1. Horned Fang Beast (enemy_chili) — 64x66
  makeCanvasTexture(scene, 'enemy_chili', 64, 66, (ctx) => {
    // Sturdy clawed boots flush to y=65
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(10, 52, 18, 13, 5);
    ctx.roundRect(36, 52, 18, 13, 5);
    ctx.fill();
    ctx.stroke();

    // Muscular armored body
    const g = ctx.createRadialGradient(26, 30, 5, 32, 36, 26);
    g.addColorStop(0, '#fb7185');
    g.addColorStop(0.65, '#dc2626');
    g.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(9, 14, 46, 42, 18);
    ctx.fill();
    ctx.stroke();

    // Curved Ivory Horns
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.moveTo(15, 17);
    ctx.quadraticCurveTo(5, 4, 14, 2);
    ctx.quadraticCurveTo(21, 9, 23, 15);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(49, 17);
    ctx.quadraticCurveTo(59, 4, 50, 2);
    ctx.quadraticCurveTo(43, 9, 41, 15);
    ctx.fill();
    ctx.stroke();

    // Fierce Brow + Glowing Eyes
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(22, 30, 6, 5, 0.25, 0, Math.PI * 2);
    ctx.ellipse(42, 30, 6, 5, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(23, 30, 2.6, 0, Math.PI * 2);
    ctx.arc(41, 30, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Angry brows
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(14, 22);
    ctx.lineTo(28, 26);
    ctx.moveTo(50, 22);
    ctx.lineTo(36, 26);
    ctx.stroke();

    // Snarling Mouth with Sharp Fangs
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.roundRect(18, 39, 28, 10, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (const fx of [22, 32, 42]) {
      ctx.beginPath();
      ctx.moveTo(fx - 3, 49);
      ctx.lineTo(fx, 41);
      ctx.lineTo(fx + 3, 49);
      ctx.fill();
    }
  });

  // 2. Armored Spiky Juggernaut (enemy_roller) — 66x60
  makeCanvasTexture(scene, 'enemy_roller', 66, 60, (ctx) => {
    // Heavy wheels/treads flush to y=59
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(20, 49, 10, 0, Math.PI * 2);
    ctx.arc(46, 49, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Spiked metallic shell
    const g = ctx.createLinearGradient(10, 12, 56, 52);
    g.addColorStop(0, '#a855f7');
    g.addColorStop(0.55, '#6d28d9');
    g.addColorStop(1, '#3b0764');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(33, 35, 22, Math.PI, 0);
    ctx.lineTo(55, 48);
    ctx.lineTo(11, 48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Razor dorsal spikes
    ctx.fillStyle = '#fde047';
    for (const [sx, sy, ang] of [
      [14, 24, -0.8],
      [24, 14, -0.3],
      [33, 11, 0],
      [42, 14, 0.3],
      [52, 24, 0.8],
    ]) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-5, 6);
      ctx.lineTo(0, -10);
      ctx.lineTo(5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Glowing Crimson Visor
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(19, 30, 28, 10, 4);
    ctx.fill();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(26, 35, 3.5, 0, Math.PI * 2);
    ctx.arc(40, 35, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // 3. Winged Fire Gargoyle / Bat (enemy_flyer) — 78x58
  makeCanvasTexture(scene, 'enemy_flyer', 78, 58, (ctx) => {
    // Scalloped bat wings
    ctx.fillStyle = '#991b1b';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(28, 24);
    ctx.lineTo(4, 8);
    ctx.lineTo(8, 30);
    ctx.lineTo(18, 26);
    ctx.lineTo(24, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(50, 24);
    ctx.lineTo(74, 8);
    ctx.lineTo(70, 30);
    ctx.lineTo(60, 26);
    ctx.lineTo(54, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gargoyle body
    const g = ctx.createRadialGradient(39, 28, 4, 39, 32, 20);
    g.addColorStop(0, '#fb923c');
    g.addColorStop(0.7, '#ea580c');
    g.addColorStop(1, '#7c2d12');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(39, 32, 16, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pointed ears
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(27, 17);
    ctx.lineTo(22, 4);
    ctx.lineTo(34, 14);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(51, 17);
    ctx.lineTo(56, 4);
    ctx.lineTo(44, 14);
    ctx.fill();
    ctx.stroke();

    // Eyes + Fangs
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(33, 28, 4.5, 3.5, 0.25, 0, Math.PI * 2);
    ctx.ellipse(45, 28, 4.5, 3.5, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(33, 39);
    ctx.lineTo(35, 45);
    ctx.lineTo(37, 39);
    ctx.moveTo(41, 39);
    ctx.lineTo(43, 45);
    ctx.lineTo(45, 39);
    ctx.fill();
  });

  // 4. Shadow Demon Knight (enemy_shadow) — 70x78
  makeCanvasTexture(scene, 'enemy_shadow', 70, 78, (ctx) => {
    // Boots flush to y=77
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#312e81';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(14, 62, 16, 15, 4);
    ctx.roundRect(40, 62, 16, 15, 4);
    ctx.fill();
    ctx.stroke();

    // Spiked Cloak & Armor
    const g = ctx.createLinearGradient(12, 14, 58, 66);
    g.addColorStop(0, '#6366f1');
    g.addColorStop(0.5, '#312e81');
    g.addColorStop(1, '#0f172a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(12, 16, 46, 50, 14);
    ctx.fill();
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Crown Horns
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(16, 18);
    ctx.lineTo(6, 2);
    ctx.lineTo(25, 14);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(54, 18);
    ctx.lineTo(64, 2);
    ctx.lineTo(45, 14);
    ctx.fill();
    ctx.stroke();

    // Helmet Slit & Blazing Eyes
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.roundRect(19, 28, 32, 14, 5);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(27, 35, 5, 3, 0.25, 0, Math.PI * 2);
    ctx.ellipse(43, 35, 5, 3, -0.25, 0, Math.PI * 2);
    ctx.fill();
  });

  // 5. Colossal Boss Titan (boss_titan) — 132x148 (Online Raids & Mega Stage Bosses!)
  makeCanvasTexture(scene, 'boss_titan', 132, 148, (ctx) => {
    // Heavy armored legs flush to y=147
    ctx.fillStyle = '#1e1b4b';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(24, 114, 30, 33, 8);
    ctx.roundRect(78, 114, 30, 33, 8);
    ctx.fill();
    ctx.stroke();

    // Giant muscular shoulders & torso
    const g = ctx.createRadialGradient(66, 62, 10, 66, 72, 62);
    g.addColorStop(0, '#f43f5e');
    g.addColorStop(0.5, '#9f1239');
    g.addColorStop(1, '#312e81');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(18, 32, 96, 86, 28);
    ctx.fill();
    ctx.stroke();

    // Shoulder spikes
    ctx.fillStyle = '#fbbf24';
    for (const [sx, dir] of [
      [14, -1],
      [118, 1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(sx, 48);
      ctx.lineTo(sx + dir * 14, 22);
      ctx.lineTo(sx - dir * 10, 34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Glowing Chest Core
    const cg = ctx.createRadialGradient(66, 86, 2, 66, 86, 18);
    cg.addColorStop(0, '#fef9c3');
    cg.addColorStop(0.6, '#f97316');
    cg.addColorStop(1, '#7c2d12');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(66, 86, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crown Horns & Demon Head
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(34, 34);
    ctx.lineTo(18, 4);
    ctx.lineTo(48, 24);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(98, 34);
    ctx.lineTo(114, 4);
    ctx.lineTo(84, 24);
    ctx.fill();
    ctx.stroke();

    // Fierce Eyes & Fanged Jaw
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(34, 40, 64, 22, 7);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(50, 51, 8, 4.5, 0.2, 0, Math.PI * 2);
    ctx.ellipse(82, 51, 8, 4.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
  });

  // Smiling Cartoon Flower (Stem planted cleanly to bottom y=64!)
  makeCanvasTexture(scene, 'prop_flower', 48, 64, (ctx) => {
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(24, 28);
    ctx.lineTo(24, 64);
    ctx.stroke();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(14, 48, 9, 4.5, -0.45, 0, Math.PI * 2);
    ctx.ellipse(34, 44, 9, 4.5, 0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(24, 20, 18, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(24, 20, 12, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.fillRect(19, 16, 3, 6);
    ctx.fillRect(26, 16, 3, 6);
  });

  // Lush Tree (Trunk planted flush to bottom y=176!)
  makeCanvasTexture(scene, 'prop_tree', 136, 176, (ctx) => {
    const tg = ctx.createLinearGradient(50, 84, 86, 84);
    tg.addColorStop(0, '#451a03');
    tg.addColorStop(0.45, '#92400e');
    tg.addColorStop(1, '#451a03');
    ctx.fillStyle = tg;
    ctx.strokeStyle = '#271002';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(54, 84);
    ctx.lineTo(48, 176);
    ctx.lineTo(88, 176);
    ctx.lineTo(82, 84);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const puffs = [
      [68, 62, 46, '#14532d'],
      [36, 78, 32, '#15803d'],
      [100, 78, 32, '#15803d'],
      [68, 44, 38, '#16a34a'],
      [54, 34, 24, '#4ade80'],
    ] as const;
    for (const [cx, cy, r, col] of puffs) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Lush Berry Bush flush to y=52
  makeCanvasTexture(scene, 'prop_bush', 104, 52, (ctx) => {
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(28, 34, 19, 0, Math.PI * 2);
    ctx.arc(52, 24, 24, 0, Math.PI * 2);
    ctx.arc(76, 34, 19, 0, Math.PI * 2);
    ctx.fillRect(14, 34, 76, 18);
    ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(46, 18, 12, 0, Math.PI * 2);
    ctx.fill();
    // Little bright berries
    ctx.fillStyle = '#fb7185';
    for (const [bx, by] of [
      [30, 32],
      [54, 26],
      [74, 34],
    ]) {
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  makeCanvasTexture(scene, 'prop_crystal', 52, 72, (ctx) => {
    const g = ctx.createLinearGradient(10, 4, 42, 72);
    g.addColorStop(0, '#67e8f9');
    g.addColorStop(1, '#0891b2');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#ecfeff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(26, 2);
    ctx.lineTo(42, 34);
    ctx.lineTo(36, 72);
    ctx.lineTo(16, 72);
    ctx.lineTo(10, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  makeCanvasTexture(scene, 'prop_cactus', 66, 98, (ctx) => {
    ctx.fillStyle = '#16a34a';
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(24, 12, 18, 86, 8);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(6, 34, 18, 12, 6);
    ctx.roundRect(42, 26, 18, 12, 6);
    ctx.fill();
    ctx.stroke();
  });

  // Flaming Wall/Ground Torch flush to y=104
  makeCanvasTexture(scene, 'prop_torch', 44, 104, (ctx) => {
    ctx.fillStyle = '#451a03';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.fillRect(17, 38, 10, 66);
    ctx.strokeRect(17, 38, 10, 66);

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(10, 34);
    ctx.lineTo(34, 34);
    ctx.lineTo(29, 46);
    ctx.lineTo(15, 46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const fg = ctx.createRadialGradient(22, 22, 3, 22, 22, 18);
    fg.addColorStop(0, '#fef9c3');
    fg.addColorStop(0.55, '#f97316');
    fg.addColorStop(1, 'rgba(239,68,68,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(22, 2);
    ctx.quadraticCurveTo(36, 18, 30, 34);
    ctx.lineTo(14, 34);
    ctx.quadraticCurveTo(8, 18, 22, 2);
    ctx.fill();
  });

  // Checkpoint Flag flush to y=114
  makeCanvasTexture(scene, 'flag_checkpoint', 58, 114, (ctx) => {
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.fillRect(10, 8, 7, 106);
    ctx.strokeRect(10, 8, 7, 106);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(13.5, 8, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.moveTo(17, 16);
    ctx.lineTo(54, 33);
    ctx.lineTo(17, 50);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Goal Shrine flush to y=144
  makeCanvasTexture(scene, 'goal_shrine', 116, 144, (ctx) => {
    const pg = ctx.createLinearGradient(0, 18, 0, 144);
    pg.addColorStop(0, '#fde047');
    pg.addColorStop(1, '#b45309');
    ctx.fillStyle = pg;
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(14, 34, 20, 110, 6);
    ctx.roundRect(82, 34, 20, 110, 6);
    ctx.roundRect(6, 18, 104, 24, 10);
    ctx.fill();
    ctx.stroke();

    const g = ctx.createRadialGradient(58, 88, 4, 58, 88, 34);
    g.addColorStop(0, '#fef9c3');
    g.addColorStop(0.55, '#38bdf8');
    g.addColorStop(1, 'rgba(14,165,233,0.12)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(58, 88, 28, 46, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(58, 14, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
}

export type MonsterFamily = 'wild' | 'snow' | 'desert' | 'dark' | 'volcanic' | 'ocean' | 'sky';

export function getMonsterFamily(biome: WorldBiome): MonsterFamily {
  if (biome === 'snow') return 'snow';
  if (biome === 'desert') return 'desert';
  if (biome === 'caves' || biome === 'castles') return 'dark';
  if (biome === 'volcanic' || biome === 'fantasy') return 'volcanic';
  if (biome === 'ocean_abyss') return 'ocean';
  if (biome === 'sky_paradise') return 'sky';
  return 'wild';
}

export function getBiomeEnemyTexture(
  biome: WorldBiome,
  kind: 'chili_patrol' | 'spike_roller' | 'sky_pepper' | 'shadow_chaser',
  isBoss?: boolean
): string {
  const fam = getMonsterFamily(biome);
  if (fam === 'wild') {
    if (isBoss) return 'boss_titan';
    return kind === 'spike_roller'
      ? 'enemy_roller'
      : kind === 'sky_pepper'
      ? 'enemy_flyer'
      : kind === 'shadow_chaser'
      ? 'enemy_shadow'
      : 'enemy_chili';
  }
  if (isBoss) return `boss_titan_${fam}`;
  const suffix =
    kind === 'spike_roller'
      ? 'roller'
      : kind === 'sky_pepper'
      ? 'flyer'
      : kind === 'shadow_chaser'
      ? 'shadow'
      : 'chili';
  return `enemy_${fam}_${suffix}`;
}

/**
 * Generates genuinely distinct Biome Terrain (`soil_tile_<biome>`, `grass_cap_<biome>`, `ledge_tile_<biome>`)
 * PLUS Biome-Specific Monster & Boss art so Mountain/Snow, Desert, Caves/Castles, and Volcanic/Fantasy
 * worlds each feature unique flooring and monster designs!
 */
export function ensureBiomeTextures(scene: Phaser.Scene, biome: WorldBiome): void {
  const theme = WORLD_THEMES[biome];
  const soilKey = `soil_tile_${biome}`;
  const capKey = `grass_cap_${biome}`;
  const ledgeKey = `ledge_tile_${biome}`;

  makeCanvasTexture(scene, soilKey, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = theme.soilDark;
    ctx.fillRect(0, 0, w, h);

    if (biome === 'castles' || biome === 'desert') {
      // Carved masonry / sandstone blocks
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 3;
      ctx.fillStyle = theme.soilLight;
      for (let r = 0; r < 4; r++) {
        const y = r * 32;
        const offset = (r % 2) * 32;
        for (let c = -1; c < 3; c++) {
          ctx.fillRect(c * 64 + offset + 3, y + 3, 58, 26);
          ctx.strokeRect(c * 64 + offset, y, 64, 32);
        }
      }
    } else if (biome === 'volcanic') {
      // Glowing magma fissures across basalt rock
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, 32);
      ctx.lineTo(42, 54);
      ctx.lineTo(78, 36);
      ctx.lineTo(128, 62);
      ctx.moveTo(24, 128);
      ctx.lineTo(54, 88);
      ctx.lineTo(106, 108);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else if (biome === 'caves' || biome === 'fantasy' || biome === 'ocean_abyss') {
      // Glowing crystal / coral shards embedded in rock / abyss / cosmos
      ctx.fillStyle = biome === 'fantasy' ? '#e879f9' : biome === 'ocean_abyss' ? '#22d3ee' : '#38bdf8';
      for (const [cx, cy] of [
        [28, 34],
        [92, 58],
        [46, 98],
        [108, 106],
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 12);
        ctx.lineTo(cx + 8, cy);
        ctx.lineTo(cx, cy + 12);
        ctx.lineTo(cx - 8, cy);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Organic stones & strata
      ctx.fillStyle = theme.soilLight;
      for (const [sx, sy, rw, rh] of [
        [22, 24, 28, 15],
        [78, 42, 32, 16],
        [38, 76, 26, 14],
        [96, 98, 28, 16],
        [14, 108, 22, 12],
      ]) {
        ctx.beginPath();
        ctx.ellipse(sx, sy, rw / 2, rh / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (biome === 'snow') {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.28)';
        ctx.fillRect(0, 0, w, 12);
      }
    }
  });

  makeCanvasTexture(scene, capKey, 128, 38, (ctx, w) => {
    ctx.fillStyle = theme.grassRim;
    ctx.fillRect(0, 4, w, 22);
    ctx.fillStyle = theme.grassTop;
    ctx.fillRect(0, 0, w, 16);

    ctx.fillStyle = theme.grassRim;
    for (let x = 0; x < w; x += 16) {
      ctx.beginPath();
      if (biome === 'snow') {
        // Pointed hanging icicles!
        ctx.moveTo(x, 22);
        ctx.lineTo(x + 8, 36);
        ctx.lineTo(x + 16, 22);
      } else {
        ctx.arc(x + 8, 24, 8, 0, Math.PI);
      }
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(0, 2, w, 4);
  });

  makeCanvasTexture(scene, ledgeKey, 128, 34, (ctx, w, h) => {
    ctx.fillStyle = theme.soilDark;
    ctx.beginPath();
    ctx.roundRect(0, 4, w, h - 4, 10);
    ctx.fill();

    ctx.fillStyle = theme.grassRim;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, 18, 8);
    ctx.fill();

    ctx.fillStyle = theme.grassTop;
    ctx.beginPath();
    ctx.roundRect(2, 1, w - 4, 11, 6);
    ctx.fill();
  });

  // Generate Biome-Specific Monsters & Boss Variants
  const fam = getMonsterFamily(biome);
  if (fam === 'wild') return;

  const palette: Record<
    Exclude<MonsterFamily, 'wild'>,
    { body1: string; body2: string; horn: string; eye: string; boss1: string; boss2: string }
  > = {
    snow: {
      body1: '#e0f2fe',
      body2: '#0284c7',
      horn: '#38bdf8',
      eye: '#fde047',
      boss1: '#7dd3fc',
      boss2: '#1e3a8a',
    },
    desert: {
      body1: '#fde68a',
      body2: '#b45309',
      horn: '#fbbf24',
      eye: '#22d3ee',
      boss1: '#fbbf24',
      boss2: '#78350f',
    },
    dark: {
      body1: '#94a3b8',
      body2: '#312e81',
      horn: '#e11d48',
      eye: '#f43f5e',
      boss1: '#6366f1',
      boss2: '#0f172a',
    },
    volcanic: {
      body1: '#fb923c',
      body2: '#7f1d1d',
      horn: '#fde047',
      eye: '#fef08a',
      boss1: '#f97316',
      boss2: '#450a0a',
    },
    ocean: {
      body1: '#22d3ee',
      body2: '#0e7490',
      horn: '#fde047',
      eye: '#ecfeff',
      boss1: '#06b6d4',
      boss2: '#082f49',
    },
    sky: {
      body1: '#fef08a',
      body2: '#0284c7',
      horn: '#f59e0b',
      eye: '#ffffff',
      boss1: '#fbbf24',
      boss2: '#0369a1',
    },
  };
  const pal = palette[fam];

  // Biome Patrol Beast
  makeCanvasTexture(scene, `enemy_${fam}_chili`, 64, 66, (ctx) => {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(10, 52, 18, 13, 5);
    ctx.roundRect(36, 52, 18, 13, 5);
    ctx.fill();
    ctx.stroke();

    const g = ctx.createRadialGradient(26, 28, 5, 32, 36, 26);
    g.addColorStop(0, pal.body1);
    g.addColorStop(1, pal.body2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(9, 14, 46, 42, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.horn;
    ctx.beginPath();
    ctx.moveTo(15, 16);
    ctx.lineTo(8, 2);
    ctx.lineTo(24, 14);
    ctx.moveTo(49, 16);
    ctx.lineTo(56, 2);
    ctx.lineTo(40, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.eye;
    ctx.beginPath();
    ctx.arc(22, 30, 5, 0, Math.PI * 2);
    ctx.arc(42, 30, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(19, 41, 26, 8);
  });

  // Biome Roller / Golem
  makeCanvasTexture(scene, `enemy_${fam}_roller`, 66, 60, (ctx) => {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(20, 49, 10, 0, Math.PI * 2);
    ctx.arc(46, 49, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const g = ctx.createLinearGradient(10, 12, 56, 52);
    g.addColorStop(0, pal.body1);
    g.addColorStop(1, pal.body2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(33, 35, 22, Math.PI, 0);
    ctx.lineTo(55, 48);
    ctx.lineTo(11, 48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.horn;
    for (const sx of [16, 33, 50]) {
      ctx.beginPath();
      ctx.moveTo(sx - 6, 18);
      ctx.lineTo(sx, 4);
      ctx.lineTo(sx + 6, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = pal.eye;
    ctx.fillRect(21, 31, 24, 7);
  });

  // Biome Winged Flyer
  makeCanvasTexture(scene, `enemy_${fam}_flyer`, 78, 58, (ctx) => {
    ctx.fillStyle = pal.body2;
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(28, 24);
    ctx.lineTo(3, 8);
    ctx.lineTo(9, 32);
    ctx.lineTo(24, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(50, 24);
    ctx.lineTo(75, 8);
    ctx.lineTo(69, 32);
    ctx.lineTo(54, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.body1;
    ctx.beginPath();
    ctx.ellipse(39, 32, 16, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.eye;
    ctx.beginPath();
    ctx.arc(33, 28, 4, 0, Math.PI * 2);
    ctx.arc(45, 28, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Biome Shadow Guard
  makeCanvasTexture(scene, `enemy_${fam}_shadow`, 70, 78, (ctx) => {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(14, 62, 16, 15, 4);
    ctx.roundRect(40, 62, 16, 15, 4);
    ctx.fill();
    ctx.stroke();

    const g = ctx.createLinearGradient(12, 14, 58, 66);
    g.addColorStop(0, pal.body1);
    g.addColorStop(1, pal.body2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(12, 16, 46, 50, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.horn;
    ctx.beginPath();
    ctx.moveTo(16, 18);
    ctx.lineTo(6, 2);
    ctx.lineTo(25, 14);
    ctx.moveTo(54, 18);
    ctx.lineTo(64, 2);
    ctx.lineTo(45, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#020617';
    ctx.fillRect(19, 28, 32, 14);
    ctx.fillStyle = pal.eye;
    ctx.beginPath();
    ctx.arc(27, 35, 4.5, 0, Math.PI * 2);
    ctx.arc(43, 35, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Biome Boss Titan Variant
  makeCanvasTexture(scene, `boss_titan_${fam}`, 132, 148, (ctx) => {
    ctx.fillStyle = pal.boss2;
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(24, 114, 30, 33, 8);
    ctx.roundRect(78, 114, 30, 33, 8);
    ctx.fill();
    ctx.stroke();

    const g = ctx.createRadialGradient(66, 62, 10, 66, 72, 62);
    g.addColorStop(0, pal.boss1);
    g.addColorStop(1, pal.boss2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(18, 32, 96, 86, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.horn;
    ctx.beginPath();
    ctx.moveTo(34, 34);
    ctx.lineTo(14, 2);
    ctx.lineTo(48, 24);
    ctx.moveTo(98, 34);
    ctx.lineTo(118, 2);
    ctx.lineTo(84, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.eye;
    ctx.beginPath();
    ctx.arc(66, 86, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(34, 40, 64, 22, 7);
    ctx.fill();
    ctx.fillStyle = pal.eye;
    ctx.beginPath();
    ctx.arc(50, 51, 6, 0, Math.PI * 2);
    ctx.arc(82, 51, 6, 0, Math.PI * 2);
    ctx.fill();
  });
}


export function queueCharacterPortraits(scene: Phaser.Scene): void {
  for (const ch of CHARACTERS) {
    if (ch.avatarUrl.startsWith('data:')) continue;
    const rawKey = `raw_avatar_${ch.id}`;
    if (!scene.textures.exists(rawKey)) {
      scene.load.image(rawKey, ch.avatarUrl);
    }
  }
}

function makeNearestCanvasTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, width, height);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;
  draw(ctx, width, height);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function drawCroppedHeadCanvas(
  scene: Phaser.Scene,
  ch: import('../types').CharacterDef,
  srcImg: HTMLImageElement | HTMLCanvasElement
): void {
  const headKey = `head_${ch.id}`;
  if (scene.textures.exists(headKey)) return;
  if (!srcImg || !srcImg.width) return;

  if (ch.isMinecraftSkin) {
    const skinHex = `#${(Math.max(0, ch.skinColor) & 0xffffff).toString(16).padStart(6, '0')}`;
    const legacy = isLegacyMinecraftSkinImg(srcImg);

    // Crisp pixelated square Minecraft head
    makeNearestCanvasTexture(scene, headKey, 64, 64, (ctx) => {
      drawMinecraftHeadPortrait2D(
        ctx,
        srcImg,
        2,
        2,
        60,
        60,
        ch.faceNaturalDir === -1,
        skinHex
      );
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, 61, 61);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(3.5, 3.5, 57, 57);
    });

    // Crisp pixelated torso & limb parts for articulated 2D animation
    makeNearestCanvasTexture(scene, `mc_torso_${ch.id}`, 32, 48, (ctx) => {
      drawMinecraftUvComposite(
        ctx,
        srcImg,
        { base: { x: 20, y: 20, w: 8, h: 12 }, overlay: { x: 20, y: 36, w: 8, h: 12 } },
        0,
        0,
        32,
        48
      );
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 30, 46);
    });

    // Front Arm (Right Arm UV split into upper 6px + lower 6px)
    makeNearestCanvasTexture(scene, `mc_uarm_f_${ch.id}`, 16, 24, (ctx) => {
      drawMinecraftUvComposite(
        ctx,
        srcImg,
        { base: { x: 44, y: 20, w: 4, h: 6 }, overlay: { x: 44, y: 36, w: 4, h: 6 } },
        0,
        0,
        16,
        24
      );
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 14, 22);
    });
    makeNearestCanvasTexture(scene, `mc_larm_f_${ch.id}`, 16, 24, (ctx) => {
      drawMinecraftUvComposite(
        ctx,
        srcImg,
        { base: { x: 44, y: 26, w: 4, h: 6 }, overlay: { x: 44, y: 42, w: 4, h: 6 } },
        0,
        0,
        16,
        24
      );
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 14, 22);
    });

    // Back Arm (Left Arm UV or mirrored Right Arm)
    makeNearestCanvasTexture(scene, `mc_uarm_b_${ch.id}`, 16, 24, (ctx) => {
      drawMinecraftUvComposite(
        ctx,
        srcImg,
        legacy
          ? { base: { x: 44, y: 20, w: 4, h: 6 }, overlay: null, mirrorFromBase: true }
          : { base: { x: 36, y: 52, w: 4, h: 6 }, overlay: { x: 52, y: 52, w: 4, h: 6 } },
        0,
        0,
        16,
        24
      );
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 14, 22);
    });
    makeNearestCanvasTexture(scene, `mc_larm_b_${ch.id}`, 16, 24, (ctx) => {
      drawMinecraftUvComposite(
        ctx,
        srcImg,
        legacy
          ? { base: { x: 44, y: 26, w: 4, h: 6 }, overlay: null, mirrorFromBase: true }
          : { base: { x: 36, y: 58, w: 4, h: 6 }, overlay: { x: 52, y: 58, w: 4, h: 6 } },
        0,
        0,
        16,
        24
      );
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 14, 22);
    });

    // Front Leg (Right Leg UV split into thigh 6px + shin 6px)
    makeNearestCanvasTexture(scene, `mc_thigh_f_${ch.id}`, 16, 24, (ctx) => {
      drawMinecraftUvComposite(
        ctx,
        srcImg,
        { base: { x: 4, y: 20, w: 4, h: 6 }, overlay: { x: 4, y: 36, w: 4, h: 6 } },
        0,
        0,
        16,
        24
      );
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 14, 22);
    });
    makeNearestCanvasTexture(scene, `mc_shin_f_${ch.id}`, 16, 24, (ctx) => {
      drawMinecraftUvComposite(
        ctx,
        srcImg,
        { base: { x: 4, y: 26, w: 4, h: 6 }, overlay: { x: 4, y: 42, w: 4, h: 6 } },
        0,
        0,
        16,
        24
      );
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 14, 22);
    });

    // Back Leg (Left Leg UV or mirrored Right Leg)
    makeNearestCanvasTexture(scene, `mc_thigh_b_${ch.id}`, 16, 24, (ctx) => {
      drawMinecraftUvComposite(
        ctx,
        srcImg,
        legacy
          ? { base: { x: 4, y: 20, w: 4, h: 6 }, overlay: null, mirrorFromBase: true }
          : { base: { x: 20, y: 52, w: 4, h: 6 }, overlay: { x: 4, y: 52, w: 4, h: 6 } },
        0,
        0,
        16,
        24
      );
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 14, 22);
    });
    makeNearestCanvasTexture(scene, `mc_shin_b_${ch.id}`, 16, 24, (ctx) => {
      drawMinecraftUvComposite(
        ctx,
        srcImg,
        legacy
          ? { base: { x: 4, y: 26, w: 4, h: 6 }, overlay: null, mirrorFromBase: true }
          : { base: { x: 20, y: 58, w: 4, h: 6 }, overlay: { x: 4, y: 58, w: 4, h: 6 } },
        0,
        0,
        16,
        24
      );
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 14, 22);
    });

    return;
  }

  makeCanvasTexture(scene, headKey, 96, 96, (ctx) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(48, 48, 43, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    // If natural portrait looks left (-1), flip horizontally so all `head_*` textures face RIGHT (+1)!
    if (ch.faceNaturalDir === -1) {
      ctx.translate(96, 0);
      ctx.scale(-1, 1);
    }

    const sw = srcImg.width;
    const sh = srcImg.height;
    const sx = sw * ch.headCrop.sx;
    const sy = sh * ch.headCrop.sy;
    const cropW = sw * ch.headCrop.sw;
    const cropH = sh * ch.headCrop.sh;

    ctx.drawImage(srcImg, sx, sy, cropW, cropH, 3, 3, 90, 90);
    ctx.restore();

    // Crisp cartoon outline rim
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(48, 48, 43, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(48, 48, 40, -Math.PI * 0.82, -Math.PI * 0.18);
    ctx.stroke();
  });
}

export function ensureCharacterHeadTexture(
  scene: Phaser.Scene,
  ch: import('../types').CharacterDef,
  onReady?: () => void
): void {
  const headKey = `head_${ch.id}`;
  const torsoReady = !ch.isMinecraftSkin || scene.textures.exists(`mc_torso_${ch.id}`);
  if (scene.textures.exists(headKey) && torsoReady) return;

  const rawKey = `raw_avatar_${ch.id}`;
  if (scene.textures.exists(rawKey)) {
    const srcImg = scene.textures.get(rawKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    drawCroppedHeadCanvas(scene, ch, srcImg);
    onReady?.();
    return;
  }

  if (typeof Image !== 'undefined' && ch.avatarUrl) {
    const img = new Image();
    img.onload = () => {
      if (!scene.sys || !scene.sys.isActive()) return;
      drawCroppedHeadCanvas(scene, ch, img);
      onReady?.();
    };
    img.src = ch.avatarUrl;
  }
}

export function refreshCharacterHeadTexture(
  scene: Phaser.Scene,
  ch: import('../types').CharacterDef,
  onReady?: () => void
): void {
  const keysToClear = [
    `head_${ch.id}`,
    `raw_avatar_${ch.id}`,
    `mc_torso_${ch.id}`,
    `mc_uarm_f_${ch.id}`,
    `mc_larm_f_${ch.id}`,
    `mc_uarm_b_${ch.id}`,
    `mc_larm_b_${ch.id}`,
    `mc_thigh_f_${ch.id}`,
    `mc_shin_f_${ch.id}`,
    `mc_thigh_b_${ch.id}`,
    `mc_shin_b_${ch.id}`,
  ];
  for (const k of keysToClear) {
    if (scene.textures.exists(k)) {
      scene.textures.remove(k);
    }
  }
  ensureCharacterHeadTexture(scene, ch, onReady);
}

/**
 * Extracts crisp cropped head textures `head_<charId>` for all heroes (including custom heroes).
 * Automatically mirrors portraits whose natural facing direction is LEFT (`faceNaturalDir === -1`)
 * so that every head texture natively faces RIGHT (+1), matching movement flipping cleanly!
 */
export function buildCharacterHeadTextures(scene: Phaser.Scene): void {
  for (const ch of CHARACTERS) {
    ensureCharacterHeadTexture(scene, ch);
  }
}
