import pytest

from app.backend.scripts.backup_manager import (
    BackupManager,
    _skip_restore_line,
    inspect_backup_upload,
    validate_backup_filename,
)


def test_valid_backup_filename():
    assert validate_backup_filename("backup_20260615_120000.sql") == "backup_20260615_120000.sql"
    assert validate_backup_filename("backup_20260615_120000.sql.gz") == "backup_20260615_120000.sql.gz"


def test_rejects_path_traversal():
    with pytest.raises(ValueError):
        validate_backup_filename("../../../etc/passwd")

    with pytest.raises(ValueError):
        validate_backup_filename("backup_evil.sql")


def test_uses_basename_only():
    assert validate_backup_filename("subdir/backup_20260615_120000.sql") == "backup_20260615_120000.sql"


def test_inspect_rejects_non_dump():
    with pytest.raises(ValueError):
        inspect_backup_upload("notes.txt", b"hello")
    with pytest.raises(ValueError):
        inspect_backup_upload("dump.sql", b"")
    with pytest.raises(ValueError):
        inspect_backup_upload("dump.sql", b"\x00\x01binary")


def test_save_uploaded_backup_uses_safe_name(tmp_path):
    manager = BackupManager(backup_dir=str(tmp_path), compress=False)
    info = manager.save_uploaded_backup(
        "../../evil.sql",
        b"-- PostgreSQL database dump\nSELECT 1;\n",
    )
    assert validate_backup_filename(info["filename"]) == info["filename"]
    assert (tmp_path / info["filename"]).read_bytes().startswith(b"-- PostgreSQL")
    assert ".." not in info["filename"]


def test_skip_pg17_meta_commands():
    assert _skip_restore_line("\\restrict abc\n")
    assert _skip_restore_line("SET transaction_timeout = 0;\n")
    assert not _skip_restore_line("SET statement_timeout = 0;\n")
