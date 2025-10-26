import { useState } from 'react'
import { Upload, FileText, Search, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import './App.css'

interface Answer {
  text: string
  page_number: number
  relevance_score: number
}

interface QueryResponse {
  question: string
  answers: Answer[]
}

function App() {
  const [file, setFile] = useState<File | null>(null)
  const [pdfId, setPdfId] = useState<string>('')
  const [question, setQuestion] = useState<string>('')
  const [answers, setAnswers] = useState<Answer[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [isQuerying, setIsQuerying] = useState(false)
  const [error, setError] = useState<string>('')
  const [uploadSuccess, setUploadSuccess] = useState<string>('')

  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0]
      if (selectedFile.type === 'application/pdf') {
        setFile(selectedFile)
        setError('')
      } else {
        setError('Please select a PDF file')
        setFile(null)
      }
    }
  }

  const handleUpload = async () => {
    if (!file) {
      setError('Please select a PDF file first')
      return
    }

    setIsUploading(true)
    setError('')
    setUploadSuccess('')

    const formData = new FormData()
    formData.append('file', file)

    try {
      const response = await fetch(`${API_URL}/upload-pdf`, {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        throw new Error('Failed to upload PDF')
      }

      const data = await response.json()
      setPdfId(data.pdf_id)
      setUploadSuccess(`PDF uploaded successfully! ${data.total_chunks} chunks created from ${data.total_pages} pages.`)
    } catch (err) {
      setError('Failed to upload PDF. Please try again.')
      console.error(err)
    } finally {
      setIsUploading(false)
    }
  }

  const handleQuery = async () => {
    if (!pdfId) {
      setError('Please upload a PDF first')
      return
    }

    if (!question.trim()) {
      setError('Please enter a question')
      return
    }

    setIsQuerying(true)
    setError('')

    try {
      const response = await fetch(`${API_URL}/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          pdf_id: pdfId,
          question: question,
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to query PDF')
      }

      const data: QueryResponse = await response.json()
      setAnswers(data.answers)
    } catch (err) {
      setError('Failed to query PDF. Please try again.')
      console.error(err)
    } finally {
      setIsQuerying(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-8">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">
            AI-Powered PDF Query Assistant
          </h1>
          <p className="text-lg text-gray-600">
            Upload your PDF and ask questions to get exact answers with page references
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Upload className="w-5 h-5" />
                Upload PDF
              </CardTitle>
              <CardDescription>
                Upload a PDF document to start querying
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-4">
                <Input
                  type="file"
                  accept=".pdf"
                  onChange={handleFileChange}
                  className="flex-1"
                />
              </div>
              {file && (
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <FileText className="w-4 h-4" />
                  <span>{file.name}</span>
                </div>
              )}
              <Button
                onClick={handleUpload}
                disabled={!file || isUploading}
                className="w-full"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 mr-2" />
                    Upload PDF
                  </>
                )}
              </Button>
              {uploadSuccess && (
                <Alert className="bg-green-50 border-green-200">
                  <AlertDescription className="text-green-800">
                    {uploadSuccess}
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Search className="w-5 h-5" />
                Ask a Question
              </CardTitle>
              <CardDescription>
                Query your uploaded PDF document
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Input
                type="text"
                placeholder="What is the main topic discussed in the document?"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleQuery()}
                disabled={!pdfId}
              />
              <Button
                onClick={handleQuery}
                disabled={!pdfId || !question.trim() || isQuerying}
                className="w-full"
              >
                {isQuerying ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Searching...
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4 mr-2" />
                    Search
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>

        {error && (
          <Alert className="mb-6 bg-red-50 border-red-200">
            <AlertDescription className="text-red-800">
              {error}
            </AlertDescription>
          </Alert>
        )}

        {answers.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Search Results</CardTitle>
              <CardDescription>
                Exact text excerpts from your PDF with page references
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {answers.map((answer, index) => (
                <div
                  key={index}
                  className="p-4 bg-white border border-gray-200 rounded-lg shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs font-semibold rounded">
                        Page {answer.page_number}
                      </span>
                      <span className="text-xs text-gray-500">
                        Relevance: {(answer.relevance_score * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <p className="text-gray-800 leading-relaxed whitespace-pre-wrap">
                    {answer.text}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {!pdfId && !isUploading && (
          <Card className="bg-blue-50 border-blue-200">
            <CardContent className="pt-6">
              <div className="text-center text-gray-600">
                <FileText className="w-12 h-12 mx-auto mb-3 text-blue-500" />
                <p className="text-lg font-medium mb-2">Get Started</p>
                <p className="text-sm">
                  Upload a PDF document to begin querying. The system will extract text,
                  create embeddings, and allow you to search for exact answers with page references.
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}

export default App
