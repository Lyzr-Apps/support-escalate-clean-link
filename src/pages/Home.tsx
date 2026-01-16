import { useState, useEffect, useRef } from 'react'
import { callAIAgent } from '@/utils/aiAgent'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { Progress } from '@/components/ui/progress'
import {
  FiMic, FiMicOff, FiPhone, FiPhoneOff, FiUser,
  FiMessageSquare, FiAlertCircle, FiCheckCircle,
  FiClock, FiMail, FiFileText, FiSettings,
  FiUpload, FiTrash2, FiChevronRight, FiActivity,
  FiTrendingUp, FiBarChart2, FiRefreshCw, FiX
} from 'react-icons/fi'

// TypeScript interfaces based on actual test responses
interface VoiceCoordinatorResult {
  voice_response: string
  actions_taken: string[]
  agents_used: string[]
  escalation_triggered: boolean
  escalation_reason: string | null
  conversation_state: string
  next_steps: string
}

interface KnowledgeBaseResult {
  answer: string
  sources: string[]
  confidence: number
  related_topics: string[]
}

interface HubSpotContextResult {
  customer_profile: {
    name: string
    email: string
    company: string
    phone: string
    plan: string
  } | null
  interaction_history: Array<{
    date: string
    type: string
    summary: string
  }>
  previous_tickets: Array<{
    id: string
    subject: string
    status: string
    created_at: string
  }>
  insights: string
}

interface EscalationNotifierResult {
  email_sent: boolean
  recipient: string
  subject: string
  issue_category: string
  customer_sentiment: string
  recommended_actions: string[]
  priority: string
}

interface AgentResponse<T> {
  status: 'success' | 'error'
  result: T
  metadata: {
    agent_name: string
    timestamp: string
  }
}

// Agent IDs from workflow.json
const VOICE_COORDINATOR_ID = '696a86a59ea90559bbf3f28a'
const KNOWLEDGE_BASE_ID = '696a8554a5272eccb326d015'
const HUBSPOT_CONTEXT_ID = '696a86679ea90559bbf3f27d'
const ESCALATION_NOTIFIER_ID = '696a8684a5272eccb326d028'
const RAG_ID = '696a8547091c20f43ed34bf8'

// Sample data
interface Conversation {
  id: number
  customer: string
  email: string
  timestamp: string
  duration: string
  category: string
  status: string
  sentiment: string
  transcript: string[]
  priority: string
}

const sampleConversations: Conversation[] = [
  {
    id: 1,
    customer: 'Sarah Johnson',
    email: 'sarah.j@example.com',
    timestamp: '2026-01-16 10:30 AM',
    duration: '8 min',
    category: 'Billing',
    status: 'Resolved',
    sentiment: 'Neutral',
    priority: 'medium',
    transcript: [
      'Customer: I don\'t understand the charges on my latest invoice.',
      'AI: I can help you understand your invoice. Let me pull up your account details.',
      'AI: Your invoice includes your monthly subscription fee, usage charges, and applicable taxes.',
      'Customer: That makes sense now. Thank you!',
      'AI: You\'re welcome! Is there anything else I can help you with today?'
    ]
  },
  {
    id: 2,
    customer: 'Mike Chen',
    email: 'mike.c@example.com',
    timestamp: '2026-01-16 11:15 AM',
    duration: '15 min',
    category: 'Signup',
    status: 'Escalated',
    sentiment: 'Frustrated',
    priority: 'high',
    transcript: [
      'Customer: I can\'t complete the signup process. It keeps failing.',
      'AI: I\'m sorry to hear that. Let me check what might be causing this issue.',
      'AI: I see there might be a technical issue. Let me escalate this to our technical team.',
      'Customer: How long will this take to resolve?',
      'AI: A team member will contact you within the next hour to resolve this.'
    ]
  },
  {
    id: 3,
    customer: 'Emily Rodriguez',
    email: 'emily.r@example.com',
    timestamp: '2026-01-16 09:45 AM',
    duration: '5 min',
    category: 'Product',
    status: 'Resolved',
    sentiment: 'Positive',
    priority: 'low',
    transcript: [
      'Customer: How do I export my data?',
      'AI: You can export your data from the Settings menu under Data Export.',
      'Customer: Perfect, found it. Thanks!',
      'AI: Great! Let me know if you need anything else.'
    ]
  }
]

