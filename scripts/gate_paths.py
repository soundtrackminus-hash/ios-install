#!/usr/bin/env python3
"""Где лежат файлы каталогов.

Имена каталогов завязаны на пароль сайта (см. корневой gate.js): файл называется
<префикс>.<исходное имя>, где префикс = PBKDF2-SHA256(пароль, соль, 200000, 16 байт).hex().
Поэтому без пароля файл невозможно даже найти, а скриптам пароль знать не нужно —
они находят уже существующий файл в репозитории.
"""
import glob
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def catalog_path(name, base=None, create=False):
    """Путь к файлу каталога. name — исходное имя, напр. 'catalog.json'."""
    base = str(base or ROOT)
    direct = os.path.join(base, name)
    hits = sorted(glob.glob(os.path.join(base, '*.' + name)))
    if not hits:
        if os.path.exists(direct) or create:
            return direct              # ещё не переименован / нужно создать
        raise SystemExit('не нашёл файл каталога %r в %s' % (name, base))
    if len(hits) > 1:
        raise SystemExit('несколько подходящих файлов %r: %s' % (name, hits))
    return hits[0]
