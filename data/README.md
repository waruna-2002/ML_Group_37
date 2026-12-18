# Dataset Documentation (`ML_Group_37`)

Per SLTC CCS4340 Document 03 rules, large image datasets are excluded from Git version control via `.gitignore`. Only small sample images (`data/samples/`) and download scripts are stored in this repository.

## 1. Dataset Sources and Licence
* **Dataset Collection:** Roboflow Universe Tomato Ripeness and Detection Sets (`tomato-version`, `tomato-detection-ys054`, `tomato-mwphm`, `tomato-3khsa`).
* **Platform URL:** https://universe.roboflow.com / https://app.roboflow.com
* **Total Size:** ~8,128 annotated tomato images/crops.
* **Licence:** Creative Commons Attribution 4.0 International (`CC BY 4.0`), permitting academic research, modification, and redistribution with attribution.
* **Privacy & Ethics:** Contains agricultural fruit and plant images only. Zero personal identifying information (PII) is present.

## 2. Expected Local Folder Layout
Place downloaded raw datasets inside `data/raw/` (automatically ignored by Git):

```text
data/
|-- README.md
|-- samples/                 # Small sample images committed to Git for quick testing
|-- raw/                     # Full dataset (not committed to Git)
|   |-- classification/      # Single-tomato images grouped by class folder
|   |   |-- unripe/
|   |   |-- ripe/
|   |   |-- overripe/
|   |   `-- spoiled/
|   `-- detection/           # Annotated multi-tomato images (YOLO format: images/ & labels/)
`-- processed/               # Generated train/val/test CSV splits and extracted tabular features
```

## 3. How to Download or Connect the Dataset
Once `src/download_dataset.py` is added in Step 2:
1. Export your Roboflow project or set `ROBOFLOW_API_KEY` in a local `.env` file (never commit `.env` to Git).
2. Run:
   ```powershell
   python -m src.download_dataset
   ```
3. If the full dataset is not yet downloaded on a machine, running with `--create-samples` generates small synthetic sample images in `data/samples/` so every pipeline script can be verified offline.