const analytics = {
  todayCalls: 47,
  resolutionRate: 82,
  avgDuration: '6.5 min',
  escalationRate: 12,
  commonIssues: [
    { name: 'Billing Questions', count: 18 },
    { name: 'Signup Issues', count: 12 },
    { name: 'Feature Requests', count: 8 },
    { name: 'Technical Support', count: 9 }
  ]
}

// Voice Wave Visualizer Component
function VoiceWaveVisualizer({ isActive }: { isActive: boolean }) {
  return (
    <div className="flex items-center justify-center gap-1 h-16">
      {[...Array(12)].map((_, i) => (
        <div
          key={i}
          className={`w-1 rounded-full transition-all duration-300 ${
            isActive ? 'bg-blue-500 animate-pulse' : 'bg-gray-300'
          }`}
          style={{
            height: isActive
              ? `${Math.random() * 40 + 20}px`
              : '8px',
            animationDelay: `${i * 0.1}s`
          }}
        />
      ))}
    </div>
  )
}

// Status Badge Component
function StatusBadge({ status }: { status: string }) {
  const configs: Record<string, { color: string; icon: JSX.Element }> = {
    Listening: { color: 'bg-blue-100 text-blue-700', icon: <FiMic className="w-3 h-3" /> },
    Processing: { color: 'bg-amber-100 text-amber-700', icon: <FiRefreshCw className="w-3 h-3 animate-spin" /> },
    Speaking: { color: 'bg-green-100 text-green-700', icon: <FiMessageSquare className="w-3 h-3" /> },
    Escalated: { color: 'bg-red-100 text-red-700', icon: <FiAlertCircle className="w-3 h-3" /> },
    Idle: { color: 'bg-gray-100 text-gray-700', icon: <FiClock className="w-3 h-3" /> }
  }

  const config = configs[status] || configs.Idle

  return (
    <Badge className={`${config.color} flex items-center gap-1.5 px-3 py-1.5`}>
      {config.icon}
      {status}
    </Badge>
  )
}

