"""SQLite database management for user accounts and tomato inspection history."""

from datetime import datetime
from pathlib import Path
import sqlite3
from typing import Dict, List, Optional

APP_DIR = Path(__file__).resolve().parent
DB_PATH = APP_DIR / "tomatovision.db"


def get_db_connection(db_path: Optional[Path] = None) -> sqlite3.Connection:
    """Open a SQLite connection returning rows as dictionaries."""
    target = db_path or DB_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target))
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: Optional[Path] = None) -> None:
    """Create users and scan_sessions tables if they do not exist."""
    conn = get_db_connection(db_path)
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS scan_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                scan_mode TEXT NOT NULL,
                environment TEXT NOT NULL,
                total_count INTEGER NOT NULL,
                unripe_count INTEGER NOT NULL,
                ripe_count INTEGER NOT NULL,
                overripe_count INTEGER NOT NULL,
                spoiled_count INTEGER NOT NULL,
                spoiled_threshold REAL NOT NULL,
                model_status TEXT NOT NULL,
                snapshot_path TEXT,
                pdf_path TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
            """
        )
        conn.commit()
    finally:
        conn.close()


def create_user(
    full_name: str,
    email: str,
    password_hash: str,
    db_path: Optional[Path] = None,
) -> int:
    """Insert a new registered user and return the new user ID."""
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    conn = get_db_connection(db_path)
    try:
        cur = conn.execute(
            """
            INSERT INTO users (full_name, email, password_hash, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (full_name.strip(), email.strip().lower(), password_hash, now_str),
        )
        conn.commit()
        return int(cur.lastrowid)
    finally:
        conn.close()


def get_user_by_email(email: str, db_path: Optional[Path] = None) -> Optional[Dict]:
    """Look up a registered user account by email address."""
    conn = get_db_connection(db_path)
    try:
        row = conn.execute(
            "SELECT * FROM users WHERE email = ?",
            (email.strip().lower(),),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_user_by_id(user_id: int, db_path: Optional[Path] = None) -> Optional[Dict]:
    """Look up a registered user account by primary key ID."""
    conn = get_db_connection(db_path)
    try:
        row = conn.execute(
            "SELECT id, full_name, email, created_at FROM users WHERE id = ?",
            (int(user_id),),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def save_scan_session(
    user_id: int,
    scan_mode: str,
    environment: str,
    counts: Dict[str, int],
    spoiled_threshold: float,
    model_status: str,
    snapshot_path: Optional[str] = None,
    pdf_path: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> int:
    """Record a completed photo, uploaded video, or live camera scan in SQLite."""
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    unripe = int(counts.get("unripe", 0))
    ripe = int(counts.get("ripe", 0))
    overripe = int(counts.get("overripe", 0))
    spoiled = int(counts.get("spoiled", 0))
    total = unripe + ripe + overripe + spoiled

    conn = get_db_connection(db_path)
    try:
        cur = conn.execute(
            """
            INSERT INTO scan_sessions (
                user_id, scan_mode, environment, total_count,
                unripe_count, ripe_count, overripe_count, spoiled_count,
                spoiled_threshold, model_status, snapshot_path, pdf_path, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                int(user_id),
                scan_mode,
                environment,
                total,
                unripe,
                ripe,
                overripe,
                spoiled,
                float(spoiled_threshold),
                model_status,
                snapshot_path,
                pdf_path,
                now_str,
            ),
        )
        conn.commit()
        return int(cur.lastrowid)
    finally:
        conn.close()


def update_scan_pdf_path(
    session_id: int,
    pdf_path: str,
    snapshot_path: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> None:
    """Attach generated PDF and optional snapshot image paths to an existing scan record."""
    conn = get_db_connection(db_path)
    try:
        if snapshot_path is not None:
            conn.execute(
                "UPDATE scan_sessions SET pdf_path = ?, snapshot_path = ? WHERE id = ?",
                (pdf_path, snapshot_path, int(session_id)),
            )
        else:
            conn.execute(
                "UPDATE scan_sessions SET pdf_path = ? WHERE id = ?",
                (pdf_path, int(session_id)),
            )
        conn.commit()
    finally:
        conn.close()


def get_scan_by_id(
    session_id: int,
    user_id: int,
    db_path: Optional[Path] = None,
) -> Optional[Dict]:
    """Fetch one scan session verifying that it belongs to the logged-in user."""
    conn = get_db_connection(db_path)
    try:
        row = conn.execute(
            "SELECT * FROM scan_sessions WHERE id = ? AND user_id = ?",
            (int(session_id), int(user_id)),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_user_scan_history(
    user_id: int,
    limit: int = 50,
    db_path: Optional[Path] = None,
) -> List[Dict]:
    """Return most recent tomato inspection sessions for a user."""
    conn = get_db_connection(db_path)
    try:
        rows = conn.execute(
            """
            SELECT * FROM scan_sessions
            WHERE user_id = ?
            ORDER BY id DESC
            LIMIT ?
            """,
            (int(user_id), int(limit)),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def get_user_dashboard_stats(user_id: int, db_path: Optional[Path] = None) -> Dict:
    """Aggregate total sessions and category totals across all scans for the dashboard."""
    conn = get_db_connection(db_path)
    try:
        row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_sessions,
                COALESCE(SUM(total_count), 0) AS total_tomatoes,
                COALESCE(SUM(unripe_count), 0) AS total_unripe,
                COALESCE(SUM(ripe_count), 0) AS total_ripe,
                COALESCE(SUM(overripe_count), 0) AS total_overripe,
                COALESCE(SUM(spoiled_count), 0) AS total_spoiled
            FROM scan_sessions
            WHERE user_id = ?
            """,
            (int(user_id),),
        ).fetchone()
        stats = dict(row) if row else {}
        total = max(int(stats.get("total_tomatoes", 0)), 1)
        has_items = int(stats.get("total_tomatoes", 0)) > 0
        stats["marketable_pct"] = round((int(stats.get("total_ripe", 0)) / total) * 100.0, 1) if has_items else 0.0
        stats["spoiled_pct"] = round((int(stats.get("total_spoiled", 0)) / total) * 100.0, 1) if has_items else 0.0
        return stats
    finally:
        conn.close()
