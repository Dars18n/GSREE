/**
 * GSREE - Main Application Controller
 * Handles form submission, API calls, UI updates, and navigation
 */

const API_BASE = 'http://localhost:3000/api';

// State
let currentAnalysisId = null;
let currentResults = null;

// =========================================
// INITIALIZATION
// =========================================
document.addEventListener('DOMContentLoaded', () => {
  initParticleCanvas();
  initNavigation();
  initForm();
  initHeroAnimation();
  loadAnalysisHistory();
  lucide.createIcons();
});

// =========================================
// PARTICLE BACKGROUND
// =========================================
function initParticleCanvas() {
  const canvas = document.getElementById('particle-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  const particles = [];
  const count = 60;

  for (let i = 0; i < count; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      size: Math.random() * 1.5 + 0.5,
      speedX: (Math.random() - 0.5) * 0.3,
      speedY: (Math.random() - 0.5) * 0.3,
      opacity: Math.random() * 0.4 + 0.1
    });
  }

  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    particles.forEach(p => {
      p.x += p.speedX;
      p.y += p.speedY;

      if (p.x < 0) p.x = canvas.width;
      if (p.x > canvas.width) p.x = 0;
      if (p.y < 0) p.y = canvas.height;
      if (p.y > canvas.height) p.y = 0;

      ctx.fillStyle = `rgba(0, 212, 255, ${p.opacity})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw connections
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 120) {
          ctx.strokeStyle = `rgba(0, 212, 255, ${0.06 * (1 - dist / 120)})`;
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.stroke();
        }
      }
    }

    requestAnimationFrame(animate);
  }
  animate();
}

// =========================================
// NAVIGATION
// =========================================
function initNavigation() {
  const navbar = document.getElementById('navbar');
  const navLinks = document.querySelectorAll('.nav-link');

  // Scroll effect on navbar
  window.addEventListener('scroll', () => {
    if (window.scrollY > 50) {
      navbar.classList.add('scrolled');
    } else {
      navbar.classList.remove('scrolled');
    }

    // Update active nav link based on scroll position
    const sections = ['hero', 'analysis', 'results', 'history'];
    for (const id of sections) {
      const section = document.getElementById(id);
      if (section) {
        const rect = section.getBoundingClientRect();
        if (rect.top <= 200 && rect.bottom > 200) {
          navLinks.forEach(l => l.classList.remove('active'));
          const activeLink = document.querySelector(`.nav-link[data-section="${id}"]`);
          if (activeLink) activeLink.classList.add('active');
        }
      }
    }
  });

  // Smooth scroll for nav links
  navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const target = document.getElementById(link.dataset.section);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  // Button navigation
  document.getElementById('btn-start-analysis')?.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('analysis')?.scrollIntoView({ behavior: 'smooth' });
  });
  
  document.getElementById('btn-view-history')?.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('history')?.scrollIntoView({ behavior: 'smooth' });
  });

  document.getElementById('btn-new-analysis')?.addEventListener('click', () => {
    document.getElementById('analysis')?.scrollIntoView({ behavior: 'smooth' });
  });
}

// =========================================
// HERO ANIMATION
// =========================================
function initHeroAnimation() {
  window.heroBuildingAnimation = new HeroBuildingAnimation('hero-building-canvas');
}

// =========================================
// FORM HANDLING
// =========================================
function initForm() {
  const form = document.getElementById('analysis-form');
  const rangeInput = document.getElementById('prediction_years');
  const rangeValue = document.getElementById('prediction-years-value');

  // Range slider value display
  if (rangeInput && rangeValue) {
    rangeInput.addEventListener('input', () => {
      rangeValue.textContent = `${rangeInput.value} years`;
    });
  }

  // Form submission
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await runAnalysis(form);
  });
}

// =========================================
// RUN ANALYSIS
// =========================================
async function runAnalysis(form) {
  const submitBtn = document.getElementById('btn-run-analysis');
  const overlay = document.getElementById('loading-overlay');
  const loadingStep = document.getElementById('loading-step');
  const progressBar = document.getElementById('loading-progress-bar');

  // Show loading
  submitBtn.classList.add('loading');
  overlay.style.display = 'flex';

  const steps = [
    'Initializing ML prediction engine...',
    'Encoding building features...',
    'Running LSTM crack growth model...',
    'Running LSTM collapse probability model...',
    'Classifying risk via Random Forest...',
    'Analyzing weather impact factors...',
    'Generating reinforcement recommendations...',
    'Compiling ML results...'
  ];

  let stepIndex = 0;
  const stepInterval = setInterval(() => {
    if (stepIndex < steps.length) {
      loadingStep.textContent = steps[stepIndex];
      progressBar.style.width = `${((stepIndex + 1) / steps.length) * 100}%`;
      stepIndex++;
    }
  }, 400);

  try {
    // Collect form data
    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());

    // Call API
    const response = await fetch(`${API_BASE}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Analysis failed');
    }

    const result = await response.json();
    
    clearInterval(stepInterval);
    progressBar.style.width = '100%';
    loadingStep.textContent = 'Analysis complete!';
    
    await new Promise(r => setTimeout(r, 500));

    currentAnalysisId = result.analysisId;
    currentResults = result.results;
    displayResults(result.results);
    loadAnalysisHistory();
    showToast('Analysis completed successfully!', 'success');

  } catch (error) {
    clearInterval(stepInterval);
    console.error('Analysis failed:', error);
    showToast('Analysis failed: ' + error.message, 'error');
  } finally {
    submitBtn.classList.remove('loading');
    overlay.style.display = 'none';
    progressBar.style.width = '0%';
  }
}

