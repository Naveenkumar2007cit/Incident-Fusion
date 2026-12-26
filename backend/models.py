from datetime import datetime, timezone
from sqlalchemy import Column, String, Float, Integer, DateTime, Text, ForeignKey, create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

DATABASE_URL = "sqlite:///./incidentfusion.db"

engine = create_engine(
    DATABASE_URL, connect_args={"check_same_thread": False}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def utcnow():
    return datetime.now(timezone.utc)


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(String, primary_key=True, index=True)
    title = Column(String, nullable=False)
    location = Column(String, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    road_direction = Column(String, nullable=True)
    created_at = Column(DateTime, default=utcnow)
    last_updated = Column(DateTime, default=utcnow, onupdate=utcnow)
    incident_status = Column(String, default="active")


class Report(Base):
    __tablename__ = "reports"

    id = Column(String, primary_key=True, index=True)
    incident_id = Column(String, ForeignKey("incidents.id"), nullable=True, index=True)
    source_id = Column(String, nullable=False)
    source_type = Column(String, nullable=False)  # eyewitness, passing_motorist, stopped_witness, secondary_source, authorized_responder, unknown
    source_channel = Column(String, nullable=False)
    original_text = Column(Text, nullable=False)
    original_language = Column(String, default="en")
    translated_text = Column(Text, nullable=True)
    audio_path = Column(String, nullable=True)
    timestamp = Column(DateTime, default=utcnow)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    transcription_confidence = Column(Float, default=1.0)
    processing_status = Column(String, default="processed")  # processed, flagged_spam, awaiting_audio_verification
    forwarded_from = Column(String, nullable=True)
    referenced_caller_id = Column(String, nullable=True)


class Claim(Base):
    __tablename__ = "claims"

    id = Column(String, primary_key=True, index=True)
    report_id = Column(String, ForeignKey("reports.id"), nullable=False, index=True)
    incident_id = Column(String, ForeignKey("incidents.id"), nullable=False, index=True)
    category = Column(String, nullable=False)  # location_direction, vehicle_type, trapped_persons, injury_count, fire_smoke_risk, traffic_blockage
    normalized_value = Column(String, nullable=False)
    original_value = Column(String, nullable=False)
    confidence = Column(Float, default=1.0)
    evidence_status = Column(String, default="Unverified")  # Supported, Disputed, Unverified, Responder-confirmed
    evolution_state = Column(String, default="New")  # New, Updated, Escalated, Resolved
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)


class EvidenceLink(Base):
    __tablename__ = "evidence_links"

    id = Column(String, primary_key=True, index=True)
    claim_id = Column(String, ForeignKey("claims.id"), nullable=False, index=True)
    supporting_report_id = Column(String, nullable=True)
    contradictory_report_id = Column(String, nullable=True)
    source_relationship = Column(String, default="none")
    independence_status = Column(String, default="Unknown")  # Independent, Dependent, Unknown
    similarity_score = Column(Float, default=0.0)
    explanation = Column(Text, nullable=False)


class AuditEvent(Base):
    __tablename__ = "audit_events"

    id = Column(String, primary_key=True, index=True)
    incident_id = Column(String, nullable=True, index=True)
    claim_id = Column(String, nullable=True)
    event_type = Column(String, nullable=False)
    previous_value = Column(String, nullable=True)
    new_value = Column(String, nullable=True)
    previous_status = Column(String, nullable=True)
    new_status = Column(String, nullable=True)
    timestamp = Column(DateTime, default=utcnow)
    actor = Column(String, default="system")
    explanation = Column(Text, nullable=False)


class Advisory(Base):
    __tablename__ = "advisories"

    id = Column(String, primary_key=True, index=True)
    incident_id = Column(String, ForeignKey("incidents.id"), nullable=False, index=True)
    advisory_type = Column(String, nullable=False)
    explanation = Column(Text, nullable=False)
    supporting_claim_ids = Column(Text, nullable=False)  # JSON-encoded list
    approval_status = Column(String, default="pending")  # pending, approved, rejected
    created_at = Column(DateTime, default=utcnow)
    approved_by = Column(String, nullable=True)
    decision_note = Column(Text, nullable=True)


def init_db():
    Base.metadata.create_all(bind=engine)
