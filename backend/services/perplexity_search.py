"""
Perplexity AI API service for intelligent web searching and content discovery
"""

import aiohttp
import logging
from typing import Dict, Any, List, Optional
from urllib.parse import urlparse

logger = logging.getLogger(__name__)


class PerplexitySearchService:
    """
    Service for searching the web using Perplexity AI API.
    Provides intelligent search capabilities for finding potential copyright violations.
    """
    
    API_URL = "https://api.perplexity.ai/chat/completions"
    
    def __init__(self, api_key: Optional[str] = None):
        """Initialize Perplexity search service"""
        self.api_key = api_key
        self.enabled = api_key is not None
        
        if not self.enabled:
            logger.warning("Perplexity API key not provided - search functionality will be limited")
        else:
            logger.info("Perplexity search service initialized")
    
    async def search_for_violations(
        self,
        content_analysis: Dict[str, Any],
        platforms: Optional[List[str]] = None,
        max_results: int = 20
    ) -> List[Dict[str, Any]]:
        """
        Search for potential violations of the analyzed content.
        
        Args:
            content_analysis: Analysis results from Gemini Vision
            platforms: Optional list of platforms to search (e.g., ['youtube.com'])
            max_results: Maximum number of results to return
        
        Returns:
            List of potential violation candidates with URLs and metadata
        """
        try:
            if not self.enabled:
                logger.warning("Perplexity API not available, using fallback search")
                return await self._fallback_search(content_analysis, platforms)
            
            # Build search query from analysis
            search_query = self._build_search_query(content_analysis, platforms)
            
            logger.info(f"Searching for violations with query: {search_query[:100]}...")
            
            # Execute Perplexity search
            results = await self._execute_search(search_query, max_results)
            
            # Process and structure results
            candidates = self._process_search_results(results, platforms)
            
            logger.info(f"Found {len(candidates)} potential violation candidates")
            return candidates
            
        except Exception as e:
            logger.error(f"Search failed: {str(e)}")
            return []
    
    async def _execute_search(
        self,
        query: str,
        max_results: int
    ) -> Dict[str, Any]:
        """Execute search via Perplexity API"""
        try:
            headers = {
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json"
            }
            
            payload = {
                "model": "llama-3.1-sonar-large-128k-online",
                "messages": [
                    {
                        "role": "system",
                        "content": "You are a helpful assistant that finds URLs where specific content appears online. Provide direct links to the content."
                    },
                    {
                        "role": "user",
                        "content": query
                    }
                ],
                "temperature": 0.2,
                "max_tokens": 2000
            }
            
            async with aiohttp.ClientSession() as session:
                async with session.post(
                    self.API_URL,
                    headers=headers,
                    json=payload,
                    timeout=aiohttp.ClientTimeout(total=30)
                ) as response:
                    if response.status != 200:
                        logger.error(f"Perplexity API error: {response.status}")
                        return {}
                    
                    data = await response.json()
                    return data
                    
        except Exception as e:
            logger.error(f"Perplexity API request failed: {str(e)}")
            return {}
    
    def _build_search_query(
        self,
        analysis: Dict[str, Any],
        platforms: Optional[List[str]] = None
    ) -> str:
        """Build an effective search query from content analysis"""
        
        # Extract key information
        description = analysis.get('description', '')
        text_content = analysis.get('text_content', '')
        keywords = analysis.get('search_keywords', [])
        subject = analysis.get('subject', '')
        
        # Build query
        query_parts = []
        
        # Add description context
        if description:
            query_parts.append(f"Find online content matching this description: {description[:200]}")
        
        # Add text content if present (for documents/images with text)
        if text_content:
            query_parts.append(f"Contains text: {text_content[:100]}")
        
        # Add keywords
        if keywords:
            query_parts.append(f"Keywords: {', '.join(keywords[:5])}")
        
        # Platform restriction
        if platforms:
            platform_str = ' OR '.join([f"site:{p}" for p in platforms])
            query_parts.append(f"Search on: {platform_str}")
        
        # Request URLs specifically
        query_parts.append("Provide specific URLs where this content or similar content can be found.")
        
        return " | ".join(query_parts)
    
    def _process_search_results(
        self,
        api_response: Dict[str, Any],
        target_platforms: Optional[List[str]] = None
    ) -> List[Dict[str, Any]]:
        """Process Perplexity API response into structured candidates"""
        
        candidates = []
        
        try:
            # Extract message content
            if 'choices' in api_response and len(api_response['choices']) > 0:
                content = api_response['choices'][0]['message']['content']
                
                # Extract URLs from response
                import re
                url_pattern = r'https?://[^\s<>"{}|\\^`\[\]]+'
                urls = re.findall(url_pattern, content)
                
                # Process each URL
                for url in urls:
                    parsed = urlparse(url)
                    domain = parsed.netloc
                    
                    # Filter by target platforms if specified
                    if target_platforms:
                        if not any(platform in domain for platform in target_platforms):
                            continue
                    
                    # Determine platform category
                    platform_category = self._categorize_platform(domain)
                    
                    candidates.append({
                        'url': url,
                        'domain': domain,
                        'platform': platform_category,
                        'source': 'perplexity',
                        'confidence': 0.7  # Base confidence for Perplexity results
                    })
            
            # Citations/sources if available
            if 'citations' in api_response:
                for citation in api_response.get('citations', []):
                    if isinstance(citation, str) and citation.startswith('http'):
                        parsed = urlparse(citation)
                        domain = parsed.netloc
                        
                        candidates.append({
                            'url': citation,
                            'domain': domain,
                            'platform': self._categorize_platform(domain),
                            'source': 'perplexity_citation',
                            'confidence': 0.8
                        })
            
            # Remove duplicates
            seen_urls = set()
            unique_candidates = []
            for candidate in candidates:
                if candidate['url'] not in seen_urls:
                    seen_urls.add(candidate['url'])
                    unique_candidates.append(candidate)
            
            return unique_candidates
            
        except Exception as e:
            logger.error(f"Result processing failed: {str(e)}")
            return []
    
    async def _fallback_search(
        self,
        analysis: Dict[str, Any],
        platforms: Optional[List[str]] = None
    ) -> List[Dict[str, Any]]:
        """
        Fallback search method when Perplexity API is not available.
        Returns mock/demo data for testing.
        """
        logger.info("Using fallback search (demo mode)")
        
        # Generate demo candidates based on platforms
        demo_candidates = []
        
        if not platforms:
            platforms = ['youtube.com', 'facebook.com', 'instagram.com']
        
        for platform in platforms[:3]:
            demo_candidates.append({
                'url': f'https://{platform}/content/demo-{hash(platform) % 1000}',
                'domain': platform,
                'platform': self._categorize_platform(platform),
                'source': 'fallback_demo',
                'confidence': 0.5
            })
        
        return demo_candidates
    
    @staticmethod
    def _categorize_platform(domain: str) -> str:
        """Categorize platform by domain"""
        domain_lower = domain.lower()
        
        # Social media
        social_platforms = [
            'facebook.com', 'instagram.com', 'twitter.com', 'x.com',
            'tiktok.com', 'pinterest.com', 'reddit.com', 'linkedin.com',
            'snapchat.com', 'youtube.com'
        ]
        if any(p in domain_lower for p in social_platforms):
            return 'social_media'
        
        # File sharing
        file_sharing = [
            'mega.nz', 'mediafire.com', 'dropbox.com', 'drive.google.com',
            'wetransfer.com', 'imgur.com', 'imgbb.com', 'flickr.com'
        ]
        if any(p in domain_lower for p in file_sharing):
            return 'file_sharing'
        
        # Marketplaces
        marketplaces = [
            'etsy.com', 'redbubble.com', 'amazon.com', 'ebay.com',
            'aliexpress.com', 'alibaba.com', 'shutterstock.com',
            'istockphoto.com', 'gettyimages.com'
        ]
        if any(p in domain_lower for p in marketplaces):
            return 'marketplace'
        
        return 'other'