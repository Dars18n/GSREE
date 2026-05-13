# GSREE Machine Learning Implementation Plan

This document outlines the current implementation of the Machine Learning architecture within the GSREE (Global Structural Risk Evaluation Engine) project. 

## 1. Overview and Architecture
The system utilizes a hybrid AI architecture combining traditional Machine Learning (Random Forest) for static risk classification and Deep Learning (LSTM) for time-series predictions. 

**Models Implemented:**
1. **Risk Classifier (Random Forest)**: Predicts the discrete damage grade (1 = low, 2 = medium, 3 = high).
2. **Risk Regressor (Random Forest)**: Predicts a continuous risk score from 0 to 100.
3. **Crack Growth Predictor (LSTM)**: Forecasts crack length progression over a 50-year timeline.
4. **Collapse Probability Predictor (LSTM)**: Forecasts the probability of building collapse over a 50-year timeline.

## 2. Data Sources & Preprocessing
The models rely on two distinct data generation pipelines:

### Kaggle Dataset (for Random Forest)
- **Source**: Richter's Predictor: Modeling Earthquake Damage.
- **File**: `earthquake_building_damage.csv`
- **Processing**: The raw data (`train_values.csv` and `train_labels.csv`) is merged, mapped from 38 original columns to 14 standard GSREE features, and subsampled (e.g., 3000 rows) for optimal training performance.

### Physics Engine Synthetic Data (for LSTMs)
- **Source**: Generated internally via the GSREE physics engine (using Paris' Law for crack growth and Weibull Distribution for collapse probability).
- **Processing**: Synthetically generates 800 random building configurations, simulating their physical degradation over 50 years to produce ground-truth time-series data.

## 3. Feature Engineering
All models utilize a standardized 14-feature input vector:
1. **floors**: Number of floors (1-200)
2. **age_years**: Building age (0-200)
3. **material_type**: 0=concrete, 1=steel, 2=wood, 3=masonry, 4=composite
4. **building_type**: 0=residential, 1=commercial, etc.
5. **dead_load**: kN/m²
6. **live_load**: kN/m²
7. **seismic_zone**: IS 1893 seismic zones (1-5)
8. **wind_speed**: km/h
9. **climate_zone**: 0=tropical, 1=arid, 2=temperate, 3=cold, 4=polar
10. **avg_temperature**: °C
11. **avg_humidity**: %
12. **annual_rainfall**: mm
13. **freeze_thaw_cycles**: per year
14. **initial_crack_length**: mm

## 4. Training Pipeline (`trainModels.js`)
The orchestrator script `npm run ml:train` coordinates the end-to-end training process:

1. **Random Forest Training**:
   - Reads the Kaggle `earthquake_building_damage.csv`.
   - Trains both the Risk Regressor and Classifier.
2. **LSTM Data Generation**:
   - Invokes the physics engine to create 800 synthetic time-series arrays.
3. **LSTM Crack Growth Training**:
   - Uses `@tensorflow/tfjs`.
   - **Architecture**: `LSTM(64) -> Dropout(0.2) -> Dense(32) -> Dropout(0.1) -> Dense(51)`
   - Predicts 51 time steps (Year 0 to 50).
   - Trains for 20 epochs with a batch size of 32.
4. **LSTM Collapse Probability Training**:
   - Uses identical architecture as the Crack Growth LSTM but trained on collapse probability sequences.

All trained models are serialized and saved to the `engine/ml/models/` directory for runtime inference.
