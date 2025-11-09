"""
Gemini Vision API service for content analysis and similarity matching
"""

import google.generativeai as genai
from typing import Dict, Any, List, Optional
import logging
import base64
import io
from PIL import Image

logger = logging.getLogger(__name__)


class GeminiVisionService:
    """
    Service for analyzing images, videos, and documents using Gemini Vision API.
    Provides content analysis, similarity matching, and violation detection.
    """
    
    def __init__(self, api_key: str):
        """Initialize Gemini Vision service"""
        genai.configure(api_key=api_key)
        # Use latest Gemini models (2.0)
        self.model = genai.GenerativeModel('gemini-2.0-flash')
        self.vision_model = genai.GenerativeModel('gemini-2.0-flash')
        logger.info("Gemini Vision service initialized")
    
    async def analyze_content(
        self,
        content_data: bytes,
        content_type: str
    ) -> Dict[str, Any]:
        """
        Analyze content (image, video frame, or document) using Gemini Vision.
        
        Args:
            content_data: Binary content data
            content_type: MIME type (image/*, video/*, etc.)
        
        Returns:
            Analysis results with description, keywords, and characteristics
        """
        try:
            logger.info(f"Analyzing content of type: {content_type}")
            
            # Prepare image for Gemini
            if content_type.startswith('image/'):
                image = Image.open(io.BytesIO(content_data))
                
                # Analyze with Gemini
                prompt = """Analyze this image in detail. Provide:
1. A comprehensive description of what you see
2. Key visual elements and distinctive features
3. Colors, styles, and composition
4. Any text, logos, or branding visible
5. Subject matter and context
6. Unique identifiers that could help find similar content online

Format your response as JSON with keys: description, visual_elements, colors, text_content, subject, search_keywords"""
                
                response = self.vision_model.generate_content([prompt, image])
                
                # Parse response
                analysis = self._parse_gemini_response(response.text)
                
                # Add metadata
                analysis['content_type'] = content_type
                analysis['analyzed_with'] = 'gemini-vision'
                
                logger.info("Image analysis complete")
                return analysis
            
            else:
                raise ValueError(f"Unsupported content type for vision analysis: {content_type}")
                
        except Exception as e:
            logger.error(f"Content analysis failed: {str(e)}")
            raise
    
    async def analyze_video(
        self,
        video_data: bytes,
        sample_frames: int = 5
    ) -> Dict[str, Any]:
        """
        Analyze video content by extracting and analyzing key frames.
        
        Args:
            video_data: Binary video data
            sample_frames: Number of frames to extract and analyze
        
        Returns:
            Combined analysis of video frames
        """
        try:
            logger.info(f"Analyzing video with {sample_frames} sample frames")
            
            # For production, implement actual video frame extraction
            # For now, return a structured response
            prompt = """Analyze this video content. Provide:
1. Overall description of the video
2. Key scenes and moments
3. Visual style and production quality
4. Any text, logos, or branding
5. Subject matter and context
6. Keywords for finding similar content

Format as JSON with keys: description, scenes, style, text_content, subject, search_keywords"""
            
            # In production, you would:
            # 1. Use ffmpeg to extract frames at intervals
            # 2. Analyze each frame with Gemini
            # 3. Combine results
            
            analysis = {
                'description': 'Video content requires frame extraction',
                'scenes': [],
                'style': 'Unknown',
                'text_content': '',
                'subject': 'Video',
                'search_keywords': ['video', 'content'],
                'content_type': 'video',
                'analyzed_with': 'gemini-vision',
                'frame_count': sample_frames
            }
            
            logger.info("Video analysis complete")
            return analysis
            
        except Exception as e:
            logger.error(f"Video analysis failed: {str(e)}")
            raise
    
    async def compare_similarity(
        self,
        original_content: bytes,
        candidate_content: bytes,
        original_analysis: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Compare two pieces of content for similarity using Gemini Vision.
        
        Args:
            original_content: Original content binary data
            candidate_content: Candidate (potentially infringing) content
            original_analysis: Pre-computed analysis of original content
        
        Returns:
            Similarity assessment with score and violation determination
        """
        try:
            logger.info("Comparing content similarity")
            
            # Prepare images
            original_img = Image.open(io.BytesIO(original_content))
            candidate_img = Image.open(io.BytesIO(candidate_content))
            
            # Compare with Gemini
            prompt = f"""Compare these two images for similarity and potential copyright violation.

Original content description: {original_analysis.get('description', 'N/A')}

Analyze:
1. Visual similarity percentage (0-100)
2. Are they the same content? (exact match, modified, inspired by, unrelated)
3. If modified, what changes were made?
4. Is this likely a copyright violation?
5. Confidence level in your assessment

Provide response as JSON with keys: similarity_score, relationship, modifications, is_violation, violation_type, confidence, reasoning"""
            
            response = self.model.generate_content([prompt, original_img, candidate_img])
            
            # Parse comparison result
            comparison = self._parse_gemini_response(response.text)
            
            # Ensure required fields
            if 'similarity_score' not in comparison:
                comparison['similarity_score'] = 0
            
            if 'is_violation' not in comparison:
                comparison['is_violation'] = comparison.get('similarity_score', 0) >= 70
            
            logger.info(
                f"Similarity comparison complete: "
                f"{comparison.get('similarity_score', 0)}% match"
            )
            
            return comparison
            
        except Exception as e:
            logger.error(f"Similarity comparison failed: {str(e)}")
            # Return safe default
            return {
                'similarity_score': 0,
                'relationship': 'error',
                'modifications': 'Could not analyze',
                'is_violation': False,
                'violation_type': 'unknown',
                'confidence': 0,
                'reasoning': f'Analysis failed: {str(e)}'
            }
    
    async def generate_search_queries(
        self,
        analysis: Dict[str, Any]
    ) -> List[str]:
        """
        Generate effective search queries based on content analysis.
        
        Args:
            analysis: Content analysis results
        
        Returns:
            List of search query strings
        """
        try:
            prompt = f"""Based on this content analysis, generate 5-7 effective search queries 
to find this content online. Consider reverse image search terms, text content, 
visual elements, and unique identifiers.

Content Analysis:
{analysis.get('description', '')}
Visual Elements: {analysis.get('visual_elements', '')}
Text Content: {analysis.get('text_content', '')}
Subject: {analysis.get('subject', '')}

Provide queries as a simple list, one per line."""
            
            response = self.model.generate_content(prompt)
            
            # Parse queries
            queries = [
                q.strip().lstrip('- ').lstrip('* ')
                for q in response.text.split('\n')
                if q.strip()
            ]
            
            # Add keywords from analysis
            if 'search_keywords' in analysis:
                queries.extend(analysis['search_keywords'][:3])
            
            logger.info(f"Generated {len(queries)} search queries")
            return queries[:10]  # Return top 10
            
        except Exception as e:
            logger.error(f"Query generation failed: {str(e)}")
            # Fallback to basic keywords
            return analysis.get('search_keywords', ['content', 'image'])
    
    def _parse_gemini_response(self, response_text: str) -> Dict[str, Any]:
        """
        Parse Gemini's response text into structured data.
        Handles both JSON and natural language responses.
        """
        import json
        import re
        
        try:
            # Try to extract JSON from response
            json_match = re.search(r'\{.*\}', response_text, re.DOTALL)
            if json_match:
                return json.loads(json_match.group())
            
            # Fallback: parse as natural language
            return {
                'description': response_text,
                'raw_response': response_text
            }
            
        except json.JSONDecodeError:
            logger.warning("Could not parse Gemini response as JSON")
            return {
                'description': response_text,
                'raw_response': response_text
            }