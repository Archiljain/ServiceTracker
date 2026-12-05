import pytest

from app.core import config as config_module


def test_default_mode_resolves_dotenv(monkeypatch):
    monkeypatch.delenv("SERVICETRACK_ENV", raising=False)
    monkeypatch.delenv("SERVICETRACK_ENV_FILE", raising=False)
    assert config_module.resolve_env_file() == ".env"


def test_uat_mode_selects_dot_env_uat(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / ".env").write_text(
        "DATABASE_URL=postgresql://dev:dev@localhost:5432/dev_db\nENVIRONMENT=development\nSECRET_KEY=dev_local_test_secret_key_for_unit_tests_only\n",
        encoding="utf-8",
    )
    (tmp_path / ".env.uat").write_text(
        "DATABASE_URL=postgresql://uat:uat@localhost:5432/uat_db\nSECRET_KEY=uat_strong_test_secret_key_at_least_32_characters_long\n",
        encoding="utf-8",
    )

    monkeypatch.setenv("SERVICETRACK_ENV", "uat")
    monkeypatch.delenv("SERVICETRACK_ENV_FILE", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("ENVIRONMENT", raising=False)
    monkeypatch.delenv("SECRET_KEY", raising=False)

    cfg = config_module.create_settings()
    assert cfg.sync_database_url == "postgresql://uat:uat@localhost:5432/uat_db"
    assert cfg.ENVIRONMENT == "uat"


def test_uat_mode_rejects_missing_or_weak_secret(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / ".env.uat").write_text(
        "DATABASE_URL=postgresql://uat:uat@localhost:5432/uat_db\n",
        encoding="utf-8",
    )
    monkeypatch.setenv("SERVICETRACK_ENV", "uat")
    monkeypatch.delenv("SERVICETRACK_ENV_FILE", raising=False)
    monkeypatch.delenv("SECRET_KEY", raising=False)

    with pytest.raises(ValueError, match="SECRET_KEY"):
        config_module.create_settings()

    (tmp_path / ".env.uat").write_text(
        "DATABASE_URL=postgresql://uat:uat@localhost:5432/uat_db\nSECRET_KEY=dev_secret_key_super_secure_for_servicetrack_sprint1_2026\n",
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="SECRET_KEY"):
        config_module.create_settings()


def test_production_mode_rejects_missing_or_weak_secret(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / ".env").write_text(
        "ENVIRONMENT=production\nSECRET_KEY=short_key\nDATABASE_URL=sqlite:///./test.db\n",
        encoding="utf-8",
    )
    monkeypatch.delenv("SERVICETRACK_ENV", raising=False)
    monkeypatch.delenv("SERVICETRACK_ENV_FILE", raising=False)
    monkeypatch.delenv("SECRET_KEY", raising=False)

    with pytest.raises(ValueError, match="SECRET_KEY"):
        config_module.create_settings()


def test_production_disables_openapi_and_docs(monkeypatch):
    from fastapi.testclient import TestClient
    import importlib
    import app.main as main_module

    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("SECRET_KEY", "prod_strong_test_secret_key_at_least_32_characters_long")
    monkeypatch.setenv("RATE_LIMIT_IN_MEMORY_FALLBACK", "true")
    monkeypatch.setattr(config_module, "settings", config_module.Settings(
        ENVIRONMENT="production",
        SECRET_KEY="prod_strong_test_secret_key_at_least_32_characters_long",
        RATE_LIMIT_IN_MEMORY_FALLBACK=True,
    ))
    reloaded = importlib.reload(main_module)
    client = TestClient(reloaded.app)
    assert client.get("/api/docs").status_code == 404
    assert client.get("/api/redoc").status_code == 404
    assert client.get("/api/openapi.json").status_code == 404

    # Restore settings & module for subsequent tests
    monkeypatch.undo()
    importlib.reload(main_module)


def test_uat_mode_rejects_missing_file(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("SERVICETRACK_ENV_FILE", str(tmp_path / ".env.missing"))

    with pytest.raises(FileNotFoundError):
        config_module.create_settings()


def test_uat_mode_rejects_non_postgres_url(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / ".env.uat").write_text("DATABASE_URL=sqlite:///./bad.db\n", encoding="utf-8")
    monkeypatch.setenv("SERVICETRACK_ENV", "uat")
    monkeypatch.delenv("SERVICETRACK_ENV_FILE", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)

    with pytest.raises(ValueError, match="PostgreSQL"):
        config_module.create_settings()
