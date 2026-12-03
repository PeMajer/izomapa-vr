"""Autobusy (doplněk): předá prohlížeči volby z assets/doplnky/autobusy.json. Data spojů jsou v site/mhd.json (mhd.py),
prohlížeč je bere přes Izomapa.getMhd()."""
from __future__ import annotations

import json
from typing import Any


def build_overlay(ctx: dict[str, Any]) -> dict[str, Any] | bool:
    f = ctx['data_file']
    if not f.is_file():
        return False
    raw = json.loads(f.read_text(encoding='utf-8'))
    if raw.get('enabled', True) is False:
        return False
    zast = [str(z) for z in raw.get('zastavky') or [] if str(z).strip()]
    try:
        hodin = max(1, min(24, float(raw.get('hodin', 4))))
    except (TypeError, ValueError):
        hodin = 4
    return {'zastavky': zast, 'hodin': hodin, 'nazev': str(raw.get('nazev') or 'Autobusy')}
