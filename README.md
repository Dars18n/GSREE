# GSREE Machine Learning Module

## ML Models Used

| Model | Algorithm | Library | Purpose | Training Data |
|-------|-----------|---------|---------|---------------|
| **Risk Classifier** | Random Forest | `ml-random-forest` | Predicts damage grade (1=low, 2=medium, 3=high) | Kaggle Dataset |
| **Risk Regressor** | Random Forest | `ml-random-forest` | Predicts risk score (0-100) | Kaggle Dataset |
| **Crack Growth** | LSTM | `@tensorflow/tfjs` | Predicts crack length over 50 years | Physics Engine Synthetic |
| **Collapse Probability** | LSTM | `@tensorflow/tfjs` | Predicts collapse probability over 50 years | Physics Engine Synthetic |

## Dataset

**Kaggle Dataset**: Richter's Predictor: Modeling Earthquake Damage  
**Source**: https://www.kaggle.com/competitions/richters-predictor-modeling-earthquake-damage/data  
**Description**: 260,601 buildings from the 2015 Nepal Gorkha earthquake  
**Target**: `damage_grade` (1 = low damage, 2 = medium damage, 3 = almost destroyed)

## Setup Instructions

### Step 1: Download Kaggle Dataset

1. Go to: https://www.kaggle.com/competitions/richters-predictor-modeling-earthquake-damage/data
2. Download these two files:
   - `train_values.csv` (building features — ~75 MB)
   - `train_labels.csv` (damage grades — ~5 MB)
3. Place both files in: `engine/ml/data/`

Your folder should look like:
```
engine/ml/data/
  ├── train_values.csv      ← Downloaded from Kaggle
  └── train_labels.csv      ← Downloaded from Kaggle
```

### Step 2: Preprocess the Dataset

```bash
npm run ml:preprocess
```

This converts the Kaggle dataset into our training format:
- Merges features + labels
- Maps 38 Kaggle columns → 14 GSREE features
- Subsamples 3000 rows (from 260K) for training speed
- Saves as `earthquake_building_damage.csv`

### Step 3: Train All Models

```bash
npm run ml:train
```

This trains:
1. **Random Forest** on the processed Kaggle CSV (~2 minutes)
2. **LSTM Crack Growth** on physics-engine synthetic data (~1 minute)
3. **LSTM Collapse Probability** on physics-engine synthetic data (~1 minute)

Trained models are saved to: `engine/ml/models/`

### One-Command Setup

```bash
npm run ml:setup
```

Runs preprocess + train in sequence.

## Alternative: Synthetic Dataset

If you don't have the Kaggle dataset, you can generate synthetic training data:

```bash
npm run ml:generate-data
npm run ml:train
```

## Architecture

```
LSTM Model (Crack Growth / Collapse Probability):
  Input: 14 features → [batch, 1, 14]
  → LSTM(64 units)
  → Dropout(0.2)
  → Dense(32, relu)
  → Dropout(0.1)
  → Dense(51, sigmoid)    ← 51 output values (year 0 to year 50)

Random Forest (Risk Classification):
  Input: 14 features
  → 50 Decision Trees (bagging)
  → Regression output: risk_score (0-100)
  → Classification output: damage_grade (1, 2, 3)
```

## Feature Engineering

The 14 input features used by all models:

| # | Feature | Range | Description |
|---|---------|-------|-------------|
| 1 | floors | 1-200 | Number of floors |
| 2 | age_years | 0-200 | Building age in years |
| 3 | material_type | 0-4 | 0=concrete, 1=steel, 2=wood, 3=masonry, 4=composite |
| 4 | building_type | 0-5 | 0=residential, 1=commercial, 2=industrial, etc. |
| 5 | dead_load | 0-50 | Dead load in kN/m² |
| 6 | live_load | 0-30 | Live load in kN/m² |
| 7 | seismic_zone | 1-5 | IS 1893 seismic zone |
| 8 | wind_speed | 0-400 | Wind speed in km/h |
| 9 | climate_zone | 0-4 | 0=tropical, 1=arid, 2=temperate, 3=cold, 4=polar |
| 10 | avg_temperature | -50 to 60 | Average temperature °C |
| 11 | avg_humidity | 0-100 | Average humidity % |
| 12 | annual_rainfall | 0-12000 | Annual rainfall in mm |
| 13 | freeze_thaw_cycles | 0-365 | Freeze-thaw cycles per year |
| 14 | initial_crack_length | 0.1-10 | Initial crack length in mm |

## File Structure

```
engine/ml/
  ├── data/
  │   ├── train_values.csv              ← Kaggle download (user provides)
  │   ├── train_labels.csv              ← Kaggle download (user provides)
  │   └── earthquake_building_damage.csv ← Processed training data
  ├── models/
  │   ├── rf_risk_regressor.json        ← Trained Random Forest (regression)
  │   ├── rf_risk_classifier.json       ← Trained Random Forest (classification)
  │   ├── rf_metadata.json              ← Training metrics & info
  │   ├── lstm_crack_growth/
  │   │   └── model.json                ← Trained LSTM (crack prediction)
  │   └── lstm_collapse_probability/
  │       └── model.json                ← Trained LSTM (collapse prediction)
  ├── featureEngineering.js             ← Feature encoding & normalization
  ├── generateDataset.js                ← Synthetic dataset generator (backup)
  ├── preprocessKaggle.js               ← Kaggle CSV preprocessor
  ├── lstmModel.js                      ← LSTM model definition
  ├── randomForestModel.js              ← Random Forest model definition
  ├── trainModels.js                    ← Training orchestrator
  └── README.md                         ← This file
```