// =========================================
// DISPLAY RESULTS
// =========================================
function displayResults(results) {
  const section = document.getElementById('results');
  section.style.display = 'block';

  // Scroll to results
  setTimeout(() => {
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 100);

  const { summary, crackGrowth, collapseProbability, weatherImpact, reinforcements } = results;

  // Risk gauge
  window.chartManager.createRiskGauge('risk-gauge-chart', summary.riskScore, summary.riskLevel);

  // Summary cards
  document.getElementById('summary-crack-value').textContent = summary.predictedFinalCrack?.toFixed(2) || '--';
  document.getElementById('summary-prob-value').textContent = summary.currentCollapseProb?.toFixed(1) + '%' || '--';
  document.getElementById('summary-life-value').textContent = summary.characteristicLife?.toFixed(0) || '--';
  document.getElementById('summary-weather-value').textContent = (summary.weatherSeverity || '--').toUpperCase();

  // Color code weather severity
  const weatherElem = document.getElementById('summary-weather-value');
  const severityColors = { minimal: '#00c853', mild: '#00c853', moderate: '#ffc107', severe: '#ff1744' };
  weatherElem.style.color = severityColors[summary.weatherSeverity] || '#9ba3c7';

  // Charts
  if (crackGrowth?.timeline) {
    window.chartManager.createCrackGrowthChart('crack-growth-chart', crackGrowth.timeline);
  }
  if (collapseProbability?.probabilityCurve) {
    window.chartManager.createCollapseProbabilityChart('collapse-probability-chart', collapseProbability.probabilityCurve);
  }
  if (weatherImpact?.impactScores) {
    window.chartManager.createWeatherImpactChart('weather-impact-chart', weatherImpact.impactScores);
  }

  // Building visualizer
  window.buildingVisualizer.init('building-visualizer', results);

  // Reinforcement suggestions
  displayReinforcements(reinforcements);

  // Thresholds
  displayThresholds(collapseProbability?.thresholds);

  // PDF button
  document.getElementById('btn-download-pdf')?.addEventListener('click', () => {
    if (currentAnalysisId) {
      window.open(`${API_BASE}/report/${currentAnalysisId}`, '_blank');
    }
  });

  // Re-initialize icons
  lucide.createIcons();
}

// =========================================
// DISPLAY REINFORCEMENTS
// =========================================
function displayReinforcements(reinforcements) {
  const grid = document.getElementById('reinforcement-grid');
  if (!grid || !reinforcements?.length) return;

  grid.innerHTML = reinforcements.map(r => `
    <div class="reinforcement-card urgency-${r.urgency}">
      <span class="reinforcement-rank">#${r.priorityRank}</span>
      <h4 class="reinforcement-title">${r.method}</h4>
      <p class="reinforcement-desc">${r.description}</p>
      <div class="reinforcement-meta">
        <span class="meta-tag urgency-${r.urgency}">⚡ ${r.urgency.toUpperCase()}</span>
        <span class="meta-tag">💪 ${r.effectivenessRating}% effective</span>
        <span class="meta-tag">💰 ${r.estimatedCost}</span>
        <span class="meta-tag">📅 ${r.durabilityYears}yr durability</span>
      </div>
    </div>
  `).join('');
}

// =========================================
// DISPLAY THRESHOLDS
// =========================================
function displayThresholds(thresholds) {
  const grid = document.getElementById('thresholds-grid');
  if (!grid || !thresholds) return;

  const items = [
    { key: 'watchYear', class: 'watch', label: 'Watch', desc: '5% probability', icon: '👀' },
    { key: 'warningYear', class: 'warning', label: 'Warning', desc: '15% probability', icon: '⚠️' },
    { key: 'dangerYear', class: 'danger', label: 'Danger', desc: '30% probability', icon: '🔶' },
    { key: 'criticalYear', class: 'critical', label: 'Critical', desc: '50% probability', icon: '🔴' }
  ];

  grid.innerHTML = items.map(item => `
    <div class="threshold-card ${item.class}">
      <div class="threshold-label">${item.icon} ${item.label}</div>
      <div class="threshold-year">${thresholds[item.key] || 'N/A'}</div>
      <div class="threshold-desc">${item.desc}</div>
    </div>
  `).join('');
}

// =========================================
// ANALYSIS HISTORY
// =========================================
async function loadAnalysisHistory() {
  try {
    const response = await fetch(`${API_BASE}/analyses`);
    if (!response.ok) return;

    const data = await response.json();
    const analyses = data.analyses || [];
    
    const emptyState = document.getElementById('history-empty');
    const table = document.getElementById('history-table');
    const tbody = document.getElementById('history-tbody');
    const statElem = document.getElementById('stat-analyses');
    
    if (statElem) statElem.textContent = analyses.length;

    if (analyses.length === 0) {
      emptyState.style.display = 'block';
      table.style.display = 'none';
      return;
    }

    emptyState.style.display = 'none';
    table.style.display = 'table';

    tbody.innerHTML = analyses.map(a => `
      <tr data-id="${a.id}">
        <td><strong>${a.building_name}</strong></td>
        <td>${capitalize(a.building_type)}</td>
        <td>${capitalize(a.material_type)}</td>
        <td><span style="font-family: var(--font-mono); font-weight: 700;">${a.risk_score?.toFixed(1) || '--'}</span></td>
        <td><span class="risk-badge ${a.risk_level}">${(a.risk_level || 'N/A').toUpperCase()}</span></td>
        <td>${formatDate(a.created_at)}</td>
        <td>
          <div class="action-btns">
            <button class="action-btn" onclick="viewAnalysis('${a.id}')" title="View Details">
              <i data-lucide="eye"></i>
            </button>
            <button class="action-btn" onclick="downloadReport('${a.id}')" title="Download PDF">
              <i data-lucide="download"></i>
            </button>
            <button class="action-btn delete" onclick="deleteAnalysis('${a.id}')" title="Delete">
              <i data-lucide="trash-2"></i>
            </button>
          </div>
        </td>
      </tr>
    `).join('');

    lucide.createIcons();

  } catch (error) {
    console.error('Failed to load history:', error);
  }
}

// =========================================
// ANALYSIS ACTIONS
// =========================================
async function viewAnalysis(id) {
  try {
    const response = await fetch(`${API_BASE}/analysis/${id}`);
    if (!response.ok) throw new Error('Failed to fetch analysis');

    const data = await response.json();
    const analysis = data.analysis;
    
    currentAnalysisId = id;

    // Reconstruct results object
    const results = {
      summary: {
        riskScore: analysis.risk_score,
        riskLevel: analysis.risk_level,
        predictedFinalCrack: analysis.crack_growth_data?.finalCrack,
        currentCollapseProb: analysis.collapse_probability_data?.probabilityCurve?.[0]?.percentProbability,
        characteristicLife: analysis.collapse_probability_data?.characteristicLife,
        weatherSeverity: analysis.weather_impact_data?.severity,
        floors: analysis.floors || 5
      },
      crackGrowth: analysis.crack_growth_data,
      collapseProbability: analysis.collapse_probability_data,
      weatherImpact: analysis.weather_impact_data,
      reinforcements: analysis.reinforcement_data
    };

    currentResults = results;
    displayResults(results);
    showToast('Analysis loaded successfully', 'info');

  } catch (error) {
    showToast('Failed to load analysis: ' + error.message, 'error');
  }
}

function downloadReport(id) {
  window.open(`${API_BASE}/report/${id}`, '_blank');
}

async function deleteAnalysis(id) {
  if (!confirm('Are you sure you want to delete this analysis?')) return;

  try {
    const response = await fetch(`${API_BASE}/analysis/${id}`, { method: 'DELETE' });
    if (!response.ok) throw new Error('Failed to delete');
    
    showToast('Analysis deleted', 'success');
    loadAnalysisHistory();

  } catch (error) {
    showToast('Failed to delete: ' + error.message, 'error');
  }
}

// =========================================
// TOAST NOTIFICATIONS
// =========================================
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const icons = {
    success: 'check-circle',
    error: 'x-circle',
    info: 'info'
  };

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <i data-lucide="${icons[type] || 'info'}"></i>
    <span>${message}</span>
  `;

  container.appendChild(toast);
  lucide.createIcons();

  setTimeout(() => {
    toast.style.animation = 'fadeOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// =========================================
// UTILITIES
// =========================================
function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-IN', { 
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}
