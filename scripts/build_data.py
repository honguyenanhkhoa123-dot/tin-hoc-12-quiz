#!/usr/bin/env python3
"""
Build normalized static quiz data (`data/questions.json`) for Tin hoc 12 interactive quiz app.
Reads READ-ONLY source datasets from `../eduquiz-pdf/data/`.
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE_DIR = ROOT.parent / "eduquiz-pdf" / "data"
EDUQUIZ_PATH = SOURCE_DIR / "eduquiz_content.json"
DRIVE_PATH = SOURCE_DIR / "drive_questions.json"
OUT_PATH = ROOT / "data" / "questions.json"

GROUPS = [
    {"id": "common", "title": "Phần chung: Bài 1–6", "badge": "Phần chung"},
    {"id": "html", "title": "Chủ đề 4 – HTML: Bài 7–10", "badge": "HTML"},
    {"id": "khmt", "title": "Chủ đề 6 – KHMT: Bài 22–24", "badge": "KHMT"},
    {"id": "ict", "title": "Định hướng ICT: Bài 22–26 & KTTX 1", "badge": "ICT"},
]

SECTION_META: dict[str, dict[str, str]] = {
    "bai-1": {"group": "common", "shortTitle": "Bài 1"},
    "bai-2": {"group": "common", "shortTitle": "Bài 2"},
    "bai-3": {"group": "common", "shortTitle": "Bài 3"},
    "bai-4": {"group": "common", "shortTitle": "Bài 4"},
    "bai-5": {"group": "common", "shortTitle": "Bài 5"},
    "bai-6": {"group": "common", "shortTitle": "Bài 6"},
    "drive-de-html-102": {"group": "html", "shortTitle": "Đề HTML 102"},
    "drive-de-cd6-102": {"group": "khmt", "shortTitle": "Đề CĐ6 102"},
    "drive-de-cd6-101": {"group": "khmt", "shortTitle": "Đề CĐ6 101"},
    "bai-22": {"group": "ict", "shortTitle": "Bài 22"},
    "bai-23": {"group": "ict", "shortTitle": "Bài 23"},
    "bai-24": {"group": "ict", "shortTitle": "Bài 24"},
    "bai-25": {"group": "ict", "shortTitle": "Bài 25"},
    "bai-26": {"group": "ict", "shortTitle": "Bài 26"},
    "kiem-tra-thuong-xuyen-1": {"group": "ict", "shortTitle": "KTTX 1"},
}

SECTION_ORDER = [
    "bai-1",
    "bai-2",
    "bai-3",
    "bai-4",
    "bai-5",
    "bai-6",
    "drive-de-html-102",
    "drive-de-cd6-102",
    "drive-de-cd6-101",
    "bai-22",
    "bai-23",
    "bai-24",
    "bai-25",
    "bai-26",
    "kiem-tra-thuong-xuyen-1",
]

PRESETS = [
    {
        "id": "khmt",
        "title": "Phạm vi KHMT (Bài 1–6 + HTML 7–10 + CĐ6 22–24)",
        "shortTitle": "Phạm vi KHMT",
        "description": "Bài 1–6, Đề KTTX HTML 102 & Đề KTTX CĐ6 102",
        "sectionIds": [
            "bai-1",
            "bai-2",
            "bai-3",
            "bai-4",
            "bai-5",
            "bai-6",
            "drive-de-html-102",
            "drive-de-cd6-102",
        ],
        "filterType": "all",
    },
    {
        "id": "ict",
        "title": "Phạm vi ICT (Bài 1–6 + Bài 22–26 + KTTX 1)",
        "shortTitle": "Phạm vi ICT",
        "description": "Trọn bộ 12 chuyên đề EduQuiz định hướng ICT",
        "sectionIds": [
            "bai-1",
            "bai-2",
            "bai-3",
            "bai-4",
            "bai-5",
            "bai-6",
            "bai-22",
            "bai-23",
            "bai-24",
            "bai-25",
            "bai-26",
            "kiem-tra-thuong-xuyen-1",
        ],
        "filterType": "all",
    },
    {
        "id": "all",
        "title": "Toàn bộ ngân hàng (15 chuyên đề)",
        "shortTitle": "Toàn bộ 15 chuyên đề",
        "description": "Tổng hợp toàn bộ câu hỏi Trắc nghiệm & Đúng/Sai",
        "sectionIds": list(SECTION_ORDER),
        "filterType": "all",
    },
    {
        "id": "true-false",
        "title": "Chỉ câu Đúng/Sai (108 câu)",
        "shortTitle": "Chỉ câu Đúng/Sai",
        "description": "Luyện chuyên sâu toàn bộ dạng 4 mệnh đề a/b/c/d",
        "sectionIds": list(SECTION_ORDER),
        "filterType": "true_false",
    },
]


def strip_option_prefix(raw: str, expected_key: str) -> str:
    text = raw.strip()
    cleaned = re.sub(rf"^{expected_key}[\.\)]\s*", "", text)
    return cleaned.strip()


def normalize_question(section_id: str, q: dict, fallback_num: int) -> dict:
    num = int(q.get("number") or fallback_num)
    qid = f"{section_id}__{num}"
    qtype = (q.get("type") or "").strip()
    stem = (q.get("stem") or "").strip()
    explanation = (q.get("explanation") or "").strip()

    if not stem:
        raise ValueError(f"Empty stem in {qid}")

    if qtype == "mcq":
        raw_opts = q.get("options") or []
        if len(raw_opts) != 4:
            raise ValueError(f"MCQ {qid} must have 4 options, got {len(raw_opts)}")
        options = []
        for idx, raw_opt in enumerate(raw_opts):
            key = "ABCD"[idx]
            options.append({"key": key, "text": strip_option_prefix(raw_opt, key)})
        ans = (q.get("answer") or "").strip().upper()
        if ans not in ("A", "B", "C", "D"):
            raise ValueError(f"MCQ {qid} invalid answer: {ans!r}")
        return {
            "id": qid,
            "sectionId": section_id,
            "number": num,
            "type": "mcq",
            "stem": stem,
            "options": options,
            "answer": ans,
            "explanation": explanation,
        }

    if qtype == "true_false":
        raw_subs = q.get("sub_items") or []
        if len(raw_subs) != 4:
            raise ValueError(f"TF {qid} must have 4 sub_items, got {len(raw_subs)}")
        sub_items = []
        for idx, sub in enumerate(raw_subs):
            label = (sub.get("label") or f"{'abcd'[idx]})").strip()
            text = (sub.get("text") or "").strip()
            ans_str = (sub.get("answer") or "").strip()
            if ans_str not in ("Đúng", "Sai"):
                raise ValueError(f"TF {qid} sub {label} invalid answer: {ans_str!r}")
            sub_items.append(
                {
                    "label": label,
                    "text": text,
                    "isTrue": ans_str == "Đúng",
                }
            )
        return {
            "id": qid,
            "sectionId": section_id,
            "number": num,
            "type": "true_false",
            "stem": stem,
            "sub_items": sub_items,
            "explanation": explanation,
        }

    raise ValueError(f"Unsupported question type {qtype!r} in {qid}")


def main() -> None:
    raw_sections: dict[str, tuple[str, dict]] = {}

    for source_name, path in [("eduquiz", EDUQUIZ_PATH), ("drive", DRIVE_PATH)]:
        if not path.exists():
            raise FileNotFoundError(f"Missing source dataset: {path}")
        data = json.loads(path.read_text(encoding="utf-8"))
        for sec in data.get("sections", []):
            qs = sec.get("questions") or []
            if not qs:
                # Skip empty placeholder sections (e.g. bai-7..bai-10 on EduQuiz)
                continue
            sid = sec["id"]
            if sid in raw_sections:
                raise ValueError(f"Duplicate section id: {sid}")
            raw_sections[sid] = (source_name, sec)

    ordered_ids = [sid for sid in SECTION_ORDER if sid in raw_sections]
    for sid in raw_sections:
        if sid not in ordered_ids:
            ordered_ids.append(sid)

    sections_out: list[dict] = []
    questions_out: list[dict] = []
    seen_qids: set[str] = set()
    total_mcq = 0
    total_tf = 0

    for sid in ordered_ids:
        source_name, sec = raw_sections[sid]
        meta = SECTION_META.get(sid, {"group": "ict", "shortTitle": sid})
        sec_mcq = 0
        sec_tf = 0
        for idx, q in enumerate(sec["questions"], start=1):
            norm = normalize_question(sid, q, idx)
            if norm["id"] in seen_qids:
                raise ValueError(f"Duplicate question id: {norm['id']}")
            seen_qids.add(norm["id"])
            questions_out.append(norm)
            if norm["type"] == "mcq":
                sec_mcq += 1
                total_mcq += 1
            else:
                sec_tf += 1
                total_tf += 1

        sections_out.append(
            {
                "id": sid,
                "group": meta["group"],
                "title": sec["title"].strip(),
                "shortTitle": meta["shortTitle"],
                "source": source_name,
                "totalCount": sec_mcq + sec_tf,
                "mcqCount": sec_mcq,
                "tfCount": sec_tf,
            }
        )

    assert len(questions_out) == 616, f"Expected 616 questions, got {len(questions_out)}"
    assert total_mcq == 508, f"Expected 508 MCQ, got {total_mcq}"
    assert total_tf == 108, f"Expected 108 TF, got {total_tf}"
    assert len(sections_out) == 15, f"Expected 15 sections, got {len(sections_out)}"

    payload = {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "stats": {
            "total": len(questions_out),
            "mcq": total_mcq,
            "trueFalse": total_tf,
            "sections": len(sections_out),
        },
        "groups": GROUPS,
        "presets": PRESETS,
        "sections": sections_out,
        "questions": questions_out,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    size_kb = OUT_PATH.stat().st_size / 1024
    print(
        f"Built {OUT_PATH} ({size_kb:.1f} KB): "
        f"{len(sections_out)} sections, {len(questions_out)} questions "
        f"({total_mcq} MCQ + {total_tf} Đúng/Sai)."
    )


if __name__ == "__main__":
    main()
