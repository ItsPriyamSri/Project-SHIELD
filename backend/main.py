"""
SHIELD Backend API - FastAPI application matching frontend exactly.
Handles file uploads, scanning, violations, and DMCA takedowns.
"""

from fastapi import FastAPI, UploadFile, File, Form, HTTPException, BackgroundTasks, WebSocket, WebSocketDisconnect, Depends
from fastapi.middleware.cors import CORSMiddleware
from typing import List, Optional
from pydantic import BaseModel
from pathlib import Path
from contextlib import asynccontextmanager
import os
import logging
import uuid
import hashlib
from datetime import datetime
import json

# Local imports
from config import settings
from database.connection import connect_to_mongo, close_mongo_connection, get_database
from database.operations import DatabaseOperations
from database.mock_db import mock_db
from services.scan_orchestrator import ScanOrchestrator
from services.dmca_generator import DMCAGenerator

# Global flag for database availability
USE_MOCK_DB = False

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Initialize services
scan_orchestrator = ScanOrchestrator(
    gemini_key=settings.gemini_api_key,
    perplexity_key=settings.perplexity_api_key,
    redis_url=settings.redis_url
)

dmca_generator = DMCAGenerator(api_key=settings.gemini_api_key)


# Lifespan context for startup/shutdown
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Handle application startup and shutdown"""
    global USE_MOCK_DB
    # Startup
    logger.info("🚀 Starting SHIELD Backend...")
    try:
        await connect_to_mongo()
        logger.info("✅ MongoDB connected!")
        USE_MOCK_DB = False
    except Exception as e:
        logger.warning(f"⚠️  MongoDB unavailable: {str(e)[:100]}")
        logger.warning("⚠️  Running in TEST MODE with in-memory storage")
        logger.warning("⚠️  Data will NOT persist between restarts")
        USE_MOCK_DB = True
    logger.info("✅ SHIELD Backend ready!")
    yield
    # Shutdown
    logger.info("👋 Shutting down SHIELD Backend...")
    await close_mongo_connection()


# Initialize FastAPI
app = FastAPI(
    title="SHIELD Backend API",
    version="1.0.0",
    description="Copyright violation detection and automated takedown system",
    lifespan=lifespan
)

# CORS configuration for Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# === DEPENDENCY INJECTION ===

def get_db_ops():
    """Get database operations instance"""
    if USE_MOCK_DB:
        return mock_db
    db = get_database()
    return DatabaseOperations(db)


# === REQUEST/RESPONSE MODELS ===

class FileUploadResponse(BaseModel):
    id: str
    filename: str
    size: int
    content_type: str
    status: str


class ScanStartRequest(BaseModel):
    file_ids: List[str]


class ScanStatusResponse(BaseModel):
    session_id: str
    status: str
    progress: int
    current_stage: Optional[str] = None
    files_scanned: int
    total_files: int


class ViolationResponse(BaseModel):
    id: str
    file_name: str
    match_percentage: float
    website: str
    url: str
    date_found: str
    risk_level: str
    status: str


class DMCAGenerateRequest(BaseModel):
    violation_id: str
    custom_message: Optional[str] = None


class DMCAResponse(BaseModel):
    id: str
    subject: str
    body: str
    recipient_suggestion: str


# === HEALTH CHECK ===

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": "SHIELD Backend",
        "version": "1.0.0"
    }


@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "message": "SHIELD Backend API",
        "docs": "/docs",
        "health": "/health"
    }

# === AUTHENTICATION ENDPOINTS (MOCK FOR TESTING) ===

class LoginRequest(BaseModel):
    username: str
    password: str


class RegisterRequest(BaseModel):
    email: str
    password: str
    full_name: Optional[str] = None


class AuthResponse(BaseModel):
    access_token: str
    token_type: str
    user: dict


@app.post("/api/v1/auth/login", response_model=AuthResponse)
async def login(
    username: str = Form(...),
    password: str = Form(...),
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """
    Mock login endpoint for testing.
    Returns a fake JWT token and user info.
    """
    # For testing, accept any credentials
    user_id = hashlib.md5(username.encode()).hexdigest()[:12]
    token = f"test_token_{user_id}_{uuid.uuid4().hex[:16]}"
    
    user_data = {
        'id': user_id,
        'email': username,
        'full_name': username.split('@')[0] if '@' in username else username,
        'created_at': datetime.utcnow().isoformat()
    }
    
    logger.info(f"User logged in: {username}")
    
    return AuthResponse(
        access_token=token,
        token_type="Bearer",
        user=user_data
    )


@app.post("/api/v1/auth/register", response_model=AuthResponse)
async def register(
    request: RegisterRequest,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """
    Mock registration endpoint for testing.
    Returns a fake JWT token and user info.
    """
    # For testing, auto-register any user
    user_id = hashlib.md5(request.email.encode()).hexdigest()[:12]
    token = f"test_token_{user_id}_{uuid.uuid4().hex[:16]}"
    
    user_data = {
        'id': user_id,
        'email': request.email,
        'full_name': request.full_name or request.email.split('@')[0],
        'created_at': datetime.utcnow().isoformat()
    }
    
    logger.info(f"User registered: {request.email}")
    
    return AuthResponse(
        access_token=token,
        token_type="Bearer",
        user=user_data
    )


@app.get("/api/v1/auth/me")
async def get_current_user():
    """
    Mock current user endpoint for testing.
    Returns a fake user based on token.
    """
    # For testing, return a generic user
    return {
        'id': 'test_user_123',
        'email': 'test@example.com',
        'full_name': 'Test User',
        'created_at': datetime.utcnow().isoformat()
    }



# === TEST DATA SEEDING ENDPOINT ===

@app.post("/api/v1/test/seed-data")
async def seed_test_data(db_ops: DatabaseOperations = Depends(get_db_ops)):
    """
    Seed the database with test data for testing the UI.
    Creates sample files, scans, violations, and takedown notices.
    """
    user_id = 'test_user_123'
    
    # Create sample files
    file_ids = []
    sample_files = [
        {'filename': 'company-logo.png', 'content_type': 'image/png', 'size': 1200000},
        {'filename': 'product-video.mp4', 'content_type': 'video/mp4', 'size': 24500000},
        {'filename': 'whitepaper.pdf', 'content_type': 'application/pdf', 'size': 3800000},
    ]
    
    for file_data in sample_files:
        file_id = await db_ops.create_content_file({
            'user_id': user_id,
            'filename': file_data['filename'],
            'content_type': file_data['content_type'],
            'size': file_data['size'],
            'storage_path': f'/tmp/{file_data["filename"]}',
            'file_hash': hashlib.md5(file_data['filename'].encode()).hexdigest(),
            'status': 'uploaded',
            'created_at': datetime.utcnow()
        })
        file_ids.append(file_id)
    
    # Create sample violations
    violations_data = [
        {
            'user_id': user_id,
            'file_id': file_ids[0],
            'file_name': 'company-logo.png',
            'match_percentage': 100.0,
            'website': 'fakebrand.com',
            'url': 'https://fakebrand.com/stolen-logo.png',
            'date_found': datetime(2024, 2, 10),
            'risk_level': 'critical',
            'status': 'detected',
            'platform': 'website'
        },
        {
            'user_id': user_id,
            'file_id': file_ids[2],
            'file_name': 'whitepaper.pdf',
            'match_percentage': 95.0,
            'website': 'piratebay.com',
            'url': 'https://piratebay.com/docs/whitepaper.pdf',
            'date_found': datetime(2024, 1, 20),
            'risk_level': 'high',
            'status': 'detected',
            'platform': 'file_sharing'
        },
        {
            'user_id': user_id,
            'file_id': file_ids[1],
            'file_name': 'product-video.mp4',
            'match_percentage': 88.0,
            'website': 'torrentz.eu',
            'url': 'https://torrentz.eu/video/product.mp4',
            'date_found': datetime(2024, 1, 25),
            'risk_level': 'medium',
            'status': 'detected',
            'platform': 'torrent'
        },
    ]
    
    violation_ids = []
    for v_data in violations_data:
        v_id = await db_ops.create_violation(v_data)
        violation_ids.append(v_id)
    
    logger.info(f"✅ Seeded {len(file_ids)} files and {len(violation_ids)} violations")
    
    return {
        'status': 'success',
        'message': f'Created {len(file_ids)} files and {len(violation_ids)} violations',
        'file_ids': file_ids,
        'violation_ids': violation_ids
    }


# === FILE UPLOAD ENDPOINTS ===

@app.post("/api/v1/files/upload", response_model=List[FileUploadResponse])
async def upload_files(
    file: UploadFile = File(None),
    files: List[UploadFile] = File(None),
    user_id: Optional[str] = Form(None),
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """
    Upload single or multiple files (images, videos, documents, archives).
    Accepts 'file' (single) or 'files' (multiple) parameter.
    user_id is optional - defaults to 'test_user' for testing
    """
    # Use test user if not provided
    if not user_id:
        user_id = 'test_user_123'
    
    # Handle both single file and multiple files
    if file and not files:
        files = [file]
    elif not files:
        raise HTTPException(400, "No files provided")
    uploaded_files = []
    
    try:
        for file in files:
            # Read file content
            content = await file.read()
            
            # Validate size
            if len(content) > settings.max_file_size:
                raise HTTPException(
                    400,
                    f"File {file.filename} exceeds {settings.max_file_size/1024/1024}MB limit"
                )
            
            # Generate file hash
            file_hash = hashlib.sha256(content).hexdigest()
            
            # Create storage path
            storage_path = f"{settings.storage_path}/{user_id}/{uuid.uuid4()}_{file.filename}"
            Path(storage_path).parent.mkdir(parents=True, exist_ok=True)
            
            # Save file to storage
            with open(storage_path, 'wb') as f:
                f.write(content)
            
            # Save to database
            file_data = {
                'user_id': user_id,
                'filename': file.filename,
                'content_type': file.content_type,
                'size': len(content),
                'storage_path': storage_path,
                'file_hash': file_hash,
                'status': 'uploaded',
                'created_at': datetime.utcnow()
            }
            
            file_id = await db_ops.create_content_file(file_data)
            
            uploaded_files.append(FileUploadResponse(
                id=file_id,
                filename=file.filename,
                size=len(content),
                content_type=file.content_type or 'application/octet-stream',
                status='uploaded'
            ))
            
            logger.info(f"File uploaded: {file.filename} ({len(content)} bytes)")
        
        return uploaded_files
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Upload failed: {str(e)}")
        raise HTTPException(500, f"Upload failed: {str(e)}")


@app.get("/api/v1/files")
async def get_user_files(
    user_id: str,
    limit: int = 50,
    skip: int = 0,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Get user's uploaded files"""
    try:
        files = await db_ops.get_user_files(user_id, limit=limit, skip=skip)
        return files
    except Exception as e:
        logger.error(f"Error fetching files: {str(e)}")
        raise HTTPException(500, str(e))


