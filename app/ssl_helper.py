"""Local LAN IP detection and self-signed HTTPS certificate helper for mobile cameras."""

from pathlib import Path
import shutil
import socket
import subprocess
from typing import Tuple

APP_DIR = Path(__file__).resolve().parent
CERTS_DIR = APP_DIR / "certs"


def get_local_lan_ip() -> str:
    """Detect the active Wi-Fi or mobile hotspot IPv4 address of this machine."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.connect(("10.255.255.255", 1))
        ip_addr = sock.getsockname()[0]
    except OSError:
        ip_addr = "127.0.0.1"
    finally:
        sock.close()
    return ip_addr


def _locate_openssl_binary() -> str:
    """Find openssl in system PATH or standard Git for Windows installation."""
    in_path = shutil.which("openssl")
    if in_path:
        return in_path
    git_openssl = Path(r"C:\Program Files\Git\usr\bin\openssl.exe")
    if git_openssl.exists():
        return str(git_openssl)
    raise FileNotFoundError(
        "OpenSSL executable not found. Install Git for Windows or provide --ssl-cert and --ssl-key."
    )


def ensure_local_https_certificates() -> Tuple[Path, Path, str]:
    """Generate a local X.509 self-signed certificate so mobile browsers permit camera streaming."""
    CERTS_DIR.mkdir(parents=True, exist_ok=True)
    cert_path = CERTS_DIR / "cert.pem"
    key_path = CERTS_DIR / "key.pem"
    lan_ip = get_local_lan_ip()

    if cert_path.exists() and key_path.exists():
        return cert_path, key_path, lan_ip

    openssl_bin = _locate_openssl_binary()
    san_value = f"DNS:localhost,IP:127.0.0.1,IP:{lan_ip}"
    cmd = [
        openssl_bin,
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-keyout",
        str(key_path),
        "-out",
        str(cert_path),
        "-days",
        "365",
        "-subj",
        "/CN=TomatoVision-Local",
        "-addext",
        f"subjectAltName={san_value}",
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return cert_path, key_path, lan_ip
