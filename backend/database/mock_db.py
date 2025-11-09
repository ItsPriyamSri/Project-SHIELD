"""
In-memory mock database for testing without MongoDB.
Data will NOT persist between server restarts.
"""

from typing import List, Dict, Optional, Any
from datetime import datetime
import uuid


class MockDatabase:
    """In-memory database that mimics MongoDB operations"""
    
    def __init__(self):
        self.users = {}
        self.content_files = {}
        self.scan_sessions = {}
        self.violations = {}
        self.takedown_requests = {}
        
    async def create_content_file(self, file_data: Dict) -> str:
        """Create a content file record"""
        file_id = str(uuid.uuid4())
        file_data['_id'] = file_id
        self.content_files[file_id] = file_data
        return file_id
    
    async def get_content_file(self, file_id: str) -> Optional[Dict]:
        """Get a content file by ID"""
        return self.content_files.get(file_id)
    
    async def get_user_files(self, user_id: str, limit: int = 50, skip: int = 0) -> List[Dict]:
        """Get user's files"""
        files = [f for f in self.content_files.values() if f.get('user_id') == user_id]
        return files[skip:skip+limit]
    
    async def delete_content_file(self, file_id: str) -> bool:
        """Delete a content file"""
        if file_id in self.content_files:
            del self.content_files[file_id]
            return True
        return False
    
    async def create_scan_session(self, scan_data: Dict) -> str:
        """Create a scan session"""
        session_id = str(uuid.uuid4())
        scan_data['_id'] = session_id
        self.scan_sessions[session_id] = scan_data
        return session_id
    
    async def get_scan_session(self, session_id: str) -> Optional[Dict]:
        """Get a scan session"""
        return self.scan_sessions.get(session_id)
    
    async def update_scan_session(self, session_id: str, update_data: Dict) -> bool:
        """Update a scan session"""
        if session_id in self.scan_sessions:
            self.scan_sessions[session_id].update(update_data)
            return True
        return False
    
    async def get_user_scans(self, user_id: str, limit: int = 20, skip: int = 0) -> List[Dict]:
        """Get user's scan sessions"""
        scans = [s for s in self.scan_sessions.values() if s.get('user_id') == user_id]
        scans.sort(key=lambda x: x.get('started_at', datetime.min), reverse=True)
        return scans[skip:skip+limit]
    
    async def create_violation(self, violation_data: Dict) -> str:
        """Create a violation record"""
        violation_id = str(uuid.uuid4())
        violation_data['_id'] = violation_id
        self.violations[violation_id] = violation_data
        return violation_id
    
    async def get_violation(self, violation_id: str) -> Optional[Dict]:
        """Get a violation"""
        return self.violations.get(violation_id)
    
    async def get_violations(
        self,
        user_id: str,
        risk_level: Optional[str] = None,
        status: Optional[str] = None,
        limit: int = 10,
        offset: int = 0
    ) -> List[Dict]:
        """Get violations with filtering"""
        violations = [v for v in self.violations.values() if v.get('user_id') == user_id]
        
        if risk_level:
            violations = [v for v in violations if v.get('risk_level') == risk_level]
        
        if status:
            violations = [v for v in violations if v.get('status') == status]
        
        violations.sort(key=lambda x: x.get('date_found', datetime.min), reverse=True)
        return violations[offset:offset+limit]
    
    async def update_violation(self, violation_id: str, update_data: Dict) -> bool:
        """Update a violation"""
        if violation_id in self.violations:
            self.violations[violation_id].update(update_data)
            return True
        return False
    
    async def delete_violation(self, violation_id: str) -> bool:
        """Delete a violation"""
        if violation_id in self.violations:
            del self.violations[violation_id]
            return True
        return False
    
    async def create_takedown_request(self, takedown_data: Dict) -> str:
        """Create a takedown request"""
        takedown_id = str(uuid.uuid4())
        takedown_data['_id'] = takedown_id
        self.takedown_requests[takedown_id] = takedown_data
        return takedown_id
    
    async def get_takedown_request(self, takedown_id: str) -> Optional[Dict]:
        """Get a takedown request"""
        return self.takedown_requests.get(takedown_id)
    
    async def update_takedown_request(self, takedown_id: str, update_data: Dict) -> bool:
        """Update a takedown request"""
        if takedown_id in self.takedown_requests:
            self.takedown_requests[takedown_id].update(update_data)
            return True
        return False
    
    async def get_user_takedowns(self, user_id: str, limit: int = 20) -> List[Dict]:
        """Get user's takedown requests"""
        takedowns = [t for t in self.takedown_requests.values() if t.get('user_id') == user_id]
        takedowns.sort(key=lambda x: x.get('created_at', datetime.min), reverse=True)
        return takedowns[:limit]
    
    async def get_user(self, user_id: str) -> Optional[Dict]:
        """Get a user"""
        return self.users.get(user_id, {
            '_id': user_id,
            'email': 'test@example.com',
            'name': 'Test User'
        })
    
    async def get_dashboard_stats(self, user_id: str) -> Dict:
        """Get dashboard statistics"""
        user_files = len([f for f in self.content_files.values() if f.get('user_id') == user_id])
        user_scans = len([s for s in self.scan_sessions.values() if s.get('user_id') == user_id])
        user_violations = len([v for v in self.violations.values() if v.get('user_id') == user_id])
        user_takedowns = len([t for t in self.takedown_requests.values() if t.get('user_id') == user_id])
        
        return {
            'total_files': user_files,
            'total_scans': user_scans,
            'total_violations': user_violations,
            'total_takedowns': user_takedowns,
            'active_scans': len([s for s in self.scan_sessions.values() 
                                if s.get('user_id') == user_id and s.get('status') == 'running'])
        }


# Global mock database instance
mock_db = MockDatabase()