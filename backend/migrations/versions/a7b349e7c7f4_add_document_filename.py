"""Add optional original filename to documents.

Downgrading drops the filename column and therefore removes filenames saved
after this migration was applied.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a7b349e7c7f4"
down_revision: Union[str, None] = "818c2fc66332"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, None] = None


def upgrade() -> None:
    op.add_column("documents", sa.Column("filename", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("documents", "filename")
