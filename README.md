# IncidentFusion 3.0

**From Conflicting Reports to Clearer Emergency Decisions.**

> *Summarization hides contradictions. IncidentFusion exposes them.*

## Overview
IncidentFusion 3.0 is a human-supervised, evidence-aware road incident intelligence prototype designed to operate alongside emergency reporting systems (such as India's 112 ERSS). It transforms fragmented, multilingual (English, Tamil, Hindi, code-mixed), duplicated, and contradictory accident reports into continuously updated, evidence-linked incident records.

## Key Features
- **Claim-Level Evidence Classification (Deterministic):** Classifies individual claims—not whole reports—into `Supported`, `Disputed`, `Unverified`, or `Responder-confirmed`.
- **Source-Independence Analysis:** Distinguishes `Independent` witnesses from `Dependent` (forwarded/referenced) and `Unknown` provenance reports.
- **Contradiction Preservation:** Never averages conflicting injury counts (e.g., preserves both `2` and `5` injured with their source confidences).
- **Incident Evolution Tracking:** Separates evidence status from evolution state (`New`, `Updated`, `Escalated`, `Resolved`).
- **Human-in-the-Loop Advisories:** Generates explainable resource advisories requiring authorized dispatcher approval.
- **Complete Audit Trail:** Logs all ingestions, responder confirmations, and advisory decisions.

## Repository Structure
```text
├── backend/
│   ├── main.py              # FastAPI app & REST endpoints
│   ├── models.py            # SQLite / SQLAlchemy ORM models
│   ├── schemas.py           # Pydantic request/response schemas
│   ├── evidence_engine.py   # Deterministic evidence, clustering & evolution engine
│   └── requirements.txt
├── frontend/
│   ├── src/App.jsx          # React + Tailwind emergency operations dashboard
│   └── package.json
├── data/
│   └── demo_15.json         # Synthetic 15-report multilingual demo scenario
├── tests/
│   └── test_evidence_engine.py  # 11 pytest unit & integration tests
└── README.md
```

## Quick Start (Offline Prototype)

### 1. Backend (FastAPI)
```powershell
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 2. Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` and click **"Load 15-Report Demo"**.

### 3. Run Automated Tests
```powershell
python -m pytest -v tests/test_evidence_engine.py
```

## Safety & Limitations Disclaimer
- **Synthetic Data Only:** All reports in `data/demo_15.json` are 100% synthetic. No real 112/ERSS data is used.
- **Decision Support Only:** IncidentFusion does not replace dispatchers or perform automatic dispatch. All advisories require authorized human approval.
- **Prototype Scope:** Uses lightweight deterministic multilingual extraction and Jaccard/metadata independence checks for CPU-only offline execution.
