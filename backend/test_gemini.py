#!/usr/bin/env python3
"""
Standalone test script for Gemini API integration
Tests DMCA report generation without requiring MongoDB
"""

import asyncio
import os
from dotenv import load_dotenv
from services.dmca_generator import DMCAGenerator

# Load environment variables
load_dotenv()

async def test_gemini_dmca_generation():
    """Test Gemini-powered DMCA notice generation"""
    
    print("=" * 60)
    print("SHIELD Gemini DMCA Generator Test")
    print("=" * 60)
    print()
    
    # Check if API key is available
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        print("❌ ERROR: GEMINI_API_KEY not found in environment")
        print("   Please check your .env file")
        return False
    
    print(f"✅ Gemini API Key found: {api_key[:20]}...")
    print()
    
    # Initialize DMCA Generator
    try:
        generator = DMCAGenerator(api_key)
        print("✅ DMCA Generator initialized successfully")
        print()
    except Exception as e:
        print(f"❌ Failed to initialize DMCA Generator: {e}")
        return False
    
    # Test data simulating a copyright violation
    violation_data = {
        "id": "test-violation-001",
        "file_name": "company-logo.png",
        "url": "https://fakebrand.com/logo.png",
        "website": "fakebrand.com",
        "date_found": "2024-02-10",
        "match_percentage": 100,
        "violation_type": "Direct copy"
    }
    
    copyright_owner = {
        "company_name": "SHIELD Corporation",
        "name": "SHIELD Corporation",
        "address": "123 Tech Street, San Francisco, CA 94105",
        "email": "legal@shieldcorp.com",
        "phone": "+1-555-0123",
        "website": "https://shieldcorp.com"
    }
    
    print("Test Violation Details:")
    print("-" * 60)
    print(f"  Original File: {violation_data['file_name']}")
    print(f"  Infringing URL: {violation_data['url']}")
    print(f"  Match: {violation_data['match_percentage']}%")
    print(f"  Copyright Owner: {copyright_owner['company_name']}")
    print()
    
    # Generate DMCA notice
    print("Generating DMCA takedown notice...")
    print("(This may take 10-15 seconds)")
    print()
    
    try:
        result = await generator.generate_dmca_notice(
            violation_data,
            copyright_owner
        )
        
        print("✅ DMCA Notice Generated Successfully!")
        print("=" * 60)
        print()
        print(result.get('body', result.get('notice_text', 'No content')))
        print()
        print("=" * 60)
        print()
        print("Additional Details:")
        print(f"  Notice ID: {result.get('notice_id', 'N/A')}")
        print(f"  Generated at: {result.get('generated_at', 'N/A')}")
        print(f"  Status: {result.get('status', 'N/A')}")
        print(f"  Confidence: {result.get('confidence_score', 'N/A')}")
        print()
        
        return True
        
    except Exception as e:
        print(f"❌ Failed to generate DMCA notice: {e}")
        print(f"   Error type: {type(e).__name__}")
        import traceback
        print(f"   Traceback: {traceback.format_exc()}")
        return False


async def test_gemini_content_analysis():
    """Test Gemini content analysis (simplified)"""
    
    print()
    print("=" * 60)
    print("Testing Gemini Content Analysis")
    print("=" * 60)
    print()
    
    api_key = os.getenv("GEMINI_API_KEY")
    
    try:
        from services.gemini_vision import GeminiVisionService
        
        service = GeminiVisionService(api_key)
        print("✅ Gemini Vision Service initialized")
        print()
        
        # Test text-based analysis (no image required)
        test_description = """
        A company logo featuring a blue shield with white text.
        The design includes geometric patterns and modern typography.
        Brand colors: Blue (#0066CC) and White (#FFFFFF).
        """
        
        print("Testing search query generation...")
        print(f"Input description: {test_description.strip()}")
        print()
        
        # Generate search queries
        analysis = {
            'description': test_description,
            'subject': 'Company Logo',
            'characteristics': {
                'colors': ['blue', 'white'],
                'style': 'modern',
                'elements': ['shield', 'text', 'geometric']
            }
        }
        
        queries = await service.generate_search_queries(analysis)
        
        print("✅ Generated search queries:")
        for i, query in enumerate(queries, 1):
            print(f"  {i}. {query}")
        print()
        
        return True
        
    except Exception as e:
        print(f"❌ Content analysis test failed: {e}")
        import traceback
        print(f"   Traceback: {traceback.format_exc()}")
        return False


async def main():
    """Run all Gemini tests"""
    
    print()
    print("🚀 Starting SHIELD Gemini API Tests")
    print()
    
    # Test 1: DMCA Generation
    test1_result = await test_gemini_dmca_generation()
    
    # Test 2: Content Analysis
    test2_result = await test_gemini_content_analysis()
    
    # Summary
    print()
    print("=" * 60)
    print("Test Summary")
    print("=" * 60)
    print(f"  DMCA Generation: {'✅ PASSED' if test1_result else '❌ FAILED'}")
    print(f"  Content Analysis: {'✅ PASSED' if test2_result else '❌ FAILED'}")
    print()
    
    if test1_result and test2_result:
        print("🎉 All tests passed! Gemini integration is working correctly.")
        print()
        print("Next Steps:")
        print("  1. Fix MongoDB connection (use Python 3.12 or Docker)")
        print("  2. Start the full backend server")
        print("  3. Test with real file uploads from frontend")
    else:
        print("⚠️  Some tests failed. Check the errors above.")
    
    print()


if __name__ == "__main__":
    asyncio.run(main())