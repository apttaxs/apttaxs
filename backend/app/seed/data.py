"""초기 세법 데이터 (db.md §5).

⚠️ 문서 작성 시점 기준 값입니다. 운영 전에 국세청·국가법령정보센터·국토교통부 고시로 다시 확인하세요.
   특히 다주택 중과 한시 배제 종료일(SURCHARGES)과 조정대상지역(REGULATED_AREAS)은 자주 바뀝니다.
"""

from typing import Any

RULE_SETS: list[dict[str, Any]] = [
    {
        "name": "2023년 이후 양도분",
        "effective_from": "2023-01-01",
        "effective_to": None,
        "description": "과세표준 구간 상향(1,400만/5,000만) 반영 누진세율",
        "source_url": "https://www.law.go.kr/법령/소득세법",
        # (lower, upper, rate, progressive_deduction)
        "brackets": [
            (0, 14_000_000, "0.06", 0),
            (14_000_000, 50_000_000, "0.15", 1_260_000),
            (50_000_000, 88_000_000, "0.24", 5_760_000),
            (88_000_000, 150_000_000, "0.35", 15_440_000),
            (150_000_000, 300_000_000, "0.38", 19_940_000),
            (300_000_000, 500_000_000, "0.40", 25_940_000),
            (500_000_000, 1_000_000_000, "0.42", 35_940_000),
            (1_000_000_000, None, "0.45", 65_940_000),
        ],
        # (asset_group, min_months, max_months, rate)
        "short_term_rates": [
            ("HOUSING", 0, 12, "0.70"),
            ("HOUSING", 12, 24, "0.60"),
            ("PRESALE_RIGHT", 0, 12, "0.70"),
            ("PRESALE_RIGHT", 12, None, "0.60"),
            ("GENERAL", 0, 12, "0.50"),
            ("GENERAL", 12, 24, "0.40"),
        ],
        "surcharges": [
            {
                "code": "MULTI_HOUSE_2",
                "additional_rate": "0.20",
                "requires_regulated_area": True,
                "exclude_ltcg_deduction": True,
                "suspended_from": "2022-05-10",
                "suspended_to": "2026-05-09",  # ⚠️ 연장 여부 확인 필요
                "note": "조정대상지역 2주택 중과. 한시 배제 기간 확인 필요",
            },
            {
                "code": "MULTI_HOUSE_3",
                "additional_rate": "0.30",
                "requires_regulated_area": True,
                "exclude_ltcg_deduction": True,
                "suspended_from": "2022-05-10",
                "suspended_to": "2026-05-09",  # ⚠️ 연장 여부 확인 필요
                "note": "조정대상지역 3주택 이상 중과. 한시 배제 기간 확인 필요",
            },
            {
                "code": "NON_BUSINESS_LAND",
                "additional_rate": "0.10",
                "requires_regulated_area": False,
                "exclude_ltcg_deduction": False,
                "suspended_from": None,
                "suspended_to": None,
                "note": "비사업용 토지 +10%p",
            },
        ],
        # table_type -> [(min_years, max_years, rate)]
        "ltcg_rates": {
            # 일반: 3년 6%부터 1년마다 +2%p, 15년 이상 30%
            "GENERAL": [(y, y + 1, f"0.{(y - 3) * 2 + 6:02d}") for y in range(3, 15)] + [(15, None, "0.30")],
            # 1세대1주택 보유분: 3년 12%부터 1년마다 +4%p, 10년 이상 40%
            "ONE_HOUSE_HOLDING": [(y, y + 1, f"0.{(y - 3) * 4 + 12:02d}") for y in range(3, 10)]
            + [(10, None, "0.40")],
            # 1세대1주택 거주분: 2~3년 8%(보유 3년 이상일 때만, 엔진 처리), 3년 12%부터 +4%p
            "ONE_HOUSE_RESIDENCE": [(2, 3, "0.08")]
            + [(y, y + 1, f"0.{(y - 3) * 4 + 12:02d}") for y in range(3, 10)]
            + [(10, None, "0.40")],
        },
        # (key, value, value_type, description)
        "settings": [
            ("HIGH_PRICE_THRESHOLD", "1200000000", "INT", "고가주택 기준 양도가액"),
            ("BASIC_DEDUCTION", "2500000", "INT", "양도소득 기본공제(연, 자산 그룹별)"),
            ("LOCAL_TAX_RATE", "0.10", "DECIMAL", "지방소득세율(산출세액 대비)"),
            ("UNREGISTERED_RATE", "0.70", "DECIMAL", "미등기 양도 세율"),
            ("ONE_HOUSE_MIN_HOLDING_YEARS", "2", "INT", "1세대1주택 비과세 보유요건"),
            ("ONE_HOUSE_MIN_RESIDENCE_YEARS", "2", "INT", "조정대상지역 취득 주택 거주요건"),
            ("RESIDENCE_REQUIREMENT_FROM", "2017-08-03", "DATE", "거주요건 적용 취득일 기준"),
            ("ONE_HOUSE_LTCG_MIN_RESIDENCE_YEARS", "2", "INT", "1주택 장특공 특례 최소 거주기간"),
            ("TEMP_TWO_HOUSE_DISPOSAL_YEARS", "3", "INT", "일시적 2주택 종전주택 처분기한"),
            ("TEMP_TWO_HOUSE_MIN_GAP_YEARS", "1", "INT", "종전주택 취득 후 신규주택 취득 최소 기간"),
            ("LTCG_MIN_HOLDING_YEARS", "3", "INT", "장특공 최소 보유기간"),
        ],
    },
]

# (sido, sigungu, eupmyeondong, designated_date, released_date, note)
# ⚠️ db.md §5.7의 예시 목록입니다. 국토교통부 고시로 전국 지정·해제 이력을 채워야 합니다.
REGULATED_AREAS: list[tuple[str, str, str | None, str, str | None, str | None]] = [
    ("서울특별시", "강남구", None, "2017-08-03", None, "계속 지정"),
    ("서울특별시", "서초구", None, "2017-08-03", None, "계속 지정"),
    ("서울특별시", "송파구", None, "2017-08-03", None, "계속 지정"),
    ("서울특별시", "용산구", None, "2017-08-03", None, "계속 지정"),
    ("서울특별시", "마포구", None, "2017-08-03", "2023-01-05", "1차 지정 기간"),
    ("서울특별시", "마포구", None, "2025-10-16", None, "재지정"),
    ("경기도", "과천시", None, "2017-08-03", "2023-01-05", None),
    ("경기도", "과천시", None, "2025-10-16", None, "재지정"),
    ("경기도", "성남시 분당구", None, "2025-10-16", None, None),
]
