"""
MongoDB collection schemas for SHIELD using Pydantic models.
"""

from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from bson import ObjectId


class PyObjectId(ObjectId):
    """Custom ObjectId for Pydantic v2"""
    
    @classmethod
    def __get_pydantic_core_schema__(cls, source_type, handler):
        from pydantic_core import core_schema
        return core_schema.union_schema([
            core_schema.is_instance_schema(ObjectId),
            core_schema.no_info_plain_validator_function(cls.validate),
        ])
    
    @classmethod
    def validate(cls, v):
        if not ObjectId.is_valid(v):
            raise ValueError("Invalid ObjectId")
        return ObjectId(v)
    
    @classmethod
    def __get_pydantic_json_schema__(cls, schema, handler):
        schema.update(type="string")
        return schema


# === USER MODEL ===
class UserModel(BaseModel):
    """User account model"""
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    email: str
    name: str
    company: Optional[str] = None
    website: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    
    model_config = {
        "populate_by_name": True,
        "arbitrary_types_allowed": True,
        "json_encoders": {ObjectId: str}
    }


# === CONTENT FILE MODEL ===
class ContentFileModel(BaseModel):
    """Uploaded content file model"""
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    user_id: str
    filename: str
    content_type: str
    size: int
    storage_path: str
    file_hash: str
    status: str = "uploaded"  # uploaded, processing, ready, failed
    analysis: Optional[Dict[str, Any]] = None
    search_queries: Optional[List[str]] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    
    model_config = {
        "populate_by_name": True,
        "arbitrary_types_allowed": True,
        "json_encoders": {ObjectId: str}
    }


# === SCAN SESSION MODEL ===
class ScanSessionModel(BaseModel):
    """Scan session tracking model"""
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    user_id: str
    file_ids: List[str]
    status: str = "pending"  # pending, running, completed, failed
    progress: int = 0
    current_stage: Optional[str] = None
    files_scanned: int = 0
    sites_scanned: int = 0
    started_at: datetime = Field(default_factory=datetime.utcnow)
    completed_at: Optional[datetime] = None
    stats: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    
    model_config = {
        "populate_by_name": True,
        "arbitrary_types_allowed": True,
        "json_encoders": {ObjectId: str}
    }


# === VIOLATION MODEL ===
class ViolationModel(BaseModel):
    """Copyright violation detection model"""
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    session_id: str
    user_id: str
    file_name: str
    url: str
    website: str
    platform: str
    match_percentage: float
    risk_level: str  # Critical, High, Medium, Low
    violation_type: str
    evidence: Dict[str, Any]
    status: str = "pending"  # pending, reviewed, dismissed, takedown_sent
    date_found: datetime = Field(default_factory=datetime.utcnow)
    
    model_config = {
        "populate_by_name": True,
        "arbitrary_types_allowed": True,
        "json_encoders": {ObjectId: str}
    }


# === TAKEDOWN REQUEST MODEL ===
class TakedownRequestModel(BaseModel):
    """DMCA takedown request model"""
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    violation_id: str
    user_id: str
    subject: str
    body: str
    recipient_email: str
    status: str = "draft"  # draft, sent, acknowledged, completed, rejected
    sent_at: Optional[datetime] = None
    response_received_at: Optional[datetime] = None
    response_data: Optional[Dict[str, Any]] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    
    model_config = {
        "populate_by_name": True,
        "arbitrary_types_allowed": True,
        "json_encoders": {ObjectId: str}
    }