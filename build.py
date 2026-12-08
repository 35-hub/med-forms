"""Embed protocols/*.md into app.src.html -> index.html"""
import json, pathlib
root = pathlib.Path(__file__).parent
protocols = {p.stem: p.read_text(encoding="utf-8") for p in sorted((root / "protocols").glob("*.md"))}
src = (root / "app.src.html").read_text(encoding="utf-8")
marker = "/*__PROTOCOLS__*/"
assert marker in src
out = src.replace(marker, "const PROTOCOLS = " + json.dumps(protocols, ensure_ascii=False).replace("</", "<\\/") + ";")
(root / "index.html").write_text(out, encoding="utf-8")
print("index.html built with", ", ".join(protocols))
