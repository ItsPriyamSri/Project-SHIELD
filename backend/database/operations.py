"""
MongoDB CRUD operations using PyMongo Async API.
"""

from pymongo import ASCENDING, DESCENDING
from bson import ObjectId
from typing import List, Dict, Any, Optional
from datetime import datetime
import logging

logger = logging.getLogger(__name__)


class DatabaseOperations:
    """Database operations for all collections"""
    
    def __init__(self, db):
        self.db = db
        
        # Collection references
        self.users = db.users
        self.files = db.content_files
        self.scans = db.scan_sessions
        self.violations = db.violations
        self.takedowns = db.takedown_requests
    
    # ========== USERS ==========
    
    async def create_user(self, user_data: Dict[str, Any]) -> str:
        """Create new user"""
        result = await self.users.insert_one(user_data)
        logger.info(f"User created: {user_data.get('email')}")
        return str(result.inserted_id)
    
    async def get_user(self, user_id: str) -> Optional[Dict[str, Any]]:
        """Get user by ID"""
        try:
            user = await self.users.find_one({"_id": ObjectId(user_id)})
            if user:
                user["_id"] = str(user["_id"])
            return user
        except Exception as e:
            logger.error(f"Error getting user: {e}")
            return None
    
    async def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        """Get user by email"""
        user = await self.users.find_one({"email": email})
        if user:
            user["_id"] = str(user["_id"])
        return user
    
    async def update_user(self, user_id: str, update_data: Dict[str, Any]) -> bool:
        """Update user"""
        try:
            result = await self.users.update_one(
                {"_id": ObjectId(user_id)},
                {"$set": update_data}
            )
            return result.modified_count > 0
        except Exception as e:
            logger.error(f"Error updating user: {e}")
            return False
    
    # ========== CONTENT FILES ==========
    
    async def create_content_file(self, file_data: Dict[str, Any]) -> str:
        """Create content file record"""
        result = await self.files.insert_one(file_data)
        logger.info(f"File created: {file_data['filename']}")
        return str(result.inserted_id)
    
    async def get_content_file(self, file_id: str) -> Optional[Dict[str, Any]]:
        """Get file by ID"""
        try:
            file_doc = await self.files.find_one({"_id": ObjectId(file_id)})
            if file_doc:
                file_doc["_id"] = str(file_doc["_id"])
            return file_doc
        except Exception as e:
            logger.error(f"Error getting file: {e}")
            return None
    
    async def get_user_files(
        self,
        user_id: str,
        limit: int = 50,
        skip: int = 0
    ) -> List[Dict[str, Any]]:
        """Get all files for a user"""
        cursor = self.files.find({"user_id": user_id}) \
            .sort("created_at", DESCENDING) \
            .skip(skip) \
            .limit(limit)
        
        files = []
        async for file_doc in cursor:
            file_doc["_id"] = str(file_doc["_id"])
            files.append(file_doc)
        
        return files
    
    async def update_content_file(
        self,
        file_id: str,
        update_data: Dict[str, Any]
    ) -> bool:
        """Update file record"""
        try:
            result = await self.files.update_one(
                {"_id": ObjectId(file_id)},
                {"$set": update_data}
            )
            return result.modified_count > 0
        except Exception as e:
            logger.error(f"Error updating file: {e}")
            return False
    
    async def delete_content_file(self, file_id: str) -> bool:
        """Delete file record"""
        try:
            result = await self.files.delete_one({"_id": ObjectId(file_id)})
            return result.deleted_count > 0
        except Exception as e:
            logger.error(f"Error deleting file: {e}")
            return False
    
    # ========== SCAN SESSIONS ==========
    
    async def create_scan_session(self, scan_data: Dict[str, Any]) -> str:
        """Create scan session"""
        result = await self.scans.insert_one(scan_data)
        logger.info(f"Scan session created: {result.inserted_id}")
        return str(result.inserted_id)
    
    async def get_scan_session(self, session_id: str) -> Optional[Dict[str, Any]]:
        """Get scan session by ID"""
        try:
            scan = await self.scans.find_one({"_id": ObjectId(session_id)})
            if scan:
                scan["_id"] = str(scan["_id"])
            return scan
        except Exception as e:
            logger.error(f"Error getting scan session: {e}")
            return None
    
    async def update_scan_session(
        self,
        session_id: str,
        update_data: Dict[str, Any]
    ) -> bool:
        """Update scan session"""
        try:
            result = await self.scans.update_one(
                {"_id": ObjectId(session_id)},
                {"$set": update_data}
            )
            return result.modified_count > 0
        except Exception as e:
            logger.error(f"Error updating scan session: {e}")
            return False
    
    async def get_user_scans(
        self,
        user_id: str,
        limit: int = 20,
        skip: int = 0
    ) -> List[Dict[str, Any]]:
        """Get user's scan history"""
        cursor = self.scans.find({"user_id": user_id}) \
            .sort("started_at", DESCENDING) \
            .skip(skip) \
            .limit(limit)
        
        scans = []
        async for scan in cursor:
            scan["_id"] = str(scan["_id"])
            scans.append(scan)
        
        return scans
    
    # ========== VIOLATIONS ==========
    
    async def create_violation(self, violation_data: Dict[str, Any]) -> str:
        """Create violation record"""
        result = await self.violations.insert_one(violation_data)
        logger.info(f"Violation created: {violation_data['url']}")
        return str(result.inserted_id)
    
    async def get_violation(self, violation_id: str) -> Optional[Dict[str, Any]]:
        """Get violation by ID"""
        try:
            violation = await self.violations.find_one({"_id": ObjectId(violation_id)})
            if violation:
                violation["_id"] = str(violation["_id"])
            return violation
        except Exception as e:
            logger.error(f"Error getting violation: {e}")
            return None
    
    async def get_violations(
        self,
        user_id: str,
        risk_level: Optional[str] = None,
        status: Optional[str] = None,
        limit: int = 10,
        offset: int = 0
    ) -> List[Dict[str, Any]]:
        """Get violations with filters"""
        query = {"user_id": user_id}
        
        if risk_level:
            query["risk_level"] = risk_level
        if status:
            query["status"] = status
        
        cursor = self.violations.find(query) \
            .sort("date_found", DESCENDING) \
            .skip(offset) \
            .limit(limit)
        
        violations = []
        async for violation in cursor:
            violation["_id"] = str(violation["_id"])
            violations.append(violation)
        
        return violations
    
    async def get_session_violations(
        self,
        session_id: str
    ) -> List[Dict[str, Any]]:
        """Get all violations for a scan session"""
        cursor = self.violations.find({"session_id": session_id})
        
        violations = []
        async for violation in cursor:
            violation["_id"] = str(violation["_id"])
            violations.append(violation)
        
        return violations
    
    async def update_violation(
        self,
        violation_id: str,
        update_data: Dict[str, Any]
    ) -> bool:
        """Update violation"""
        try:
            result = await self.violations.update_one(
                {"_id": ObjectId(violation_id)},
                {"$set": update_data}
            )
            return result.modified_count > 0
        except Exception as e:
            logger.error(f"Error updating violation: {e}")
            return False
    
    async def delete_violation(self, violation_id: str) -> bool:
        """Delete violation"""
        try:
            result = await self.violations.delete_one({"_id": ObjectId(violation_id)})
            return result.deleted_count > 0
        except Exception as e:
            logger.error(f"Error deleting violation: {e}")
            return False
    
    async def get_violation_stats(self, user_id: str) -> Dict[str, int]:
        """Get violation statistics by risk level"""
        pipeline = [
            {"$match": {"user_id": user_id}},
            {"$group": {
                "_id": "$risk_level",
                "count": {"$sum": 1}
            }}
        ]
        
        cursor = self.violations.aggregate(pipeline)
        stats = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
        
        async for doc in cursor:
            if doc["_id"] in stats:
                stats[doc["_id"]] = doc["count"]
        
        return stats
    
    # ========== TAKEDOWN REQUESTS ==========
    
    async def create_takedown_request(
        self,
        takedown_data: Dict[str, Any]
    ) -> str:
        """Create takedown request"""
        result = await self.takedowns.insert_one(takedown_data)
        logger.info(f"Takedown request created: {result.inserted_id}")
        return str(result.inserted_id)
    
    async def get_takedown_request(
        self,
        request_id: str
    ) -> Optional[Dict[str, Any]]:
        """Get takedown request by ID"""
        try:
            takedown = await self.takedowns.find_one({"_id": ObjectId(request_id)})
            if takedown:
                takedown["_id"] = str(takedown["_id"])
            return takedown
        except Exception as e:
            logger.error(f"Error getting takedown request: {e}")
            return None
    
    async def update_takedown_request(
        self,
        request_id: str,
        update_data: Dict[str, Any]
    ) -> bool:
        """Update takedown request"""
        try:
            result = await self.takedowns.update_one(
                {"_id": ObjectId(request_id)},
                {"$set": update_data}
            )
            return result.modified_count > 0
        except Exception as e:
            logger.error(f"Error updating takedown request: {e}")
            return False
    
    async def get_user_takedowns(
        self,
        user_id: str,
        limit: int = 20
    ) -> List[Dict[str, Any]]:
        """Get user's takedown requests"""
        cursor = self.takedowns.find({"user_id": user_id}) \
            .sort("created_at", DESCENDING) \
            .limit(limit)
        
        takedowns = []
        async for takedown in cursor:
            takedown["_id"] = str(takedown["_id"])
            takedowns.append(takedown)
        
        return takedowns
    
    async def get_violation_takedowns(
        self,
        violation_id: str
    ) -> List[Dict[str, Any]]:
        """Get all takedown requests for a violation"""
        cursor = self.takedowns.find({"violation_id": violation_id})
        
        takedowns = []
        async for takedown in cursor:
            takedown["_id"] = str(takedown["_id"])
            takedowns.append(takedown)
        
        return takedowns
    
    # ========== DASHBOARD STATS ==========
    
    async def get_dashboard_stats(self, user_id: str) -> Dict[str, Any]:
        """Get aggregated stats for dashboard"""
        
        # Count total files
        total_files = await self.files.count_documents({"user_id": user_id})
        
        # Count total scans
        total_scans = await self.scans.count_documents({"user_id": user_id})
        
        # Count violations by status
        total_violations = await self.violations.count_documents({"user_id": user_id})
        pending_violations = await self.violations.count_documents({
            "user_id": user_id,
            "status": "pending"
        })
        
        # Count takedowns
        total_takedowns = await self.takedowns.count_documents({"user_id": user_id})
        sent_takedowns = await self.takedowns.count_documents({
            "user_id": user_id,
            "status": "sent"
        })
        
        # Get risk level breakdown
        risk_stats = await self.get_violation_stats(user_id)
        
        return {
            "content_scanned": total_files,
            "total_scans": total_scans,
            "matches_found": total_violations,
            "takedowns_sent": sent_takedowns,
            "pending_actions": pending_violations,
            "risk_breakdown": risk_stats
        }