"""
DMCA Takedown Notice Generator using Gemini AI
"""

import google.generativeai as genai
import logging
from typing import Dict, Any, Optional
from datetime import datetime

logger = logging.getLogger(__name__)


class DMCAGenerator:
    """
    Service for generating professional DMCA takedown notices using AI.
    Creates legally-compliant notices tailored to specific violations.
    """
    
    def __init__(self, api_key: str):
        """Initialize DMCA generator with Gemini API"""
        genai.configure(api_key=api_key)
        self.model = genai.GenerativeModel('gemini-2.0-flash')
        logger.info("DMCA generator initialized")
    
    async def generate_dmca_notice(
        self,
        violation_data: Dict[str, Any],
        copyright_owner: Dict[str, Any],
        custom_instructions: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Generate a DMCA takedown notice for a specific violation.
        
        Args:
            violation_data: Information about the violation
            copyright_owner: Copyright owner's details
            custom_instructions: Optional additional instructions
        
        Returns:
            Generated notice with subject, body, and recipient info
        """
        try:
            logger.info(f"Generating DMCA notice for violation {violation_data.get('id')}")
            
            # Build prompt for Gemini
            prompt = self._build_dmca_prompt(
                violation_data,
                copyright_owner,
                custom_instructions
            )
            
            # Generate with Gemini
            response = self.model.generate_content(
                prompt,
                generation_config=genai.GenerationConfig(
                    temperature=0.3,  # Lower temperature for legal text
                    max_output_tokens=2000
                )
            )
            
            # Extract and structure the notice
            notice_text = response.text
            
            # Parse into components
            notice = self._parse_notice(notice_text, violation_data, copyright_owner)
            
            logger.info("DMCA notice generated successfully")
            return notice
            
        except Exception as e:
            logger.error(f"DMCA generation failed: {str(e)}")
            # Return fallback template
            return self._get_fallback_notice(violation_data, copyright_owner)
    
    def _build_dmca_prompt(
        self,
        violation: Dict[str, Any],
        owner: Dict[str, Any],
        custom_instructions: Optional[str]
    ) -> str:
        """Build detailed prompt for DMCA notice generation"""
        
        prompt = f"""Generate a professional DMCA takedown notice for the following copyright violation:

VIOLATION DETAILS:
- Original File: {violation.get('file_name', 'N/A')}
- Infringing URL: {violation.get('url', 'N/A')}
- Website/Platform: {violation.get('website', 'N/A')}
- Match Percentage: {violation.get('match_percentage', 0)}%
- Date Found: {violation.get('date_found', datetime.now().isoformat())}
- Violation Type: {violation.get('violation_type', 'Direct copy')}

COPYRIGHT OWNER:
- Name: {owner.get('company_name', owner.get('name', 'Copyright Owner'))}
- Email: {owner.get('email', 'contact@example.com')}
- Website: {owner.get('website', 'N/A')}

{f"ADDITIONAL INSTRUCTIONS: {custom_instructions}" if custom_instructions else ""}

Please generate a complete DMCA takedown notice that includes:

1. A clear subject line
2. Date
3. Formal greeting to the website/platform
4. Statement of copyright ownership
5. Description of the original copyrighted work
6. URL of the infringing content
7. Statement of good faith belief
8. Statement under penalty of perjury
9. Request for removal
10. Contact information
11. Professional closing

The notice should be:
- Legally compliant with DMCA requirements (17 U.S.C. § 512)
- Professional and formal in tone
- Clear and specific about the infringement
- Include all required legal statements

Format the response as:

SUBJECT: [Subject line here]

---

[Full notice body here]

---

RECIPIENT_SUGGESTION: [Suggested recipient email if determinable from platform]
"""
        
        return prompt
    
    def _parse_notice(
        self,
        notice_text: str,
        violation: Dict[str, Any],
        owner: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Parse generated notice into structured format"""
        
        # Extract subject
        subject = "DMCA Takedown Notice - Copyright Infringement"
        if "SUBJECT:" in notice_text:
            subject_start = notice_text.find("SUBJECT:") + 8
            subject_end = notice_text.find("\n", subject_start)
            if subject_end > subject_start:
                subject = notice_text[subject_start:subject_end].strip()
        
        # Extract body (between separators or full text)
        body = notice_text
        if "---" in notice_text:
            parts = notice_text.split("---")
            if len(parts) >= 2:
                body = parts[1].strip()
        
        # Extract recipient suggestion
        recipient = None
        if "RECIPIENT_SUGGESTION:" in notice_text:
            recip_start = notice_text.find("RECIPIENT_SUGGESTION:") + 21
            recip_end = notice_text.find("\n", recip_start)
            if recip_end > recip_start:
                recipient = notice_text[recip_start:recip_end].strip()
        
        # Fallback recipient determination
        if not recipient:
            recipient = self._determine_recipient(violation.get('website', ''))
        
        return {
            'subject': subject,
            'body': body,
            'recipient_suggestion': recipient,
            'generated_at': datetime.now().isoformat(),
            'violation_id': violation.get('id'),
            'copyright_owner': owner.get('company_name', owner.get('name'))
        }
    
    def _determine_recipient(self, website: str) -> str:
        """Determine likely DMCA contact email for a website"""
        
        # Common DMCA email patterns
        common_patterns = {
            'youtube.com': 'copyright@youtube.com',
            'facebook.com': 'ip@fb.com',
            'instagram.com': 'ip@instagram.com',
            'twitter.com': 'copyright@twitter.com',
            'x.com': 'copyright@x.com',
            'tiktok.com': 'ip-policy@tiktok.com',
            'reddit.com': 'contact@reddit.com',
            'pinterest.com': 'copyright@pinterest.com'
        }
        
        website_lower = website.lower()
        for domain, email in common_patterns.items():
            if domain in website_lower:
                return email
        
        # Generic fallback
        return f"dmca@{website}"
    
    def _get_fallback_notice(
        self,
        violation: Dict[str, Any],
        owner: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Generate fallback DMCA notice if AI generation fails"""
        
        today = datetime.now().strftime("%Y-%m-%d")
        
        body = f"""DMCA TAKEDOWN NOTICE

Date: {today}

To Whom It May Concern at {violation.get('website', 'your platform')}:

This letter serves as notification under the Digital Millennium Copyright Act (DMCA) that copyrighted material owned by {owner.get('company_name', 'our organization')} is being infringed upon on your website.

IDENTIFICATION OF COPYRIGHTED WORK:
The copyrighted work is: {violation.get('file_name', 'our copyrighted content')}
Copyright Owner: {owner.get('company_name', owner.get('name', 'Copyright Owner'))}

IDENTIFICATION OF INFRINGING MATERIAL:
The unauthorized and infringing copy can be found at:
{violation.get('url', 'URL not provided')}

Our analysis shows a {violation.get('match_percentage', 0)}% match with our original copyrighted work.

STATEMENT OF GOOD FAITH:
I have a good faith belief that use of the material in the manner complained of is not authorized by the copyright owner, its agent, or the law.

STATEMENT UNDER PENALTY OF PERJURY:
I swear, under penalty of perjury, that the information in this notification is accurate and that I am the copyright owner or am authorized to act on behalf of the owner of an exclusive right that is allegedly infringed.

REQUEST FOR REMOVAL:
I hereby request that you immediately remove or disable access to this material as it appears on your service in accordance with 17 U.S.C. § 512(c) of the DMCA.

CONTACT INFORMATION:
{owner.get('company_name', owner.get('name', 'Copyright Owner'))}
Email: {owner.get('email', 'contact@example.com')}
{f"Website: {owner.get('website')}" if owner.get('website') else ''}

Sincerely,
{owner.get('company_name', owner.get('name', 'Copyright Owner'))}
"""
        
        return {
            'subject': f"DMCA Takedown Notice - Copyright Infringement on {violation.get('website', 'your platform')}",
            'body': body,
            'recipient_suggestion': self._determine_recipient(violation.get('website', '')),
            'generated_at': datetime.now().isoformat(),
            'violation_id': violation.get('id'),
            'copyright_owner': owner.get('company_name', owner.get('name')),
            'is_fallback': True
        }
    
    async def regenerate_notice(
        self,
        existing_notice: Dict[str, Any],
        feedback: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Regenerate a DMCA notice with modifications based on feedback.
        
        Args:
            existing_notice: Previously generated notice
            feedback: User feedback for improvements
        
        Returns:
            Regenerated notice
        """
        try:
            prompt = f"""Revise this DMCA takedown notice based on the following feedback:

EXISTING NOTICE:
{existing_notice.get('body', '')}

FEEDBACK:
{feedback if feedback else 'Make it more formal and legally precise'}

Please provide an improved version that addresses the feedback while maintaining legal compliance.
Format the same as before with SUBJECT and body separated by ---.
"""
            
            response = self.model.generate_content(
                prompt,
                generation_config=genai.GenerationConfig(
                    temperature=0.3,
                    max_output_tokens=2000
                )
            )
            
            # Parse the regenerated notice (reuse parsing logic)
            notice = self._parse_notice(
                response.text,
                {'id': existing_notice.get('violation_id')},
                {'company_name': existing_notice.get('copyright_owner')}
            )
            
            notice['regenerated'] = True
            notice['original_generated_at'] = existing_notice.get('generated_at')
            
            return notice
            
        except Exception as e:
            logger.error(f"Notice regeneration failed: {str(e)}")
            return existing_notice