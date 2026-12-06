"""Make room membership and invitations durable state machines."""

from alembic import op
import sqlalchemy as sa


revision = "0009_room_membership"
down_revision = "0008_people_room_props"
branch_labels = None
depends_on = None


def _add_column_if_missing(table: str, column: sa.Column) -> None:
    inspector = sa.inspect(op.get_bind())
    if column.name not in {item["name"] for item in inspector.get_columns(table)}:
        op.add_column(table, column)


def upgrade() -> None:
    _add_column_if_missing("room_members", sa.Column("status", sa.String(24), nullable=True))
    _add_column_if_missing("room_members", sa.Column("invited_by", sa.String(180), nullable=True))
    _add_column_if_missing("room_members", sa.Column("updated_at", sa.String(40), nullable=True))
    _add_column_if_missing("join_requests", sa.Column("invited_by", sa.String(180), nullable=True))
    _add_column_if_missing("join_requests", sa.Column("created_at", sa.String(40), nullable=True))
    _add_column_if_missing("join_requests", sa.Column("updated_at", sa.String(40), nullable=True))
    bind = op.get_bind()
    # Existing durable members are active; old join requests retain their
    # current status and are backfilled with a meaningful timestamp.
    bind.execute(sa.text("UPDATE room_members SET status='active' WHERE status IS NULL OR status=''"))
    bind.execute(sa.text("UPDATE room_members SET updated_at=joined_at WHERE updated_at IS NULL OR updated_at=''"))
    bind.execute(sa.text("UPDATE join_requests SET created_at=COALESCE(created_at, CURRENT_TIMESTAMP) WHERE created_at IS NULL OR created_at=''"))
    bind.execute(sa.text("UPDATE join_requests SET updated_at=created_at WHERE updated_at IS NULL OR updated_at=''"))


def downgrade() -> None:
    # Deliberately non-destructive: lifecycle columns are retained on downgrade
    # so older application binaries cannot silently lose membership state.
    pass
