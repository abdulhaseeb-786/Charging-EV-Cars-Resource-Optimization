"""Unit tests for batch experiment runner and metrics."""
import pytest
from pathlib import Path
from src.experiments import ExperimentRunner, ExperimentConfig

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
TEST_OUTPUT = ROOT / "test_outputs"

def test_single_experiment_execution(tmp_path):
    runner = ExperimentRunner(data_root=DATA_DIR, output_root=tmp_path)
    cfg = ExperimentConfig(
        seed=0,
        policy_id="P0",
        scenario="low",
        is_limit_check=False
    )
    metrics, results = runner.run_single_experiment(cfg)
    
    assert len(results) == 720  # 60 days x 12 requests/day
    assert metrics["seed"] == 0
    assert metrics["policy_id"] == "P0"
    assert metrics["scenario"] == "low"
    assert metrics["share_fully_served"] > 0.0
    assert metrics["avg_waiting_slots"] >= 0.0
    
    # Check visit CSV export
    csv_path = tmp_path / "visits" / "main_seed0_P0_low.csv"
    assert csv_path.exists()
