"use client"

import { useEffect, useState, useRef } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Search, Loader2, FileText, Image, Video, Shield, Globe, Database, Server, AlertCircle } from "lucide-react"
import { Navbar } from "@/components/layout/navbar"
import { PageHeader } from "@/components/ui/page-header"
import { Button } from "@/components/ui/button"
import { scansService, filesService } from "@/lib/services"
import type { ScanSession, UploadedFile } from "@/lib/services"

export default function SearchingPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const scanId = searchParams.get('scanId')
  
  const [progress, setProgress] = useState(0)
  const [currentAction, setCurrentAction] = useState("Initializing scan...")
  const [scannedSites, setScannedSites] = useState(0)
  const [matchesFound, setMatchesFound] = useState(0)
  const [mounted, setMounted] = useState(false)
  const [error, setError] = useState<string>("")
  const [scanFiles, setScanFiles] = useState<UploadedFile[]>([])
  const [scanSession, setScanSession] = useState<ScanSession | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const [scanSteps, setScanSteps] = useState([
    { name: "Content Analysis", completed: false, icon: <FileText className="h-4 w-4" /> },
    { name: "Social Media Scan", completed: false, icon: <Globe className="h-4 w-4" /> },
    { name: "File Sharing Sites", completed: false, icon: <Database className="h-4 w-4" /> },
    { name: "Content Marketplaces", completed: false, icon: <Server className="h-4 w-4" /> },
  ])

  useEffect(() => {
    setMounted(true)
    
    return () => {
      // Clean up WebSocket connection on unmount
      if (wsRef.current) {
        wsRef.current.close()
      }
    }
  }, [])

  // Fetch scan session and files
  useEffect(() => {
    if (!mounted || !scanId) return

    const fetchScanData = async () => {
      try {
        // Get scan session details
        const scan = await scansService.getScanById(scanId)
        setScanSession(scan)
        setProgress(scan.progress || 0)
        setCurrentAction(scan.current_stage || "Initializing scan...")
        setMatchesFound(scan.violations_found || 0)

        // Fetch files being scanned
        const filePromises = scan.file_ids.map(id => filesService.getFileById(id))
        const files = await Promise.all(filePromises)
        setScanFiles(files)

      } catch (err) {
        console.error("Failed to fetch scan data:", err)
        setError("Failed to load scan information. Redirecting...")
        setTimeout(() => router.push("/upload"), 3000)
      }
    }

    fetchScanData()
  }, [mounted, scanId, router])

  // Connect to WebSocket for real-time updates
  useEffect(() => {
    if (!mounted || !scanId) return

    try {
      const ws = scansService.connectToScanProgress(
        scanId,
        (progressData) => {
          // Update progress from WebSocket
          setProgress(progressData.progress || 0)
          setCurrentAction(progressData.message || progressData.stage || "Processing...")
          setScannedSites(progressData.sites_scanned || 0)
          setMatchesFound(progressData.matches_found || 0)

          // Update scan steps based on stage
          updateScanSteps(progressData.stage, progressData.progress)

          // If completed, redirect to violations
          if (progressData.status === 'completed' || progressData.progress >= 100) {
            setTimeout(() => {
              router.push("/violations")
            }, 2000)
          }
        },
        (error) => {
          console.error("WebSocket error:", error)
          // Fall back to polling if WebSocket fails
          startPolling()
        },
        (event) => {
          console.log("WebSocket closed:", event)
        }
      )

      wsRef.current = ws

      return () => {
        if (ws) {
          ws.close()
        }
      }
    } catch (err) {
      console.error("Failed to connect WebSocket:", err)
      startPolling()
    }
  }, [mounted, scanId, router])

  // Fallback polling if WebSocket fails
  const startPolling = () => {
    const pollInterval = setInterval(async () => {
      if (!scanId) return

      try {
        const scan = await scansService.getScanById(scanId)
        setProgress(scan.progress || 0)
        setCurrentAction(scan.current_stage || "Processing...")
        setMatchesFound(scan.violations_found || 0)

        if (scan.status === 'completed' || (scan.progress && scan.progress >= 100)) {
          clearInterval(pollInterval)
          setTimeout(() => router.push("/violations"), 2000)
        }
      } catch (err) {
        console.error("Polling error:", err)
      }
    }, 2000)

    return () => clearInterval(pollInterval)
  }

  // Update scan steps based on progress
  const updateScanSteps = (stage: string, progressValue: number) => {
    const stageMap: { [key: string]: number } = {
      'content_analysis': 0,
      'analyzing': 0,
      'social_media': 1,
      'file_sharing': 2,
      'marketplace': 3,
      'completed': 4
    }

    const currentStageIndex = stageMap[stage.toLowerCase()] ?? -1

    setScanSteps(prev => prev.map((step, index) => ({
      ...step,
      completed: index < currentStageIndex || (progressValue >= (index + 1) * 25)
    })))
  }

  // Get file icon based on content type
  const getFileIcon = (contentType: string) => {
    if (contentType.startsWith('image/')) {
      return <Image className="h-5 w-5 text-teal-400" />
    } else if (contentType.startsWith('video/')) {
      return <Video className="h-5 w-5 text-purple-400" />
    } else {
      return <FileText className="h-5 w-5 text-red-400" />
    }
  }

  // Format file size
  const formatFileSize = (bytes: number) => {
    return (bytes / 1024 / 1024).toFixed(2) + ' MB'
  }

  // Show error state
  if (error) {
    return (
      <div className="min-h-screen bg-[#0a0118] text-white relative">
        <div className="cyber-grid"></div>
        <Navbar />
        <main className="container py-12 relative z-10">
          <div className="flex items-center justify-center min-h-[60vh]">
            <div className="bg-red-900/20 border border-red-800 rounded-lg p-8 max-w-md text-center">
              <AlertCircle className="h-12 w-12 text-red-400 mx-auto mb-4" />
              <h2 className="text-xl font-bold mb-2">Scan Error</h2>
              <p className="text-gray-300">{error}</p>
            </div>
          </div>
        </main>
      </div>
    )
  }

  // Show error if no scanId
  if (!scanId && mounted) {
    return (
      <div className="min-h-screen bg-[#0a0118] text-white relative">
        <div className="cyber-grid"></div>
        <Navbar />
        <main className="container py-12 relative z-10">
          <div className="flex items-center justify-center min-h-[60vh]">
            <div className="bg-yellow-900/20 border border-yellow-800 rounded-lg p-8 max-w-md text-center">
              <AlertCircle className="h-12 w-12 text-yellow-400 mx-auto mb-4" />
              <h2 className="text-xl font-bold mb-2">No Scan ID</h2>
              <p className="text-gray-300 mb-4">Please upload files to start a scan.</p>
              <Button
                onClick={() => router.push("/upload")}
                className="bg-gradient-to-r from-teal-500 to-purple-600"
              >
                Go to Upload
              </Button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  // Return a loading state or null during server-side rendering
  if (!mounted) {
    return (
      <div className="min-h-screen bg-[#0a0118]">
        <Navbar />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0a0118] text-white relative">
      <div className="cyber-grid"></div>
      <Navbar />
      <main className="container py-12 relative z-10">
        <PageHeader
          title="Scanning for Violations"
          description="Our AI is searching across the internet for unauthorized use of your content."
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="md:col-span-2">
            <div className="bg-purple-900/20 rounded-lg p-8 border border-purple-800 neon-border relative overflow-hidden">
              <div className="scan-line"></div>
              <div className="flex items-center justify-center mb-8">
                <div className="relative h-40 w-40">
                  <div className="absolute inset-0 rounded-full border-2 border-purple-800"></div>
                  <div
                    className="absolute inset-0 rounded-full border-2 border-teal-400"
                    style={{
                      clipPath: `polygon(0 0, 100% 0, 100% ${progress}%, 0 ${progress}%)`,
                      transition: "clip-path 0.5s ease-in-out",
                    }}
                  ></div>
                  <div className="absolute inset-0 flex items-center justify-center flex-col">
                    <Search className="h-10 w-10 text-teal-400 mb-2" />
                    <span className="text-2xl font-bold">{progress}%</span>
                  </div>

                  {/* Security rings animation - reduced intensity */}
                  <div className="security-rings">
                    <div className="ring ring1"></div>
                    <div className="ring ring2"></div>
                    <div className="ring ring3"></div>
                  </div>
                </div>
              </div>

              <div className="text-center mb-6">
                <h3 className="text-xl font-medium mb-2 text-teal-400">{currentAction}</h3>
                <div className="flex items-center justify-center gap-2 text-gray-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>This may take a few minutes</span>
                </div>
              </div>

              {/* Progress steps */}
              <div className="mb-8 bg-purple-900/30 rounded-lg p-4 border border-purple-800">
                <h4 className="text-sm font-medium mb-3 text-gray-300">Scan Progress</h4>
                <div className="space-y-3">
                  {scanSteps.map((step, index) => (
                    <div key={index} className="flex items-center gap-3">
                      <div
                        className={`h-6 w-6 rounded-full flex items-center justify-center ${
                          step.completed ? "bg-teal-400/20 text-teal-400" : "bg-purple-800/50 text-gray-400"
                        }`}
                      >
                        {step.icon}
                      </div>
                      <div className="flex-1">
                        <div className="flex justify-between items-center">
                          <span className={step.completed ? "text-white" : "text-gray-400"}>{step.name}</span>
                          {step.completed && <span className="text-xs text-teal-400">Completed</span>}
                        </div>
                        <div className="h-1 w-full bg-purple-800/50 rounded-full mt-1 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-teal-500 to-purple-500 rounded-full"
                            style={{
                              width: step.completed ? "100%" : "0%",
                              transition: "width 0.5s ease-in-out",
                            }}
                          ></div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 mb-8">
                <div className="bg-purple-900/30 rounded-lg p-4 border border-purple-800 hover-card">
                  <div className="text-3xl font-bold text-teal-400 mb-1">{scannedSites.toLocaleString()}</div>
                  <div className="text-sm text-gray-400">Sites Scanned</div>
                </div>
                <div className="bg-purple-900/30 rounded-lg p-4 border border-purple-800 hover-card">
                  <div className="text-3xl font-bold text-purple-400 mb-1">{matchesFound}</div>
                  <div className="text-sm text-gray-400">Potential Matches</div>
                </div>
              </div>

              {progress === 100 && (
                <div className="text-center animate-fadeInUp">
                  <Button
                    onClick={() => router.push("/violations")}
                    className="bg-gradient-to-r from-teal-500 to-purple-600 hover:from-teal-600 hover:to-purple-700 neon-button"
                  >
                    View Results <Shield className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="bg-purple-900/20 rounded-lg p-6 border border-purple-800 mb-6 neon-border">
              <h3 className="text-lg font-medium mb-4 text-teal-400">Files Being Scanned</h3>
              <div className="space-y-3">
                {scanFiles.length > 0 ? (
                  scanFiles.map((file, index) => (
                    <div key={file.id} className="flex items-center gap-3 p-3 bg-purple-900/30 rounded-lg hover-card">
                      {getFileIcon(file.content_type)}
                      <div>
                        <p className="font-medium">{file.filename}</p>
                        <p className="text-xs text-gray-400">{formatFileSize(file.size)}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center text-gray-400 py-4">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                    <p className="text-sm">Loading files...</p>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-purple-900/20 rounded-lg p-6 border border-purple-800 neon-border">
              <h3 className="text-lg font-medium mb-4 text-teal-400">Scan Details</h3>
              <div className="space-y-4 text-sm">
                <div className="flex justify-between hover:translate-x-2 transition-transform">
                  <span className="text-gray-400">Scan Type</span>
                  <span>{scanSession?.status === 'processing' ? 'Deep Scan' : 'Standard'}</span>
                </div>
                <div className="flex justify-between hover:translate-x-2 transition-transform">
                  <span className="text-gray-400">Match Threshold</span>
                  <span>70%+</span>
                </div>
                <div className="flex justify-between hover:translate-x-2 transition-transform">
                  <span className="text-gray-400">Platforms</span>
                  <span>All</span>
                </div>
                <div className="flex justify-between hover:translate-x-2 transition-transform">
                  <span className="text-gray-400">Time Period</span>
                  <span>Last 12 Months</span>
                </div>
                <div className="flex justify-between hover:translate-x-2 transition-transform">
                  <span className="text-gray-400">AI Analysis</span>
                  <span className="text-teal-400">Gemini AI</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

