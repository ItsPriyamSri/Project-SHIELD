"""
Configuration management for SHIELD backend
"""

from pydantic_settings import BaseSettings
from typing import Optional
import os
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()


class Settings(BaseSettings):
    """Application settings with environment variable support"""
    
    # API Configuration
    app_name: str = "SHIELD Backend"
    app_version: str = "1.0.0"
    debug: bool = False
    host: str = "0.0.0.0"
    port: int = 8000
    
    # Frontend Configuration
    frontend_url: str = "http://localhost:3000"
    cors_origins: list = ["http://localhost:3000", "http://localhost:3001"]
    
    # AI Service API Keys
    gemini_api_key: str
    perplexity_api_key: Optional[str] = None
    
    # Database Configuration - MongoDB Atlas
    mongodb_uri: str
    mongodb_db_name: str = "shield_db"
    
    # Redis Configuration
    redis_url: str = "redis://localhost:6379/0"
    redis_max_connections: int = 50
    
    # Storage Configuration
    storage_type: str = "local"  # 'local' or 's3'
    storage_path: str = "./uploads"
    s3_bucket: Optional[str] = None
    s3_region: Optional[str] = None
    aws_access_key_id: Optional[str] = None
    aws_secret_access_key: Optional[str] = None
    
    # File Processing Limits
    max_file_size: int = 200 * 1024 * 1024  # 200MB
    max_files_per_upload: int = 10
    
    # Scanning Configuration
    max_concurrent_scans: int = 5
    scan_timeout: int = 3600  # 1 hour
    max_search_results_per_platform: int = 20
    similarity_threshold: float = 0.70  # 70% minimum match
    
    # Email Configuration (for DMCA notices)
    smtp_host: Optional[str] = None
    smtp_port: int = 587
    smtp_username: Optional[str] = None
    smtp_password: Optional[str] = None
    smtp_from_email: Optional[str] = None
    
    # Security
    secret_key: str = "your-secret-key-change-in-production"
    access_token_expire_minutes: int = 30
    
    class Config:
        env_file = ".env"
        case_sensitive = False


# Global settings instance
settings = Settings()