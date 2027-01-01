"""Launch a private temporary PostgreSQL 17 cluster for cross-connection tests."""

import json
import os
import secrets
import socket
import subprocess
import tempfile
from pathlib import Path

root = Path(os.environ["BR_NATIVE"])
bin_dir = root / "node_modules/@embedded-postgres/windows-x64/native/bin"
with tempfile.TemporaryDirectory(prefix="briefready-7a-") as tmp:
    data = Path(tmp) / "data"
    password = secrets.token_urlsafe(32)
    pwfile = Path(tmp) / "pw"
    pwfile.write_text(password)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    subprocess.run(
        [
            bin_dir / "initdb.exe",
            "-D",
            data,
            "-U",
            "br_test",
            "-E",
            "UTF8",
            "--locale=C",
            "--auth=scram-sha-256",
            f"--pwfile={pwfile}",
        ],
        check=True,
        stdout=subprocess.DEVNULL,
    )
    ctl = [bin_dir / "pg_ctl.exe", "-D", data, "-w"]
    subprocess.run(
        [*ctl, "-l", Path(tmp) / "log", "-o", f"-h 127.0.0.1 -p {port}", "start"],
        check=True,
    )
    try:
        subprocess.run(
            ["node", Path(__file__).with_name("design_concurrency.cjs")],
            input=json.dumps(dict(port=port, password=password, data=str(data))),
            check=True,
            text=True,
            timeout=90,
        )
    finally:
        subprocess.run([*ctl, "-m", "fast", "stop"], check=True)
