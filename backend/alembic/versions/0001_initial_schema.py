"""initial schema (db.md §4 DDL)

Revision ID: 0001
Revises:
Create Date: 2026-11-17
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_AI = {"sqlite_autoincrement": True}


def _pk() -> sa.Column:  # type: ignore[type-arg]
    return sa.Column("id", sa.Integer, primary_key=True, autoincrement=True)


def _rule_fk() -> sa.Column:  # type: ignore[type-arg]
    return sa.Column(
        "rule_set_id",
        sa.Integer,
        sa.ForeignKey("tax_rule_set.id", ondelete="CASCADE"),
        nullable=False,
    )


def upgrade() -> None:
    op.create_table(
        "tax_rule_set",
        _pk(),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("effective_from", sa.String, nullable=False, unique=True),
        sa.Column("effective_to", sa.String),
        sa.Column("description", sa.String),
        sa.Column("source_url", sa.String),
        sa.Column("created_at", sa.String, nullable=False),
        sa.Column("updated_at", sa.String, nullable=False),
        **_AI,
    )

    op.create_table(
        "tax_rate_bracket",
        _pk(),
        _rule_fk(),
        sa.Column("lower_bound", sa.Integer, nullable=False),
        sa.Column("upper_bound", sa.Integer),
        sa.Column("rate", sa.String, nullable=False),
        sa.Column("progressive_deduction", sa.Integer, nullable=False),
        sa.Column("sort_order", sa.Integer, nullable=False),
        sa.UniqueConstraint("rule_set_id", "sort_order"),
        **_AI,
    )

    op.create_table(
        "short_term_rate",
        _pk(),
        _rule_fk(),
        sa.Column("asset_group", sa.String, nullable=False),
        sa.Column("min_months", sa.Integer, nullable=False),
        sa.Column("max_months", sa.Integer),
        sa.Column("rate", sa.String, nullable=False),
        sa.CheckConstraint("asset_group IN ('HOUSING','PRESALE_RIGHT','GENERAL')"),
        **_AI,
    )
    op.create_index("ix_short_term_rate_group", "short_term_rate", ["rule_set_id", "asset_group"])

    op.create_table(
        "surcharge_rule",
        _pk(),
        _rule_fk(),
        sa.Column("code", sa.String, nullable=False),
        sa.Column("additional_rate", sa.String, nullable=False),
        sa.Column("requires_regulated_area", sa.Integer, nullable=False, server_default="0"),
        sa.Column("exclude_ltcg_deduction", sa.Integer, nullable=False, server_default="0"),
        sa.Column("suspended_from", sa.String),
        sa.Column("suspended_to", sa.String),
        sa.Column("note", sa.String),
        sa.CheckConstraint("code IN ('MULTI_HOUSE_2','MULTI_HOUSE_3','NON_BUSINESS_LAND')"),
        sa.UniqueConstraint("rule_set_id", "code"),
        **_AI,
    )

    op.create_table(
        "ltcg_deduction_rate",
        _pk(),
        _rule_fk(),
        sa.Column("table_type", sa.String, nullable=False),
        sa.Column("min_years", sa.Integer, nullable=False),
        sa.Column("max_years", sa.Integer),
        sa.Column("rate", sa.String, nullable=False),
        sa.CheckConstraint("table_type IN ('GENERAL','ONE_HOUSE_HOLDING','ONE_HOUSE_RESIDENCE')"),
        **_AI,
    )
    op.create_index("ix_ltcg_type", "ltcg_deduction_rate", ["rule_set_id", "table_type"])

    op.create_table(
        "tax_setting",
        _pk(),
        _rule_fk(),
        sa.Column("key", sa.String, nullable=False),
        sa.Column("value", sa.String, nullable=False),
        sa.Column("value_type", sa.String, nullable=False),
        sa.Column("description", sa.String),
        sa.CheckConstraint("value_type IN ('INT','DECIMAL','DATE','BOOL')"),
        sa.UniqueConstraint("rule_set_id", "key"),
        **_AI,
    )

    op.create_table(
        "regulated_area",
        _pk(),
        sa.Column("sido", sa.String, nullable=False),
        sa.Column("sigungu", sa.String, nullable=False),
        sa.Column("eupmyeondong", sa.String),
        sa.Column("designated_date", sa.String, nullable=False),
        sa.Column("released_date", sa.String),
        sa.Column("note", sa.String),
        **_AI,
    )
    op.create_index("ix_regulated_area_region", "regulated_area", ["sido", "sigungu"])
    op.create_index("ix_regulated_area_date", "regulated_area", ["designated_date"])

    op.create_table(
        "calculation",
        _pk(),
        sa.Column("title", sa.String, nullable=False),
        sa.Column("memo", sa.String),
        sa.Column("asset_type", sa.String, nullable=False),
        sa.Column("acquisition_date", sa.String, nullable=False),
        sa.Column("transfer_date", sa.String, nullable=False),
        sa.Column("transfer_price", sa.Integer, nullable=False),
        sa.Column("is_tax_exempt", sa.Integer, nullable=False, server_default="0"),
        sa.Column("total_tax", sa.Integer, nullable=False),
        sa.Column(
            "rule_set_id",
            sa.Integer,
            sa.ForeignKey("tax_rule_set.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("engine_version", sa.String, nullable=False),
        sa.Column("input_json", sa.String, nullable=False),
        sa.Column("result_json", sa.String, nullable=False),
        sa.Column("created_at", sa.String, nullable=False),
        sa.Column("updated_at", sa.String, nullable=False),
        **_AI,
    )
    op.create_index("ix_calculation_created", "calculation", [sa.text("created_at DESC")])
    op.create_index("ix_calculation_asset", "calculation", ["asset_type"])
    op.create_index("ix_calculation_transfer", "calculation", ["transfer_date"])


def downgrade() -> None:
    for name in (
        "calculation",
        "regulated_area",
        "tax_setting",
        "ltcg_deduction_rate",
        "surcharge_rule",
        "short_term_rate",
        "tax_rate_bracket",
        "tax_rule_set",
    ):
        op.drop_table(name)
