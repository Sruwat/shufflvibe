"""Persist People Feed matching metadata and room proposals."""

from alembic import op
import sqlalchemy as sa

revision = "0008_people_room_props"
down_revision = "0007_canonical_mvp_gatherings"
branch_labels = None
depends_on = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    tables = set(inspector.get_table_names())
    if "room_proposals" not in tables:
        op.create_table(
            "room_proposals",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("room_id", sa.String(36), nullable=False),
            sa.Column("proposer_id", sa.String(180), nullable=False),
            sa.Column("kind", sa.String(32), nullable=False),
            sa.Column("payload", sa.JSON, nullable=False),
            sa.Column("status", sa.String(24), nullable=False, server_default="pending"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
    columns = {column["name"] for column in inspector.get_columns("profiles")}
    if "avatar_url" not in columns:
        op.add_column("profiles", sa.Column("avatar_url", sa.String(2000), nullable=True))


def downgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if "room_proposals" in set(inspector.get_table_names()):
        op.drop_table("room_proposals")
    columns = {column["name"] for column in inspector.get_columns("profiles")}
    if "avatar_url" in columns:
        op.drop_column("profiles", "avatar_url")
