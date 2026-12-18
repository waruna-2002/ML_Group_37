# TomatoVision: ML-Driven Tomato Ripeness Classification and Fruit Counting

**Module:** CCS4340 Machine Learning (Year 3, Semester 2 - 2026)  
**Institution:** Faculty of Computing, SLTC  
**Group Number:** ML_Group_37  

## 1. Group Members
| Name | Student ID | Assigned Model Family | Branch Name |
| :--- | :--- | :--- | :--- |
| G. Kushini Kasunthara | CIT-24-01-0501 | Family A: Linear and Probabilistic (Logistic Regression) | `feature/CIT-24-01-0501-model` |
| W. Isara Arjuna Perera | CIT-24-01-0532 | Family B: Trees and Margins (Random Forest) | `feature/CIT-24-01-0532-model` |
| G.W.A. Waruna Chandima | CIT-24-01-0089 | Family C: Neural Network (YOLOv8 / CNN) | `feature/CIT-24-01-0089-model` |

## 2. Problem Statement and ML Category
* **ML Category:** Supervised Learning (Multi-class Classification and Object Detection/Counting).
* **Problem Statement:** Manual sorting, ripeness grading, and counting of tomatoes on farms and in post-harvest collection centers is slow, subjective, and prone to human error.
* **Target Users:** Tomato farmers, greenhouse owners, and agricultural collectors who need accurate harvest counts and ripeness/spoilage breakdowns (`Unripe`, `Ripe`, `Overripe`, and `Spoiled` quality rejection).

## 3. Dataset Information
* **Source:** Public Roboflow Universe Tomato Datasets (`tomato-version`, `tomato-detection-ys054`, `tomato-mwphm`, `tomato-3khsa` via `https://app.roboflow.com`).
* **Licence:** Public open dataset licences via Roboflow Universe (CC BY 4.0; see `data/README.md` for full details).
* **Size:** Approximately 8,128 annotated tomato images/assets.
* **Features and Target:** Annotated RGB tomato images and extracted domain color/texture/defect features targeting tomato maturity and quality states (`Unripe`, `Ripe`, `Overripe`, `Spoiled`) plus per-frame/session fruit count.

## 4. The Step Beyond
Our project goes beyond standard static image classification in three ways:
1. **Real-World Twist (Cost-Aware Grading & Multi-Object Video Tracking):** Applies cost-sensitive decision thresholds to balance premature harvest losses against spoilage decay risks, and combines object detection with multi-object tracking (`ByteTrack`) so live farm camera feeds, uploaded videos, and harvested batches count each unique tomato without double-counting.
2. **Deeper Analysis:** Compares filter, wrapper, and embedded feature selection against Principal Component Analysis (PCA), evaluates class imbalance handling with learning curves, and explains predictions using SHAP (tabular features) and Grad-CAM (CNN visual focus).
3. **Full Working Web System:** Provides an authenticated web application supporting live webcam/mobile back-camera scanning, live-preview video upload counting, photo inspection, scan history tracking, and automated downloadable PDF quality reports.

## 5. Repository Structure
```text
ML_Group_37/
|-- data/           # Small samples and dataset download instructions (no big files in Git)
|-- notebooks/      # EDA, feature engineering, individual model experiments, comparison
|-- src/            # Modular Python preprocessing, feature extraction, training, inference
|-- models/         # Saved model artifacts (large weights ignored in Git)
|-- app/            # Web demonstration system (live stream, upload preview, PDF reports)
|-- reports/        # Generated report assets and figures
|-- screenshots/    # UI and evaluation screenshots
|-- videos/         # Sample test clips
|-- requirements.txt
|-- README.md
`-- .gitignore
```

## 6. Setup and Run Instructions
1. Create and activate a Python 3.11 virtual environment:
   ```powershell
   py -3.11 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```
2. Install project dependencies (use the PyTorch CUDA wheel on NVIDIA RTX GPUs):
   ```powershell
   pip install -r requirements.txt
   ```
3. Prepare or download the dataset following instructions in `data/README.md`.
4. Launch the web demonstration application (once `app/main.py` is built):
   ```powershell
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   ```

## 7. Model Summary
* **Member 1 (`CIT-24-01-0501`):** Naive Bayes baseline and tuned regularised Multinomial Logistic Regression on engineered color and texture features.
* **Member 2 (`CIT-24-01-0532`):** Decision Tree baseline and tuned Random Forest classifier on selected domain features with SHAP importance analysis.
* **Member 3 (`CIT-24-01-0089`):** CNN and YOLOv8 deep learning pipeline for tomato detection, tracking-based counting, and ripeness/quality grading.
