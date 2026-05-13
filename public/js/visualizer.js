/**
 * GSREE Building Structural Visualizer
 * Canvas-based building visualization with crack propagation
 */

class BuildingVisualizer {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.animationFrame = null;
    this.crackPoints = [];
    this.riskZones = [];
    this.time = 0;
  }

  /**
   * Initialize the visualizer
   */
  init(canvasId, data) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    
    // Set canvas size
    this.canvas.width = this.canvas.parentElement.clientWidth || 500;
    this.canvas.height = 350;
    
    this.data = data;
    this.generateCrackPoints();
    this.generateRiskZones();
    this.animate();
  }

  /**
   * Generate random crack points based on risk data
   */
  generateCrackPoints() {
    this.crackPoints = [];
    const riskScore = this.data?.summary?.riskScore || 10;
    const numCracks = Math.floor(riskScore / 8) + 2;
    
    for (let i = 0; i < numCracks; i++) {
      const x = 100 + Math.random() * (this.canvas.width - 200);
      const y = 80 + Math.random() * (this.canvas.height - 160);
      const length = 10 + (riskScore / 100) * 40 + Math.random() * 20;
      const angle = Math.random() * Math.PI;
      const branches = Math.floor(Math.random() * 3);
      
      this.crackPoints.push({ x, y, length, angle, branches, progress: 0 });
    }
  }

  /**
   * Generate risk zones on the building
   */
  generateRiskZones() {
    this.riskZones = [];
    const riskLevel = this.data?.summary?.riskLevel || 'low';
    const colors = {
      low: 'rgba(0, 200, 83, 0.12)',
      moderate: 'rgba(255, 193, 7, 0.15)',
      high: 'rgba(255, 107, 53, 0.18)',
      critical: 'rgba(255, 23, 68, 0.22)'
    };

    const zoneCount = riskLevel === 'critical' ? 5 : riskLevel === 'high' ? 4 : riskLevel === 'moderate' ? 3 : 2;

    for (let i = 0; i < zoneCount; i++) {
      this.riskZones.push({
        x: 80 + Math.random() * (this.canvas.width - 200),
        y: 60 + Math.random() * (this.canvas.height - 150),
        radius: 25 + Math.random() * 35,
        color: colors[riskLevel],
        pulse: Math.random() * Math.PI * 2
      });
    }
  }

  /**
   * Draw the building structure
   */
  drawBuilding() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const floors = Math.min(
      this.data?.summary?.floors ||
      this.data?.metadata?.inputParameters?.floors ||
      5,
      15
    );
    
    const buildingW = Math.min(240, w * 0.45);
    const buildingH = Math.min(260, h - 70);
    const buildingX = (w - buildingW) / 2;
    const buildingY = h - buildingH - 30;
    const floorH = buildingH / floors;

    // Ground
    ctx.fillStyle = '#1a1f3a';
    ctx.fillRect(0, h - 30, w, 30);
    
    // Ground line
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h - 30);
    ctx.lineTo(w, h - 30);
    ctx.stroke();

    // Building main body
    const buildingGrad = ctx.createLinearGradient(buildingX, buildingY, buildingX + buildingW, buildingY + buildingH);
    buildingGrad.addColorStop(0, '#161b35');
    buildingGrad.addColorStop(1, '#0f1328');
    ctx.fillStyle = buildingGrad;
    ctx.fillRect(buildingX, buildingY, buildingW, buildingH);

    // Building outline
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(buildingX, buildingY, buildingW, buildingH);

    // Floor lines & windows
    for (let f = 0; f < floors; f++) {
      const fy = buildingY + f * floorH;
      
      // Floor line
      ctx.strokeStyle = 'rgba(0, 212, 255, 0.08)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(buildingX, fy);
      ctx.lineTo(buildingX + buildingW, fy);
      ctx.stroke();

      // Windows
      const windowCols = Math.floor(buildingW / 35);
      const windowW = 14;
      const windowH = floorH * 0.45;
      const windowSpacing = buildingW / (windowCols + 1);

      for (let wc = 0; wc < windowCols; wc++) {
        const wx = buildingX + windowSpacing * (wc + 1) - windowW / 2;
        const wy = fy + floorH * 0.25;
        
        // Window glow
        const lit = Math.sin(this.time * 0.5 + f + wc * 2) > 0.3;
        if (lit) {
          ctx.fillStyle = 'rgba(0, 212, 255, 0.06)';
          ctx.fillRect(wx - 2, wy - 2, windowW + 4, windowH + 4);
        }
        
        ctx.fillStyle = lit ? 'rgba(0, 212, 255, 0.15)' : 'rgba(0, 212, 255, 0.04)';
        ctx.fillRect(wx, wy, windowW, windowH);
        
        ctx.strokeStyle = 'rgba(0, 212, 255, 0.12)';
        ctx.lineWidth = 0.5;
        ctx.strokeRect(wx, wy, windowW, windowH);
      }
    }

    // Building label
    ctx.fillStyle = 'rgba(0, 212, 255, 0.6)';
    ctx.font = '10px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${floors} Floors`, w / 2, buildingY - 8);
  }

  /**
   * Draw risk zones
   */
  drawRiskZones() {
    const ctx = this.ctx;
    
    for (const zone of this.riskZones) {
      const pulseRadius = zone.radius + Math.sin(this.time * 2 + zone.pulse) * 5;
      
      const grad = ctx.createRadialGradient(zone.x, zone.y, 0, zone.x, zone.y, pulseRadius);
      grad.addColorStop(0, zone.color);
      grad.addColorStop(1, 'transparent');
      
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(zone.x, zone.y, pulseRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Draw animated cracks
   */
  drawCracks() {
    const ctx = this.ctx;
    
    for (const crack of this.crackPoints) {
      // Animate crack growth
      if (crack.progress < 1) {
        crack.progress = Math.min(crack.progress + 0.005, 1);
      }
      
      const currentLength = crack.length * crack.progress;
      
      // Main crack line
      ctx.strokeStyle = 'rgba(255, 23, 68, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(crack.x, crack.y);
      
      const endX = crack.x + Math.cos(crack.angle) * currentLength;
      const endY = crack.y + Math.sin(crack.angle) * currentLength;
      
      // Jagged crack path
      const steps = Math.floor(currentLength / 5);
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const px = crack.x + (endX - crack.x) * t + (Math.random() - 0.5) * 3;
        const py = crack.y + (endY - crack.y) * t + (Math.random() - 0.5) * 3;
        ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Crack branches
      if (crack.progress > 0.5) {
        for (let b = 0; b < crack.branches; b++) {
          const branchStart = 0.3 + (b * 0.2);
          const bsx = crack.x + (endX - crack.x) * branchStart;
          const bsy = crack.y + (endY - crack.y) * branchStart;
          const bAngle = crack.angle + (Math.random() - 0.5) * 1.5;
          const bLength = currentLength * 0.3;
          
          ctx.strokeStyle = 'rgba(255, 23, 68, 0.4)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(bsx, bsy);
          const bex = bsx + Math.cos(bAngle) * bLength;
          const bey = bsy + Math.sin(bAngle) * bLength;
          
          const bSteps = Math.floor(bLength / 5);
          for (let s = 1; s <= bSteps; s++) {
            const t = s / bSteps;
            ctx.lineTo(
              bsx + (bex - bsx) * t + (Math.random() - 0.5) * 2,
              bsy + (bey - bsy) * t + (Math.random() - 0.5) * 2
            );
          }
          ctx.stroke();
        }
      }

      // Crack glow
      const glowGrad = ctx.createRadialGradient(crack.x, crack.y, 0, crack.x, crack.y, currentLength * 0.5);
      glowGrad.addColorStop(0, 'rgba(255, 23, 68, 0.08)');
      glowGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(crack.x, crack.y, currentLength * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Draw legend
   */
  drawLegend() {
    const ctx = this.ctx;
    const x = 12;
    const y = 12;
    
    ctx.font = '10px Inter, sans-serif';
    ctx.textAlign = 'left';

    const items = [
      { color: 'rgba(255, 23, 68, 0.7)', label: 'Crack Lines' },
      { color: 'rgba(255, 107, 53, 0.4)', label: 'Risk Zones' },
      { color: 'rgba(0, 212, 255, 0.15)', label: 'Structure' }
    ];

    items.forEach((item, i) => {
      const iy = y + i * 16;
      ctx.fillStyle = item.color;
      ctx.fillRect(x, iy, 10, 10);
      ctx.fillStyle = '#9ba3c7';
      ctx.fillText(item.label, x + 16, iy + 9);
    });
  }

  /**
   * Main animation loop
   */
  animate() {
    if (!this.canvas || !this.ctx) return;
    
    this.time += 0.016;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    this.drawBuilding();
    this.drawRiskZones();
    this.drawCracks();
    this.drawLegend();
    
    this.animationFrame = requestAnimationFrame(() => this.animate());
  }

  /**
   * Stop animation
   */
  stop() {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }
  }

  /**
   * Restart with new data
   */
  update(data) {
    this.stop();
    this.data = data;
    this.generateCrackPoints();
    this.generateRiskZones();
    this.time = 0;
    this.animate();
  }
}

// Hero building animation
class HeroBuildingAnimation {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.time = 0;
    this.particles = [];
    this.initParticles();
    this.animate();
  }

  initParticles() {
    for (let i = 0; i < 30; i++) {
      this.particles.push({
        x: Math.random() * 500,
        y: Math.random() * 500,
        size: 1 + Math.random() * 2,
        speedY: -0.3 - Math.random() * 0.5,
        opacity: 0.2 + Math.random() * 0.5
      });
    }
  }

  animate() {
    if (!this.canvas || !this.ctx) return;
    this.time += 0.01;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    
    ctx.clearRect(0, 0, w, h);

    // Draw a stylized building
    const bw = 160;
    const bh = 300;
    const bx = (w - bw) / 2;
    const by = h - bh - 60;

    // Glow effect
    const glow = ctx.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, 250);
    glow.addColorStop(0, 'rgba(0, 212, 255, 0.04)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Building
    const grad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    grad.addColorStop(0, 'rgba(12, 16, 33, 0.9)');
    grad.addColorStop(1, 'rgba(17, 22, 51, 0.8)');
    ctx.fillStyle = grad;
    ctx.fillRect(bx, by, bw, bh);

    // Outline with pulse
    const pulseOpacity = 0.2 + Math.sin(this.time * 2) * 0.1;
    ctx.strokeStyle = `rgba(0, 212, 255, ${pulseOpacity})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);

    // Windows
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 4; col++) {
        const wx = bx + 15 + col * 36;
        const wy = by + 15 + row * 24;
        const lit = Math.sin(this.time * 0.7 + row * 0.5 + col * 1.3) > 0;
        
        ctx.fillStyle = lit ? 'rgba(0, 212, 255, 0.2)' : 'rgba(0, 212, 255, 0.04)';
        ctx.fillRect(wx, wy, 16, 12);
      }
    }

    // Animated cracks
    const crackOpacity = 0.3 + Math.sin(this.time * 3) * 0.15;
    ctx.strokeStyle = `rgba(255, 23, 68, ${crackOpacity})`;
    ctx.lineWidth = 1.5;
    
    // Crack 1
    ctx.beginPath();
    ctx.moveTo(bx + 40, by + 80);
    ctx.lineTo(bx + 55, by + 95);
    ctx.lineTo(bx + 48, by + 115);
    ctx.lineTo(bx + 60, by + 130);
    ctx.stroke();

    // Crack 2
    ctx.beginPath();
    ctx.moveTo(bx + 120, by + 180);
    ctx.lineTo(bx + 110, by + 200);
    ctx.lineTo(bx + 115, by + 215);
    ctx.stroke();

    // Risk indicator circles
    const indicatorPulse = Math.sin(this.time * 2.5) * 8;
    ctx.beginPath();
    ctx.arc(bx + 55, by + 100, 20 + indicatorPulse, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 107, 53, 0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 107, 53, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Ground
    ctx.fillStyle = 'rgba(0, 212, 255, 0.05)';
    ctx.fillRect(0, h - 60, w, 60);
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h - 60);
    ctx.lineTo(w, h - 60);
    ctx.stroke();

    // Floating particles
    for (const p of this.particles) {
      ctx.fillStyle = `rgba(0, 212, 255, ${p.opacity * 0.5})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      
      p.y += p.speedY;
      if (p.y < -10) {
        p.y = h + 10;
        p.x = Math.random() * w;
      }
    }

    // Title below building
    ctx.fillStyle = 'rgba(0, 212, 255, 0.4)';
    ctx.font = '600 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STRUCTURAL RISK ANALYSIS', w / 2, h - 25);

    requestAnimationFrame(() => this.animate());
  }
}

// Global instances
window.buildingVisualizer = new BuildingVisualizer();
window.heroBuildingAnimation = null;
