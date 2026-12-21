"""Helper script to verify or install CUDA GPU acceleration for NVIDIA RTX GPUs."""

import argparse
import subprocess
import sys


def check_gpu_status() -> bool:
    """Print active PyTorch version, CUDA status, and detected NVIDIA GPU model."""
    import torch

    print(f"Python executable: {sys.executable}")
    print(f"PyTorch version:   {torch.__version__}")
    cuda_ok = torch.cuda.is_available()
    print(f"CUDA available:    {cuda_ok}")
    if cuda_ok:
        device_name = torch.cuda.get_device_name(0)
        vram_gb = torch.cuda.get_device_properties(0).total_memory / (1024 ** 3)
        print(f"Active GPU:        {device_name} ({vram_gb:.1f} GB VRAM)")
    else:
        print("Active GPU:        None (CPU-only PyTorch build detected)")
    return cuda_ok


def install_cuda_pytorch(cuda_tag: str = "cu126") -> None:
    """Replace CPU-only PyTorch with the matching NVIDIA CUDA wheel (~2.5 GB download)."""
    index_url = f"https://download.pytorch.org/whl/{cuda_tag}"
    print("Note: Close any running app.main server terminal before upgrading PyTorch.")
    cmd = [
        sys.executable,
        "-m",
        "pip",
        "install",
        "--force-reinstall",
        "torch==2.13.0",
        "torchvision==0.28.0",
        "--index-url",
        index_url,
    ]
    print("Running:", " ".join(cmd))
    subprocess.check_call(cmd)


def main() -> None:
    """Check GPU status or trigger CUDA PyTorch installation."""
    parser = argparse.ArgumentParser(description="Verify or enable NVIDIA RTX CUDA for TomatoVision.")
    parser.add_argument(
        "--install",
        action="store_true",
        help="Download and install CUDA-enabled PyTorch (~2.5 GB) for RTX 4050 acceleration.",
    )
    parser.add_argument(
        "--cuda-tag",
        type=str,
        default="cu126",
        help="PyTorch CUDA wheel index tag (default: cu126).",
    )
    args = parser.parse_args()

    if args.install:
        install_cuda_pytorch(cuda_tag=args.cuda_tag)

    check_gpu_status()


if __name__ == "__main__":
    main()
