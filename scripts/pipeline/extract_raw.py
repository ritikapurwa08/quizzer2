#!/usr/bin/env python3
"""
Stage 1: Font-aware Raw Text Extraction + APS-DV -> Unicode Devanagari Converter
for YCT / RPSC / RSMSSB PDFs in data/questions/world_india_gk/.

Usage:
  uv run --with pymupdf python scripts/pipeline/extract_raw.py
"""

from __future__ import annotations

import glob
import os
import re
from pathlib import Path
import pymupdf

PDF_DIR = Path("data/questions/world_india_gk")
RAW_OUT_DIR = PDF_DIR / "raw"

# Exact APS-DV / Chanakya legacy glyph -> Unicode Devanagari mapping
# Ordered longest-match first during tokenization.
APS_DV_MULTI: list[tuple[str, str]] = [
    # Full consonants / conjuncts with 'e' / 'â'
    ("keâ", "क"),
    ("ke", "क"),
    ("Ke", "ख"),
    ("K", "ख़"),
    ("ie", "ग"),
    ("Ie", "घ"),
    ("³e", "ङ"),
    ("Ûe", "च"),
    ("Ú", "छ"),
    ("pe", "ज"),
    ("Pe", "झ"),
    ("×", "ञ"),
    ("š", "ट"),
    ("'", "ठ"),
    ('"', "ठ"),
    ("[", "ड"),
    ("Ì[", "ड़"),
    ("{", "ढ"),
    ("Ì{", "ढ़"),
    ("Ce", "ण"),
    ("le", "त"),
    ("Le", "थ"),
    ("o", "द"),
    ("Oe", "ध"),
    ("O", "ध्"),
    ("ve", "न"),
    ("he", "प"),
    ("Heâ", "फ"),
    ("He", "फ"),
    ("ye", "ब"),
    ("Ye", "भ"),
    ("ce", "म"),
    ("Ùe", "य"),
    ("j", "र"),
    ("ue", "ल"),
    ("Je", "व"),
    ("Me", "श"),
    ("<", "ष"),
    ("me", "स"),
    ("n", "ह"),
    ("#e", "क्ष"),
    ("$e", "त्र"),
    ("Áe", "ज्ञ"),
    ("ße", "श्र"),
    # Special conjuncts & half/full forms
    ("Øe", "प्र"),
    ("Ø", "प्र"),
    ("«e", "ग्र"),
    ("«", "ग्र"),
    ("Õe", "श्व"),
    ("Õ", "श्व"),
    ("§e", "श्च"),
    ("§", "श्च्"),
    ("òe", "त्त"),
    ("ò", "त्त"),
    ("óe", "ट्ट"),
    ("ó", "ट्ट"),
    ("ö", "द्द"),
    ("ål", "क्त"),
    ("°", "ष्ट"),
    ("ÿ", "ष्ठ"),
    ("Ë", "हृ"),
    ("É", "द्व"),
    ("Å", "द्य"),
    ("ê", "द्र"),
    ("ç", "्र"),
    ("Ç", "्र"),
    ("^", "्र"),
    ("£", "्र"),
    ("¤", "रू"),
    ("ª", "रु"),
    ("®", "रु"),
    ("=", "ृ"),
    ("¥", "ऋ"),
    # Vowels
    ("Dee@", "ऑ"),
    ("Deew", "औ"),
    ("Dees", "ओ"),
    ("Dee", "आ"),
    ("De", "अ"),
    ("F&", "ई"),
    ("F", "इ"),
    ("G", "उ"),
    ("T", "ऊ"),
    ("Ss", "ऐ"),
    ("S", "ए"),
    # Half consonants (when not followed by 'e'/'â')
    ("k", "क्"),
    ("i", "ग्"),
    ("I", "घ्"),
    ("Û", "च्"),
    ("p", "ज्"),
    ("P", "झ्"),
    ("C", "ण्"),
    ("l", "त्"),
    ("L", "थ्"),
    ("v", "न्"),
    ("h", "प्"),
    ("H", "फ्"),
    ("y", "ब्"),
    ("Y", "भ्"),
    ("c", "म्"),
    ("Ù", "य्"),
    ("u", "ल्"),
    ("J", "व्"),
    ("M", "श्"),
    ("m", "स्"),
    ("#", "क्ष्"),
    ("$", "त्र्"),
    ("Á", "ज्ञ्"),
    ("ß", "श्र्"),
    # Matras & signs
    ("ee@", "ॉ"),
    ("eew", "ौ"),
    ("ees", "ो"),
    ("ee", "ा"),
    ("ef", "ि"),  # needs reordering before consonant
    ("f", "ि"),   # when preceding 'e' was consumed by 'ee' (e.g. Oeeefvekeâ)
    ("er", "ी"),
    ("eR", "ीं"),
    ("es", "ो"),
    ("ew", "ौ"),
    ("e@", "ॉ"),
    ("e", "ा"),
    ("g", "ु"),
    ("t", "ू"),
    ("s", "े"),
    ("w", "ै"),
    ("W", "ें"),
    ("b", "ं"),
    ("B", "ँ"),
    ("d", "्"),
    (":", "ः"),
    ("~", "।"),
    ("Ì", "़"),
    ("â", ""),    # right-half glyph artifact of क/फ after matra
    ("&", "\u0930\u094D_REPH"),  # reph (र्) placed after consonant, moves before
]

