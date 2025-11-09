# 🛡️ Project SHIELD

> **S**ecuring **H**ybrid **I**ntellectual **E**states with **L**egal **D**efense  
> Advanced AI-Powered Copyright Protection & Automated Takedown System

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Next.js](https://img.shields.io/badge/Next.js-15.1-black)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.10+-blue.svg)](https://www.python.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-blue.svg)](https://www.typescriptlang.org/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](http://makeapullrequest.com)

---

## 🎯 Mission

Project SHIELD empowers content creators, artists, and businesses to protect their intellectual property in the digital age. Using cutting-edge AI technology, we scan millions of websites to detect unauthorized use of your content and provide automated legal tools to take immediate action.

- 🔒 **Protect** your intellectual property with AI-powered detection
- 🌐 **Monitor** the entire web for unauthorized content usage
- ⚡ **Automate** DMCA takedown notices and legal responses
- 📊 **Track** violations with real-time alerts and analytics

---

## ✨ Key Features

### 🔍 **Multi-Stage Scanning Engine**
- **Content Analysis** - AI-powered fingerprinting using Google Gemini Vision
- **Social Media Scanning** - YouTube, Facebook, Instagram, Twitter, TikTok, Pinterest
- **File Sharing Sites** - Mega, MediaFire, Dropbox, Google Drive, Imgur
- **Content Marketplaces** - Etsy, RedBubble, Shutterstock, Amazon, eBay, AliExpress

### 🤖 **Advanced AI Detection**
- 📸 **Image Recognition** - Detect visual similarity in photos and artwork
- 📄 **Document Analysis** - Extract and compare text from PDFs and documents
- 🎥 **Video Processing** - Frame-by-frame analysis for video content
- 🧠 **ML-Powered Matching** - Intelligent similarity scoring with 95%+ accuracy

### ⚡ **Automated Legal Tools**
- 📝 **AI-Generated DMCA Notices** - Professional takedown requests in seconds
- 📧 **Email Integration** - Direct sending to platform abuse departments
- 📊 **Case Management** - Track takedown status and responses
- 🎯 **Smart Recipient Detection** - Automatic identification of correct contacts

### 📈 **Real-Time Monitoring**
- 🔄 **Live Progress Updates** - WebSocket-powered scan tracking
- 🚨 **Instant Alerts** - Immediate notifications for new violations
- 📊 **Analytics Dashboard** - Comprehensive violation statistics and trends
- 🎨 **Risk Classification** - Critical, High, Medium, Low severity levels

---

## 🏗️ Architecture

### **Frontend Stack**
```
Next.js 15.1 + React 19 + TypeScript
├── Auth0 Authentication
├── Tailwind CSS + Radix UI Components
├── Real-time WebSocket Updates
└── Chart.js Analytics Visualization
```

### **Backend Stack**
```
FastAPI + Python 3.10+
├── Google Gemini Vision API (Content Analysis)
├── Perplexity AI (Web Search)
├── MongoDB Atlas (Data Storage)
├── Redis (Caching & WebSocket PubSub)
└── Motor (Async MongoDB Driver)
```

### **AI Services**
- **Google Gemini** - Vision analysis, document processing, DMCA generation
- **Perplexity AI** - Intelligent web search across targeted platforms

---

## 🚀 Getting Started

### Prerequisites

```bash
# Required Software
Node.js >= 18.x
Python >= 3.10
MongoDB >= 4.4
Redis >= 6.x
```

### Installation

#### 1️⃣ **Clone Repository**
```bash
git clone https://github.com/yourusername/project-shield.git
cd project-shield
```

#### 2️⃣ **Setup Frontend**
```bash
# Install dependencies
npm install
# or
pnpm install

# Configure environment variables
cp .env.example .env.local

# Required variables:
# AUTH0_SECRET=your_auth0_secret
# AUTH0_BASE_URL=http://localhost:3000
# AUTH0_ISSUER_BASE_URL=your_auth0_domain
# AUTH0_CLIENT_ID=your_client_id
# AUTH0_CLIENT_SECRET=your_client_secret

# Start development server
npm run dev
```

Frontend will be available at `http://localhost:3000`

#### 3️⃣ **Setup Backend**
```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure environment variables
cp .env.example .env

# Required variables:
# MONGODB_URL=your_mongodb_connection_string
# REDIS_URL=redis://localhost:6379
# GEMINI_API_KEY=your_gemini_api_key
# PERPLEXITY_API_KEY=your_perplexity_api_key

# Start backend server
python main.py
```

Backend API will be available at `http://localhost:8000`

#### 4️⃣ **Docker Setup (Optional)**
```bash
cd backend
docker-compose up -d
```

---

## 📖 API Documentation

Once the backend is running, visit:
- **Interactive API Docs**: `http://localhost:8000/docs`
- **ReDoc Documentation**: `http://localhost:8000/redoc`

### Key Endpoints

```
POST   /api/v1/files/upload          - Upload content files
POST   /api/v1/scans/start           - Start violation scan
GET    /api/v1/violations            - List detected violations
POST   /api/v1/takedowns/generate    - Generate DMCA notice
WS     /api/v1/scans/{id}/ws         - Real-time scan updates
```

---

## 🎨 Features Overview

### 📤 **Content Upload**
Upload images, videos, documents, and archives for protection. Supports:
- 🖼️ Images: JPG, PNG, GIF, WebP
- 🎥 Videos: MP4, AVI, MOV
- 📄 Documents: PDF, DOCX, TXT
- 📦 Archives: ZIP, RAR, 7Z

### 🔎 **Intelligent Scanning**
Four-stage scanning process with real-time progress:
1. Content fingerprinting and feature extraction
2. Social media platform search
3. File sharing site monitoring  
4. E-commerce marketplace detection

### 📊 **Violation Management**
Comprehensive violation tracking with:
- Match percentage scoring
- Risk level classification
- Source URL and platform details
- Status tracking (Pending, Reviewed, Dismissed)

### 📝 **DMCA Automation**
AI-generated takedown notices including:
- Professional legal language
- Specific violation details
- Correct recipient information
- One-click email sending

---

## 🛠️ Development

### Project Structure
```
project-shield/
├── app/                      # Next.js app directory
│   ├── (auth)/              # Authentication pages
│   ├── dashboard/           # Main dashboard
│   ├── upload/              # File upload interface
│   ├── violations/          # Violation management
│   └── takedown/            # DMCA generation
├── backend/                  # FastAPI backend
│   ├── database/            # MongoDB operations
│   ├── services/            # Core business logic
│   │   ├── scan_orchestrator.py
│   │   ├── gemini_vision.py
│   │   ├── perplexity_search.py
│   │   └── dmca_generator.py
│   └── main.py              # FastAPI application
├── components/              # React components
│   ├── layout/              # Layout components
│   └── ui/                  # Shadcn UI components
└── lib/                     # Utilities and services
```

### Running Tests
```bash
# Backend tests
cd backend
pytest

# Frontend tests (if configured)
npm test
```

---

## 🎯 Use Cases

### 👨‍🎨 **For Content Creators**
- Protect original artwork and photography
- Monitor unauthorized social media reposts
- Track content across multiple platforms
- Automated takedown for stolen content

### 💼 **For Businesses**
- Safeguard proprietary marketing materials
- Protect brand assets and logos
- Monitor competitor infringement
- Defend product imagery and documentation

### 📚 **For Publishers & Writers**
- Detect plagiarized articles and books
- Monitor content aggregation sites
- Protect copyrighted manuscripts
- Track unauthorized republication

---

## 📊 Performance Metrics

- ⚡ **Detection Accuracy**: 95%+ match precision
- 🚀 **Scan Speed**: Process files in seconds
- 🌐 **Coverage**: 20+ major platforms per scan
- 📈 **Scalability**: Handles 1000+ concurrent scans

---

## 🤝 Contributing

We welcome contributions! Here's how you can help:

1. 🐛 **Report Bugs** - [Open an issue](https://github.com/yourusername/project-shield/issues)
2. 💡 **Suggest Features** - Share your ideas
3. 🔧 **Submit PRs** - Fix bugs or add features
4. 📖 **Improve Docs** - Help others understand the project

### Development Guidelines
- Follow TypeScript/Python best practices
- Write clear commit messages
- Add tests for new features
- Update documentation

---

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- **Google Gemini** - Advanced AI vision and text analysis
- **Perplexity AI** - Intelligent web search capabilities
- **Auth0** - Secure authentication system
- **Vercel** - Frontend hosting platform
- **MongoDB Atlas** - Cloud database solution

---

<div align="center">

**🛡️ Project SHIELD - Defending Digital Rights, One Scan at a Time**

[Website](https://projectshield.dev) · [Documentation](https://docs.projectshield.dev) · [API](https://api.projectshield.dev) · [Community](https://discord.gg/projectshield)

Made with ❤️ by developers who believe in protecting creative rights

---

⭐ **Star us on GitHub** — it helps! ⭐

</div>
