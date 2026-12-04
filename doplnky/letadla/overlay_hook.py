"""Letadla (doplněk): karta se skutečnými letadly nad mapou. Polohy letadel stahuje jádro prohlížeče (87-letadla.js,
mesto.json "letadla": true), doplněk jen předá název karty a obdélník mapy v metrech od středu (co je „nad mapou“)."""
from __future__ import annotations

import json
from typing import Any

import geo


def build_overlay(ctx: dict[str, Any]) -> dict[str, Any] | bool:
    f = ctx['data_file']
    if not f.is_file():
        return False
    raw = json.loads(f.read_text(encoding='utf-8') or '{}')
    if raw.get('enabled', True) is False:
        return False
    if not geo.MESTO.get('letadla'):
        print('  letadla: v mesto.json chybí "letadla": true, karta letadel se nezapne')
        return False
    cs = [geo.chunk_center(c) for c in geo.CHUNKS]
    mapa = [round(min(x for x, _ in cs) - geo.HALF), round(min(y for _, y in cs) - geo.HALF),
            round(max(x for x, _ in cs) + geo.HALF), round(max(y for _, y in cs) + geo.HALF)]
    return {'nazev': str(raw.get('nazev') or 'Letadla nad mapou'), 'mapa': mapa}