# Build lookup dict sorted by key length descending
APS_MAP = dict(APS_DV_MULTI)
APS_KEYS = sorted(APS_MAP.keys(), key=len, reverse=True)

DEVANAGARI_CONSONANTS = set(
    "कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहक्षत्रज्ञश्रड़ढ़क़ख़ग़ज़फ़"
)
DEVANAGARI_MATRAS = set("ािीुूृेैोौॉंँः्")


def is_aps_font(font_name: str) -> bool:
    fn = (font_name or "").upper()
    return "APS-DV" in fn or "DVYG" in fn or "KRUTI" in fn or "CHANAKYA" in fn


def convert_aps_dv_to_unicode(text: str) -> str:
    """Convert APS-DV / Chanakya encoded string to Unicode Devanagari."""
    if not text:
        return ""

    # Tokenize longest-match
    tokens: list[str] = []
    i = 0
    n = len(text)
    while i < n:
        matched = False
        for k in APS_KEYS:
            if text.startswith(k, i):
                tokens.append(APS_MAP[k])
                i += len(k)
                matched = True
                break
        if not matched:
            tokens.append(text[i])
            i += 1

    # Pass 1: Reorder 'ि' (short i matra) which appears BEFORE its consonant cluster in APS-DV
    out: list[str] = []
    idx = 0
    while idx < len(tokens):
        if tokens[idx] == "ि" and idx + 1 < len(tokens):
            # Collect consonant cluster (e.g., half consonants ending in ् + full consonant)
            cluster = []
            j = idx + 1
            while j < len(tokens):
                tok = tokens[j]
                cluster.append(tok)
                j += 1
                # Stop after a full consonant (not ending in virama '्')
                if tok and not tok.endswith("्") and any(ch in DEVANAGARI_CONSONANTS for ch in tok):
                    break
                # Safety: don't swallow spaces/punctuation
                if tok in (" ", "\n", "\t", "-", "(", ")", ",", "."):
                    break
            out.extend(cluster)
            out.append("ि")
            idx = j
        else:
            out.append(tokens[idx])
            idx += 1

    joined = "".join(out)

    # Pass 2: Handle Reph ('\u0930\u094D_REPH') which appears AFTER the consonant+matra in APS-DV
    # Move 'र्' before the preceding consonant cluster
    while "\u0930\u094D_REPH" in joined:
        pos = joined.index("\u0930\u094D_REPH")
        # Walk backwards over matras + consonant + any preceding half-consonant
        start = pos - 1
        while start >= 0 and joined[start] in DEVANAGARI_MATRAS:
            start -= 1
        if start >= 0 and joined[start] in DEVANAGARI_CONSONANTS:
            while start - 2 >= 0 and joined[start - 1] == "्" and joined[start - 2] in DEVANAGARI_CONSONANTS:
                start -= 2
            joined = joined[:start] + "र्" + joined[start:pos] + joined[pos + len("\u0930\u094D_REPH"):]
        else:
            joined = joined[:pos] + "र्" + joined[pos + len("\u0930\u094D_REPH"):]

    return joined


