"""trip segments followed for live status (identifiers only, ADR 0018)

Revision ID: 73f3245b958d
Revises: 4cb9ac38db12
Create Date: 2026-11-19 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '73f3245b958d'
down_revision: Union[str, Sequence[str], None] = '4cb9ac38db12'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table('trip_segments',
    sa.Column('id', sa.String(length=32), nullable=False),
    sa.Column('user_id', sa.String(length=128), nullable=False),
    sa.Column('trip_key', sa.String(length=64), nullable=True),
    sa.Column('mode', sa.String(length=8), nullable=False),
    sa.Column('carrier', sa.String(length=8), nullable=False),
    sa.Column('number', sa.String(length=8), nullable=False),
    sa.Column('service_date', sa.String(length=10), nullable=False),
    sa.Column('origin', sa.String(length=64), nullable=False),
    sa.Column('destination', sa.String(length=64), nullable=False),
    sa.Column('departs_at', sa.String(length=32), nullable=False),
    sa.Column('arrives_at', sa.String(length=32), nullable=False),
    sa.Column('booking_id', sa.String(length=32), nullable=True),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['booking_id'], ['bookings.id'], ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('user_id', 'mode', 'carrier', 'number', 'service_date', 'origin')
    )
    op.create_index(op.f('ix_trip_segments_user_id'), 'trip_segments', ['user_id'], unique=False)
    op.create_index(op.f('ix_trip_segments_trip_key'), 'trip_segments', ['trip_key'], unique=False)
    op.create_index(op.f('ix_trip_segments_expires_at'), 'trip_segments', ['expires_at'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_trip_segments_expires_at'), table_name='trip_segments')
    op.drop_index(op.f('ix_trip_segments_trip_key'), table_name='trip_segments')
    op.drop_index(op.f('ix_trip_segments_user_id'), table_name='trip_segments')
    op.drop_table('trip_segments')
