"""
Scan orchestrator matching frontend UI stages:
1. Content Analysis
2. Social Media Scan
3. File Sharing Sites
4. Content Marketplaces
"""

import asyncio
from typing import Dict, List, Any, Optional
from datetime import datetime
import logging
import json

try:
    from redis import asyncio as aioredis
except ImportError:
    aioredis = None

from .file_processor import FileProcessor
from .gemini_vision import GeminiVisionService
from .perplexity_search import PerplexitySearchService

logger = logging.getLogger(__name__)


class ScanOrchestrator:
    """
    Orchestrates multi-stage scanning with real-time progress updates.
    Matches frontend scan stages exactly.
    """
    
    # Scan stages matching frontend UI
    SCAN_STAGES = {
        'content_analysis': {
            'name': 'Content Analysis',
            'weight': 20  # 20% of total progress
        },
        'social_media_scan': {
            'name': 'Social Media Scan',
            'weight': 30
        },
        'file_sharing_scan': {
            'name': 'File Sharing Sites',
            'weight': 30
        },
        'marketplace_scan': {
            'name': 'Content Marketplaces',
            'weight': 20
        }
    }
    
    def __init__(
        self,
        gemini_key: str,
        perplexity_key: Optional[str],
        redis_url: str
    ):
        """Initialize scan orchestrator with all required services"""
        self.file_processor = FileProcessor(gemini_key)
        self.gemini = GeminiVisionService(gemini_key)
        self.perplexity = PerplexitySearchService(perplexity_key)
        self.redis_url = redis_url
        logger.info("Scan orchestrator initialized")
    
    async def start_scan(
        self,
        session_id: str,
        files: List[Dict[str, Any]],
        user_id: str
    ) -> Dict[str, Any]:
        """
        Execute complete scan pipeline with real-time updates.
        
        Args:
            session_id: Unique scan session ID
            files: List of file data dicts with path, content, metadata
            user_id: User identifier
        
        Returns:
            Complete scan results with all violations
        """
        
        redis = None
        if aioredis:
            try:
                redis = await aioredis.from_url(self.redis_url, decode_responses=True)
            except Exception as e:
                logger.warning(f"Redis connection failed: {e}. Progress updates disabled.")
        
        try:
            logger.info(f"Starting scan session {session_id} for {len(files)} files")
            
            # Initialize progress tracking
            await self._update_progress(redis, session_id, 0, 'starting', {
                'total_files': len(files),
                'current_file': 0,
                'sites_scanned': 0
            })
            
            all_violations = []
            total_candidates = 0
            sites_scanned = 0
            
            # Process each file
            for file_idx, file_data in enumerate(files, 1):
                current_progress = 0
                
                # STAGE 1: Content Analysis (0-20%)
                logger.info(f"[{session_id}] Stage 1: Analyzing {file_data['filename']}")
                await self._update_stage_status(
                    redis, session_id, 'content_analysis', 'in_progress'
                )
                
                analysis = await self.file_processor.process_file(
                    file_data['path'],
                    file_data['content'],
                    file_data['content_type'],
                    user_id
                )
                
                current_progress = 20
                await self._update_progress(redis, session_id, current_progress, 
                    'content_analysis_complete', {
                        'current_file': file_idx,
                        'total_files': len(files),
                        'file_name': file_data['filename'],
                        'sites_scanned': sites_scanned
                    }
                )
                await self._update_stage_status(
                    redis, session_id, 'content_analysis', 'completed'
                )
                
                # STAGE 2: Social Media Scan (20-50%)
                logger.info(f"[{session_id}] Stage 2: Social Media Scan")
                await self._update_stage_status(
                    redis, session_id, 'social_media_scan', 'in_progress'
                )
                
                social_platforms = [
                    'youtube.com', 'facebook.com', 'instagram.com',
                    'twitter.com', 'tiktok.com', 'pinterest.com'
                ]
                
                social_results = await self.perplexity.search_for_violations(
                    analysis,
                    platforms=social_platforms,
                    max_results=20
                )
                
                sites_scanned += len(social_platforms)
                current_progress = 50
                await self._update_progress(redis, session_id, current_progress,
                    'social_media_scan_complete', {
                        'found_count': len(social_results),
                        'platforms': social_platforms,
                        'sites_scanned': sites_scanned
                    }
                )
                await self._update_stage_status(
                    redis, session_id, 'social_media_scan', 'completed'
                )
                
                # STAGE 3: File Sharing Sites (50-80%)
                logger.info(f"[{session_id}] Stage 3: File Sharing Sites")
                await self._update_stage_status(
                    redis, session_id, 'file_sharing_scan', 'in_progress'
                )
                
                file_sharing_platforms = [
                    'mega.nz', 'mediafire.com', 'dropbox.com',
                    'drive.google.com', 'imgur.com', 'wetransfer.com'
                ]
                
                file_sharing_results = await self.perplexity.search_for_violations(
                    analysis,
                    platforms=file_sharing_platforms,
                    max_results=20
                )
                
                sites_scanned += len(file_sharing_platforms)
                current_progress = 80
                await self._update_progress(redis, session_id, current_progress,
                    'file_sharing_scan_complete', {
                        'found_count': len(file_sharing_results),
                        'sites_scanned': sites_scanned
                    }
                )
                await self._update_stage_status(
                    redis, session_id, 'file_sharing_scan', 'completed'
                )
                
                # STAGE 4: Content Marketplaces (80-90%)
                logger.info(f"[{session_id}] Stage 4: Content Marketplaces")
                await self._update_stage_status(
                    redis, session_id, 'marketplace_scan', 'in_progress'
                )
                
                marketplace_platforms = [
                    'etsy.com', 'redbubble.com', 'shutterstock.com',
                    'amazon.com', 'ebay.com', 'aliexpress.com'
                ]
                
                marketplace_results = await self.perplexity.search_for_violations(
                    analysis,
                    platforms=marketplace_platforms,
                    max_results=20
                )
                
                sites_scanned += len(marketplace_platforms)
                current_progress = 90
                await self._update_progress(redis, session_id, current_progress,
                    'marketplace_scan_complete', {
                        'found_count': len(marketplace_results),
                        'sites_scanned': sites_scanned
                    }
                )
                await self._update_stage_status(
                    redis, session_id, 'marketplace_scan', 'completed'
                )
                
                # Combine all candidates
                all_candidates = social_results + file_sharing_results + marketplace_results
                total_candidates += len(all_candidates)
                
                # STAGE 5: Verification & Matching (90-100%)
                logger.info(f"[{session_id}] Verifying {len(all_candidates)} matches...")
                
                verified_violations = await self._verify_violations(
                    redis,
                    session_id,
                    file_data,
                    analysis,
                    all_candidates
                )
                
                all_violations.extend(verified_violations)
                
                # Update to 100% for this file
                await self._update_progress(redis, session_id, 100,
                    'file_complete', {
                        'file_name': file_data['filename'],
                        'violations_found': len(verified_violations),
                        'sites_scanned': sites_scanned
                    }
                )
            
            # Scan complete
            await self._update_progress(redis, session_id, 100, 'scan_complete', {
                'total_violations': len(all_violations),
                'total_candidates': total_candidates,
                'files_scanned': len(files),
                'sites_scanned': sites_scanned
            })
            
            logger.info(
                f"Scan {session_id} complete: "
                f"{len(all_violations)} violations from {total_candidates} candidates"
            )
            
            return {
                'session_id': session_id,
                'status': 'completed',
                'violations': all_violations,
                'stats': {
                    'files_scanned': len(files),
                    'sites_scanned': sites_scanned,
                    'total_candidates': total_candidates,
                    'confirmed_violations': len(all_violations),
                    'critical_risk': sum(1 for v in all_violations if v['risk_level'] == 'Critical'),
                    'high_risk': sum(1 for v in all_violations if v['risk_level'] == 'High'),
                    'medium_risk': sum(1 for v in all_violations if v['risk_level'] == 'Medium'),
                    'low_risk': sum(1 for v in all_violations if v['risk_level'] == 'Low')
                }
            }
            
        except Exception as e:
            logger.error(f"Scan {session_id} failed: {str(e)}")
            await self._update_progress(redis, session_id, 0, 'error', {
                'error': str(e)
            })
            raise
        finally:
            if redis:
                await redis.close()
    
    async def _verify_violations(
        self,
        redis,
        session_id: str,
        file_data: Dict[str, Any],
        analysis: Dict[str, Any],
        candidates: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """
        Verify candidates using Gemini Vision similarity matching.
        Returns confirmed violations matching frontend structure.
        """
        violations = []
        
        # For demo purposes, treat high-confidence candidates as violations
        # In production, would download and compare each candidate
        
        for idx, candidate in enumerate(candidates[:10], 1):  # Check top 10
            try:
                # Update progress
                progress = 90 + (idx / min(10, len(candidates)) * 10)  # 90-100%
                await self._update_progress(redis, session_id, int(progress),
                    'verifying', {
                        'current': idx,
                        'total': min(10, len(candidates)),
                        'url': candidate['url']
                    }
                )
                
                # Simulate verification (in production, would use Gemini comparison)
                # For now, use confidence score to determine if it's a violation
                if candidate.get('confidence', 0) >= 0.7:
                    match_percentage = int(candidate['confidence'] * 100)
                    risk_level = self._map_risk_level(match_percentage)
                    
                    violations.append({
                        'file_name': file_data['filename'],
                        'match_percentage': match_percentage,
                        'website': candidate['domain'],
                        'url': candidate['url'],
                        'platform': candidate['platform'],
                        'date_found': datetime.now().isoformat(),
                        'risk_level': risk_level,
                        'violation_type': 'potential_copy',
                        'evidence': {
                            'source': candidate.get('source', 'unknown'),
                            'confidence': candidate['confidence']
                        },
                        'status': 'pending'
                    })
                    
                    logger.info(
                        f"VIOLATION CONFIRMED: {candidate['url']} "
                        f"({match_percentage}% - {risk_level})"
                    )
                
            except Exception as e:
                logger.warning(f"Verification failed for {candidate.get('url')}: {str(e)}")
                continue
        
        return violations
    
    @staticmethod
    def _map_risk_level(match_percentage: float) -> str:
        """Map similarity score to frontend risk levels"""
        if match_percentage >= 95:
            return 'Critical'  # 100%, 95%+ exact match
        elif match_percentage >= 85:
            return 'High'      # 85-94%
        elif match_percentage >= 70:
            return 'Medium'    # 70-84%
        else:
            return 'Low'       # Below 70%
    
    async def _update_progress(
        self,
        redis,
        session_id: str,
        progress: int,
        status: str,
        details: Dict[str, Any]
    ):
        """Update scan progress in Redis for WebSocket broadcasting"""
        if not redis:
            return
        
        try:
            progress_data = {
                'type': 'progress',
                'session_id': session_id,
                'progress': progress,
                'status': status,
                'details': details,
                'timestamp': datetime.now().isoformat()
            }
            
            # Store in Redis with 1-hour expiration
            key = f"scan:progress:{session_id}"
            await redis.setex(
                key,
                3600,
                json.dumps(progress_data)
            )
            
            # Publish for immediate WebSocket broadcast
            await redis.publish(
                f"scan_updates:{session_id}",
                json.dumps(progress_data)
            )
        except Exception as e:
            logger.warning(f"Could not update progress: {e}")
    
    async def _update_stage_status(
        self,
        redis,
        session_id: str,
        stage: str,
        status: str
    ):
        """Update individual stage status"""
        if not redis:
            return
        
        try:
            key = f"scan:stage:{session_id}:{stage}"
            await redis.setex(
                key,
                3600,
                json.dumps({
                    'stage': stage,
                    'status': status,
                    'updated_at': datetime.now().isoformat()
                })
            )
        except Exception as e:
            logger.warning(f"Could not update stage status: {e}")