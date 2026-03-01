"""
PDF Quiz Generator API — Production Build
FastAPI + Anthropic Claude

Deploy to Railway, Render, or Fly.io.
Set ANTHROPIC_API_KEY as an environment variable in your cloud dashboard.
"""

import os
import base64
import json
import re
from typing import List

import anthropic
from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ── Config ─────────────────────────────────────────────────────────────────────

API_KEY = os.environ.get("ANTHROPIC_API_KEY")
if not API_KEY:
    raise RuntimeError("ANTHROPIC_API_KEY environment variable is not set.")

# Set ALLOWED_ORIGINS in your cloud dashboard to your frontend URL
# e.g. ALLOWED_ORIGINS=https://myapp.com,https://www.myapp.com
_raw_origins = os.environ.get("ALLOWED_ORIGINS", "*")
ALLOWED_ORIGINS = [o.strip() for o in _raw_origins.split(",")]

# ── App ────────────────────────────────────────────────────────────────────────

app = FastAPI(
    title="PDF Quiz Generator API",
    description="Upload a PDF → Claude reads it → returns quiz questions.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

client = anthropic.Anthropic(api_key=API_KEY)

# ── Models ─────────────────────────────────────────────────────────────────────

class Question(BaseModel):
    id: int
    question: str
    options: List[str]
    correct: int        # 0-based index
    explanation: str

class GenerateResponse(BaseModel):
    questions: List[Question]
    topic_summary: str

class WrongQuestion(BaseModel):
    question: str
    correct_answer: str
    explanation: str

class RemediationRequest(BaseModel):
    wrong_questions: List[WrongQuestion]

class RemediationResponse(BaseModel):
    questions: List[Question]

# ── Helpers ────────────────────────────────────────────────────────────────────

SCHEMA_EXAMPLE = """[
  {
    "id": 1,
    "question": "Clear question about a concept?",
    "options": ["A) First option", "B) Second option", "C) Third option", "D) Fourth option"],
    "correct": 0,
    "explanation": "Why this is correct, referencing the material."
  }
]"""

def parse_questions(text: str) -> List[dict]:
    match = re.search(r"\[[\s\S]*\]", text)
    if not match:
        raise ValueError("No JSON array found in model response.")
    data = json.loads(match.group())
    for q in data:
        assert all(k in q for k in ("id", "question", "options", "correct", "explanation")), \
            f"Missing fields in question: {q}"
        assert len(q["options"]) == 4, "Each question must have 4 options."
        assert 0 <= int(q["correct"]) <= 3, "'correct' must be 0-3."
    return data

def first_sentence(text: str) -> str:
    for line in text.strip().splitlines():
        stripped = line.strip()
        if stripped and not stripped.startswith("["):
            return stripped[:200]
    return "Quiz generated from your document."

# ── Routes ─────────────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    return {"status": "ok", "model": "claude-sonnet-4-20250514"}


@app.post("/api/generate-questions", response_model=GenerateResponse)
async def generate_questions(
    file: UploadFile = File(...),
    num_questions: int = Form(default=10, ge=5, le=30),
):
    """Upload a PDF and receive AI-generated multiple choice questions."""

    if file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are accepted.")

    pdf_bytes = await file.read()
    if len(pdf_bytes) > 20 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="PDF too large. Maximum 20 MB.")

    pdf_b64 = base64.standard_b64encode(pdf_bytes).decode("utf-8")

    system = (
        "You are an expert educator and quiz designer. Read documents carefully and generate "
        "high-quality multiple choice questions that:\n"
        "- Test genuine understanding, not surface-level recall\n"
        "- Have one clearly correct answer and three plausible distractors\n"
        "- Cover a range of difficulty (easy, medium, hard)\n"
        "- Are unambiguous and well-worded\n"
        "- Include clear explanations referencing the source material\n\n"
        "Always return valid JSON exactly matching the requested schema. No markdown, no code fences."
    )

    user = (
        f"Read the attached PDF carefully, then generate exactly {num_questions} "
        "multiple choice questions based on its content.\n\n"
        "First, write ONE sentence describing what this document is about.\n\n"
        f"Then return ONLY a valid JSON array — no markdown, no backticks:\n{SCHEMA_EXAMPLE}\n\n"
        "Requirements:\n"
        "- Questions must come directly from the document content\n"
        "- Each question tests a different concept or section\n"
        "- Distractors are plausible but wrong upon reflection\n"
        "- Explanations cite the relevant part of the document\n"
        "- Spread questions across the FULL document, not just the beginning"
    )

    try:
        message = client.messages.create(
            model="claude-sonnet-4-20250514",
            max_tokens=4096,
            system=system,
            messages=[{
                "role": "user",
                "content": [
                    {
                        "type": "document",
                        "source": {
                            "type": "base64",
                            "media_type": "application/pdf",
                            "data": pdf_b64,
                        },
                    },
                    {"type": "text", "text": user},
                ],
            }],
        )
    except anthropic.APIStatusError as e:
        raise HTTPException(status_code=502, detail=f"Claude API error: {e.message}")

    try:
        raw = parse_questions(message.content[0].text)
    except (ValueError, AssertionError, json.JSONDecodeError) as e:
        raise HTTPException(status_code=500, detail=f"Failed to parse questions: {e}")

    return GenerateResponse(
        questions=[Question(**q) for q in raw],
        topic_summary=first_sentence(message.content[0].text),
    )


@app.post("/api/remediation", response_model=RemediationResponse)
async def generate_remediation(body: RemediationRequest):
    """Generate targeted remediation questions for concepts a student missed."""

    if not body.wrong_questions:
        raise HTTPException(status_code=400, detail="No wrong questions provided.")

    missed = "\n\n".join(
        f"Topic {i+1}: {wq.question}\n"
        f"Correct answer: {wq.correct_answer}\n"
        f"Why: {wq.explanation}"
        for i, wq in enumerate(body.wrong_questions)
    )

    count = len(body.wrong_questions) * 3

    system = (
        "You are an expert remediation educator. When students miss questions, create "
        "targeted practice that:\n"
        "- Approaches the same concept from multiple angles\n"
        "- Builds from simpler to harder\n"
        "- Reinforces WHY the correct answer is right\n"
        "- Makes concepts memorable through varied framing\n\n"
        "Always return valid JSON. No markdown, no code fences."
    )

    user = (
        f"A student got these questions wrong. Generate exactly {count} new questions "
        f"to help them master these topics (3 per missed topic).\n\n"
        f"Missed topics:\n{missed}\n\n"
        f"Return ONLY a valid JSON array:\n{SCHEMA_EXAMPLE}"
    )

    try:
        message = client.messages.create(
            model="claude-sonnet-4-20250514",
            max_tokens=4096,
            system=system,
            messages=[{"role": "user", "content": user}],
        )
    except anthropic.APIStatusError as e:
        raise HTTPException(status_code=502, detail=f"Claude API error: {e.message}")

    try:
        raw = parse_questions(message.content[0].text)
    except (ValueError, AssertionError, json.JSONDecodeError) as e:
        raise HTTPException(status_code=500, detail=f"Failed to parse remediation: {e}")

    return RemediationResponse(questions=[Question(**q) for q in raw])
