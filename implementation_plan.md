# Generative Structural Risk Evolution Engine (GSREE)

A full-stack AI-powered system that predicts how cracks and structural weaknesses evolve over time in buildings, generating crack growth timelines, collapse probability curves, and reinforcement suggestions.

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend** | HTML5 + Vanilla CSS + JavaScript | Core UI structure, styling, logic |
| **Charts** | Chart.js (via CDN) | Crack growth timeline & collapse probability curves |
| **3D Visuals** | Canvas API | Building structural visualization |
| **Backend** | Node.js + Express | REST API server |
| **AI/ML Engine** | Custom JS models (Paris' Law, Weibull, Miner's Rule) | Structural degradation prediction |
| **Database** | SQLite (via better-sqlite3) | Store analysis reports & building data |
| **PDF Reports** | PDFKit | Generate downloadable analysis reports |
| **Package Manager** | npm | Dependency management |

> [!NOTE]
> The AI engine uses real structural engineering formulas:
> - **Paris' Law** for fatigue crack growth rate prediction
> - **Weibull Distribution** for failure probability modeling
> - **Miner's Rule** for cumulative damage assessment
> - **Corrosion rate models** based on material & weather factors
> These are industry-standard approaches used in structural health monitoring.

---

## Architecture Overview

```mermaid
graph TB
    subgraph Frontend
        A[Dashboard Page] --> B[Input Form]
        A --> C[Results Visualization]
        C --> D[Crack Growth Timeline Chart]
        C --> E[Collapse Probability Curve]
        C --> F[Reinforcement Suggestions]
        C --> G[Building Risk Heatmap]
        A --> H[Analysis History]
    end

    subgraph Backend
        I[Express API Server]
        I --> J[AI Prediction Engine]
        I --> K[SQLite Database]
        I --> L[PDF Report Generator]
    end

    B -->|POST /api/analyze| I
    H -->|GET /api/analyses| I
    A -->|GET /api/analysis/:id| I
    A -->|GET /api/report/:id| L
```

---

## Proposed Changes

### Backend — Server & API

#### [NEW] [package.json](file:///d:/HTML/6th_sem_edi/package.json)
- Project metadata, scripts (`dev`, `start`, `seed`)
- Dependencies: `express`, `cors`, `better-sqlite3`, `pdfkit`, `uuid`
- Dev dependencies: `nodemon`

#### [NEW] [server.js](file:///d:/HTML/6th_sem_edi/server.js)
- Express server on port 3000
- CORS enabled for frontend
- Serves static files from `/public`
- API routes mounted

#### [NEW] [db/database.js](file:///d:/HTML/6th_sem_edi/db/database.js)
- SQLite database initialization
- Tables: `buildings`, `analyses`, `reinforcement_suggestions`
- Schema with proper indexes

#### [NEW] [db/seed.js](file:///d:/HTML/6th_sem_edi/db/seed.js)
- Seed data with sample buildings and past analyses for demo

---

### Backend — AI Prediction Engine

#### [NEW] [engine/crackGrowth.js](file:///d:/HTML/6th_sem_edi/engine/crackGrowth.js)
- Paris' Law implementation: `da/dN = C × (ΔK)^m`
- Material-specific constants (concrete, steel, wood, masonry)
- Temperature & humidity correction factors
- Returns year-by-year crack length array over configurable timeline

#### [NEW] [engine/collapseProbability.js](file:///d:/HTML/6th_sem_edi/engine/collapseProbability.js)
- Weibull cumulative distribution function for failure probability
- Miner's Rule for cumulative fatigue damage
- Load factor integration (dead load, live load, seismic, wind)
- Returns probability curve over time

#### [NEW] [engine/reinforcement.js](file:///d:/HTML/6th_sem_edi/engine/reinforcement.js)
- Rule-based + threshold-triggered reinforcement suggestion engine
- Categories: Fiber-reinforced polymers, steel plating, carbon fiber wrapping, epoxy injection, underpinning, etc.
- Cost estimates and urgency levels
- Priority-ranked output

#### [NEW] [engine/weatherImpact.js](file:///d:/HTML/6th_sem_edi/engine/weatherImpact.js)
- Climate zone degradation multipliers
- Freeze-thaw cycle damage models
- Humidity-induced corrosion acceleration
- UV degradation for exposed materials

#### [NEW] [engine/index.js](file:///d:/HTML/6th_sem_edi/engine/index.js)
- Orchestrator that combines all sub-engines
- Takes input parameters, runs full analysis pipeline
- Returns unified result object

