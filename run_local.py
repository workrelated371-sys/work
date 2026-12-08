#!/usr/bin/env python3
"""
EvalHub - Local POC Runner
Starts the unified FastAPI backend which serves:
1. REST API endpoints (/api/v1/...)
2. Interactive API Documentation (/docs)
3. Built React + TypeScript Dashboard UI (http://localhost:8000)
"""

import sys
import os
import uvicorn
from pathlib import Path

# Add project root to sys.path
ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

if __name__ == "__main__":
    print("=" * 70)
    print("   EvalHub - LLM Evaluation, Regression Testing & Guardrail Platform")
    print("=" * 70)
    print("Inference Provider: NVIDIA Build (Hosted Model APIs)")
    print("Target Models:      Exactly 5 Supported Profiles")
    print("Fixed Judge LLM:    meta/llama-3.1-70b-instruct (Locked)")
    print("Database:           MongoDB (Live local or embedded in-memory)")
    print("-" * 70)
    print("Starting EvalHub Unified Server on http://127.0.0.1:8000 ...")
    print("  -> Application UI: http://localhost:8000")
    print("  -> Interactive Docs: http://localhost:8000/docs")
    print("=" * 70)

    uvicorn.run(
        "backend.app.main:app",
        host="127.0.0.1",
        port=8000,
        reload=True,
        log_level="info"
    )
