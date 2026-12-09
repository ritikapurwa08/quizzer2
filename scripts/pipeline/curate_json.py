#!/usr/bin/env python3
"""
Stage 2: Multi-Worker LLM Fact-Checking, Hindi Standardization, Explanation Generation & Clean JSON Export.

Supports:
  - 15-key parallel Groq workers via GroqKeyManager (GROQ_API_KEYS in .env.local) -> openai/gpt-oss-120b
  - OpenAI (OPENAI_API_KEY) -> gpt-4o
  - xAI Grok (XAI_API_KEY / GROK_API_KEY) -> grok-3

Usage:
  uv run --with openai python scripts/pipeline/curate_json.py --provider auto --batch-size 5 --workers 15
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import os
import re
import sys
import threading
import time
from pathlib import Path
from typing import Any

# Ensure repo root is importable
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from scripts.pipeline.groq_paced_client import GroqKeyManager

BASE_DIR = Path("data/questions/world_india_gk")
RAW_DIR = BASE_DIR / "raw"
OUT_DIR = BASE_DIR / "output"
CHECKPOINT_DIR = BASE_DIR / "checkpoints"

SUBJECTS = [
    ("World Geography", "world_geography_raw.txt", "world_geography.json"),
    ("Indian Geography", "indian_geography_raw.txt", "indian_geography.json"),
    ("Indian Polity", "indian_polity_raw.txt", "indian_polity.json"),
    ("Indian Economy", "indian_economy_raw.txt", "indian_economy.json"),
]

SYSTEM_PROMPT = """आप एक Senior Data Engineer और Chief RPSC/RSMSSB Exam Question Curator हैं।
आपको एक हिंदी प्रतियोगी परीक्षा की किताब (YCT) से निकाला गया रॉ प्रश्न बैच दिया जा रहा है।

