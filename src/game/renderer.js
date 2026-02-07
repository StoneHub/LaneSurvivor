import { GAME_CONFIG } from '../config.js';
import { POWER_UP_DEFS } from '../config/powerups.js';

const POWER_UP_MAP = POWER_UP_DEFS.reduce((map, def) => {
  map[def.id] = def;
  return map;
}, {});

export class Renderer {
  constructor(context, canvasMetrics) {
    this.ctx = context;
    this.metrics = canvasMetrics;
    this.offset = { x: 0, y: 0 };

    // Starfield - persistent background stars
    this.stars = [];
    for (let i = 0; i < 80; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        size: 0.5 + Math.random() * 1.5,
        speed: 0.01 + Math.random() * 0.03,
        brightness: 0.2 + Math.random() * 0.5,
      });
    }
  }

  setMetrics(metrics) {
    this.metrics = metrics;
  }

  beginFrame(offset = { x: 0, y: 0 }) {
    const { ctx, metrics } = this;
    this.offset = offset;
    ctx.save();
    this.clear();
    ctx.translate(offset.x * metrics.scale, offset.y * metrics.scale);
  }

  endFrame() {
    this.drawPostProcessing();
    this.ctx.restore();
    this.offset = { x: 0, y: 0 };
  }

  clear() {
    const { ctx, metrics } = this;
    // Deep space gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, metrics.pixelHeight);
    gradient.addColorStop(0, '#020410');
    gradient.addColorStop(0.5, '#040818');
    gradient.addColorStop(1, '#020410');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, metrics.pixelWidth, metrics.pixelHeight);

    // Draw starfield
    this.drawStarfield();
  }

  drawStarfield() {
    const { ctx, metrics } = this;
    const time = Date.now() * 0.001;

    ctx.save();
    this.stars.forEach((star) => {
      // Slow downward drift
      star.y += star.speed * 0.002;
      if (star.y > 1) star.y -= 1;

      const x = star.x * metrics.pixelWidth;
      const y = star.y * metrics.pixelHeight;
      const twinkle = star.brightness * (0.7 + 0.3 * Math.sin(time * 2 + star.x * 100));

      ctx.globalAlpha = twinkle;
      ctx.fillStyle = '#c0d8ff';
      ctx.fillRect(x, y, star.size, star.size);
    });
    ctx.restore();
  }

  drawLanes() {
    const { ctx, metrics } = this;
    const top = metrics.topY;
    const bottom = metrics.bottomY;
    const time = Date.now() * 0.001;

    // Subtle lane fill gradient
    for (let lane = 0; lane < GAME_CONFIG.lanes; lane++) {
      const x = metrics.offsetX + metrics.laneX(lane) * metrics.scale;
      const w = GAME_CONFIG.laneWidth * metrics.scale;

      ctx.fillStyle = lane % 2 === 0
        ? 'rgba(0, 240, 255, 0.012)'
        : 'rgba(255, 45, 149, 0.008)';
      ctx.fillRect(x, top, w, bottom - top);
    }

    // Neon lane dividers
    for (let lane = 0; lane <= GAME_CONFIG.lanes; lane++) {
      const x = metrics.offsetX + metrics.laneX(lane) * metrics.scale;

      // Glow layer
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
      ctx.lineWidth = 4 * metrics.scale;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 8 * metrics.scale;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.stroke();
      ctx.restore();

      // Crisp center line
      ctx.strokeStyle = `rgba(0, 240, 255, ${0.12 + 0.04 * Math.sin(time * 2 + lane)})`;
      ctx.lineWidth = Math.max(1, metrics.scale * 0.5);
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.stroke();
    }

    // Top and bottom border glow
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.15)';
    ctx.lineWidth = 2 * metrics.scale;
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 12 * metrics.scale;
    const leftX = metrics.offsetX + metrics.laneX(0) * metrics.scale;
    const rightX = metrics.offsetX + metrics.laneX(GAME_CONFIG.lanes) * metrics.scale;

    ctx.beginPath();
    ctx.moveTo(leftX, top);
    ctx.lineTo(rightX, top);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(leftX, bottom);
    ctx.lineTo(rightX, bottom);
    ctx.stroke();
    ctx.restore();
  }

  drawPlayer(player) {
    const { ctx, metrics } = this;
    if (player.invulnerable && Math.floor(Date.now() / 100) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    const width = GAME_CONFIG.player.width * metrics.scale;
    const height = GAME_CONFIG.player.height * metrics.scale;
    const x =
      metrics.offsetX +
      metrics.laneCenter(player.lane, player.laneProgress) * metrics.scale -
      width / 2;
    const y = metrics.topY + player.y * metrics.scale;

    // Draw upgrade visual effects BEFORE the player body
    this.drawUpgradeEffectsBackground(player, x, y, width, height);

    // Neon glow underneath
    ctx.save();
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 16 * metrics.scale;

    // Draw base player with neon gradient
    const gradient = ctx.createLinearGradient(x, y, x, y + height);
    gradient.addColorStop(0, '#00f0ff');
    gradient.addColorStop(0.4, '#0088cc');
    gradient.addColorStop(1, '#004466');
    ctx.fillStyle = gradient;
    roundRect(ctx, x, y, width, height, 4 * metrics.scale);
    ctx.fill();

    // Inner highlight
    const innerGrad = ctx.createLinearGradient(x, y, x + width, y);
    innerGrad.addColorStop(0, 'rgba(255,255,255,0.15)');
    innerGrad.addColorStop(0.5, 'rgba(255,255,255,0.05)');
    innerGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = innerGrad;
    roundRect(ctx, x + 2, y + 2, width - 4, height / 3, 3 * metrics.scale);
    ctx.fill();

    ctx.restore();

    // Draw upgrade visual effects ON TOP of the player body
    this.drawUpgradeEffectsForeground(player, x, y, width, height);

    ctx.globalAlpha = 1;
  }

  drawUpgradeEffectsBackground(player, x, y, width, height) {
    if (!player.upgrades) return;
    const { ctx, metrics } = this;

    // Bullet Speed - Thruster flames at the bottom
    if (player.upgrades.bulletSpeed > 0) {
      const prestige = Math.floor(player.upgrades.bulletSpeed / 3);
      const flameIntensity = 1 + prestige * 0.3;
      const flameHeight = 15 * metrics.scale * flameIntensity;
      const centerX = x + width / 2;

      ctx.save();
      ctx.globalAlpha = 0.7 + prestige * 0.1;

      const flicker = Math.sin(Date.now() / 50) * 0.2 + 0.8;

      // Left thruster
      const gradient1 = ctx.createLinearGradient(
        centerX - width * 0.3, y + height,
        centerX - width * 0.3, y + height + flameHeight
      );
      gradient1.addColorStop(0, '#ff9500');
      gradient1.addColorStop(1, 'rgba(255,149,0,0)');
      ctx.fillStyle = gradient1;
      ctx.fillRect(centerX - width * 0.35, y + height, width * 0.2, flameHeight * flicker);

      // Right thruster
      const gradient2 = ctx.createLinearGradient(
        centerX + width * 0.3, y + height,
        centerX + width * 0.3, y + height + flameHeight
      );
      gradient2.addColorStop(0, '#ff9500');
      gradient2.addColorStop(1, 'rgba(255,149,0,0)');
      ctx.fillStyle = gradient2;
      ctx.fillRect(centerX + width * 0.15, y + height, width * 0.2, flameHeight * flicker);

      ctx.restore();
    }

    // Damage - Red glowing aura
    if (player.upgrades.damage > 0) {
      const prestige = Math.floor(player.upgrades.damage / 3);
      const glowSize = 4 * metrics.scale * (1 + prestige * 0.4);

      ctx.save();
      ctx.shadowColor = '#ff3333';
      ctx.shadowBlur = glowSize * 3;
      ctx.strokeStyle = `rgba(255, 51, 51, ${0.5 + prestige * 0.1})`;
      ctx.lineWidth = glowSize;
      roundRect(ctx, x, y, width, height, 4 * metrics.scale);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawUpgradeEffectsForeground(player, x, y, width, height) {
    if (!player.upgrades) return;
    const { ctx, metrics } = this;
    const centerX = x + width / 2;
    const centerY = y + height / 2;

    // Pierce - Arrow tip at the top
    if (player.upgrades.pierce > 0) {
      const prestige = Math.floor(player.upgrades.pierce / 3);
      const tipLength = 12 * metrics.scale * (1 + prestige * 0.3);

      ctx.save();
      ctx.fillStyle = `rgba(200, 200, 255, ${0.8 + prestige * 0.2})`;
      ctx.beginPath();
      ctx.moveTo(centerX, y - tipLength);
      ctx.lineTo(centerX - width * 0.25, y);
      ctx.lineTo(centerX + width * 0.25, y);
      ctx.closePath();
      ctx.fill();

      if (prestige > 0) {
        ctx.shadowColor = '#c8c8ff';
        ctx.shadowBlur = 8 * metrics.scale;
        ctx.fill();
      }
      ctx.restore();
    }

    // Multishot - Gun barrels on the sides
    if (player.upgrades.bulletCount > 0) {
      const barrelCount = Math.min(player.upgrades.bulletCount, 4);
      const barrelSize = 6 * metrics.scale;
      const barrelSpacing = height / (barrelCount + 1);

      ctx.save();
      ctx.fillStyle = '#334466';

      for (let i = 0; i < barrelCount; i++) {
        const barrelY = y + barrelSpacing * (i + 1);
        ctx.fillRect(x - barrelSize, barrelY - barrelSize / 2, barrelSize, barrelSize);
        ctx.fillRect(x + width, barrelY - barrelSize / 2, barrelSize, barrelSize);
      }
      ctx.restore();
    }

    // Fire Rate - Electric sparks
    if (player.upgrades.fireRate > 0) {
      const prestige = Math.floor(player.upgrades.fireRate / 3);
      const sparkCount = 2 + prestige;

      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 100, ${0.6 + prestige * 0.1})`;
      ctx.lineWidth = 2 * metrics.scale;

      const time = Date.now() / 100;
      for (let i = 0; i < sparkCount; i++) {
        const angle = (time + i * (Math.PI * 2 / sparkCount)) % (Math.PI * 2);
        const sparkLength = 8 * metrics.scale;
        const startX = centerX + Math.cos(angle) * (width / 2);
        const startY = centerY + Math.sin(angle) * (height / 2);
        const endX = startX + Math.cos(angle) * sparkLength;
        const endY = startY + Math.sin(angle) * sparkLength;

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Homing - Targeting radar on top
    if (player.upgrades.autoAim > 0) {
      const prestige = Math.floor(player.upgrades.autoAim / 3);
      const antennaHeight = 15 * metrics.scale * (1 + prestige * 0.2);

      ctx.save();
      ctx.strokeStyle = `rgba(100, 255, 100, ${0.7 + prestige * 0.15})`;
      ctx.lineWidth = 2 * metrics.scale;

      ctx.beginPath();
      ctx.moveTo(centerX, y);
      ctx.lineTo(centerX, y - antennaHeight);
      ctx.stroke();

      const rotation = (Date.now() / 500) % (Math.PI * 2);
      const dishRadius = 6 * metrics.scale;

      ctx.save();
      ctx.translate(centerX, y - antennaHeight);
      ctx.rotate(rotation);
      ctx.strokeStyle = `rgba(100, 255, 100, ${0.8 + prestige * 0.2})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, dishRadius, dishRadius * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = 'rgba(100, 255, 100, 0.5)';
      ctx.lineWidth = 1 * metrics.scale;
      ctx.beginPath();
      ctx.moveTo(centerX, y - antennaHeight);
      const scanX = centerX + Math.cos(rotation) * 30 * metrics.scale;
      const scanY = y - antennaHeight + Math.sin(rotation) * 30 * metrics.scale;
      ctx.lineTo(scanX, scanY);
      ctx.stroke();

      ctx.restore();
    }
  }

  drawProjectiles(projectiles) {
    const { ctx, metrics } = this;
    projectiles.forEach((projectile) => {
      if (projectile.isCompanion) {
        // Companion projectiles - cyan
        const width = projectile.width * metrics.scale;
        const height = projectile.height * metrics.scale;
        const x = metrics.offsetX + projectile.x * metrics.scale - width / 2;
        const y = metrics.topY + projectile.y * metrics.scale - height / 2;

        ctx.save();
        ctx.fillStyle = '#22d3ee';
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 6 * metrics.scale;
        ctx.fillRect(x, y, width, height);
        ctx.restore();
      } else {
        // Player projectiles - hot yellow/white with glow
        const width = GAME_CONFIG.projectile.width * metrics.scale;
        const height = GAME_CONFIG.projectile.height * metrics.scale;
        const offset = projectile.offset ?? 0;
        const x =
          metrics.offsetX +
          metrics.laneCenter(projectile.lane, offset) * metrics.scale -
          width / 2;
        const y = metrics.topY + projectile.y * metrics.scale;

        ctx.save();
        ctx.shadowColor = '#ffe566';
        ctx.shadowBlur = 8 * metrics.scale;

        const grad = ctx.createLinearGradient(x, y, x, y + height);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.3, '#ffe566');
        grad.addColorStop(1, '#ff8800');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, width, height);
        ctx.restore();
      }
    });
  }

  drawCompanions(companions, player) {
    if (!companions?.length) return;
    const { ctx, metrics } = this;
    const companionPowerLevel = player?.upgrades?.companionPower || 0;
    const prestige = Math.floor(companionPowerLevel / 3);

    companions.forEach((companion) => {
      const baseSize = 12 * metrics.scale;
      const size = baseSize * (1 + companionPowerLevel * 0.15);
      const x = metrics.offsetX + companion.x * metrics.scale - size / 2;
      const y = metrics.topY + companion.y * metrics.scale - size / 2;

      ctx.save();

      const glowIntensity = 8 * metrics.scale * (1 + companionPowerLevel * 0.5);
      ctx.fillStyle = companionPowerLevel > 0 ? '#00ffff' : '#22d3ee';
      ctx.shadowColor = companionPowerLevel > 0 ? '#00ffff' : '#22d3ee';
      ctx.shadowBlur = glowIntensity;

      roundRect(ctx, x, y, size, size, 3 * metrics.scale);
      ctx.fill();

      if (companionPowerLevel > 0) {
        ctx.strokeStyle = `rgba(255, 255, 100, ${0.4 + prestige * 0.2})`;
        ctx.lineWidth = 2 * metrics.scale;
        roundRect(ctx, x, y, size, size, 3 * metrics.scale);
        ctx.stroke();
      }

      ctx.restore();
    });
  }

  drawEnemyProjectiles(enemyProjectiles) {
    if (!enemyProjectiles?.length) return;
    const { ctx, metrics } = this;

    enemyProjectiles.forEach((projectile) => {
      const width = projectile.width * metrics.scale;
      const height = projectile.height * metrics.scale;
      const x = metrics.offsetX + projectile.x * metrics.scale - width / 2;
      const y = metrics.topY + projectile.y * metrics.scale;

      ctx.save();
      ctx.fillStyle = '#a78bfa';
      ctx.shadowColor = '#a78bfa';
      ctx.shadowBlur = 6 * metrics.scale;
      ctx.fillRect(x, y, width, height);
      ctx.restore();
    });
  }

  drawEnemies(enemies) {
    const { ctx, metrics } = this;
    enemies.forEach((enemy) => {
      const enemySize = enemy.size || 1;
      const width = GAME_CONFIG.enemy.width * enemySize * metrics.scale;
      const height = GAME_CONFIG.enemy.height * enemySize * metrics.scale;
      const lateralOffset = enemy.lateralOffset || 0;
      const x =
        metrics.offsetX + metrics.laneCenter(enemy.lane, lateralOffset) * metrics.scale - width / 2;
      const y = metrics.topY + enemy.y * metrics.scale;

      const color = enemy.typeData?.color || '#ff4f6d';

      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 8 * metrics.scale;
      ctx.fillStyle = color;
      roundRect(ctx, x, y, width, height, 6 * enemySize * metrics.scale);
      ctx.fill();

      // Inner sheen
      ctx.globalAlpha = 0.3;
      const sheen = ctx.createLinearGradient(x, y, x, y + height * 0.4);
      sheen.addColorStop(0, 'rgba(255,255,255,0.4)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      roundRect(ctx, x + 2, y + 1, width - 4, height * 0.4, 4 * enemySize * metrics.scale);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();

      // Health bar for multi-hp enemies
      if (enemy.maxHealth > 1) {
        const healthBarWidth = width;
        const healthBarHeight = 3 * metrics.scale;
        const healthBarX = x;
        const healthBarY = y - healthBarHeight - 2 * metrics.scale;
        const healthPercent = enemy.health / enemy.maxHealth;

        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(healthBarX, healthBarY, healthBarWidth, healthBarHeight);

        ctx.fillStyle = healthPercent > 0.5 ? '#4ade80' : healthPercent > 0.25 ? '#fbbf24' : '#f87171';
        ctx.fillRect(healthBarX, healthBarY, healthBarWidth * healthPercent, healthBarHeight);
      }
    });
  }

  drawXPOrbs(xpOrbs) {
    if (!xpOrbs?.length) return;
    const { ctx, metrics } = this;
    const time = Date.now() * 0.003;

    xpOrbs.forEach((orb) => {
      const size = orb.size * metrics.scale;
      const x = metrics.offsetX + orb.x * metrics.scale - size / 2;
      const y = metrics.topY + orb.y * metrics.scale - size / 2;
      const pulse = 0.7 + 0.3 * Math.sin(time + orb.x);

      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#a855f7';
      ctx.shadowColor = '#a855f7';
      ctx.shadowBlur = 10 * metrics.scale;
      ctx.fillRect(x, y, size, size);
      ctx.restore();
    });
  }

  drawPowerUps(powerUps) {
    if (!powerUps?.length) return;
    const { ctx, metrics } = this;
    const time = Date.now() * 0.003;

    powerUps.forEach((powerUp) => {
      const def = POWER_UP_MAP[powerUp.id];
      const size = 18 * metrics.scale;
      const x = metrics.offsetX + powerUp.x * metrics.scale - size / 2;
      const y = metrics.topY + powerUp.y * metrics.scale - size / 2;
      const bob = Math.sin(time + powerUp.x * 2) * 3 * metrics.scale;

      ctx.save();
      ctx.globalAlpha = 0.85;
      const color = def?.color ?? '#ffffff';
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14 * metrics.scale;
      roundRect(ctx, x, y + bob, size, size, 4 * metrics.scale);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = '#020410';
      ctx.font = `bold ${11 * metrics.scale}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def?.label ?? '?', x + size / 2, y + bob + size / 2);
      ctx.restore();
    });
  }

  drawParticles(particles) {
    if (!particles.length) return;
    const { ctx, metrics } = this;
    const additive = [];
    const normal = [];
    particles.forEach((particle) => {
      if (particle.blend === 'lighter') additive.push(particle);
      else normal.push(particle);
    });

    const drawSet = (list, blendMode) => {
      if (!list.length) return;
      ctx.save();
      ctx.globalCompositeOperation = blendMode;
      list.forEach((particle) => {
        const size = particle.size * metrics.scale;
        const x = metrics.offsetX + particle.x * metrics.scale - size / 2;
        const y = metrics.topY + particle.y * metrics.scale - size / 2;
        ctx.globalAlpha = particle.alpha;
        ctx.fillStyle = particle.color;
        ctx.fillRect(x, y, size, size);
      });
      ctx.restore();
    };

    drawSet(normal, 'source-over');
    drawSet(additive, 'lighter');
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawTextPopups(textPopups) {
    if (!textPopups?.length) return;
    const { ctx, metrics } = this;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    textPopups.forEach((popup) => {
      const x = metrics.offsetX + popup.x * metrics.scale;
      const y = metrics.topY + popup.y * metrics.scale;
      const fontSize = popup.size * metrics.scale;

      ctx.globalAlpha = popup.alpha;
      ctx.font = `bold ${fontSize}px 'Orbitron', monospace`;

      ctx.shadowColor = '#000000';
      ctx.shadowBlur = 4 * metrics.scale;
      ctx.lineWidth = 3 * metrics.scale;
      ctx.strokeStyle = '#000000';
      ctx.strokeText(popup.text, x, y);

      ctx.shadowBlur = 10 * metrics.scale;
      ctx.shadowColor = popup.color;
      ctx.fillStyle = popup.color;
      ctx.fillText(popup.text, x, y);
    });

    ctx.restore();
  }

  /** CRT-inspired post-processing: scanlines + vignette. */
  drawPostProcessing() {
    const { ctx, metrics } = this;
    const w = metrics.pixelWidth;
    const h = metrics.pixelHeight;

    // Scanlines
    ctx.save();
    ctx.globalAlpha = 0.04;
    ctx.fillStyle = '#000000';
    for (let y = 0; y < h; y += 3) {
      ctx.fillRect(0, y, w, 1);
    }
    ctx.restore();

    // Vignette overlay
    ctx.save();
    const vignetteGrad = ctx.createRadialGradient(
      w / 2, h / 2, h * 0.35,
      w / 2, h / 2, h * 0.85
    );
    vignetteGrad.addColorStop(0, 'rgba(0,0,0,0)');
    vignetteGrad.addColorStop(1, 'rgba(0,0,0,0.4)');
    ctx.fillStyle = vignetteGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}