def extract_page_unicode(page: pymupdf.Page) -> str:
    """Extract text from a PyMuPDF page, decoding only APS-DV/DVYG0 spans."""
    page_dict = page.get_text("dict")
    lines_out: list[str] = []
    for block in page_dict.get("blocks", []):
        if block.get("type") != 0:
            continue
        for line in block.get("lines", []):
            parts: list[str] = []
            for span in line.get("spans", []):
                txt = span.get("text", "")
                if not txt:
                    continue
                if is_aps_font(span.get("font", "")):
                    parts.append(convert_aps_dv_to_unicode(txt))
                else:
                    parts.append(txt)
            line_str = "".join(parts).strip()
            if line_str:
                lines_out.append(line_str)
    return "\n".join(lines_out)


def classify_pdf(filename: str) -> tuple[str, str]:
    fn = filename.lower()
    if "world" in fn or "वर्ल्ड" in fn:
        return ("World Geography", "world_geography_raw.txt")
    if "geography" in fn:
        return ("Indian Geography", "indian_geography_raw.txt")
    if "polity" in fn:
        return ("Indian Polity", "indian_polity_raw.txt")
    if "econom" in fn or "अर्थ" in fn:
        return ("Indian Economy", "indian_economy_raw.txt")
    return (filename, f"{Path(filename).stem}_raw.txt")


def main() -> None:
    RAW_OUT_DIR.mkdir(parents=True, exist_ok=True)
    pdfs = sorted(glob.glob(str(PDF_DIR / "*.pdf")))
    if not pdfs:
        print(f"No PDF files found in {PDF_DIR}")
        return

    print(f"Found {len(pdfs)} PDF(s) in {PDF_DIR}:\n")
    total_ans = 0

    for pdf_path in pdfs:
        fname = os.path.basename(pdf_path)
        subject, out_name = classify_pdf(fname)
        doc = pymupdf.open(pdf_path)

        pages_text: list[str] = []
        book_pages: list[int] = []
        ans_count = 0

        for idx, page in enumerate(doc):
            unicode_txt = extract_page_unicode(page)
            # Detect printed book page number from top lines
            first_nums = re.findall(r"^\s*(\d{2,4})\s*$", unicode_txt.splitlines()[0]) if unicode_txt.splitlines() else []
            if first_nums:
                book_pages.append(int(first_nums[0]))

            ans_count += len(re.findall(r"\bAns\.?\s*\([a-e]\)", unicode_txt, re.I))
            pages_text.append(f"=== PDF_PAGE {idx + 1} ===\n{unicode_txt}")

        out_path = RAW_OUT_DIR / out_name
        out_path.write_text("\n\n".join(pages_text), encoding="utf-8")

        book_range = f"{min(book_pages)}–{max(book_pages)}" if book_pages else "N/A"
        total_ans += ans_count
        print(
            f"- {subject} ({fname}):\n"
            f"    PDF Pages: 1–{len(doc)} (Book Pages: {book_range})\n"
            f"    Extracted Questions (Ans. markers): {ans_count}\n"
            f"    Saved -> {out_path}"
        )

    print(f"\nTotal Extracted Questions across available PDFs: {total_ans}")


if __name__ == "__main__":
    main()
