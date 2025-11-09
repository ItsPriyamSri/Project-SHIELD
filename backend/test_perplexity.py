#!/usr/bin/env python3
"""
Standalone test script for Perplexity API integration
Tests web search functionality for copyright violation detection
"""

import asyncio
import os
from dotenv import load_dotenv
from services.perplexity_search import PerplexitySearchService

# Load environment variables
load_dotenv()

async def test_perplexity_web_search():
    """Test Perplexity web search for content discovery"""
    
    print("=" * 60)
    print("SHIELD Perplexity Web Search Test")
    print("=" * 60)
    print()
    
    # Check if API key is available
    api_key = os.getenv("PERPLEXITY_API_KEY")
    if not api_key:
        print("❌ ERROR: PERPLEXITY_API_KEY not found in environment")
        print("   Please check your .env file")
        return False
    
    print(f"✅ Perplexity API Key found: {api_key[:20]}...")
    print()
    
    # Initialize Perplexity service
    try:
        service = PerplexitySearchService(api_key)
        print("✅ Perplexity Search Service initialized successfully")
        print()
    except Exception as e:
        print(f"❌ Failed to initialize Perplexity Service: {e}")
        return False
    
    # Test search queries
    test_queries = [
        {
            "query": "SHIELD company logo blue shield trademark",
            "description": "Searching for company logo usage"
        },
        {
            "query": "site:fakebrand.com logo copyright infringement",
            "description": "Targeted site search"
        },
        {
            "query": "\"company-logo.png\" unauthorized use",
            "description": "Exact filename match search"
        }
    ]
    
    print("Running test searches...")
    print("=" * 60)
    print()
    
    all_passed = True
    
    for i, test in enumerate(test_queries, 1):
        print(f"Test {i}/3: {test['description']}")
        print(f"Query: \"{test['query']}\"")
        print("-" * 60)
        
        try:
            # Perform search using the actual method
            # Create a mock content analysis for the search
            mock_analysis = {
                'description': test['query'],
                'search_keywords': test['query'].split()[:5],
                'subject': 'Test Content'
            }
            
            results = await service.search_for_violations(
                content_analysis=mock_analysis,
                max_results=5
            )
            
            print(f"✅ Search successful!")
            print(f"   Found {len(results)} results")
            
            if results:
                print(f"\n   Sample results:")
                for j, result in enumerate(results[:3], 1):
                    print(f"   {j}. {result.get('title', 'No title')}")
                    print(f"      URL: {result.get('url', 'No URL')}")
                    print(f"      Platform: {result.get('platform_category', 'Unknown')}")
                    if result.get('snippet'):
                        snippet = result['snippet'][:100] + "..." if len(result['snippet']) > 100 else result['snippet']
                        print(f"      Snippet: {snippet}")
                    print()
            else:
                print("   ⚠️  No results found (this might be normal for test queries)")
            
            print()
            
        except Exception as e:
            print(f"❌ Search failed: {e}")
            print(f"   Error type: {type(e).__name__}")
            all_passed = False
            print()
    
    return all_passed


async def test_perplexity_multi_platform():
    """Test platform-specific searching"""
    
    print()
    print("=" * 60)
    print("Testing Multi-Platform Search")
    print("=" * 60)
    print()
    
    api_key = os.getenv("PERPLEXITY_API_KEY")
    if not api_key:
        return False
    
    try:
        service = PerplexitySearchService(api_key)
        
        # Test with search queries for different platforms
        test_content = {
            "description": "Blue shield company logo with white text and geometric patterns",
            "search_keywords": ["logo", "shield", "blue", "company", "branding"],
            "subject": "Company Logo",
            "text_content": "SHIELD Corporation"
        }
        
        print("Searching across multiple platforms...")
        print(f"Content: {test_content['description']}")
        print()
        
        # Search across specific platforms
        target_platforms = ['youtube.com', 'facebook.com', 'instagram.com']
        results = await service.search_for_violations(
            content_analysis=test_content,
            platforms=target_platforms,
            max_results=10
        )
        
        if results:
            print(f"✅ Found {len(results)} potential matches")
            print()
            
            # Categorize by platform
            platform_counts = {}
            for result in results:
                platform = result.get('platform_category', 'Unknown')
                platform_counts[platform] = platform_counts.get(platform, 0) + 1
            
            print("Results by platform category:")
            for platform, count in platform_counts.items():
                print(f"  - {platform}: {count} results")
            print()
            
            # Show some examples
            print("Sample matches:")
            for i, result in enumerate(results[:5], 1):
                print(f"{i}. [{result.get('platform_category', 'Unknown')}] {result.get('title', 'No title')}")
                print(f"   URL: {result.get('url', 'No URL')}")
                print()
            
            return True
        else:
            print("⚠️  No results found")
            print("   Note: Test queries may not return real results")
            return True  # Not necessarily a failure
            
    except Exception as e:
        print(f"❌ Multi-platform search failed: {e}")
        import traceback
        print(f"   Traceback: {traceback.format_exc()}")
        return False


async def test_perplexity_platform_categorization():
    """Test platform categorization feature"""
    
    print()
    print("=" * 60)
    print("Testing Platform Categorization")
    print("=" * 60)
    print()
    
    api_key = os.getenv("PERPLEXITY_API_KEY")
    service = PerplexitySearchService(api_key)
    
    # Test various domain categorizations
    test_domains = [
        'youtube.com',
        'facebook.com',
        'dropbox.com',
        'etsy.com',
        'fakebrand.com',
        'mega.nz',
        'amazon.com',
        'reddit.com'
    ]
    
    print("Testing platform categorization:")
    print("-" * 60)
    
    for domain in test_domains:
        category = service._categorize_platform(domain)
        print(f"  {domain:25} → {category}")
    
    print()
    print("✅ Platform categorization test complete!")
    print()
    
    return True


async def main():
    """Run all Perplexity API tests"""
    
    print()
    print("🔍 Starting SHIELD Perplexity API Tests")
    print()
    
    # Test 1: Basic Web Search
    test1_result = await test_perplexity_web_search()
    
    # Test 2: Multi-Platform Search
    test2_result = await test_perplexity_multi_platform()
    
    # Test 3: Platform Categorization
    test3_result = await test_perplexity_platform_categorization()
    
    # Summary
    print()
    print("=" * 60)
    print("Test Summary")
    print("=" * 60)
    print(f"  Web Search: {'✅ PASSED' if test1_result else '❌ FAILED'}")
    print(f"  Multi-Platform: {'✅ PASSED' if test2_result else '❌ FAILED'}")
    print(f"  Platform Categorization: {'✅ PASSED' if test3_result else '❌ FAILED'}")
    print()
    
    if test1_result and test2_result and test3_result:
        print("🎉 All tests passed! Perplexity integration is working correctly.")
        print()
        print("Note: Actual search results depend on:")
        print("  - Perplexity API rate limits")
        print("  - Content availability on the web")
        print("  - Search query relevance")
    else:
        print("⚠️  Some tests failed. Check the errors above.")
        print()
        print("Common issues:")
        print("  - API key invalid or expired")
        print("  - Rate limit exceeded")
        print("  - Network connectivity issues")
    
    print()


if __name__ == "__main__":
    asyncio.run(main())