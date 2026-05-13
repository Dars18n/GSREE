/**
 * GSREE Chart Manager
 * Handles all Chart.js chart creation and updates
 */

class ChartManager {
  constructor() {
    this.charts = {};
    this.defaultFont = {
      family: "'Inter', sans-serif",
      size: 12,
      weight: 400
    };
    
    // Set global Chart.js defaults
    Chart.defaults.font.family = this.defaultFont.family;
    Chart.defaults.font.size = this.defaultFont.size;
    Chart.defaults.color = '#9ba3c7';
    Chart.defaults.borderColor = 'rgba(0, 212, 255, 0.06)';
  }

  /**
   * Create risk gauge chart (doughnut)
   */
  createRiskGauge(canvasId, score, level) {
    this.destroyChart(canvasId);

    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const colors = {
      low: '#00c853',
      moderate: '#ffc107',
      high: '#ff6b35',
      critical: '#ff1744'
    };

    const mainColor = colors[level] || colors.low;
    const bgColor = 'rgba(17, 22, 51, 0.5)';

    this.charts[canvasId] = new Chart(ctx, {
      type: 'doughnut',
      data: {
        datasets: [{
          data: [score, 100 - score],
          backgroundColor: [mainColor, bgColor],
          borderColor: ['transparent', 'transparent'],
          borderWidth: 0,
          cutout: '80%',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false }
        },
        animation: {
          animateRotate: true,
          duration: 1500,
          easing: 'easeOutQuart'
        }
      }
    });

    // Update center text
    const scoreElem = document.getElementById('risk-score-value');
    const labelElem = document.getElementById('risk-score-label');
    if (scoreElem) {
      scoreElem.style.color = mainColor;
      this.animateCounter(scoreElem, 0, Math.round(score), 1500);
    }
    if (labelElem) {
      labelElem.textContent = level.toUpperCase();
      labelElem.style.color = mainColor;
    }
  }