---

### Backend — API Routes

#### [NEW] [routes/analysis.js](file:///d:/HTML/6th_sem_edi/routes/analysis.js)
- `POST /api/analyze` — Run new structural analysis
- `GET /api/analyses` — List all past analyses
- `GET /api/analysis/:id` — Get specific analysis details
- `DELETE /api/analysis/:id` — Delete an analysis

#### [NEW] [routes/report.js](file:///d:/HTML/6th_sem_edi/routes/report.js)
- `GET /api/report/:id` — Generate & download PDF report

---

### Frontend — UI

#### [NEW] [public/index.html](file:///d:/HTML/6th_sem_edi/public/index.html)
- Single-page application layout
- Sections: Hero/Header, Input Form, Results Dashboard, History
- Semantic HTML5 with proper meta tags
- CDN links for Chart.js and Google Fonts (Inter)

#### [NEW] [public/css/style.css](file:///d:/HTML/6th_sem_edi/public/css/style.css)
- **Design System**: Dark theme with glassmorphism cards
- **Color Palette**: Deep navy (#0a0e27) background, electric blue (#00d4ff) & amber (#ff6b35) accents, risk gradient (green → yellow → orange → red)
- **Typography**: Inter font family, fluid type scale
- **Animations**: Smooth fade-ins, slide-ups, pulse effects on risk indicators
- **Responsive**: Mobile-first with breakpoints at 768px and 1200px
- **Components**: Glass cards, gradient buttons, animated progress bars, risk gauges

#### [NEW] [public/js/app.js](file:///d:/HTML/6th_sem_edi/public/js/app.js)
- Main application controller
- Form validation & submission
- Section navigation (smooth scroll)
- Analysis history management
- PDF download triggers

#### [NEW] [public/js/charts.js](file:///d:/HTML/6th_sem_edi/public/js/charts.js)
- Crack Growth Timeline chart (line chart with gradient fill)
- Collapse Probability Curve (area chart with threshold markers)
- Risk Score gauge (doughnut chart)
- Chart theming consistent with dark UI

#### [NEW] [public/js/visualizer.js](file:///d:/HTML/6th_sem_edi/public/js/visualizer.js)
- Canvas-based building structural visualization
- Animated crack propagation overlay
- Color-coded risk zones on building cross-section
- Interactive hover for zone details

---

## UI Design Concept

The interface will feature:
1. **Hero Section** — Animated particle background with gradient title, tagline about AI-powered structural analysis
2. **Input Panel** — Glassmorphism card with grouped inputs (building info, materials, loads, weather)
3. **Results Dashboard** — Grid of glass cards showing:
   - Overall Risk Score (animated circular gauge, color-coded)
   - Crack Growth Timeline (interactive Chart.js line chart)
   - Collapse Probability Curve (Chart.js area chart with danger threshold)
   - Building Visualization (canvas with animated cracks)
   - Reinforcement Suggestions (priority-ranked cards with cost/urgency)
4. **Analysis History** — Table of past analyses with view/delete/download actions

> [!IMPORTANT]
> The design will use a **premium dark theme** with glassmorphism, smooth micro-animations, and a professional engineering aesthetic. All charts will use consistent color theming with the risk gradient (green → yellow → red).

---

## User Review Required

> [!IMPORTANT]
> **Decision Points:**
> 1. **Port**: Backend will run on port `3000` — is this acceptable?
> 2. **Database**: Using SQLite for simplicity (no external DB server needed). Okay for your needs?
> 3. **AI Models**: Using real structural engineering formulas (Paris' Law, Weibull, Miner's Rule) rather than trained ML models. This gives realistic, explainable results without needing training data. Acceptable?

---

## Open Questions

1. Do you want user authentication/login functionality, or is this a single-user tool?
2. Any specific building types you want pre-loaded as templates (residential, commercial, bridge, etc.)?
3. Should the PDF reports include any institutional branding/logos?

---

## Verification Plan

### Automated Tests
1. Start the server and verify all API endpoints return correct responses
2. Submit a test analysis and verify crack growth data is generated
3. Verify chart rendering in the browser
4. Test PDF generation and download

### Browser Testing
1. Open the application and verify the full UI renders correctly
2. Submit a sample analysis with test data
3. Verify all charts display with correct data
4. Check responsive design at different viewport sizes
5. Test analysis history CRUD operations
6. Record a demo walkthrough video

### Manual Verification
- Visual inspection of the UI design quality
- Verify engineering formula outputs are within realistic ranges