प्रत्येक प्रश्न के लिए इन सख्त नियमों का पालन करें:
1. Answer Verification: किताब में दिए गए उत्तर (Ans.) पर आँख बंद करके भरोसा न करें। अपनी तथ्यात्मक रीजनिंग से जांचें कि उत्तर सही है या नहीं। यदि गलत उत्तर छपा हो, तो उसे सही करें।
2. हिंदी भाषा और फ्रेमिंग सुधार: यदि प्रश्न या विकल्पों में APS-DV फॉन्ट रूपांतरण की कोई छोटी त्रुटि (जैसे वर्तनी/मात्रा/अधूरा वाक्य) हो, तो बिना मूल अर्थ बदले उसे RPSC/CET परीक्षा के मानक स्तर की शुद्ध हिंदी में सुधारें।
3. Explanation: हर प्रश्न के साथ 2-3 लाइन की सटीक, तथ्यात्मक और परीक्षा-उपयोगी हिंदी व्याख्या जोड़ें।
4. Topic Tagging: प्रश्न की विषय-वस्तु के अनुसार सटीक हिंदी टॉपिक नाम दें।
5. Strict JSON Output: केवल वैध JSON ऑब्जेक्ट लौटाएं: {"questions": [...]} (कोई अतिरिक्त टेक्स्ट या markdown नहीं)। प्रत्येक आइटम का फॉर्मेट ठीक यह हो:
{
  "id": 1,
  "subject": "<SUBJECT>",
  "topic": "<Topic Name>",
  "question": "<शुद्ध हिंदी में प्रश्न>",
  "options": {
    "A": "<विकल्प 1>",
    "B": "<विकल्प 2>",
    "C": "<विकल्प 3>",
    "D": "<विकल्प 4>"
  },
  "correct_answer": "A",
  "explanation": "<2-3 लाइन की सटीक हिंदी व्याख्या>"
}
"""


def load_env_files() -> None:
    for env_name in (".env.local", ".env"):
        p = Path(env_name)
        if not p.exists():
            continue
        for line in p.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k and k not in os.environ:
                os.environ[k] = v


def split_raw_into_question_blocks(raw_text: str) -> list[str]:
    """Split raw page-tagged text into individual question+answer blocks (1 block per Ans.)."""
    cleaned = re.sub(r"=== PDF_PAGE \d+ ===\n(?:\d{2,4}\nYCT\n)?", "", raw_text)
    chunks = re.split(r"(?=\n\d{1,3}\.(?:\s+|\n))", "\n" + cleaned)
    blocks: list[str] = []
    current: list[str] = []
    for chunk in chunks:
        c = chunk.strip()
        if not c:
            continue
        if current and re.search(r"\bAns\.?\s*\([a-e]\)", "\n".join(current), re.I):
            blocks.append("\n".join(current))
            current = [c]
        else:
            current.append(c)
    if current and re.search(r"\bAns\.?\s*\([a-e]\)", "\n".join(current), re.I):
        blocks.append("\n".join(current))
    return blocks


def extract_json_object(raw_content: str) -> dict[str, Any]:
    """Extract JSON object cleanly even if wrapped in markdown fences."""
    text = (raw_content or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end > start:
            return json.loads(text[start : end + 1])
        raise


def call_groq_batch(
    mgr: GroqKeyManager,
    model: str,
    subject: str,
    blocks: list[str],
    start_id: int,
) -> list[dict[str, Any]]:
    prompt = (
        f"Subject: {subject}\n"
        f"Start sequential 'id' from {start_id}.\n"
        f"नीचे दिए गए सभी {len(blocks)} प्रश्नों को सत्यापित, शुद्ध और JSON में परिवर्तित करें (एक भी प्रश्न न छोड़ें):\n\n"
        + "\n\n---\n\n".join(blocks)
    )
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT.replace("<SUBJECT>", subject)},
        {"role": "user", "content": prompt},
    ]

    for parse_try in range(2):
        resp = mgr.chat_completion(
            messages=messages,
            model=model,
            temperature=0.1,
            max_tokens=8192,
        )
        content = resp["choices"][0]["message"].get("content", "")
        try:
            data = extract_json_object(content)
            items = data.get("questions", [])
            if isinstance(items, list) and len(items) > 0:
                return items
        except Exception as exc:
            print(f"    [JSON parse retry {parse_try + 1}/2] batch@{start_id}: {exc}")
            time.sleep(0.3)

    # Automatic fallback: split failing batch into 1-question calls so nothing is ever lost
    if len(blocks) > 1:
        print(f"    [Fallback] Splitting batch@{start_id} ({len(blocks)} Qs) into single-question calls...")
        combined: list[dict[str, Any]] = []
        for idx, single_block in enumerate(blocks):
            combined.extend(call_groq_batch(mgr, model, subject, [single_block], start_id + idx))
        return combined

    raise RuntimeError(f"Groq single-question batch@{start_id} returned invalid JSON.")


def call_openai_compat_batch(
    client: Any,
    model: str,
    subject: str,
    blocks: list[str],
    start_id: int,
    max_retries: int = 4,
) -> list[dict[str, Any]]:
    prompt = (
        f"Subject: {subject}\n"
        f"Start sequential 'id' from {start_id}.\n"
        f"नीचे दिए गए सभी {len(blocks)} प्रश्नों को सत्यापित, शुद्ध और JSON में परिवर्तित करें:\n\n"
        + "\n\n---\n\n".join(blocks)
    )
    for attempt in range(max_retries):
        try:
            resp = client.chat.completions.create(
                model=model,
                temperature=0.1,
                response_format={"type": "json_object"},
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT.replace("<SUBJECT>", subject)},
                    {"role": "user", "content": prompt},
                ],
            )
            data = extract_json_object(resp.choices[0].message.content or "{}")
            items = data.get("questions", [])
            if isinstance(items, list) and len(items) > 0:
                return items
        except Exception as exc:
            wait_s = 2 ** (attempt + 1)
            print(f"    Retry {attempt + 1}/{max_retries} after error: {exc} (sleeping {wait_s}s)")
            time.sleep(wait_s)
    raise RuntimeError(f"Batch starting at id={start_id} failed after {max_retries} retries.")


def detect_provider(requested: str) -> str:
    if requested != "auto":
        return requested
    if os.getenv("GROQ_API_KEYS") or os.getenv("GROQ_API_KEY"):
        return "groq"
    if os.getenv("OPENAI_API_KEY"):
        return "openai"
    if os.getenv("XAI_API_KEY") or os.getenv("GROK_API_KEY"):
        return "xai"
    raise RuntimeError("No API keys found in .env / .env.local (GROQ_API_KEYS, OPENAI_API_KEY, or XAI_API_KEY).")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--provider", choices=["auto", "groq", "openai", "xai"], default="auto")
    parser.add_argument("--model", default=None)
    parser.add_argument("--batch-size", type=int, default=5)
    parser.add_argument("--workers", type=int, default=15)
    args = parser.parse_args()

    load_env_files()
    provider = detect_provider(args.provider)

    groq_mgr: GroqKeyManager | None = None
    openai_client: Any = None

    if provider == "groq":
        keys_raw = os.getenv("GROQ_API_KEYS", "") or os.getenv("GROQ_API_KEY", "")
        keys = [k.strip() for k in keys_raw.split(",") if k.strip()]
        groq_mgr = GroqKeyManager(keys=keys if keys else None, min_interval_per_key=5.2)
        model = args.model or "openai/gpt-oss-120b"
        workers = min(args.workers, max(1, len(groq_mgr.keys)))
    elif provider == "openai":
        from openai import OpenAI
        openai_client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
        model = args.model or "gpt-4o"
        workers = 1
    else:
        from openai import OpenAI
        key = os.getenv("XAI_API_KEY") or os.getenv("GROK_API_KEY")
        openai_client = OpenAI(api_key=key, base_url="https://api.x.ai/v1")
        model = args.model or "grok-3"
        workers = 1

    print(f"Provider: {provider} | Model: {model} | Batch Size: {args.batch_size} | Workers: {workers}\n")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    CHECKPOINT_DIR.mkdir(parents=True, exist_ok=True)

    report: dict[str, Any] = {"provider": provider, "model": model, "workers": workers, "subjects": {}}
    ckpt_lock = threading.Lock()

    for subject, raw_file, out_file in SUBJECTS:
        raw_path = RAW_DIR / raw_file
        if not raw_path.exists():
            print(f"[SKIP] {subject}: {raw_path} not found.")
            report["subjects"][subject] = {"status": "missing_raw", "saved": 0}
            continue

        blocks = split_raw_into_question_blocks(raw_path.read_text(encoding="utf-8"))
        ckpt_path = CHECKPOINT_DIR / f"{Path(out_file).stem}.ckpt.json"

        batches_map: dict[str, list[dict[str, Any]]] = {}
        if ckpt_path.exists():
            ckpt = json.loads(ckpt_path.read_text(encoding="utf-8"))
            batches_map = ckpt.get("batches", {})

        total_batches = (len(blocks) + args.batch_size - 1) // args.batch_size
        pending = [b for b in range(total_batches) if str(b) not in batches_map]
        print(f"[{subject}] {len(blocks)} blocks -> {total_batches} batches ({len(pending)} pending)")

        def run_one(b_idx: int) -> tuple[int, list[dict[str, Any]]]:
            batch_blocks = blocks[b_idx * args.batch_size : (b_idx + 1) * args.batch_size]
            start_id = b_idx * args.batch_size + 1
            if provider == "groq":
                assert groq_mgr is not None
                items = call_groq_batch(groq_mgr, model, subject, batch_blocks, start_id)
            else:
                items = call_openai_compat_batch(openai_client, model, subject, batch_blocks, start_id)
            return b_idx, items

        if pending:
            with ThreadPoolExecutor(max_workers=workers) as pool:
                futures = {pool.submit(run_one, b_idx): b_idx for b_idx in pending}
                completed_now = 0
                for fut in as_completed(futures):
                    b_idx, items = fut.result()
                    with ckpt_lock:
                        batches_map[str(b_idx)] = items
                        ckpt_path.write_text(
                            json.dumps({"batches": batches_map}, ensure_ascii=False),
                            encoding="utf-8",
                        )
                        completed_now += 1
                        total_done = len(batches_map)
                        if total_done % 5 == 0 or completed_now == len(pending):
                            print(f"  [{subject}] Progress: {total_done}/{total_batches} batches")

        curated: list[dict[str, Any]] = []
        for b_idx in range(total_batches):
            curated.extend(batches_map.get(str(b_idx), []))

        for i, q in enumerate(curated, start=1):
            q["id"] = i
            q["subject"] = subject

        out_path = OUT_DIR / out_file
        out_path.write_text(json.dumps(curated, ensure_ascii=False, indent=2), encoding="utf-8")
        report["subjects"][subject] = {
            "status": "completed",
            "raw_blocks": len(blocks),
            "saved": len(curated),
            "file": str(out_path),
        }
        print(f"  -> Finalized {out_path} ({len(curated)}/{len(blocks)} questions)\n")

    report_path = OUT_DIR / "curation_report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Combined Report saved ->", report_path)


if __name__ == "__main__":
    main()