// Customer Context Card Component
function CustomerContextCard({ customer }: { customer: HubSpotContextResult['customer_profile'] | null }) {
  if (!customer) {
    return (
      <Card className="border-gray-200">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium text-gray-700">Customer Context</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-gray-500">
          No customer data available
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-blue-200 bg-blue-50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium text-blue-900 flex items-center gap-2">
          <FiUser className="w-4 h-4" />
          Customer Context
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-600">Name:</span>
          <span className="font-medium text-gray-900">{customer.name}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-600">Email:</span>
          <span className="font-medium text-gray-900">{customer.email}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-600">Company:</span>
          <span className="font-medium text-gray-900">{customer.company}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-600">Plan:</span>
          <Badge className="bg-green-100 text-green-700">{customer.plan}</Badge>
        </div>
      </CardContent>
    </Card>
  )
}

// Main Voice Support Interface
function VoiceSupportInterface() {
  const [callStatus, setCallStatus] = useState<'Idle' | 'Listening' | 'Processing' | 'Speaking' | 'Escalated'>('Idle')
  const [isMuted, setIsMuted] = useState(false)
  const [customerInput, setCustomerInput] = useState('')
  const [transcript, setTranscript] = useState<Array<{ speaker: string; text: string; timestamp: string }>>([])
  const [showTranscript, setShowTranscript] = useState(true)
  const [customerContext, setCustomerContext] = useState<HubSpotContextResult['customer_profile'] | null>(null)
  const [issueCategory, setIssueCategory] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [voiceResponse, setVoiceResponse] = useState<VoiceCoordinatorResult | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [transcript])

  const handleSendMessage = async () => {
    if (!customerInput.trim() || loading) return

    const userMessage = customerInput.trim()
    setCustomerInput('')

    // Add to transcript
    const now = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    setTranscript(prev => [...prev, { speaker: 'Customer', text: userMessage, timestamp: now }])

    setCallStatus('Processing')
    setLoading(true)

    try {
      // Call Voice Support Coordinator
      const result = await callAIAgent(userMessage, VOICE_COORDINATOR_ID)

      if (result.success && result.response.status === 'success') {
        const response = result.response.result as VoiceCoordinatorResult
        setVoiceResponse(response)

        // Add AI response to transcript
        const aiTimestamp = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
        setTranscript(prev => [...prev, {
          speaker: 'AI Assistant',
          text: response.voice_response,
          timestamp: aiTimestamp
        }])

        // Detect issue category from message
        if (userMessage.toLowerCase().includes('bill') || userMessage.toLowerCase().includes('invoice') || userMessage.toLowerCase().includes('charge')) {
          setIssueCategory('Billing')
        } else if (userMessage.toLowerCase().includes('signup') || userMessage.toLowerCase().includes('register')) {
          setIssueCategory('Signup')
        } else {
          setIssueCategory('Product')
        }

        // Check escalation
        if (response.escalation_triggered) {
          setCallStatus('Escalated')
        } else {
          setCallStatus('Speaking')
          setTimeout(() => setCallStatus('Listening'), 2000)
        }
      } else {
        setTranscript(prev => [...prev, {
          speaker: 'System',
          text: 'Error processing your request. Please try again.',
          timestamp: now
        }])
        setCallStatus('Idle')
      }
    } catch (error) {
      console.error('Error calling agent:', error)
      setCallStatus('Idle')
    } finally {
      setLoading(false)
    }
  }

  const handleEscalate = async () => {
    if (transcript.length === 0) return

    setLoading(true)
    setCallStatus('Processing')

    try {
      const escalationMessage = `Send escalation email for customer support request. Customer: ${customerContext?.name || 'Unknown'} (${customerContext?.email || 'unknown@example.com'}), Issue Category: ${issueCategory || 'General'}, Conversation Duration: ${transcript.length} messages, Latest Message: ${transcript[transcript.length - 1]?.text || 'No messages'}`

      const result = await callAIAgent(escalationMessage, ESCALATION_NOTIFIER_ID)

      if (result.success && result.response.status === 'success') {
        const escalationResult = result.response.result as EscalationNotifierResult

        const now = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
        setTranscript(prev => [...prev, {
          speaker: 'System',
          text: `Call escalated to human support. A team member will contact you shortly. (${escalationResult.subject})`,
          timestamp: now
        }])
        setCallStatus('Escalated')
      }
    } catch (error) {
      console.error('Error escalating:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleEndCall = () => {
    setCallStatus('Idle')
    setTranscript([])
    setCustomerInput('')
    setCustomerContext(null)
    setIssueCategory(null)
    setVoiceResponse(null)
  }

  const handleStartCall = () => {
    setCallStatus('Listening')
    const now = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    setTranscript([{
      speaker: 'AI Assistant',
      text: 'Hello! I\'m here to help you today. How can I assist you?',
      timestamp: now
    }])
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-white p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold text-gray-900">AI Voice Support Hub</h1>
          <p className="text-gray-600">Intelligent customer support powered by AI</p>
        </div>

        {/* Main Voice Interface */}
        <Card className="border-2 border-blue-200 shadow-lg">
          <CardHeader className="text-center space-y-4 pb-6">
            <div className="flex justify-center">
              <StatusBadge status={callStatus} />
            </div>

            <VoiceWaveVisualizer isActive={callStatus === 'Listening' || callStatus === 'Processing'} />

            {issueCategory && (
              <Badge className="bg-blue-100 text-blue-700 mx-auto">
                <FiFileText className="w-3 h-3 mr-1" />
                {issueCategory}
              </Badge>
            )}
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Quick Actions */}
            <div className="flex justify-center gap-3">
              {callStatus === 'Idle' ? (
                <Button
                  onClick={handleStartCall}
                  className="bg-green-600 hover:bg-green-700 text-white"
                >
                  <FiPhone className="w-4 h-4 mr-2" />
                  Start Call
                </Button>
              ) : (
                <>
                  <Button
                    variant="outline"
                    onClick={() => setIsMuted(!isMuted)}
                    className={isMuted ? 'border-red-300 text-red-600' : ''}
                  >
                    {isMuted ? <FiMicOff className="w-4 h-4 mr-2" /> : <FiMic className="w-4 h-4 mr-2" />}
                    {isMuted ? 'Unmute' : 'Mute'}
                  </Button>

                  <Button
                    variant="outline"
                    onClick={handleEscalate}
                    disabled={loading || callStatus === 'Escalated'}
                    className="border-amber-300 text-amber-700 hover:bg-amber-50"
                  >
                    <FiAlertCircle className="w-4 h-4 mr-2" />
                    Talk to Human
                  </Button>

                  <Button
                    variant="outline"
                    onClick={handleEndCall}
                    className="border-red-300 text-red-600 hover:bg-red-50"
                  >
                    <FiPhoneOff className="w-4 h-4 mr-2" />
                    End Call
                  </Button>
                </>
              )}
            </div>

            <Separator />

            {/* Conversation Input */}
            {callStatus !== 'Idle' && (
              <div className="space-y-3">
                <Label htmlFor="customer-input" className="text-sm font-medium text-gray-700">
                  Type your message
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="customer-input"
                    value={customerInput}
                    onChange={(e) => setCustomerInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                    placeholder="Type your question or concern..."
                    disabled={loading || isMuted || callStatus === 'Escalated'}
                    className="flex-1"
                  />
                  <Button
                    onClick={handleSendMessage}
                    disabled={loading || !customerInput.trim() || isMuted || callStatus === 'Escalated'}
                    className="bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    Send
                  </Button>
                </div>
              </div>
            )}

            {/* Transcript */}
            {transcript.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium text-gray-700">Conversation Transcript</Label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowTranscript(!showTranscript)}
                    className="text-gray-600"
                  >
                    {showTranscript ? 'Hide' : 'Show'}
                  </Button>
                </div>

                {showTranscript && (
                  <ScrollArea className="h-64 border rounded-lg p-4 bg-white">
                    <div ref={scrollRef} className="space-y-3">
                      {transcript.map((msg, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-semibold ${
                              msg.speaker === 'Customer' ? 'text-blue-700' :
                              msg.speaker === 'AI Assistant' ? 'text-green-700' : 'text-gray-700'
                            }`}>
                              {msg.speaker}
                            </span>
                            <span className="text-xs text-gray-500">{msg.timestamp}</span>
                          </div>
                          <p className="text-sm text-gray-800 ml-2">{msg.text}</p>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Customer Context & Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <CustomerContextCard customer={customerContext} />

          {voiceResponse && (
            <Card className="border-green-200 bg-green-50">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-green-900 flex items-center gap-2">
                  <FiActivity className="w-4 h-4" />
                  AI Actions Taken
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {voiceResponse.actions_taken.map((action, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-sm">
                    <FiCheckCircle className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                    <span className="text-gray-700">{action}</span>
                  </div>
                ))}
                {voiceResponse.next_steps && (
                  <div className="mt-3 pt-3 border-t border-green-200">
                    <p className="text-xs text-gray-600 font-medium">Next Steps:</p>
                    <p className="text-sm text-gray-700 mt-1">{voiceResponse.next_steps}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

// Support Dashboard - Team View
function SupportDashboard() {
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null)
  const [conversations, setConversations] = useState<Conversation[]>(sampleConversations)
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [filterCategory, setFilterCategory] = useState<string>('all')

  const filteredConversations = conversations.filter(conv => {
    if (filterStatus !== 'all' && conv.status !== filterStatus) return false
    if (filterCategory !== 'all' && conv.category !== filterCategory) return false
    return true
  })

  const escalatedCount = conversations.filter(c => c.status === 'Escalated').length

  const handleResolve = (id: number) => {
    setConversations(prev =>
      prev.map(c => c.id === id ? { ...c, status: 'Resolved' } : c)
    )
    if (selectedConversation?.id === id) {
      setSelectedConversation(prev => prev ? { ...prev, status: 'Resolved' } : null)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="flex">
        {/* Sidebar */}
        <div className="w-64 bg-white border-r border-gray-200 min-h-screen p-4 space-y-4">
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <FiBarChart2 className="w-5 h-5 text-blue-600" />
            Support Hub
          </h2>

          <div className="space-y-2">
            <Button
              variant="ghost"
              className="w-full justify-start text-gray-700 hover:bg-blue-50 hover:text-blue-700"
            >
              <FiActivity className="w-4 h-4 mr-2" />
              Dashboard
            </Button>
            <Button
              variant="ghost"
              className="w-full justify-start text-gray-700 hover:bg-blue-50 hover:text-blue-700"
            >
              <FiAlertCircle className="w-4 h-4 mr-2" />
              Escalations
              {escalatedCount > 0 && (
                <Badge className="ml-auto bg-red-500 text-white">{escalatedCount}</Badge>
              )}
            </Button>
            <Button
              variant="ghost"
              className="w-full justify-start text-gray-700 hover:bg-blue-50 hover:text-blue-700"
            >
              <FiMessageSquare className="w-4 h-4 mr-2" />
              All Conversations
            </Button>
            <Button
              variant="ghost"
              className="w-full justify-start text-gray-700 hover:bg-blue-50 hover:text-blue-700"
            >
              <FiTrendingUp className="w-4 h-4 mr-2" />
              Analytics
            </Button>
          </div>

          <Separator />

          <div className="space-y-3">
            <Label className="text-xs font-semibold text-gray-600">FILTERS</Label>
            <div className="space-y-2">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-md px-2 py-1.5 bg-white text-gray-700"
              >
                <option value="all">All Status</option>
                <option value="Resolved">Resolved</option>
                <option value="Escalated">Escalated</option>
              </select>
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-md px-2 py-1.5 bg-white text-gray-700"
              >
                <option value="all">All Categories</option>
                <option value="Billing">Billing</option>
                <option value="Signup">Signup</option>
                <option value="Product">Product</option>
              </select>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 p-6 space-y-6">
          {/* Analytics Summary */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">Today's Calls</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-gray-900">{analytics.todayCalls}</p>
                <p className="text-xs text-green-600 flex items-center gap-1 mt-1">
                  <FiTrendingUp className="w-3 h-3" />
                  +12% from yesterday
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">Resolution Rate</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-gray-900">{analytics.resolutionRate}%</p>
                <Progress value={analytics.resolutionRate} className="mt-2 h-2" />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">Avg Duration</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-gray-900">{analytics.avgDuration}</p>
                <p className="text-xs text-gray-600 mt-1">Per conversation</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">Escalation Rate</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-gray-900">{analytics.escalationRate}%</p>
                <p className="text-xs text-amber-600 flex items-center gap-1 mt-1">
                  <FiAlertCircle className="w-3 h-3" />
                  {escalatedCount} active
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Conversations Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Escalation Queue */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900">
                  Escalation Queue ({filteredConversations.length})
                </h3>
                <Button size="sm" variant="outline">
                  <FiRefreshCw className="w-4 h-4" />
                </Button>
              </div>

              <ScrollArea className="h-[600px]">
                <div className="space-y-3 pr-4">
                  {filteredConversations.map((conv) => (
                    <Card
                      key={conv.id}
                      className={`cursor-pointer transition-all hover:shadow-md ${
                        selectedConversation?.id === conv.id ? 'border-blue-500 border-2' : ''
                      } ${conv.status === 'Escalated' ? 'border-l-4 border-l-red-500' : ''}`}
                      onClick={() => setSelectedConversation(conv)}
                    >
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between">
                          <div className="space-y-1">
                            <CardTitle className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                              <FiUser className="w-4 h-4 text-gray-600" />
                              {conv.customer}
                            </CardTitle>
                            <p className="text-xs text-gray-600">{conv.email}</p>
                          </div>
                          <Badge className={
                            conv.status === 'Resolved' ? 'bg-green-100 text-green-700' :
                            conv.status === 'Escalated' ? 'bg-red-100 text-red-700' :
                            'bg-gray-100 text-gray-700'
                          }>
                            {conv.status}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-2 text-sm">
                        <div className="flex items-center justify-between text-xs text-gray-600">
                          <span className="flex items-center gap-1">
                            <FiClock className="w-3 h-3" />
                            {conv.timestamp}
                          </span>
                          <span>{conv.duration}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge className="bg-blue-100 text-blue-700 text-xs">
                            {conv.category}
                          </Badge>
                          {conv.priority === 'high' && (
                            <Badge className="bg-red-100 text-red-700 text-xs">
                              High Priority
                            </Badge>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
            </div>

            {/* Conversation Detail Panel */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-gray-900">Conversation Details</h3>

              {selectedConversation ? (
                <Card>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="space-y-1">
                        <CardTitle className="text-lg font-bold text-gray-900">
                          {selectedConversation.customer}
                        </CardTitle>
                        <p className="text-sm text-gray-600 flex items-center gap-1">
                          <FiMail className="w-3 h-3" />
                          {selectedConversation.email}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedConversation(null)}
                      >
                        <FiX className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-gray-600">Status</p>
                        <Badge className={
                          selectedConversation.status === 'Resolved' ? 'bg-green-100 text-green-700 mt-1' :
                          selectedConversation.status === 'Escalated' ? 'bg-red-100 text-red-700 mt-1' :
                          'bg-gray-100 text-gray-700 mt-1'
                        }>
                          {selectedConversation.status}
                        </Badge>
                      </div>
                      <div>
                        <p className="text-gray-600">Category</p>
                        <Badge className="bg-blue-100 text-blue-700 mt-1">{selectedConversation.category}</Badge>
                      </div>
                      <div>
                        <p className="text-gray-600">Duration</p>
                        <p className="font-medium text-gray-900 mt-1">{selectedConversation.duration}</p>
                      </div>
                      <div>
                        <p className="text-gray-600">Sentiment</p>
                        <p className="font-medium text-gray-900 mt-1">{selectedConversation.sentiment}</p>
                      </div>
                    </div>

                    <Separator />

                    <div className="space-y-2">
                      <Label className="text-sm font-semibold text-gray-700">Transcript</Label>
                      <ScrollArea className="h-64 border rounded-lg p-3 bg-gray-50">
                        <div className="space-y-3">
                          {selectedConversation.transcript.map((msg, idx) => (
                            <div key={idx} className="text-sm">
                              <p className={`font-medium ${msg.startsWith('Customer:') ? 'text-blue-700' : 'text-green-700'}`}>
                                {msg.split(':')[0]}:
                              </p>
                              <p className="text-gray-800 ml-2">{msg.split(':').slice(1).join(':').trim()}</p>
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                    </div>

                    <Separator />

                    <div className="flex gap-2">
                      <Button
                        className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
                        disabled={selectedConversation.status === 'Resolved'}
                      >
                        <FiPhone className="w-4 h-4 mr-2" />
                        Call Back
                      </Button>
                      <Button
                        className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                        onClick={() => handleResolve(selectedConversation.id)}
                        disabled={selectedConversation.status === 'Resolved'}
                      >
                        <FiCheckCircle className="w-4 h-4 mr-2" />
                        Mark Resolved
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card className="h-[600px] flex items-center justify-center">
                  <CardContent className="text-center text-gray-500">
                    <FiMessageSquare className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                    <p>Select a conversation to view details</p>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>

          {/* Common Issues */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-semibold text-gray-900">Common Issues Today</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {analytics.commonIssues.map((issue, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-gray-700">{issue.name}</p>
                      <Badge className="bg-gray-100 text-gray-700">{issue.count}</Badge>
                    </div>
                    <Progress value={(issue.count / analytics.todayCalls) * 100} className="h-1.5" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

// Settings & Configuration Screen
function SettingsConfiguration() {
  const [uploadedFiles, setUploadedFiles] = useState<string[]>(['product-guide.pdf', 'billing-faq.pdf'])
  const [notificationEmail, setNotificationEmail] = useState('support@company.com')
  const [escalationKeywords, setEscalationKeywords] = useState('refund, cancel, frustrated, angry, legal')
  const [isDragging, setIsDragging] = useState(false)

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files) {
      const newFiles = Array.from(files).map(f => f.name)
      setUploadedFiles(prev => [...prev, ...newFiles])
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = () => {
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const files = e.dataTransfer.files
    if (files) {
      const newFiles = Array.from(files).map(f => f.name)
      setUploadedFiles(prev => [...prev, ...newFiles])
    }
  }

  const handleRemoveFile = (fileName: string) => {
    setUploadedFiles(prev => prev.filter(f => f !== fileName))
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-2">
            <FiSettings className="w-8 h-8 text-blue-600" />
            Settings & Configuration
          </h1>
          <p className="text-gray-600">Manage your AI voice support system</p>
        </div>

        <Tabs defaultValue="knowledge" className="space-y-4">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="knowledge">Knowledge Base</TabsTrigger>
            <TabsTrigger value="notifications">Notifications</TabsTrigger>
            <TabsTrigger value="escalation">Escalation Rules</TabsTrigger>
          </TabsList>

          {/* Knowledge Base Tab */}
          <TabsContent value="knowledge" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Knowledge Base Documents</CardTitle>
                <CardDescription>
                  Upload documents to train the AI assistant. Supported formats: PDF, DOCX, TXT
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Upload Area */}
                <div
                  className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                    isDragging ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-white'
                  }`}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  <FiUpload className="w-12 h-12 mx-auto text-gray-400 mb-3" />
                  <p className="text-sm font-medium text-gray-700 mb-1">
                    Drag and drop files here, or click to browse
                  </p>
                  <p className="text-xs text-gray-500 mb-4">
                    PDF, DOCX, TXT files up to 10MB
                  </p>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.docx,.txt"
                    onChange={handleFileUpload}
                    className="hidden"
                    id="file-upload"
                  />
                  <label htmlFor="file-upload">
                    <Button asChild variant="outline" className="cursor-pointer">
                      <span>
                        <FiFileText className="w-4 h-4 mr-2" />
                        Browse Files
                      </span>
                    </Button>
                  </label>
                </div>

                {/* Uploaded Files List */}
                {uploadedFiles.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-sm font-semibold text-gray-700">
                      Uploaded Documents ({uploadedFiles.length})
                    </Label>
                    <div className="space-y-2">
                      {uploadedFiles.map((file, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-3 border rounded-lg bg-white hover:bg-gray-50"
                        >
                          <div className="flex items-center gap-3">
                            <FiFileText className="w-5 h-5 text-blue-600" />
                            <span className="text-sm font-medium text-gray-700">{file}</span>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemoveFile(file)}
                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <FiTrash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <p className="text-sm text-blue-900 font-medium mb-1">
                    Knowledge Base ID: {RAG_ID}
                  </p>
                  <p className="text-xs text-blue-700">
                    This knowledge base is connected and actively being used by the AI assistant
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Notifications Tab */}
          <TabsContent value="notifications" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Notification Settings</CardTitle>
                <CardDescription>
                  Configure where escalation notifications are sent
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="notification-email">Escalation Email Recipients</Label>
                  <Input
                    id="notification-email"
                    type="email"
                    value={notificationEmail}
                    onChange={(e) => setNotificationEmail(e.target.value)}
                    placeholder="support@company.com"
                  />
                  <p className="text-xs text-gray-600">
                    Separate multiple emails with commas
                  </p>
                </div>

                <Separator />

                <div className="space-y-3">
                  <Label className="text-sm font-semibold text-gray-700">Notification Triggers</Label>
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                      <input type="checkbox" defaultChecked className="rounded" />
                      Customer requests human support
                    </label>
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                      <input type="checkbox" defaultChecked className="rounded" />
                      Negative sentiment detected
                    </label>
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                      <input type="checkbox" defaultChecked className="rounded" />
                      Conversation exceeds 15 minutes
                    </label>
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                      <input type="checkbox" className="rounded" />
                      AI confidence below 70%
                    </label>
                  </div>
                </div>

                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <FiCheckCircle className="w-5 h-5 text-green-600" />
                    <p className="text-sm text-green-900 font-medium">
                      Gmail Integration Active
                    </p>
                  </div>
                  <p className="text-xs text-green-700">
                    Escalation emails will be sent via your connected Gmail account
                  </p>
                </div>

                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                  Save Notification Settings
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Escalation Rules Tab */}
          <TabsContent value="escalation" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Escalation Rules</CardTitle>
                <CardDescription>
                  Define when conversations should be escalated to human support
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="keywords">Escalation Keywords</Label>
                  <Textarea
                    id="keywords"
                    value={escalationKeywords}
                    onChange={(e) => setEscalationKeywords(e.target.value)}
                    placeholder="Enter keywords separated by commas"
                    rows={3}
                  />
                  <p className="text-xs text-gray-600">
                    When these keywords are detected, the conversation will be escalated
                  </p>
                </div>

                <Separator />

                <div className="space-y-3">
                  <Label className="text-sm font-semibold text-gray-700">Sentiment Thresholds</Label>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-700">Frustration Level</span>
                        <span className="font-medium text-gray-900">High</span>
                      </div>
                      <Progress value={75} className="h-2" />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-700">Conversation Duration</span>
                        <span className="font-medium text-gray-900">15 minutes</span>
                      </div>
                      <Progress value={60} className="h-2" />
                    </div>
                  </div>
                </div>

                <Separator />

                <div className="space-y-3">
                  <Label className="text-sm font-semibold text-gray-700">Priority Categories</Label>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="border rounded-lg p-3 text-center space-y-1">
                      <Badge className="bg-red-100 text-red-700">High</Badge>
                      <p className="text-xs text-gray-600 mt-1">Billing Disputes</p>
                    </div>
                    <div className="border rounded-lg p-3 text-center space-y-1">
                      <Badge className="bg-amber-100 text-amber-700">Medium</Badge>
                      <p className="text-xs text-gray-600 mt-1">Signup Issues</p>
                    </div>
                    <div className="border rounded-lg p-3 text-center space-y-1">
                      <Badge className="bg-gray-100 text-gray-700">Low</Badge>
                      <p className="text-xs text-gray-600 mt-1">General Questions</p>
                    </div>
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <div className="flex items-start gap-2">
                    <FiAlertCircle className="w-5 h-5 text-amber-600 mt-0.5" />
                    <div>
                      <p className="text-sm text-amber-900 font-medium">Escalation Active</p>
                      <p className="text-xs text-amber-700 mt-1">
                        Current settings: {analytics.escalationRate}% of calls are being escalated
                      </p>
                    </div>
                  </div>
                </div>

                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                  Save Escalation Rules
                </Button>
              </CardContent>
            </Card>

            {/* HubSpot Connection */}
            <Card>
              <CardHeader>
                <CardTitle>CRM Integration</CardTitle>
                <CardDescription>
                  Connect to HubSpot for customer context
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center border border-green-200">
                        <FiCheckCircle className="w-6 h-6 text-green-600" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-green-900">HubSpot Connected</p>
                        <p className="text-xs text-green-700">Last synced: 5 minutes ago</p>
                      </div>
                    </div>
                    <Badge className="bg-green-600 text-white">Active</Badge>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-semibold text-gray-700">Available Actions</Label>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm text-gray-700">
                      <FiCheckCircle className="w-4 h-4 text-green-600" />
                      Read CRM Contact by ID
                    </div>
                    <div className="flex items-center gap-2 text-sm text-gray-700">
                      <FiCheckCircle className="w-4 h-4 text-green-600" />
                      Search Contacts by Criteria
                    </div>
                  </div>
                </div>

                <Button variant="outline" className="w-full">
                  <FiRefreshCw className="w-4 h-4 mr-2" />
                  Refresh Connection
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

// Main App with Router
export default function Home() {
  const [currentView, setCurrentView] = useState<'voice' | 'dashboard' | 'settings'>('voice')

  return (
    <div className="min-h-screen">
      {/* Navigation */}
      <nav className="bg-white border-b border-gray-200 px-6 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-6">
            <h1 className="text-xl font-bold text-blue-600 flex items-center gap-2">
              <FiPhone className="w-5 h-5" />
              AI Voice Support Hub
            </h1>
            <div className="flex gap-2">
              <Button
                variant={currentView === 'voice' ? 'default' : 'ghost'}
                onClick={() => setCurrentView('voice')}
                className={currentView === 'voice' ? 'bg-blue-600 text-white' : 'text-gray-700'}
              >
                <FiMic className="w-4 h-4 mr-2" />
                Voice Interface
              </Button>
              <Button
                variant={currentView === 'dashboard' ? 'default' : 'ghost'}
                onClick={() => setCurrentView('dashboard')}
                className={currentView === 'dashboard' ? 'bg-blue-600 text-white' : 'text-gray-700'}
              >
                <FiBarChart2 className="w-4 h-4 mr-2" />
                Dashboard
              </Button>
              <Button
                variant={currentView === 'settings' ? 'default' : 'ghost'}
                onClick={() => setCurrentView('settings')}
                className={currentView === 'settings' ? 'bg-blue-600 text-white' : 'text-gray-700'}
              >
                <FiSettings className="w-4 h-4 mr-2" />
                Settings
              </Button>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge className="bg-green-100 text-green-700">
              <FiCheckCircle className="w-3 h-3 mr-1" />
              All Systems Online
            </Badge>
          </div>
        </div>
      </nav>

      {/* Content */}
      {currentView === 'voice' && <VoiceSupportInterface />}
      {currentView === 'dashboard' && <SupportDashboard />}
      {currentView === 'settings' && <SettingsConfiguration />}
    </div>
  )
}
