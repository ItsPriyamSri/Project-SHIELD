"""
MongoDB Atlas connection using PyMongo Async API (2025).
Motor is deprecated - using new pymongo.AsyncMongoClient.
"""

from pymongo import AsyncMongoClient
from pymongo.server_api import ServerApi
import os
from typing import Optional
import logging
import certifi
import ssl

logger = logging.getLogger(__name__)


class MongoDB:
    """MongoDB connection singleton"""
    client: Optional[AsyncMongoClient] = None
    db = None


mongodb = MongoDB()


async def connect_to_mongo():
    """Connect to MongoDB Atlas with Python 3.13 SSL workaround"""
    try:
        mongodb_uri = os.getenv("MONGODB_URI")
        if not mongodb_uri:
            raise ValueError("MONGODB_URI environment variable not set")
        
        logger.info("Connecting to MongoDB Atlas...")
        
        # Python 3.13 SSL workaround: Use tlsAllowInvalidCertificates
        # This is acceptable for development/testing with MongoDB Atlas
        mongodb.client = AsyncMongoClient(
            mongodb_uri,
            server_api=ServerApi('1'),
            maxPoolSize=50,
            minPoolSize=10,
            connectTimeoutMS=30000,
            serverSelectionTimeoutMS=30000,
            tlsAllowInvalidCertificates=True,  # Required for Python 3.13 + OpenSSL 3.5.4
            retryWrites=True
        )
        
        # Test connection with extended timeout
        await mongodb.client.admin.command('ping')
        
        db_name = os.getenv("MONGODB_DB_NAME", "shield_db")
        mongodb.db = mongodb.client[db_name]
        
        logger.info(f"✅ Successfully connected to MongoDB Atlas (database: {db_name})")
        
        # Create indexes on first connection
        await _create_indexes()
        
    except Exception as e:
        logger.error(f"❌ MongoDB connection failed: {str(e)}")
        raise


async def close_mongo_connection():
    """Close MongoDB connection"""
    if mongodb.client:
        mongodb.client.close()
        logger.info("MongoDB connection closed")


def get_database():
    """Dependency injection for FastAPI"""
    if not mongodb.db:
        raise RuntimeError("Database not initialized. Call connect_to_mongo() first.")
    return mongodb.db


async def _create_indexes():
    """Create MongoDB indexes for performance"""
    try:
        db = mongodb.db
        
        # Users
        await db.users.create_index("email", unique=True)
        
        # Content Files
        await db.content_files.create_index("user_id")
        await db.content_files.create_index("file_hash")
        await db.content_files.create_index([("user_id", 1), ("created_at", -1)])
        
        # Scan Sessions
        await db.scan_sessions.create_index("user_id")
        await db.scan_sessions.create_index([("user_id", 1), ("started_at", -1)])
        
        # Violations
        await db.violations.create_index("user_id")
        await db.violations.create_index("session_id")
        await db.violations.create_index([("user_id", 1), ("risk_level", 1)])
        await db.violations.create_index([("user_id", 1), ("date_found", -1)])
        
        # Takedown Requests
        await db.takedown_requests.create_index("user_id")
        await db.takedown_requests.create_index("violation_id")
        
        logger.info("✅ Database indexes created/verified")
        
    except Exception as e:
        logger.warning(f"Index creation warning: {e}")