"""Persist room scheduling, artwork/media and call-session state."""

from alembic import op
import sqlalchemy as sa


revision = "0010_room_runtime"
down_revision = "0009_room_membership"
branch_labels = None
depends_on = None


def add_column(table: str, column: sa.Column) -> None:
    inspector = sa.inspect(op.get_bind())
    if column.name not in {item["name"] for item in inspector.get_columns(table)}:
        op.add_column(table, column)


def upgrade() -> None:
    add_column("plans", sa.Column("start_at", sa.String(40), nullable=True))
    add_column("plans", sa.Column("end_at", sa.String(40), nullable=True))
    add_column("plans", sa.Column("timezone", sa.String(64), nullable=True))
    add_column("rooms", sa.Column("live_started_at", sa.String(40), nullable=True))
    add_column("rooms", sa.Column("locked_at", sa.String(40), nullable=True))
    add_column("rooms", sa.Column("closed_at", sa.String(40), nullable=True))
    add_column("rooms", sa.Column("room_art_id", sa.String(64), nullable=True))
    add_column("room_proposals", sa.Column("decided_at", sa.String(40), nullable=True))
    add_column("notifications", sa.Column("created_at", sa.String(40), nullable=True))
    add_column("notifications", sa.Column("read_at", sa.String(40), nullable=True))
    bind = op.get_bind()
    bind.execute(sa.text("UPDATE plans SET timezone='Asia/Kolkata' WHERE timezone IS NULL"))
    bind.execute(sa.text("UPDATE notifications SET created_at=CURRENT_TIMESTAMP WHERE created_at IS NULL"))
    for table, ddl in {
        "media_assets": """
            CREATE TABLE IF NOT EXISTS media_assets (
                id VARCHAR(64) PRIMARY KEY,
                owner_id VARCHAR(180) NOT NULL,
                kind VARCHAR(32) NOT NULL,
                storage_key VARCHAR(512) NOT NULL,
                content_type VARCHAR(120) NOT NULL,
                byte_size BIGINT NOT NULL,
                status VARCHAR(24) NOT NULL DEFAULT 'pending',
                created_at VARCHAR(40) NOT NULL,
                deleted_at VARCHAR(40)
            )
        """,
        "room_art": """
            CREATE TABLE IF NOT EXISTS room_art (
                id VARCHAR(64) PRIMARY KEY,
                room_id VARCHAR(36) NOT NULL,
                media_id VARCHAR(64),
                preset_key VARCHAR(120),
                crop_json TEXT,
                created_by VARCHAR(180) NOT NULL,
                created_at VARCHAR(40) NOT NULL,
                active TINYINT(1) NOT NULL DEFAULT 1
            )
        """,
        "call_sessions": """
            CREATE TABLE IF NOT EXISTS call_sessions (
                id VARCHAR(64) PRIMARY KEY,
                room_id VARCHAR(36) NOT NULL,
                provider VARCHAR(32) NOT NULL,
                provider_room VARCHAR(180) NOT NULL,
                status VARCHAR(24) NOT NULL DEFAULT 'active',
                created_by VARCHAR(180) NOT NULL,
                created_at VARCHAR(40) NOT NULL,
                ended_at VARCHAR(40)
            )
        """,
    }.items():
        bind.execute(sa.text(ddl))


def downgrade() -> None:
    # Runtime data is intentionally retained during rollback; deployments can
    # roll application code back without deleting media, art or call history.
    pass
