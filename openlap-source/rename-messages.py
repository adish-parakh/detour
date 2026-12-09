#!/usr/bin/env python3
"""Run from the root of the LibreCorsa checkout: renames the game in every language's interface text."""
import glob, json

def walk(o, key=None):
    if isinstance(o, dict):
        return {k: walk(v, k) for k, v in o.items()}
    if isinstance(o, list):
        return [walk(v, key) for v in o]
    if isinstance(o, str):
        if key == "gameBy":
            return "Open Lap is an unofficial fork of LibreCorsa by <name>{maker}</name>"
        return o.replace("LibreCorsa", "Open Lap")
    return o

for f in glob.glob("src/i18n/messages/*/*.json"):
    data = walk(json.load(open(f)))
    open(f, "w").write(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
