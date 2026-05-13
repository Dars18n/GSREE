/**
 * Reinforcement Suggestion Engine
 * Generates priority-ranked structural reinforcement recommendations
 * based on analysis results, material type, and risk levels
 */

// Reinforcement methods database
const REINFORCEMENT_METHODS = {
  epoxy_injection: {
    name: 'Epoxy Crack Injection',
    description: 'Inject epoxy resin into cracks to restore structural integrity. Suitable for cracks 0.2mm to 5mm wide.',
    materials: ['concrete', 'masonry'],
    minCrackLength: 0.2,
    maxCrackLength: 10,
    costRange: '₹200 - ₹500 per meter',
    effectiveness: 75,
    durability_years: 15,
    difficulty: 'low'
  },
  carbon_fiber_wrap: {
    name: 'Carbon Fiber Reinforced Polymer (CFRP) Wrapping',
    description: 'Wrap structural members with CFRP sheets to increase load-bearing capacity by up to 40%.',
    materials: ['concrete', 'masonry', 'wood'],
    minCrackLength: 2,
    costRange: '₹3,000 - ₹8,000 per m²',
    effectiveness: 90,
    durability_years: 25,
    difficulty: 'medium'
  },
  steel_plating: {
    name: 'Steel Plate Bonding',
    description: 'Bond steel plates to structural members using epoxy adhesive and mechanical anchors.',
    materials: ['concrete', 'masonry'],
    minCrackLength: 5,
    costRange: '₹4,000 - ₹10,000 per m²',
    effectiveness: 85,
    durability_years: 30,
    difficulty: 'medium'
  },
  frp_rebar: {
    name: 'FRP Rebar Installation',
    description: 'Install Fiber Reinforced Polymer rebars as additional reinforcement in critical sections.',
    materials: ['concrete'],
    minCrackLength: 3,
    costRange: '₹5,000 - ₹12,000 per section',
    effectiveness: 88,
    durability_years: 50,
    difficulty: 'high'
  },
  underpinning: {
    name: 'Foundation Underpinning',
    description: 'Strengthen and deepen existing foundations using concrete or steel micro-piles.',
    materials: ['concrete', 'masonry', 'steel'],
    forHighRisk: true,
    costRange: '₹50,000 - ₹2,00,000 per pier',
    effectiveness: 95,
    durability_years: 50,
    difficulty: 'high'
  },
  shotcrete: {
    name: 'Shotcrete Overlay',
    description: 'Apply high-velocity sprayed concrete layer to increase thickness and cover damaged areas.',
    materials: ['concrete', 'masonry'],
    minCrackLength: 1,
    costRange: '₹1,500 - ₹4,000 per m²',
    effectiveness: 70,
    durability_years: 20,
    difficulty: 'medium'
  },
  post_tensioning: {
    name: 'External Post-Tensioning',
    description: 'Apply external prestressing tendons to increase load capacity and close existing cracks.',
    materials: ['concrete', 'steel'],
    forHighRisk: true,
    costRange: '₹8,000 - ₹20,000 per tendon',
    effectiveness: 92,
    durability_years: 40,
    difficulty: 'high'
  },
  grout_injection: {
    name: 'Cement Grout Injection',
    description: 'Inject cement grout into voids and cracks in masonry to fill gaps and restore bond.',
    materials: ['masonry', 'concrete'],
    minCrackLength: 0.5,
    maxCrackLength: 15,
    costRange: '₹300 - ₹800 per meter',
    effectiveness: 65,
    durability_years: 15,
    difficulty: 'low'
  },
  timber_reinforcement: {
    name: 'Steel Bracket & Bolt Reinforcement',
    description: 'Install steel brackets, through-bolts, and connectors to strengthen timber joints.',
    materials: ['wood'],
    minCrackLength: 1,
    costRange: '₹1,000 - ₹5,000 per joint',
    effectiveness: 78,
    durability_years: 25,
    difficulty: 'medium'
  },
  protective_coating: {
    name: 'Anti-Corrosion Protective Coating',
    description: 'Apply specialized coatings to prevent further corrosion and environmental degradation.',
    materials: ['steel', 'concrete', 'wood', 'masonry', 'composite'],
    minCrackLength: 0,
    costRange: '₹500 - ₹2,000 per m²',
    effectiveness: 60,
    durability_years: 10,
    difficulty: 'low'
  },
  seismic_retrofitting: {
    name: 'Seismic Retrofitting',
    description: 'Install shear walls, bracing, or base isolators to improve earthquake resistance.',
    materials: ['concrete', 'steel', 'masonry'],
    forHighRisk: true,
    forSeismic: true,
    costRange: '₹2,00,000 - ₹10,00,000 per floor',
    effectiveness: 95,
    durability_years: 50,
    difficulty: 'high'
  },
  structural_monitoring: {
    name: 'IoT Structural Health Monitoring System',
    description: 'Install sensors for real-time monitoring of strain, vibration, tilt, and crack width.',
    materials: ['concrete', 'steel', 'wood', 'masonry', 'composite'],
    minCrackLength: 0,
    costRange: '₹1,00,000 - ₹5,00,000 per building',
    effectiveness: 50,
    durability_years: 15,
    difficulty: 'medium',
    isMonitoring: true
  }
};

