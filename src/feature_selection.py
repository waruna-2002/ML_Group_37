"""Leakage-free scaling, filter/wrapper/embedded feature selection, and PCA comparison."""

import csv
import json
from pathlib import Path
from typing import Dict, List, Tuple

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from sklearn.decomposition import PCA
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_selection import (
    RFE,
    SelectFromModel,
    SelectKBest,
    f_classif,
    mutual_info_classif,
)
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_score
from sklearn.preprocessing import StandardScaler

from src.config import CLASS_NAMES, PROCESSED_DIR, RANDOM_SEED, ensure_directories, set_global_seed
from src.feature_extraction import extract_dataset_features


def load_feature_split(split_name: str) -> Tuple[np.ndarray, np.ndarray, List[str]]:
    """Load feature matrix X, target vector y, and feature column names for a split."""
    feature_csv = PROCESSED_DIR / f"{split_name}_features.csv"
    if not feature_csv.exists():
        extract_dataset_features()

    with open(PROCESSED_DIR / "feature_names.json", "r", encoding="utf-8") as f:
        feature_names: List[str] = json.load(f)

    X_rows: List[List[float]] = []
    y_rows: List[int] = []
    with open(feature_csv, "r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            X_rows.append([float(row[col]) for col in feature_names])
            y_rows.append(int(row["class_idx"]))

    return np.array(X_rows, dtype=np.float64), np.array(y_rows, dtype=np.int64), feature_names


def _safe_cv_folds(y_train: np.ndarray, preferred: int = 5) -> int:
    """Pick stratified K-fold count safely even when running on small sample sets."""
    _, counts = np.unique(y_train, return_counts=True)
    min_class = int(np.min(counts))
    return max(2, min(preferred, min_class))


def _mutual_info_seeded(X: np.ndarray, y: np.ndarray) -> np.ndarray:
    """Top-level wrapper for mutual_info_classif so joblib can serialize SelectKBest."""
    return mutual_info_classif(X, y, random_state=RANDOM_SEED)


def _save_diagnostic_plots(
    pca_full: PCA,
    X_train_pca2: np.ndarray,
    y_train: np.ndarray,
    top_anova: List[Tuple[str, float]],
    comparison_scores: Dict[str, float],
    output_dir: Path,
) -> None:
    """Save PCA scree/projection plots and feature selection comparison charts."""
    output_dir.mkdir(parents=True, exist_ok=True)
    fig, axes = plt.subplots(1, 3, figsize=(16, 4.8))

    # Plot 1: Cumulative Explained Variance (PCA Scree Curve)
    cum_var = np.cumsum(pca_full.explained_variance_ratio_) * 100.0
    axes[0].plot(range(1, len(cum_var) + 1), cum_var, marker="o", markersize=3, linewidth=1.8)
    axes[0].axhline(95.0, color="red", linestyle="--", linewidth=1.2, label="95% variance target")
    axes[0].set_title("PCA Cumulative Explained Variance")
    axes[0].set_xlabel("Number of Principal Components")
    axes[0].set_ylabel("Explained Variance (%)")
    axes[0].grid(True, alpha=0.3)
    axes[0].legend()

    # Plot 2: 2D PCA Projection of Training Samples
    colors = ["#2ca02c", "#d62728", "#ff7f0e", "#7f3c8d"]
    for cls_idx, cls_name in enumerate(CLASS_NAMES):
        mask = y_train == cls_idx
        if np.any(mask):
            axes[1].scatter(
                X_train_pca2[mask, 0],
                X_train_pca2[mask, 1],
                label=cls_name,
                color=colors[cls_idx],
                alpha=0.82,
                edgecolors="k",
                s=45,
            )
    axes[1].set_title("2D PCA Projection (Training Split)")
    axes[1].set_xlabel("Principal Component 1")
    axes[1].set_ylabel("Principal Component 2")
    axes[1].grid(True, alpha=0.3)
    axes[1].legend()

    # Plot 3: Cross-Validated Macro-F1 across Selection Methods vs PCA
    methods = list(comparison_scores.keys())
    scores = [comparison_scores[m] for m in methods]
    bars = axes[2].barh(methods, scores, color="#3b6fb6")
    axes[2].set_xlim(0.0, 1.08)
    axes[2].set_xlabel("Train CV Macro F1-Score")
    axes[2].set_title("Feature Selection vs PCA Comparison")
    for bar, score in zip(bars, scores):
        axes[2].text(score + 0.015, bar.get_y() + bar.get_height() / 2.0, f"{score:.3f}", va="center")

    plt.tight_layout()
    plt.savefig(output_dir / "feature_selection_and_pca.png", dpi=150)
    plt.close(fig)

    # Save top 12 ANOVA F-score ranking figure
    fig2, ax2 = plt.subplots(figsize=(8, 5))
    top_names = [item[0] for item in reversed(top_anova[:12])]
    top_vals = [item[1] for item in reversed(top_anova[:12])]
    ax2.barh(top_names, top_vals, color="#2e8b57")
    ax2.set_xlabel("ANOVA F-Statistic (Training Split)")
    ax2.set_title("Top 12 Domain Visual Features by ANOVA F-Test")
    ax2.grid(True, axis="x", alpha=0.3)
    plt.tight_layout()
    plt.savefig(output_dir / "top_anova_features.png", dpi=150)
    plt.close(fig2)


def run_feature_selection_and_pca(k_features: int = 20) -> Dict:
    """Fit StandardScaler, feature selectors, and PCA strictly on training data and compare them."""
    ensure_directories()
    set_global_seed(RANDOM_SEED)

    X_train, y_train, feature_names = load_feature_split("train")
    X_val, y_val, _ = load_feature_split("val")
    X_test, y_test, _ = load_feature_split("test")

    k_safe = min(k_features, X_train.shape[1])

    # Fit scaler strictly on training split to prevent test data leakage
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_val_scaled = scaler.transform(X_val)
    X_test_scaled = scaler.transform(X_test)

    # 1. Filter Method A: ANOVA F-test (provides F-scores and p-values)
    anova_selector = SelectKBest(score_func=f_classif, k=k_safe)
    X_train_anova = anova_selector.fit_transform(X_train_scaled, y_train)
    f_scores = np.nan_to_num(anova_selector.scores_, nan=0.0)
    p_values = np.nan_to_num(anova_selector.pvalues_, nan=1.0)
    selected_anova = [feature_names[i] for i in anova_selector.get_support(indices=True)]

    # 2. Filter Method B: Mutual Information
    mi_selector = SelectKBest(score_func=_mutual_info_seeded, k=k_safe)
    X_train_mi = mi_selector.fit_transform(X_train_scaled, y_train)
    selected_mi = [feature_names[i] for i in mi_selector.get_support(indices=True)]

    # 3. Wrapper Method: Recursive Feature Elimination with Logistic Regression
    base_lr = LogisticRegression(max_iter=1000, random_state=RANDOM_SEED)
    rfe_selector = RFE(estimator=base_lr, n_features_to_select=k_safe, step=3)
    X_train_rfe = rfe_selector.fit_transform(X_train_scaled, y_train)
    selected_rfe = [feature_names[i] for i in rfe_selector.get_support(indices=True)]

    # 4. Embedded Method: Random Forest impurity-based feature importance
    rf_embed = RandomForestClassifier(n_estimators=150, random_state=RANDOM_SEED)
    rf_embed.fit(X_train_scaled, y_train)
    embed_selector = SelectFromModel(rf_embed, prefit=True, max_features=k_safe, threshold=-np.inf)
    X_train_embed = embed_selector.transform(X_train_scaled)
    embed_indices = embed_selector.get_support(indices=True)
    selected_embed = [feature_names[i] for i in embed_indices]

    # 5. Dimensionality Reduction: PCA retaining 95% explained variance
    pca_95 = PCA(n_components=0.95, random_state=RANDOM_SEED)
    X_train_pca = pca_95.fit_transform(X_train_scaled)

    pca_full = PCA(random_state=RANDOM_SEED).fit(X_train_scaled)
    pca_2d = PCA(n_components=2, random_state=RANDOM_SEED)
    X_train_pca2 = pca_2d.fit_transform(X_train_scaled)

    # Compare representations fairly using Stratified K-Fold CV on training split only
    n_splits = _safe_cv_folds(y_train, preferred=5)
    cv = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=RANDOM_SEED)
    eval_clf = LogisticRegression(max_iter=1000, random_state=RANDOM_SEED)

    representations = {
        f"All Features ({X_train.shape[1]})": X_train_scaled,
        f"Filter ANOVA (k={k_safe})": X_train_anova,
        f"Filter MutualInfo (k={k_safe})": X_train_mi,
        f"Wrapper RFE (k={k_safe})": X_train_rfe,
        f"Embedded RF (k={len(selected_embed)})": X_train_embed,
        f"PCA 95% ({X_train_pca.shape[1]} PCs)": X_train_pca,
    }

    comparison_scores: Dict[str, float] = {}
    for label, X_rep in representations.items():
        cv_f1 = cross_val_score(eval_clf, X_rep, y_train, cv=cv, scoring="f1_macro")
        comparison_scores[label] = round(float(np.mean(cv_f1)), 4)

    ranked_anova = sorted(
        zip(feature_names, [float(s) for s in f_scores], [float(p) for p in p_values]),
        key=lambda x: x[1],
        reverse=True,
    )

    _save_diagnostic_plots(
        pca_full=pca_full,
        X_train_pca2=X_train_pca2,
        y_train=y_train,
        top_anova=[(name, score) for name, score, _ in ranked_anova],
        comparison_scores=comparison_scores,
        output_dir=PROCESSED_DIR,
    )

    # Save fitted scaler, selectors, PCA, and scaled splits for Family A and Family B models
    joblib.dump(
        {
            "feature_names": feature_names,
            "scaler": scaler,
            "anova_selector": anova_selector,
            "mi_selector": mi_selector,
            "rfe_selector": rfe_selector,
            "embed_selector": embed_selector,
            "pca_95": pca_95,
            "pca_2d": pca_2d,
            "splits": {
                "X_train_scaled": X_train_scaled,
                "y_train": y_train,
                "X_val_scaled": X_val_scaled,
                "y_val": y_val,
                "X_test_scaled": X_test_scaled,
                "y_test": y_test,
            },
        },
        PROCESSED_DIR / "feature_transformers.joblib",
    )

    summary = {
        "total_engineered_features": len(feature_names),
        "selected_k": k_safe,
        "pca_95_components": int(X_train_pca.shape[1]),
        "pca_95_explained_variance": round(float(np.sum(pca_95.explained_variance_ratio_)), 4),
        "cv_folds_used": n_splits,
        "representation_cv_macro_f1": comparison_scores,
        "top_10_anova_features": [
            {"feature": name, "f_score": round(score, 4), "p_value": float(f"{pval:.3e}")}
            for name, score, pval in ranked_anova[:10]
        ],
        "selected_features": {
            "filter_anova": selected_anova,
            "filter_mutual_info": selected_mi,
            "wrapper_rfe": selected_rfe,
            "embedded_rf": selected_embed,
        },
    }

    with open(PROCESSED_DIR / "feature_selection_summary.json", "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    return summary


def main() -> None:
    """Execute feature extraction, feature selection comparison, and PCA."""
    summary = run_feature_selection_and_pca(k_features=20)
    print(f"Total engineered features: {summary['total_engineered_features']}")
    print(f"PCA components for 95% variance: {summary['pca_95_components']}")
    print("Cross-validated Macro-F1 by representation:")
    for method, score in summary["representation_cv_macro_f1"].items():
        print(f"  {method}: {score:.4f}")


if __name__ == "__main__":
    main()
