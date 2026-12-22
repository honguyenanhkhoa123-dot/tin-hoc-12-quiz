#!/usr/bin/env python3
"""
Build normalized static quiz data (`data/questions.json`) for Tin hoc 12 interactive quiz app.
Reads READ-ONLY source datasets from `../eduquiz-pdf/data/`.
"""

from __future__ import annotations

import json
import random
import re
from collections import Counter
from datetime import datetime, timezone
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE_DIR = ROOT.parent / "eduquiz-pdf" / "data"
EDUQUIZ_PATH = SOURCE_DIR / "eduquiz_content.json"
DRIVE_PATH = SOURCE_DIR / "drive_questions.json"
SUPPLEMENT_PATH = SOURCE_DIR / "uploaded_supplement_raw.json"
OUT_PATH = ROOT / "data" / "questions.json"

SHUFFLE_SEED = 20261222
BALANCE_OPTION_SECTIONS = {"bo-sung-kttx-chu-de-f", "bo-sung-ktdk-khmt"}

GROUPS = [
    {"id": "common", "title": "Phần chung: Bài 1–6", "badge": "Phần chung"},
    {"id": "html", "title": "Chủ đề 4 – HTML: Bài 7–10", "badge": "HTML"},
    {"id": "khmt", "title": "Chủ đề 6 – KHMT & Đề định kỳ CS", "badge": "KHMT"},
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
    "bo-sung-kttx-chu-de-f": {"group": "html", "shortTitle": "KTTX Chủ đề F"},
    "drive-de-cd6-102": {"group": "khmt", "shortTitle": "Đề CĐ6 102"},
    "drive-de-cd6-101": {"group": "khmt", "shortTitle": "Đề CĐ6 101"},
    "bo-sung-ktdk-khmt": {"group": "khmt", "shortTitle": "Đề định kỳ KHMT"},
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
    "bo-sung-kttx-chu-de-f",
    "drive-de-cd6-102",
    "drive-de-cd6-101",
    "bo-sung-ktdk-khmt",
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
        "title": "Phạm vi KHMT (Bài 1–6 + HTML 7–10 + CĐ6 22–24 + 2 Đề bổ sung)",
        "shortTitle": "Phạm vi KHMT",
        "description": "Bài 1–6, Đề HTML 102, KTTX Chủ đề F, Đề CĐ6 102 & Đề định kỳ KHMT",
        "sectionIds": [
            "bai-1",
            "bai-2",
            "bai-3",
            "bai-4",
            "bai-5",
            "bai-6",
            "drive-de-html-102",
            "bo-sung-kttx-chu-de-f",
            "drive-de-cd6-102",
            "bo-sung-ktdk-khmt",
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
        "title": "Toàn bộ ngân hàng (17 chuyên đề)",
        "shortTitle": "Toàn bộ 17 chuyên đề",
        "description": "Tổng hợp toàn bộ câu hỏi Trắc nghiệm & Đúng/Sai",
        "sectionIds": list(SECTION_ORDER),
        "filterType": "all",
    },
    {
        "id": "true-false",
        "title": "Chỉ câu Đúng/Sai (114 câu)",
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


def normalize_question(
    section_id: str,
    q: dict,
    fallback_num: int,
    rng: random.Random | None = None,
    target_slot: int | None = None,
) -> dict:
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
        ans = (q.get("answer") or "").strip().upper()
        if ans not in ("A", "B", "C", "D"):
            raise ValueError(f"MCQ {qid} invalid answer: {ans!r}")

        parsed_opts = []
        for idx, raw_opt in enumerate(raw_opts):
            orig_key = "ABCD"[idx]
            parsed_opts.append(
                {
                    "text": strip_option_prefix(raw_opt, orig_key),
                    "is_correct": orig_key == ans,
                }
            )

        orig_correct = next(o for o in parsed_opts if o["is_correct"])
        orig_correct_text = orig_correct["text"]

        if rng is not None:
            if target_slot is not None and 0 <= target_slot < 4:
                distractors = [o for o in parsed_opts if not o["is_correct"]]
                rng.shuffle(distractors)
                parsed_opts = distractors[:target_slot] + [orig_correct] + distractors[target_slot:]
            else:
                rng.shuffle(parsed_opts)

        options = []
        new_ans = None
        for idx, item in enumerate(parsed_opts):
            new_key = "ABCD"[idx]
            options.append({"key": new_key, "text": item["text"]})
            if item["is_correct"]:
                new_ans = new_key

        assert new_ans in ("A", "B", "C", "D"), f"Remap failed for {qid}"
        mapped_text = next(o["text"] for o in options if o["key"] == new_ans)
        assert mapped_text == orig_correct_text, f"Answer text mismatch after shuffle in {qid}"

        return {
            "id": qid,
            "sectionId": section_id,
            "number": num,
            "type": "mcq",
            "stem": stem,
            "options": options,
            "answer": new_ans,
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


def _norm_text(text: str) -> str:
    cleaned = re.sub(r"```[\s\S]*?```", " ", text or "")
    cleaned = re.sub(r"[^\w\s]", " ", cleaned.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def run_overlap_audit(questions_out: list[dict]) -> None:
    base_qs = []
    for q in questions_out:
        if q["sectionId"] not in BALANCE_OPTION_SECTIONS:
            tn = _norm_text(q["stem"])
            base_qs.append((q["id"], tn, set(tn.split())))
    new_qs = [q for q in questions_out if q["sectionId"] in BALANCE_OPTION_SECTIONS]

    exact = 0
    near = 0
    distinct = 0
    for q in new_qs:
        qn = _norm_text(q["stem"])
        qw = set(qn.split())
        best = 0.0
        for _, bn, bw in base_qs:
            if not qw or not bw:
                continue
            # Fast upper-bound filter using word overlap before SequenceMatcher
            if len(qw & bw) / max(len(qw), len(bw)) < 0.25:
                continue
            sim = SequenceMatcher(None, qn, bn).ratio()
            if sim > best:
                best = sim
        if best >= 0.90:
            exact += 1
        elif best >= 0.65:
            near += 1
        else:
            distinct += 1

    print(
        f"Overlap audit ({len(new_qs)} supplement vs {len(base_qs)} existing): "
        f"exact={exact}, near_similar(0.65-0.89)={near}, brand_new(<0.65)={distinct}."
    )


def main() -> None:
    raw_sections: dict[str, tuple[str, dict]] = {}

    sources = [
        ("eduquiz", EDUQUIZ_PATH),
        ("drive", DRIVE_PATH),
        ("supplement", SUPPLEMENT_PATH),
    ]
    for source_name, path in sources:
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

    rng = random.Random(SHUFFLE_SEED)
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
        sec_rng = rng if sid in BALANCE_OPTION_SECTIONS else None
        sec_ans_dist: Counter[str] = Counter()
        target_slots: list[int] = []
        if sec_rng is not None:
            mcq_in_sec = sum(1 for q in sec["questions"] if (q.get("type") or "").strip() == "mcq")
            target_slots = ([0, 1, 2, 3] * ((mcq_in_sec // 4) + 1))[:mcq_in_sec]
            sec_rng.shuffle(target_slots)
        slot_cursor = 0

        for idx, q in enumerate(sec["questions"], start=1):
            slot = None
            if sec_rng is not None and (q.get("type") or "").strip() == "mcq":
                slot = target_slots[slot_cursor]
                slot_cursor += 1
            norm = normalize_question(sid, q, idx, rng=sec_rng, target_slot=slot)
            if norm["id"] in seen_qids:
                raise ValueError(f"Duplicate question id: {norm['id']}")
            seen_qids.add(norm["id"])
            questions_out.append(norm)
            if norm["type"] == "mcq":
                sec_mcq += 1
                total_mcq += 1
                sec_ans_dist[norm["answer"]] += 1
            else:
                sec_tf += 1
                total_tf += 1

        if sid in BALANCE_OPTION_SECTIONS:
            print(f"Balanced MCQ answers for {sid}: {dict(sorted(sec_ans_dist.items()))}")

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

    assert len(questions_out) == 662, f"Expected 662 questions, got {len(questions_out)}"
    assert total_mcq == 548, f"Expected 548 MCQ, got {total_mcq}"
    assert total_tf == 114, f"Expected 114 TF, got {total_tf}"
    assert len(sections_out) == 17, f"Expected 17 sections, got {len(sections_out)}"

    run_overlap_audit(questions_out)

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