/**
 * Generate reinforcement suggestions based on analysis results
 * @param {Object} params - Analysis parameters and results
 * @returns {Array} Priority-ranked reinforcement suggestions
 */
function generateReinforcementSuggestions(params) {
  const {
    material_type = 'concrete',
    risk_score = 0,
    risk_level = 'low',
    crack_data = {},
    collapse_data = {},
    weather_data = {},
    seismic_zone = 'II',
    building_type = 'residential',
    age_years = 0
  } = params;

  const suggestions = [];
  const finalCrack = crack_data.finalCrack || 0;
  const criticalYear = crack_data.criticalYear;
  const collapseProb = collapse_data.probabilityCurve?.[0]?.probability || 0;
  const weatherSeverity = weather_data.severity || 'minimal';
  
  // Filter methods applicable to the material
  for (const [key, method] of Object.entries(REINFORCEMENT_METHODS)) {
    if (!method.materials.includes(material_type)) continue;
    
    let relevance = 0;
    let urgency = 'low';
    let reason = '';

    // Crack-based relevance
    if (method.minCrackLength !== undefined && finalCrack >= method.minCrackLength) {
      relevance += 30;
      reason = `Crack length (${finalCrack}mm) exceeds threshold`;
      if (method.maxCrackLength && finalCrack > method.maxCrackLength) {
        relevance -= 20; // Not suitable for very large cracks
      }
    }

    // Risk-based relevance
    if (risk_level === 'critical') {
      relevance += 40;
      urgency = 'critical';
    } else if (risk_level === 'high') {
      relevance += 30;
      urgency = method.forHighRisk ? 'high' : 'medium';
    } else if (risk_level === 'moderate') {
      relevance += 15;
      urgency = 'medium';
    } else {
      relevance += 5;
    }

    // High-risk specific methods
    if (method.forHighRisk && (risk_level === 'critical' || risk_level === 'high')) {
      relevance += 25;
    }

    // Seismic zone relevance
    if (method.forSeismic && ['IV', 'V'].includes(seismic_zone)) {
      relevance += 30;
      urgency = 'high';
      reason += '; High seismic risk zone';
    }

    // Weather severity bonus
    if (weatherSeverity === 'severe' && key === 'protective_coating') {
      relevance += 20;
    }

    // Age factor
    if (age_years > 40 && method.forHighRisk) {
      relevance += 15;
    }

    // Monitoring is always somewhat relevant
    if (method.isMonitoring) {
      relevance += 20;
    }

    // Only include relevant suggestions
    if (relevance > 15) {
      suggestions.push({
        method: method.name,
        key,
        description: method.description,
        urgency,
        estimatedCost: method.costRange,
        effectivenessRating: method.effectiveness,
        durabilityYears: method.durability_years,
        difficulty: method.difficulty,
        relevanceScore: Math.min(relevance, 100),
        reason: reason || 'Preventive maintenance recommendation'
      });
    }
  }

  // Sort by relevance score (descending) then by effectiveness
  suggestions.sort((a, b) => {
    if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore;
    return b.effectivenessRating - a.effectivenessRating;
  });

  // Assign priority ranks
  suggestions.forEach((s, i) => {
    s.priorityRank = i + 1;
  });

  return suggestions;
}

module.exports = { generateReinforcementSuggestions, REINFORCEMENT_METHODS };
