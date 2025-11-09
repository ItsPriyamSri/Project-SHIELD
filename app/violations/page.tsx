"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import {
  Eye,
  FileText,
  ArrowUpDown,
  ExternalLink,
  Shield,
  AlertTriangle,
  Filter,
  Download,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react"
import { Navbar } from "@/components/layout/navbar"
import { PageHeader } from "@/components/ui/page-header"
import { Button } from "@/components/ui/button"
import { violationsService, filesService } from "@/lib/services"
import type { Violation } from "@/lib/services"

export default function ViolationsPage() {
  const router = useRouter()
  const [sortColumn, setSortColumn] = useState("match")
  const [sortDirection, setSortDirection] = useState("desc")
  const [mounted, setMounted] = useState(false)
  const [selectedRisk, setSelectedRisk] = useState<string | null>(null)
  const [violations, setViolations] = useState<Violation[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string>("")
  const [fileNameMap, setFileNameMap] = useState<Record<string, string>>({})

  useEffect(() => {
    setMounted(true)
  }, [])

  // Fetch violations from backend
  useEffect(() => {
    if (!mounted) return

    const fetchViolations = async () => {
      setIsLoading(true)
      setError("")
      
      try {
        const filters = selectedRisk ? { risk_level: selectedRisk } : undefined
        const data = await violationsService.getViolations(filters)
        setViolations(data)

        // Fetch file names for all violations
        const fileIds = [...new Set(data.map(v => v.file_id))]
        const filePromises = fileIds.map(id =>
          filesService.getFileById(id).catch(() => ({ id, filename: 'Unknown' }))
        )
        const files = await Promise.all(filePromises)
        
        const nameMap: Record<string, string> = {}
        files.forEach((file: any) => {
          if (file && file.id) {
            nameMap[file.id] = file.filename || 'Unknown'
          }
        })
        setFileNameMap(nameMap)

      } catch (err) {
        console.error("Failed to fetch violations:", err)
        setError("Failed to load violations. Please try again.")
        // Set empty violations array on error
        setViolations([])
      } finally {
        setIsLoading(false)
      }
    }

    fetchViolations()
  }, [mounted, selectedRisk])

    const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc")
    } else {
      setSortColumn(column)
      setSortDirection("desc")
    }
  }

  // Get file name for a violation
  const getFileName = (violation: Violation): string => {
    return fileNameMap[violation.file_id] || 'Unknown File'
  }

  // Extract domain from URL
  const getDomain = (url: string): string => {
    try {
      const urlObj = new URL(url.startsWith('http') ? url : `https://${url}`)
      return urlObj.hostname.replace('www.', '')
    } catch {
      return url
    }
  }

  // Sort violations based on current sort settings
  const sortedViolations = [...violations].sort((a, b) => {
    const factor = sortDirection === "asc" ? 1 : -1

    switch (sortColumn) {
      case "fileName":
        return factor * getFileName(a).localeCompare(getFileName(b))
      case "match":
        return factor * (a.match_percentage - b.match_percentage)
      case "website":
        return factor * getDomain(a.url).localeCompare(getDomain(b.url))
      case "dateFound":
        return factor * (new Date(a.detected_at).getTime() - new Date(b.detected_at).getTime())
      case "risk":
        const riskOrder = { low: 1, medium: 2, high: 3, critical: 4 }
        return factor * (riskOrder[a.risk_level as keyof typeof riskOrder] - riskOrder[b.risk_level as keyof typeof riskOrder])
      default:
        return 0
    }
  })

  const getRiskBadge = (risk: string) => {
    switch (risk) {
      case "low":
        return <span className="risk-badge risk-badge-low">Low</span>
      case "medium":
        return <span className="risk-badge risk-badge-medium">Medium</span>
      case "high":
        return <span className="risk-badge risk-badge-high">High</span>
      case "critical":
        return <span className="risk-badge risk-badge-critical">Critical</span>
      default:
        return null
    }
  }

  // Return a loading state or null during server-side rendering
  if (!mounted) {
    return <div className="min-h-screen bg-[#0a0118]"><Navbar /></div>
  }

  return (
    <div className="min-h-screen bg-[#0a0118] text-white relative">
      <div className="cyber-grid"></div>
      <Navbar />
      <main className="container py-12 relative z-10">
        <PageHeader
          title="Detected Violations"
          description="We've found potential intellectual property violations across the web. Review and take action on these matches."
        />

        <div className="bg-purple-900/20 rounded-lg border border-purple-800 overflow-hidden neon-border">
          <div className="p-4 flex justify-between items-center border-b border-purple-800">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-yellow-400" />
              <span className="font-medium">
                {isLoading ? "Loading..." : `Found ${violations.length} potential violation${violations.length !== 1 ? 's' : ''}`}
              </span>
            </div>
            <div className="flex gap-2">
              <div className="flex items-center mr-2">
                <span className="text-sm text-gray-400 mr-2">Filter by risk:</span>
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedRisk(null)}
                    className={`border-purple-700 ${!selectedRisk ? 'bg-purple-800/70 text-white' : 'bg-purple-900/30 text-gray-300'}`}
                  >
                    All
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedRisk("medium")}
                    className={`border-purple-700 ${selectedRisk === "medium" ? 'bg-purple-800/70 text-white' : 'bg-purple-900/30 text-gray-300'}`}
                  >
                    Medium
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedRisk("high")}
                    className={`border-purple-700 ${selectedRisk === "high" ? 'bg-purple-800/70 text-white' : 'bg-purple-900/30 text-gray-300'}`}
                  >
                    High
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedRisk("critical")}
                    className={`border-purple-700 ${selectedRisk === "critical" ? 'bg-purple-800/70 text-white' : 'bg-purple-900/30 text-gray-300'}`}
                  >
                    Critical
                  </Button>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    const blob = await violationsService.exportViolations(
                      selectedRisk ? { risk_level: selectedRisk } : undefined
                    )
                    const url = window.URL.createObjectURL(blob)
                    const a = document.createElement('a')
                    a.href = url
                    a.download = `violations-${new Date().toISOString().split('T')[0]}.csv`
                    a.click()
                  } catch (err) {
                    console.error('Export failed:', err)
                  }
                }}
                className="border-purple-700 bg-purple-900/30 hover:bg-purple-800/50 text-gray-300"
              >
                <Download className="h-4 w-4 mr-1" /> Export
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="border-purple-700 bg-purple-900/30 hover:bg-purple-800/50 text-gray-300"
              >
                <Filter className="h-4 w-4 mr-1" /> Advanced Filter
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-purple-900/40 text-left">
                  <th
                    className="px-4 py-3 font-medium cursor-pointer hover:text-teal-400 transition-colors"
                    onClick={() => handleSort("fileName")}
                  >
                    <div className="flex items-center gap-1">
                      File Name
                      {sortColumn === "fileName" && <ArrowUpDown className="h-4 w-4" />}
                    </div>
                  </th>
                  <th
                    className="px-4 py-3 font-medium cursor-pointer hover:text-teal-400 transition-colors"
                    onClick={() => handleSort("match")}
                  >
                    <div className="flex items-center gap-1">
                      Match %{sortColumn === "match" && <ArrowUpDown className="h-4 w-4" />}
                    </div>
                  </th>
                  <th
                    className="px-4 py-3 font-medium cursor-pointer hover:text-teal-400 transition-colors"
                    onClick={() => handleSort("website")}
                  >
                    <div className="flex items-center gap-1">
                      Website
                      {sortColumn === "website" && <ArrowUpDown className="h-4 w-4" />}
                    </div>
                  </th>
                  <th
                    className="px-4 py-3 font-medium cursor-pointer hover:text-teal-400 transition-colors"
                    onClick={() => handleSort("dateFound")}
                  >
                    <div className="flex items-center gap-1">
                      Date Found
                      {sortColumn === "dateFound" && <ArrowUpDown className="h-4 w-4" />}
                    </div>
                  </th>
                  <th
                    className="px-4 py-3 font-medium cursor-pointer hover:text-teal-400 transition-colors"
                    onClick={() => handleSort("risk")}
                  >
                    <div className="flex items-center gap-1">
                      Risk Level
                      {sortColumn === "risk" && <ArrowUpDown className="h-4 w-4" />}
                    </div>
                  </th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center">
                      <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-teal-400" />
                      <p className="text-gray-400">Loading violations...</p>
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center">
                      <AlertTriangle className="h-8 w-8 mx-auto mb-4 text-red-400" />
                      <p className="text-red-400">{error}</p>
                    </td>
                  </tr>
                ) : sortedViolations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center">
                      <Shield className="h-8 w-8 mx-auto mb-4 text-gray-400" />
                      <p className="text-gray-400">No violations found</p>
                      <p className="text-sm text-gray-500 mt-2">Upload files and run a scan to detect violations</p>
                    </td>
                  </tr>
                ) : (
                  sortedViolations.map((violation) => (
                    <tr
                      key={violation.id}
                      className="border-t border-purple-800/50 hover:bg-purple-900/30 transition-all hover:translate-x-1"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-teal-400" />
                          <span>{getFileName(violation)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-medium ${
                            violation.match_percentage >= 90
                              ? "text-red-400"
                              : violation.match_percentage >= 80
                                ? "text-orange-400"
                                : "text-yellow-400"
                          }`}
                        >
                          {violation.match_percentage}%
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <a
                          href={violation.url.startsWith('http') ? violation.url : `https://${violation.url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 hover:text-teal-400 transition-colors"
                        >
                          {getDomain(violation.url)}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                      <td className="px-4 py-3 text-gray-400">
                        {new Date(violation.detected_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">{getRiskBadge(violation.risk_level)}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => window.open(violation.url.startsWith('http') ? violation.url : `https://${violation.url}`, '_blank')}
                            className="border-purple-700 bg-purple-900/30 hover:bg-purple-800/50 text-gray-300"
                          >
                            <Eye className="h-4 w-4 mr-1" /> View
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => router.push(`/takedown/${violation.id}`)}
                            className="bg-gradient-to-r from-teal-500 to-purple-600 hover:from-teal-600 hover:to-purple-700 neon-button"
                          >
                            <Shield className="h-4 w-4 mr-1" /> Take Action
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="p-4 border-t border-purple-800 flex justify-between items-center">
            <div className="text-sm text-gray-400">
              {isLoading ? "Loading..." : `Showing ${sortedViolations.length} result${sortedViolations.length !== 1 ? 's' : ''}`}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled
                className="border-purple-700 bg-purple-900/30 hover:bg-purple-800/50 text-gray-300"
              >
                <ChevronLeft className="h-4 w-4 mr-1" /> Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled
                className="border-purple-700 bg-purple-900/30 hover:bg-purple-800/50 text-gray-300"
              >
                Next <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

