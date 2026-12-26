from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class ReportIn(BaseModel):
    id: Optional[str] = None
    source_id: str
    source_type: str = "eyewitness"
    source_channel: str = "112_voice_call"
    original_text: str
    original_language: str = "en"
    translated_text: Optional[str] = None
    audio_path: Optional[str] = None
    timestamp: Optional[datetime] = None
    latitude: float
    longitude: float
    transcription_confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    processing_status: Optional[str] = None
    forwarded_from: Optional[str] = None
    referenced_caller_id: Optional[str] = None


class ResponderConfirmIn(BaseModel):
    responder_id: str = "RESPONDER_01"
    category: str
    confirmed_value: str
    note: str = "Verified on scene by authorized responder."


class AdvisoryDecisionIn(BaseModel):
    decision: str = Field(..., pattern="^(approved|rejected)$")
    approved_by: str = "DISPATCHER_01"
    decision_note: str = ""
