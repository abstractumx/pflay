"""hotel stays and photo store

Revision ID: 5b1f0c2e7d41
Revises: 9403a0e75fb7
Create Date: 2026-10-06 03:05:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '5b1f0c2e7d41'
down_revision: Union[str, Sequence[str], None] = '9403a0e75fb7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('bookings', sa.Column('stay', sa.JSON(), nullable=True))
    op.create_table('hotel_photos',
    sa.Column('id', sa.String(length=32), nullable=False),
    sa.Column('partner_id', sa.String(length=64), nullable=False),
    sa.Column('source_url', sa.String(length=2048), nullable=False),
    sa.Column('credit', sa.String(length=256), nullable=False),
    sa.Column('content_type', sa.String(length=64), nullable=True),
    sa.Column('stored', sa.Boolean(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )


def downgrade() -> None:
    op.drop_table('hotel_photos')
    op.drop_column('bookings', 'stay')
