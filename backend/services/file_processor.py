"""
Multi-format file processor supporting all SHIELD file types:
- Images: JPG, PNG, GIF, SVG, WebP
- Videos: MP4, MOV, AVI, WebM
- Documents: PDF, DOCX, TXT, HTML
- Archives: ZIP, RAR (auto-extraction)
"""

import asyncio
import mimetypes
from typing import Dict, List, Any, Optional
from pathlib import Path
import hashlib
import logging
import io
import tempfile
import os

# File processing libraries
try:
    import fitz  # PyMuPDF for PDFs
    from PIL import Image
    import patoolib  # For RAR/ZIP extraction
    from docx import Document as DocxDocument
    from bs4 import BeautifulSoup
    import aiofiles
except ImportError as e:
    logging.warning(f"Some file processing libraries not available: {e}")

from .gemini_vision import GeminiVisionService

logger = logging.getLogger(__name__)


class FileProcessor:
    """
    Unified file processor for all supported formats.
    Extracts content, generates embeddings, and prepares for scanning.
    """
    
    # Supported file types matching frontend
    SUPPORTED_TYPES = {
        'images': {
            'image/jpeg', 'image/jpg', 'image/png', 'image/gif',
            'image/svg+xml', 'image/webp'
        },
        'videos': {
            'video/mp4', 'video/quicktime', 'video/x-msvideo',
            'video/webm', 'video/avi'
        },
        'documents': {
            'application/pdf',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'text/plain', 'text/html'
        },
        'archives': {
            'application/zip', 'application/x-zip-compressed',
            'application/x-rar-compressed', 'application/vnd.rar',
            'application/x-rar'
        }
    }
    
    MAX_FILE_SIZE = 200 * 1024 * 1024  # 200MB limit
    
    def __init__(self, gemini_key: str):
        """Initialize file processor with Gemini service"""
        self.gemini = GeminiVisionService(gemini_key)
        logger.info("File processor initialized")
    
    async def process_file(
        self,
        file_path: Path,
        file_content: bytes,
        content_type: str,
        user_id: str
    ) -> Dict[str, Any]:
        """
        Process any supported file type.
        Returns analysis ready for scanning.
        
        Args:
            file_path: Path object with filename
            file_content: Binary file content
            content_type: MIME type
            user_id: User identifier
        
        Returns:
            Complete analysis with metadata and search data
        """
        try:
            # Validate file size
            if len(file_content) > self.MAX_FILE_SIZE:
                raise ValueError(
                    f"File exceeds {self.MAX_FILE_SIZE/1024/1024}MB limit"
                )
            
            # Determine file category
            category = self._get_file_category(content_type)
            
            logger.info(f"Processing {category} file: {file_path.name}")
            
            # Generate file hash for deduplication
            file_hash = hashlib.sha256(file_content).hexdigest()
            
            # Process based on category
            if category == 'archive':
                # Extract and process archive contents
                return await self._process_archive(
                    file_path, file_content, user_id
                )
            elif category == 'image':
                analysis = await self._process_image(file_content)
            elif category == 'video':
                analysis = await self._process_video(file_content)
            elif category == 'document':
                analysis = await self._process_document(
                    file_content, content_type
                )
            else:
                raise ValueError(f"Unsupported file type: {content_type}")
            
            # Add metadata
            analysis['file_metadata'] = {
                'filename': file_path.name,
                'content_type': content_type,
                'size': len(file_content),
                'hash': file_hash,
                'category': category
            }
            
            # Generate search queries
            analysis['search_queries'] = await self.gemini.generate_search_queries(
                analysis
            )
            
            logger.info(f"File processing complete: {file_path.name}")
            return analysis
            
        except Exception as e:
            logger.error(f"File processing failed for {file_path.name}: {str(e)}")
            raise
    
    async def _process_archive(
        self,
        archive_path: Path,
        archive_content: bytes,
        user_id: str
    ) -> Dict[str, Any]:
        """
        Extract and process archive contents (ZIP, RAR).
        Returns combined analysis of all extracted files.
        """
        logger.info(f"Extracting archive: {archive_path.name}")
        
        # Create temporary directory for extraction
        with tempfile.TemporaryDirectory() as temp_dir:
            # Save archive temporarily
            temp_archive = Path(temp_dir) / archive_path.name
            async with aiofiles.open(temp_archive, 'wb') as f:
                await f.write(archive_content)
            
            # Extract using patool (handles ZIP, RAR, and more)
            extract_dir = Path(temp_dir) / 'extracted'
            extract_dir.mkdir(exist_ok=True)
            
            try:
                patoolib.extract_archive(
                    str(temp_archive),
                    outdir=str(extract_dir),
                    verbosity=-1  # Silent
                )
            except Exception as e:
                logger.error(f"Archive extraction failed: {str(e)}")
                raise ValueError(f"Could not extract archive: {str(e)}")
            
            # Process all extracted files
            extracted_files = []
            for root, _, files in os.walk(extract_dir):
                for filename in files:
                    file_path = Path(root) / filename
                    
                    # Skip system files
                    if filename.startswith('.') or filename.startswith('__'):
                        continue
                    
                    # Determine content type
                    content_type = mimetypes.guess_type(filename)[0]
                    if not content_type:
                        continue
                    
                    # Read file
                    async with aiofiles.open(file_path, 'rb') as f:
                        file_content = await f.read()
                    
                    # Process recursively
                    try:
                        analysis = await self.process_file(
                            file_path,
                            file_content,
                            content_type,
                            user_id
                        )
                        extracted_files.append(analysis)
                    except Exception as e:
                        logger.warning(f"Skipping {filename}: {str(e)}")
                        continue
            
            logger.info(
                f"Archive processed: {len(extracted_files)} files extracted"
            )
            
            return {
                'archive_name': archive_path.name,
                'extracted_count': len(extracted_files),
                'extracted_files': extracted_files,
                'file_metadata': {
                    'filename': archive_path.name,
                    'category': 'archive'
                }
            }
    
    async def _process_image(self, image_data: bytes) -> Dict[str, Any]:
        """Process image files using Gemini Vision"""
        logger.info("Processing image with Gemini Vision")
        
        # Analyze with Gemini
        analysis = await self.gemini.analyze_content(image_data, 'image')
        
        # Add image-specific metadata
        try:
            img = Image.open(io.BytesIO(image_data))
            analysis['image_properties'] = {
                'width': img.width,
                'height': img.height,
                'format': img.format,
                'mode': img.mode
            }
        except Exception as e:
            logger.warning(f"Could not extract image properties: {e}")
        
        return analysis
    
    async def _process_video(self, video_data: bytes) -> Dict[str, Any]:
        """Process video files using Gemini Vision"""
        logger.info("Processing video with Gemini Vision")
        
        # Analyze with Gemini
        analysis = await self.gemini.analyze_video(video_data)
        
        return analysis
    
    async def _process_document(
        self,
        doc_data: bytes,
        content_type: str
    ) -> Dict[str, Any]:
        """Process documents (PDF, DOCX, TXT, HTML)"""
        logger.info(f"Processing document type: {content_type}")
        
        # Extract text based on document type
        if content_type == 'application/pdf':
            text = await self._extract_pdf_text(doc_data)
        elif 'wordprocessingml' in content_type:
            text = await self._extract_docx_text(doc_data)
        elif content_type == 'text/plain':
            text = doc_data.decode('utf-8', errors='ignore')
        elif content_type == 'text/html':
            text = await self._extract_html_text(doc_data)
        else:
            raise ValueError(f"Unsupported document type: {content_type}")
        
        # Build analysis
        analysis = {
            'subject': self._extract_title(text),
            'text_content': text[:5000],  # First 5000 chars
            'full_text_length': len(text),
            'word_count': len(text.split()),
            'characteristics': {
                'document_type': content_type,
                'has_structure': True,
                'language': 'en'  # Could add language detection
            }
        }
        
        # Generate description from text
        if len(text) > 100:
            analysis['description'] = f"Document about: {text[:200]}..."
        else:
            analysis['description'] = text
        
        # Extract search keywords from text
        analysis['search_keywords'] = self._extract_keywords(text)
        
        return analysis
    
    async def _extract_pdf_text(self, pdf_data: bytes) -> str:
        """Extract text from PDF using PyMuPDF (fitz)"""
        try:
            # Open PDF from bytes
            doc = fitz.open(stream=pdf_data, filetype="pdf")
            
            # Extract text from all pages
            text_parts = []
            for page_num in range(doc.page_count):
                page = doc.load_page(page_num)
                text_parts.append(page.get_text())
            
            doc.close()
            return '\n'.join(text_parts)
            
        except Exception as e:
            logger.error(f"PDF text extraction failed: {str(e)}")
            return ""
    
    async def _extract_docx_text(self, docx_data: bytes) -> str:
        """Extract text from DOCX using python-docx"""
        try:
            doc = DocxDocument(io.BytesIO(docx_data))
            text_parts = [paragraph.text for paragraph in doc.paragraphs]
            return '\n'.join(text_parts)
        except Exception as e:
            logger.error(f"DOCX text extraction failed: {str(e)}")
            return ""
    
    async def _extract_html_text(self, html_data: bytes) -> str:
        """Extract text from HTML using BeautifulSoup"""
        try:
            soup = BeautifulSoup(html_data, 'html.parser')
            # Remove script and style elements
            for script in soup(["script", "style"]):
                script.decompose()
            return soup.get_text()
        except Exception as e:
            logger.error(f"HTML text extraction failed: {str(e)}")
            return ""
    
    def _get_file_category(self, content_type: str) -> str:
        """Determine file category from content type"""
        for category, types in self.SUPPORTED_TYPES.items():
            if content_type in types:
                return category
        return 'unknown'
    
    @staticmethod
    def _extract_title(text: str, max_length: int = 100) -> str:
        """Extract title/subject from document text"""
        lines = text.split('\n')
        for line in lines:
            line = line.strip()
            if len(line) > 10 and len(line) < max_length:
                return line
        return text[:max_length] + '...' if len(text) > max_length else text
    
    @staticmethod
    def _extract_keywords(text: str, max_keywords: int = 15) -> List[str]:
        """Simple keyword extraction"""
        # Common stop words to filter out
        stop_words = {
            'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at',
            'to', 'for', 'of', 'with', 'by', 'from', 'is', 'was',
            'are', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
            'do', 'does', 'did', 'will', 'would', 'should', 'could',
            'may', 'might', 'must', 'can', 'this', 'that', 'these',
            'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they'
        }
        
        # Extract words
        words = text.lower().split()
        
        # Filter and count
        from collections import Counter
        word_freq = Counter([
            word.strip('.,!?;:"()[]{}')
            for word in words
            if len(word) > 3 and word.lower() not in stop_words
        ])
        
        return [word for word, _ in word_freq.most_common(max_keywords)]
    
    def is_supported_type(self, content_type: str) -> bool:
        """Check if content type is supported"""
        return any(
            content_type in types
            for types in self.SUPPORTED_TYPES.values()
        )