  /**
   * Create crack growth timeline chart
   */
  createCrackGrowthChart(canvasId, timeline) {
    this.destroyChart(canvasId);

    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const labels = timeline.map(t => t.year);
    const crackData = timeline.map(t => t.crackLength);
    const criticalIndex = timeline.findIndex(t => t.isCritical);

    // Gradient fill
    const gradient = ctx.createLinearGradient(0, 0, 0, 300);
    gradient.addColorStop(0, 'rgba(255, 107, 53, 0.3)');
    gradient.addColorStop(1, 'rgba(255, 107, 53, 0.01)');

    // Point colors
    const pointColors = timeline.map(t => t.isCritical ? '#ff1744' : '#ff6b35');

    this.charts[canvasId] = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Crack Length (mm)',
          data: crackData,
          borderColor: '#ff6b35',
          backgroundColor: gradient,
          pointBackgroundColor: pointColors,
          pointBorderColor: pointColors,
          pointRadius: timeline.map((t, i) => i % 5 === 0 ? 4 : 0),
          pointHoverRadius: 6,
          borderWidth: 2.5,
          fill: true,
          tension: 0.4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          intersect: false,
          mode: 'index'
        },
        plugins: {
          legend: {
            display: true,
            labels: {
              usePointStyle: true,
              pointStyle: 'circle',
              padding: 20
            }
          },
          tooltip: {
            backgroundColor: 'rgba(6, 8, 15, 0.95)',
            borderColor: 'rgba(0, 212, 255, 0.2)',
            borderWidth: 1,
            titleFont: { size: 13, weight: 600 },
            bodyFont: { size: 12 },
            padding: 12,
            cornerRadius: 8,
            callbacks: {
              label: function(ctx) {
                return `Crack: ${ctx.parsed.y.toFixed(3)} mm`;
              },
              afterLabel: function(ctx) {
                const point = timeline[ctx.dataIndex];
                if (point && point.isCritical) {
                  return '⚠️ CRITICAL THRESHOLD EXCEEDED';
                }
                return '';
              }
            }
          }
        },
        scales: {
          x: {
            title: { display: true, text: 'Year', color: '#9ba3c7', font: { weight: 600 } },
            grid: { color: 'rgba(0, 212, 255, 0.04)' },
            ticks: {
              maxTicksLimit: 12,
              callback: function(value, index) {
                return index % 5 === 0 ? this.getLabelForValue(value) : '';
              }
            }
          },
          y: {
            title: { display: true, text: 'Crack Length (mm)', color: '#9ba3c7', font: { weight: 600 } },
            grid: { color: 'rgba(0, 212, 255, 0.04)' },
            beginAtZero: true
          }
        },
        animation: {
          duration: 2000,
          easing: 'easeOutQuart'
        }
      }
    });
  }

  /**
   * Create collapse probability chart
   */
  createCollapseProbabilityChart(canvasId, probabilityCurve) {
    this.destroyChart(canvasId);

    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const labels = probabilityCurve.map(p => p.year);
    const probData = probabilityCurve.map(p => p.percentProbability);

    // Gradient fill
    const gradient = ctx.createLinearGradient(0, 0, 0, 300);
    gradient.addColorStop(0, 'rgba(255, 23, 68, 0.35)');
    gradient.addColorStop(0.5, 'rgba(255, 107, 53, 0.15)');
    gradient.addColorStop(1, 'rgba(0, 212, 255, 0.02)');

    // Color based on risk level
    const segmentColors = probabilityCurve.map(p => {
      if (p.riskLevel === 'critical') return '#ff1744';
      if (p.riskLevel === 'danger') return '#ff6b35';
      if (p.riskLevel === 'warning') return '#ffc107';
      if (p.riskLevel === 'watch') return '#00c853';
      return '#00d4ff';
    });

    this.charts[canvasId] = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Collapse Probability (%)',
            data: probData,
            borderColor: '#ff1744',
            backgroundColor: gradient,
            pointRadius: probabilityCurve.map((_, i) => i % 5 === 0 ? 3 : 0),
            pointBackgroundColor: segmentColors,
            pointBorderColor: segmentColors,
            pointHoverRadius: 6,
            borderWidth: 2.5,
            fill: true,
            tension: 0.4
          },
          {
            label: 'Danger Threshold (30%)',
            data: labels.map(() => 30),
            borderColor: 'rgba(255, 107, 53, 0.4)',
            borderWidth: 1.5,
            borderDash: [8, 4],
            pointRadius: 0,
            fill: false
          },
          {
            label: 'Critical Threshold (50%)',
            data: labels.map(() => 50),
            borderColor: 'rgba(255, 23, 68, 0.4)',
            borderWidth: 1.5,
            borderDash: [8, 4],
            pointRadius: 0,
            fill: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: 'index' },
        plugins: {
          legend: {
            display: true,
            labels: {
              usePointStyle: true,
              pointStyle: 'circle',
              padding: 16,
              font: { size: 11 }
            }
          },
          tooltip: {
            backgroundColor: 'rgba(6, 8, 15, 0.95)',
            borderColor: 'rgba(0, 212, 255, 0.2)',
            borderWidth: 1,
            padding: 12,
            cornerRadius: 8,
            callbacks: {
              label: function(ctx) {
                if (ctx.datasetIndex === 0) {
                  return `Probability: ${ctx.parsed.y.toFixed(2)}%`;
                }
                return ctx.dataset.label;
              }
            }
          }
        },
        scales: {
          x: {
            title: { display: true, text: 'Year', color: '#9ba3c7', font: { weight: 600 } },
            grid: { color: 'rgba(0, 212, 255, 0.04)' },
            ticks: {
              maxTicksLimit: 12,
              callback: function(value, index) {
                return index % 5 === 0 ? this.getLabelForValue(value) : '';
              }
            }
          },
          y: {
            title: { display: true, text: 'Probability (%)', color: '#9ba3c7', font: { weight: 600 } },
            grid: { color: 'rgba(0, 212, 255, 0.04)' },
            beginAtZero: true,
            max: 100
          }
        },
        animation: { duration: 2000, easing: 'easeOutQuart' }
      }
    });
  }

  /**
   * Create weather impact radar chart
   */
  createWeatherImpactChart(canvasId, impactScores) {
    this.destroyChart(canvasId);

    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const labels = ['Moisture', 'Temperature', 'Freeze-Thaw', 'UV Radiation', 'Rainfall', 'Corrosion'];
    const data = [
      impactScores.moisture,
      impactScores.temperature,
      impactScores.freezeThaw,
      impactScores.uvRadiation,
      impactScores.rainfall,
      impactScores.corrosion
    ];

    this.charts[canvasId] = new Chart(ctx, {
      type: 'radar',
      data: {
        labels,
        datasets: [{
          label: 'Weather Impact Score',
          data,
          borderColor: '#7c3aed',
          backgroundColor: 'rgba(124, 58, 237, 0.15)',
          pointBackgroundColor: '#7c3aed',
          pointBorderColor: '#7c3aed',
          pointHoverBackgroundColor: '#fff',
          pointHoverBorderColor: '#7c3aed',
          pointRadius: 4,
          pointHoverRadius: 6,
          borderWidth: 2.5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            labels: { usePointStyle: true, pointStyle: 'circle', padding: 16 }
          },
          tooltip: {
            backgroundColor: 'rgba(6, 8, 15, 0.95)',
            borderColor: 'rgba(0, 212, 255, 0.2)',
            borderWidth: 1,
            padding: 12,
            cornerRadius: 8,
            callbacks: {
              label: function(ctx) {
                return `Impact: ${ctx.parsed.r.toFixed(1)}/100`;
              }
            }
          }
        },
        scales: {
          r: {
            beginAtZero: true,
            max: 100,
            grid: { color: 'rgba(0, 212, 255, 0.08)' },
            angleLines: { color: 'rgba(0, 212, 255, 0.08)' },
            pointLabels: {
              color: '#9ba3c7',
              font: { size: 11, weight: 600 }
            },
            ticks: {
              display: false,
              stepSize: 25
            }
          }
        },
        animation: { duration: 1500, easing: 'easeOutQuart' }
      }
    });
  }

  /**
   * Animate a counter from start to end
   */
  animateCounter(element, start, end, duration) {
    const startTime = performance.now();
    const diff = end - start;

    function step(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4); // easeOutQuart
      const value = Math.round(start + diff * eased);
      element.textContent = value;
      if (progress < 1) {
        requestAnimationFrame(step);
      }
    }
    requestAnimationFrame(step);
  }

  /**
   * Destroy a chart instance
   */
  destroyChart(canvasId) {
    if (this.charts[canvasId]) {
      this.charts[canvasId].destroy();
      delete this.charts[canvasId];
    }
  }

  /**
   * Destroy all charts
   */
  destroyAll() {
    Object.keys(this.charts).forEach(id => this.destroyChart(id));
  }
}

// Global instance
window.chartManager = new ChartManager();
