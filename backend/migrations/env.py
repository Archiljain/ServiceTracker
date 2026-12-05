import os
import sys
from logging.config import fileConfig

from sqlalchemy import engine_from_config
from sqlalchemy import pool

from alembic import context

# Ensure app is in path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.config import settings
from app.core.database import Base
# Import all models so metadata includes them
from app.models import User, Branch, Customer, ServiceRequest, ServiceStatusHistory, ServiceIdSequence

# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config

# Interpret the config file for Python logging.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Set the sqlalchemy.url dynamically from the application settings.
# Notice: ConfigParser treats '%' as an interpolation character (e.g. %40 in URL-encoded passwords).
# We escape '%' as '%%' when writing to file_config.
escaped_url = settings.sync_database_url.replace("%", "%%")
config.set_main_option("sqlalchemy.url", escaped_url)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = settings.sync_database_url
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        render_as_batch=True
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connection = config.attributes.get("connection", None)
    if connection is None:
        from app.core.database import engine
        connection = engine.connect()
        should_close = True
    else:
        should_close = False

    try:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            render_as_batch=False if connection.dialect.name == "postgresql" else True
        )

        with context.begin_transaction():
            context.run_migrations()
    finally:
        if should_close:
            connection.close()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