@app.get("/api/v1/files/{file_id}")
async def get_file_details(
    file_id: str,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Get file details"""
    file_data = await db_ops.get_content_file(file_id)
    if not file_data:
        raise HTTPException(404, "File not found")
    return file_data


@app.delete("/api/v1/files/{file_id}")
async def delete_file(
    file_id: str,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Delete a file"""
    success = await db_ops.delete_content_file(file_id)
    if not success:
        raise HTTPException(404, "File not found")
    return {"status": "deleted"}


# === SCANNING ENDPOINTS ===

@app.post("/api/v1/scans/start")
async def start_scan(
    request: ScanStartRequest,
    background_tasks: BackgroundTasks,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    # Use test user for all requests
    user_id = 'test_user_123'
    """
    Start copyright violation scan.
    Returns immediately with session_id for WebSocket tracking.
    """
    try:
        # Generate scan session ID
        session_id = str(uuid.uuid4())
        
        # Fetch files from database
        files_data = []
        for file_id in request.file_ids:
            file_record = await db_ops.get_content_file(file_id)
            if not file_record:
                raise HTTPException(404, f"File {file_id} not found")
            
            # Load file content
            with open(file_record['storage_path'], 'rb') as f:
                content = f.read()
            
            files_data.append({
                'id': file_id,
                'filename': file_record['filename'],
                'content_type': file_record['content_type'],
                'path': Path(file_record['storage_path']),
                'content': content
            })
        
        # Create scan session in database
        scan_data = {
            'user_id': user_id,
            'file_ids': request.file_ids,
            'status': 'running',
            'progress': 0,
            'started_at': datetime.utcnow()
        }
        await db_ops.create_scan_session(scan_data)
        
        # Start scan in background
        background_tasks.add_task(
            run_scan_background,
            session_id,
            files_data,
            user_id,
            db_ops
        )
        
        logger.info(f"Scan started: {session_id} ({len(files_data)} files)")
        
        return {
            'session_id': session_id,
            'status': 'started',
            'files_count': len(files_data)
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Scan start failed: {str(e)}")
        raise HTTPException(500, str(e))


@app.get("/api/v1/scans/{session_id}", response_model=ScanStatusResponse)
async def get_scan_status(
    session_id: str,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Get current scan status (for polling, not WebSocket)"""
    scan_session = await db_ops.get_scan_session(session_id)
    if not scan_session:
        raise HTTPException(404, "Scan session not found")
    
    return ScanStatusResponse(
        session_id=session_id,
        status=scan_session['status'],
        progress=scan_session.get('progress', 0),
        current_stage=scan_session.get('current_stage', 'starting'),
        files_scanned=scan_session.get('files_scanned', 0),
        total_files=len(scan_session['file_ids'])
    )


@app.get("/api/v1/scans/history")
async def get_scan_history(
    user_id: str,
    limit: int = 20,
    skip: int = 0,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Get user's scan history"""
    scans = await db_ops.get_user_scans(user_id, limit=limit, skip=skip)
    return scans


@app.websocket("/api/v1/scans/{session_id}/ws")
async def scan_progress_websocket(websocket: WebSocket, session_id: str):
    """
    Real-time scan progress updates via WebSocket.
    Matches frontend WebSocket connection.
    """
    await websocket.accept()
    
    try:
        import redis.asyncio as aioredis
        redis = await aioredis.from_url(settings.redis_url, decode_responses=True)
        
        # Subscribe to scan updates
        pubsub = redis.pubsub()
        await pubsub.subscribe(f"scan_updates:{session_id}")
        
        logger.info(f"WebSocket connected for scan: {session_id}")
        
        async for message in pubsub.listen():
            if message['type'] == 'message':
                await websocket.send_text(message['data'])
                
                # Check if scan complete
                data = json.loads(message['data'])
                if data.get('status') in ['scan_complete', 'error']:
                    break
        
        await redis.close()
        
    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected for scan: {session_id}")
    except Exception as e:
        logger.error(f"WebSocket error: {str(e)}")
        try:
            await websocket.close()
        except:
            pass


# === VIOLATIONS ENDPOINTS ===

@app.get("/api/v1/violations", response_model=List[ViolationResponse])
async def get_violations(
    user_id: str,
    risk_level: Optional[str] = None,
    status: Optional[str] = None,
    page: int = 1,
    page_size: int = 10,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """
    Get violations with filtering (matches frontend table).
    """
    try:
        violations = await db_ops.get_violations(
            user_id=user_id,
            risk_level=risk_level,
            status=status,
            limit=page_size,
            offset=(page - 1) * page_size
        )
        
        return [
            ViolationResponse(
                id=v['_id'],
                file_name=v['file_name'],
                match_percentage=v['match_percentage'],
                website=v['website'],
                url=v['url'],
                date_found=v['date_found'].isoformat() if isinstance(v['date_found'], datetime) else v['date_found'],
                risk_level=v['risk_level'],
                status=v['status']
            )
            for v in violations
        ]
    except Exception as e:
        logger.error(f"Error fetching violations: {str(e)}")
        raise HTTPException(500, str(e))


@app.get("/api/v1/violations/{violation_id}")
async def get_violation_details(
    violation_id: str,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Get detailed violation information"""
    violation = await db_ops.get_violation(violation_id)
    if not violation:
        raise HTTPException(404, "Violation not found")
    return violation


@app.patch("/api/v1/violations/{violation_id}")
async def update_violation(
    violation_id: str,
    status: str,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Update violation status (reviewed, dismissed, etc.)"""
    success = await db_ops.update_violation(violation_id, {'status': status})
    if not success:
        raise HTTPException(404, "Violation not found")
    return {'status': 'updated'}


@app.delete("/api/v1/violations/{violation_id}")
async def dismiss_violation(
    violation_id: str,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Dismiss a violation"""
    success = await db_ops.delete_violation(violation_id)
    if not success:
        raise HTTPException(404, "Violation not found")
    return {"status": "dismissed"}


# === DMCA TAKEDOWN ENDPOINTS ===

@app.post("/api/v1/takedowns/generate", response_model=DMCAResponse)
async def generate_dmca_notice(
    request: DMCAGenerateRequest,
    user_id: Optional[str] = Form(None),
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    # Use test user if not provided
    if not user_id:
        user_id = 'test_user_123'
    """Generate DMCA takedown notice using Gemini AI"""
    try:
        # Get violation details
        violation = await db_ops.get_violation(request.violation_id)
        if not violation:
            raise HTTPException(404, "Violation not found")
        
        # Get user details
        user = await db_ops.get_user(user_id)
        if not user:
            raise HTTPException(404, "User not found")
        
        # Generate DMCA notice
        notice = await dmca_generator.generate_dmca_notice(
            violation_data=violation,
            copyright_owner=user,
            custom_instructions=request.custom_message
        )
        
        # Save to database
        takedown_data = {
            'violation_id': request.violation_id,
            'user_id': user_id,
            'subject': notice['subject'],
            'body': notice['body'],
            'recipient_email': notice['recipient_suggestion'],
            'status': 'draft',
            'created_at': datetime.utcnow()
        }
        
        takedown_id = await db_ops.create_takedown_request(takedown_data)
        
        logger.info(f"DMCA notice generated: {takedown_id}")
        
        return DMCAResponse(
            id=takedown_id,
            subject=notice['subject'],
            body=notice['body'],
            recipient_suggestion=notice['recipient_suggestion']
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"DMCA generation failed: {str(e)}")
        raise HTTPException(500, str(e))


@app.post("/api/v1/takedowns/{notice_id}/send")
async def send_dmca_notice(
    notice_id: str,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Send DMCA takedown notice via email"""
    try:
        # Get takedown request
        takedown = await db_ops.get_takedown_request(notice_id)
        if not takedown:
            raise HTTPException(404, "Takedown request not found")
        
        # TODO: Implement email sending
        # For now, just update status
        await db_ops.update_takedown_request(
            notice_id,
            {
                'status': 'sent',
                'sent_at': datetime.utcnow()
            }
        )
        
        logger.info(f"DMCA notice sent: {notice_id}")
        
        return {"status": "sent", "message": "Takedown notice sent successfully"}
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Send failed: {str(e)}")
        raise HTTPException(500, str(e))


@app.get("/api/v1/takedowns/{notice_id}")
async def get_takedown_status(
    notice_id: str,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Get takedown request status"""
    takedown = await db_ops.get_takedown_request(notice_id)
    if not takedown:
        raise HTTPException(404, "Takedown request not found")
    return takedown


@app.get("/api/v1/takedowns")
async def get_user_takedowns(
    user_id: str,
    limit: int = 20,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Get user's takedown requests"""
    takedowns = await db_ops.get_user_takedowns(user_id, limit=limit)
    return takedowns


# === DASHBOARD & ANALYTICS ===

@app.get("/api/v1/dashboard/stats")
async def get_dashboard_stats(
    user_id: str,
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Get dashboard statistics"""
    try:
        stats = await db_ops.get_dashboard_stats(user_id)
        return stats
    except Exception as e:
        logger.error(f"Error fetching stats: {str(e)}")
        raise HTTPException(500, str(e))


@app.get("/api/v1/analytics/trends")
async def get_trends(
    user_id: str,
    time_range: str = "last-week",
    db_ops: DatabaseOperations = Depends(get_db_ops)
):
    """Get trend data for charts"""
    # TODO: Implement time-series data aggregation
    return {
        "violations": [12, 19, 15, 22, 28, 16, 8],
        "takedowns": [10, 15, 13, 18, 20, 14, 6],
        "labels": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    }


# === BACKGROUND TASK ===

async def run_scan_background(
    session_id: str,
    files_data: List[dict],
    user_id: str,
    db_ops: DatabaseOperations
):
    """Background task to run scan"""
    try:
        logger.info(f"Starting background scan: {session_id}")
        
        results = await scan_orchestrator.start_scan(
            session_id,
            files_data,
            user_id
        )
        
        # Save violations to database
        for violation in results['violations']:
            violation['user_id'] = user_id
            await db_ops.create_violation(violation)
        
        # Update scan session
        await db_ops.update_scan_session(session_id, {
            'status': 'completed',
            'progress': 100,
            'completed_at': datetime.utcnow(),
            'stats': results['stats']
        })
        
        logger.info(f"Scan completed: {session_id}")
        
    except Exception as e:
        logger.error(f"Background scan failed: {str(e)}")
        await db_ops.update_scan_session(session_id, {
            'status': 'failed',
            'error': str(e)
        })


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.host,
        port=settings.port,
        reload=settings.debug
    )