import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATASET_DIR = ROOT / 'ayush_datasets'
files = ['identity.md', 'education.md', 'technical-profile.md', 'lifestyle.md']

SECRET_PATTERNS = [
    (re.compile(r'(?i)(?:password|passwd|pwd|private_key|token|api[_-]?key)\s*[:=]\s*[\'"][^\'"]{6,}[\'"]'), 'Generic credential assignment'),
    (re.compile(r'ghp_[A-Za-z0-9]{36}'), 'GitHub Personal Access Token'),
    (re.compile(r'gho_[A-Za-z0-9]{36}'), 'GitHub OAuth Token'),
    (re.compile(r'AIza[0-9A-Za-z-_]{35}'), 'Google API Key'),
    (re.compile(r'ey[A-Za-z0-9-_=]+\.ey[A-Za-z0-9-_=]+\.[A-Za-z0-9-_.+/=]*'), 'JSON Web Token (JWT)'),
    (re.compile(r'-----BEGIN [A-Z ]*PRIVATE KEY-----'), 'Private Key Block')
]

summary = {}
quarantined = []
all_headings = {}

for fname in files:
    fpath = DATASET_DIR / fname
    if not fpath.exists():
        print(f"MISSING: {fname}")
        continue
    content = fpath.read_text(encoding='utf-8')
    size = fpath.stat().st_size
    lines = content.splitlines()
    words = len(re.findall(r'\S+', content))
    chars = len(content)
    
    headings = [line.strip() for line in lines if line.startswith('#')]
    h1 = len([h for h in headings if h.startswith('# ')])
    h2 = len([h for h in headings if h.startswith('## ')])
    h3 = len([h for h in headings if h.startswith('### ')])
    
    has_devanagari = bool(re.search(r'[\u0900-\u097F]', content))
    table_lines = len([l for l in lines if '|' in l and l.strip().startswith('|')])
    list_items = len([l for l in lines if re.match(r'^\s*[-*+]\s+', l) or re.match(r'^\s*\d+\.\s+', l)])
    
    # Secret scanning
    found_secrets = []
    for pattern, p_name in SECRET_PATTERNS:
        matches = pattern.finditer(content)
        for m in matches:
            found_secrets.append(p_name)
            quarantined.append((fname, p_name))
            
    summary[fname] = {
        'bytes': size,
        'chars': chars,
        'words': words,
        'lines': len(lines),
        'headings_total': len(headings),
        'h1': h1, 'h2': h2, 'h3': h3,
        'table_lines': table_lines,
        'list_items': list_items,
        'has_devanagari': has_devanagari,
        'estimated_tokens': int(chars / 3.8),
        'suspected_secrets': len(found_secrets)
    }
    all_headings[fname] = headings[:10] # sample top headings

print("=== DATASET ANALYSIS SUMMARY ===")
print(json.dumps(summary, indent=2))
print("\n=== QUARANTINED SECRETS ===")
print("Quarantined items count:", len(quarantined))
for q in quarantined:
    print(f"  [QUARANTINE] File: {q[0]}, Type: {q[1]}")

print("\n=== SAMPLE TOP HEADINGS ===")
for fname, hlist in all_headings.items():
    print(f"[{fname}]")
    for h in hlist[:6]:
        print(f"   {h}")
