'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Image from 'next/image'
import { trackAuditResult, trackLeadCapture, trackWhatsAppClick, trackCalendlyClick, trackShareCopy } from '@/lib/analytics'

interface AuditCheck {
  category: string
  name: string
  passed: boolean
  severity: 'critical' | 'warning' | 'info'
  message: string
  points: number
}

interface AuditResult {
  businessName: string
  address: string
  mapsUrl: string
  rating: number
  reviewCount: number
  photoCount: number
  website: string
  score: number
  auditTime: number
  summary: { total: number; passed: number; failed: number; critical: number }
  categories: Record<string, AuditCheck[]>
  checks: AuditCheck[]
}

// --- Plain-language mappings for non-technical users ---

const categoryMeta: Record<string, { icon: string; label: string; description: string }> = {
  'Completude do Perfil': {
    icon: '📋',
    label: 'Perfil Completo',
    description: 'Seu perfil no Google tem todas as informacoes preenchidas?',
  },
  'Presenca Visual': {
    icon: '📸',
    label: 'Fotos e Visual',
    description: 'Seu perfil tem fotos suficientes e de qualidade?',
  },
  'Reputacao Online': {
    icon: '⭐',
    label: 'Avaliacoes',
    description: 'Seus clientes estao avaliando bem o seu negocio?',
  },
  'Presenca Digital': {
    icon: '🌐',
    label: 'Presenca Online',
    description: 'Seu negocio esta bem conectado na internet?',
  },
}

const friendlyCheckNames: Record<string, string> = {
  'Nome do Negocio': 'Nome no Google',
  'Descricao do Negocio': 'Descricao do perfil',
  'Telefone de Contato': 'Telefone cadastrado',
  'Endereco Completo': 'Endereco no Google',
  'Horario de Funcionamento': 'Horario de funcionamento',
  'Categoria do Negocio': 'Categoria do negocio',
  'Status de Funcionamento': 'Status do negocio',
  'Fotos do Perfil': 'Fotos no perfil',
  'Quantidade de Fotos': 'Quantidade de fotos',
  'Variedade de Fotos': 'Variedade de fotos',
  'Nota de Avaliacoes': 'Nota media',
  'Quantidade de Avaliacoes': 'Numero de avaliacoes',
  'Volume de Avaliacoes': 'Volume de avaliacoes',
  'Avaliacoes Recentes': 'Avaliacoes recentes',
  'Site Cadastrado': 'Site no perfil',
  'Site Funcionando': 'Site funcionando',
  'Site com HTTPS': 'Site seguro',
  'Link do Google Maps': 'Link do Google Maps',
}

const friendlyMessages: Record<string, { good: string; bad: string }> = {
  'Nome do Negocio': {
    good: 'Seu negocio tem um nome claro e visivel no Google.',
    bad: 'Seu perfil no Google nao tem um nome definido — clientes nao vao encontrar voce nas buscas.',
  },
  'Descricao do Negocio': {
    good: 'Seu perfil tem uma descricao que ajuda clientes a entenderem o que voce faz.',
    bad: 'Seu perfil no Google nao tem descricao — clientes nao sabem o que voce oferece ao te encontrar.',
  },
  'Telefone de Contato': {
    good: 'Clientes podem ligar diretamente pelo seu perfil no Google.',
    bad: 'Sem telefone no perfil — clientes que querem ligar nao conseguem te encontrar facilmente.',
  },
  'Endereco Completo': {
    good: 'Seu endereco esta completo e clientes conseguem te encontrar no mapa.',
    bad: 'Seu endereco esta incompleto ou ausente — clientes podem nao conseguir chegar ate voce.',
  },
  'Horario de Funcionamento': {
    good: 'Seus horarios de funcionamento estao cadastrados no Google.',
    bad: 'Sem horario de funcionamento no perfil — clientes nao sabem quando voce esta aberto e podem desistir de ir.',
  },
  'Categoria do Negocio': {
    good: 'Seu negocio tem uma categoria definida, facilitando que clientes te encontrem.',
    bad: 'Sem categoria no perfil — o Google nao sabe que tipo de negocio voce e e mostra voce menos vezes.',
  },
  'Status de Funcionamento': {
    good: 'Seu negocio aparece como aberto e em funcionamento no Google.',
    bad: 'Seu negocio pode estar aparecendo como fechado no Google — isso afasta clientes!',
  },
  'Fotos do Perfil': {
    good: 'Seu perfil tem fotos que mostram seu negocio para os clientes.',
    bad: 'Seu perfil nao tem fotos — negocios com fotos recebem 42% mais pedidos de rota no Google Maps.',
  },
  'Quantidade de Fotos': {
    good: 'Voce tem uma boa quantidade de fotos no perfil.',
    bad: 'Poucas fotos no perfil — adicionar mais fotos aumenta a confianca e atrai mais clientes.',
  },
  'Variedade de Fotos': {
    good: 'Suas fotos mostram diferentes aspectos do seu negocio — otimo!',
    bad: 'Suas fotos sao muito parecidas — adicione fotos da fachada, interior, produtos e equipe para passar mais confianca.',
  },
  'Nota de Avaliacoes': {
    good: 'Sua nota de avaliacoes esta boa — clientes confiam em voce!',
    bad: 'Sua nota de avaliacoes esta baixa — isso pode afastar novos clientes. Foque em melhorar a experiencia.',
  },
  'Quantidade de Avaliacoes': {
    good: 'Voce tem um bom numero de avaliacoes, o que gera confianca.',
    bad: 'Poucas avaliacoes no perfil — peca para clientes satisfeitos deixarem uma avaliacao no Google.',
  },
  'Volume de Avaliacoes': {
    good: 'O volume de avaliacoes do seu negocio e solido.',
    bad: 'Seu negocio precisa de mais avaliacoes para se destacar dos concorrentes na regiao.',
  },
  'Avaliacoes Recentes': {
    good: 'Voce tem avaliacoes recentes — isso mostra que seu negocio esta ativo.',
    bad: 'Sem avaliacoes recentes — o Google da preferencia para negocios com atividade recente.',
  },
  'Site Cadastrado': {
    good: 'Seu perfil tem um site cadastrado, dando mais credibilidade.',
    bad: 'Sem site no perfil do Google — voce esta perdendo uma chance de mostrar mais sobre seu negocio.',
  },
  'Site Funcionando': {
    good: 'O site cadastrado no seu perfil esta funcionando normalmente.',
    bad: 'O site no seu perfil esta fora do ar — clientes clicam e nao conseguem acessar.',
  },
  'Site com HTTPS': {
    good: 'Seu site tem conexao segura — isso gera confianca nos clientes.',
    bad: 'Seu site nao tem conexao segura (HTTPS) — navegadores avisam que e inseguro e clientes desistem.',
  },
  'Link do Google Maps': {
    good: 'Seu negocio tem um link direto no Google Maps.',
    bad: 'Sem link do Google Maps configurado corretamente — pode dificultar que clientes te encontrem.',
  },
}

// --- Components ---

function ScoreRing({ score }: { score: number }) {
  const radius = 70
  const circumference = 2 * Math.PI * radius
  const progress = (score / 100) * circumference
  const color = score >= 80 ? '#27AE60' : score >= 50 ? '#C4A265' : '#E74C3C'

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width="180" height="180" className="-rotate-90">
        <circle cx="90" cy="90" r={radius} fill="none" stroke="#E8E4DC" strokeWidth="12" />
        <circle
          cx="90" cy="90" r={radius} fill="none"
          stroke={color} strokeWidth="12" strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference - progress}
          className="transition-all duration-1000 ease-out"
        />
      </svg>
      <div className="absolute text-center">
        <div className="text-5xl font-bold" style={{ color }}>{score}</div>
        <div className="text-sm text-[#999999] font-medium">de 100</div>
      </div>
    </div>
  )
}

function ScoreVerdict({ score }: { score: number }) {
  if (score >= 80) return (
    <div className="inline-flex items-center gap-2 bg-green-50 text-green-700 px-4 py-2 rounded-full text-sm font-semibold border border-green-200">
      <span className="w-2 h-2 bg-green-500 rounded-full" />
      Otimo! Seu perfil no Google esta bem configurado
    </div>
  )
  if (score >= 50) return (
    <div className="inline-flex items-center gap-2 bg-[#C4A265]/10 text-[#A88A52] px-4 py-2 rounded-full text-sm font-semibold border border-[#C4A265]/20">
      <span className="w-2 h-2 bg-[#C4A265] rounded-full" />
      Bom, mas pode melhorar bastante
    </div>
  )
  return (
    <div className="inline-flex items-center gap-2 bg-red-50 text-red-700 px-4 py-2 rounded-full text-sm font-semibold border border-red-200">
      <span className="w-2 h-2 bg-red-500 rounded-full" />
      Precisa de atencao urgente
    </div>
  )
}

function CategoryProgress({ checks }: { checks: AuditCheck[] }) {
  const passed = checks.filter(c => c.passed).length
  const total = checks.length
  const pct = Math.round((passed / total) * 100)
  const color = pct >= 80 ? 'bg-green-500' : pct >= 50 ? 'bg-[#C4A265]' : 'bg-red-500'

  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 h-2 bg-[#E8E4DC] rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full transition-all duration-700 ease-out`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-sm font-semibold text-[#6B6B6B] whitespace-nowrap">{passed}/{total}</span>
    </div>
  )
}

function CheckItem({ check }: { check: AuditCheck }) {
  const friendly = friendlyMessages[check.name]
  const displayName = friendlyCheckNames[check.name] || check.name
  const displayMessage = friendly
    ? (check.passed ? friendly.good : friendly.bad)
    : check.message

  return (
    <div className={`px-5 py-4 flex items-start gap-4 ${!check.passed ? 'bg-red-50/50' : ''}`}>
      <div className={`mt-1 w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center
        ${check.passed ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
        {check.passed ? (
          <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
          </svg>
        ) : (
          <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className={`font-medium ${check.passed ? 'text-[#6B6B6B]' : 'text-[#1A1A1A]'}`}>
            {displayName}
          </span>
          {!check.passed && check.severity === 'critical' && (
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-600">
              Importante
            </span>
          )}
        </div>
        <p className={`text-sm leading-relaxed ${check.passed ? 'text-[#999999]' : 'text-[#6B6B6B]'}`}>
          {displayMessage}
        </p>
      </div>
    </div>
  )
}

function CategoryCard({ name, checks }: { name: string; checks: AuditCheck[] }) {
  const meta = categoryMeta[name] || { icon: '📋', label: name, description: '' }
  const failedChecks = checks.filter(c => !c.passed)
  const passedChecks = checks.filter(c => c.passed)
  const allPassed = failedChecks.length === 0

  return (
    <div className={`bg-white rounded-2xl border overflow-hidden transition-all shadow-sm ${allPassed ? 'border-green-200' : 'border-[#E8E4DC]'}`}>
      <div className="px-6 py-5 border-b border-[#E8E4DC]">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{meta.icon}</span>
            <div>
              <h3 className="font-bold text-[#1A1A1A] text-lg">{meta.label}</h3>
              <p className="text-sm text-[#6B6B6B]">{meta.description}</p>
            </div>
          </div>
          {allPassed && (
            <span className="bg-green-100 text-green-700 text-xs font-bold px-3 py-1 rounded-full whitespace-nowrap">
              Tudo certo!
            </span>
          )}
        </div>
        <CategoryProgress checks={checks} />
      </div>
      <div className="divide-y divide-[#E8E4DC]/50">
        {failedChecks.map((check, i) => (
          <CheckItem key={`fail-${i}`} check={check} />
        ))}
        {passedChecks.map((check, i) => (
          <CheckItem key={`pass-${i}`} check={check} />
        ))}
      </div>
    </div>
  )
}

function TopPriorities({ checks }: { checks: AuditCheck[] }) {
  const critical = checks
    .filter(c => !c.passed && c.severity === 'critical')
    .slice(0, 5)

  if (critical.length === 0) return null

  return (
    <div className="bg-white rounded-2xl border border-red-200 overflow-hidden shadow-sm">
      <div className="px-6 py-5 border-b border-red-200 bg-red-50">
        <h2 className="font-bold text-[#1A1A1A] text-lg flex items-center gap-2">
          <span className="text-xl">⚡</span>
          Prioridades — Corrija Primeiro
        </h2>
        <p className="text-sm text-[#6B6B6B] mt-1">
          Estes itens tem o maior impacto no seu negocio. Corrigir eles pode trazer mais clientes rapidamente.
        </p>
      </div>
      <div className="divide-y divide-red-100">
        {critical.map((check, i) => {
          const displayName = friendlyCheckNames[check.name] || check.name
          const friendly = friendlyMessages[check.name]
          const displayMessage = friendly ? friendly.bad : check.message
          const catMeta = categoryMeta[check.category]

          return (
            <div key={i} className="px-6 py-4 flex items-start gap-4">
              <div className="mt-1 w-8 h-8 rounded-lg bg-red-100 text-red-600 flex items-center justify-center flex-shrink-0 font-bold text-sm">
                {i + 1}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-semibold text-[#1A1A1A]">{displayName}</span>
                  {catMeta && (
                    <span className="text-xs text-[#6B6B6B] bg-[#F0EDE6] px-2 py-0.5 rounded-full">
                      {catMeta.icon} {catMeta.label}
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#6B6B6B] leading-relaxed">{displayMessage}</p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function QuickSummaryCards({ result }: { result: AuditResult }) {
  const cats = Object.entries(result.categories)
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {cats.map(([name, checks]) => {
        const meta = categoryMeta[name] || { icon: '📋', label: name }
        const passed = checks.filter(c => c.passed).length
        const total = checks.length
        const pct = Math.round((passed / total) * 100)
        const color = pct >= 80 ? 'text-green-700 bg-green-50 border-green-200' : pct >= 50 ? 'text-[#A88A52] bg-[#C4A265]/10 border-[#C4A265]/20' : 'text-red-700 bg-red-50 border-red-200'

        return (
          <div key={name} className={`rounded-xl border p-4 text-center ${color}`}>
            <div className="text-2xl mb-1">{meta.icon}</div>
            <div className="text-2xl font-bold">{pct}%</div>
            <div className="text-xs font-medium mt-1 opacity-80">{meta.label}</div>
          </div>
        )
      })}
    </div>
  )
}

// --- Lead Capture Gate ---

function LeadCaptureForm({ result, onComplete }: { result: AuditResult; onComplete: () => void }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [businessName, setBusinessName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  function formatPhoneInput(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 11)
    if (digits.length <= 2) return digits
    if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const digits = phone.replace(/\D/g, '')
    if (!name.trim() || digits.length < 10 || !businessName.trim()) {
      setFormError('Preencha todos os campos corretamente.')
      return
    }

    setSubmitting(true)
    setFormError('')

    const reportUrl = typeof window !== 'undefined'
      ? (() => {
          const hash = window.location.hash
          if (hash.startsWith('#data=')) {
            return `${window.location.origin}/report?business=${encodeURIComponent(result.businessName)}${hash}`
          }
          const jsonStr = JSON.stringify(result)
          const encoded = btoa(unescape(encodeURIComponent(jsonStr)))
          return `${window.location.origin}/report?business=${encodeURIComponent(result.businessName)}#data=${encoded}`
        })()
      : ''

    const topIssues = result.checks
      .filter(c => !c.passed && c.severity === 'critical')
      .slice(0, 5)
      .map(c => friendlyCheckNames[c.name] || c.name)

    try {
      const res = await fetch('/api/send-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: digits,
          businessName: businessName.trim(),
          mapsUrl: result.mapsUrl,
          score: result.score,
          topIssues,
          checks: result.checks,
          reportUrl,
        }),
      })
      const data = await res.json()
      if (data.whatsappError) {
        console.warn('WhatsApp send failed:', data.whatsappError)
      }
    } catch (err) {
      console.warn('WhatsApp API call failed:', err)
    }

    trackLeadCapture(businessName.trim(), result.score)
    onComplete()
  }

  const scoreColor = result.score >= 80 ? '#27AE60' : result.score >= 50 ? '#C4A265' : '#E74C3C'

  return (
    <div className="min-h-screen gradient-bg flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-6">
          <Image src="/lk-logo.png" alt="LK Digital" width={140} height={47} className="mx-auto" />
        </div>

        {/* Score teaser */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-24 h-24 rounded-full border-4 mb-4"
            style={{ borderColor: scoreColor }}>
            <span className="text-3xl font-bold" style={{ color: scoreColor }}>{result.score}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#1A1A1A] mb-2">
            Sua analise esta pronta!
          </h1>
          <p className="text-[#6B6B6B] text-lg">
            Seu perfil no Google tirou <strong style={{ color: scoreColor }}>{result.score}/100</strong>.
            {result.summary.critical > 0 && (
              <span className="text-red-600"> Encontramos {result.summary.critical} problema{result.summary.critical > 1 ? 's' : ''} importante{result.summary.critical > 1 ? 's' : ''}.</span>
            )}
          </p>
          <p className="text-[#999999] text-sm mt-2">
            Preencha abaixo para ver o relatorio completo. Enviaremos tambem uma copia no seu WhatsApp.
          </p>
        </div>

        {/* Form card */}
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-[#E8E4DC] shadow-lg p-6 md:p-8 space-y-5">
          <div>
            <label htmlFor="name" className="block text-sm font-semibold text-[#1A1A1A] mb-1.5">
              Seu nome
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Maria Silva"
              className="w-full px-4 py-3 rounded-xl border border-[#E8E4DC] bg-white text-[#1A1A1A]
                placeholder:text-[#999999] focus:outline-none focus:ring-2 focus:ring-[#C4A265]/50 focus:border-transparent"
              disabled={submitting}
            />
          </div>

          <div>
            <label htmlFor="phone" className="block text-sm font-semibold text-[#1A1A1A] mb-1.5">
              WhatsApp / Telefone
            </label>
            <input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
              placeholder="(11) 99999-9999"
              className="w-full px-4 py-3 rounded-xl border border-[#E8E4DC] bg-white text-[#1A1A1A]
                placeholder:text-[#999999] focus:outline-none focus:ring-2 focus:ring-[#C4A265]/50 focus:border-transparent"
              disabled={submitting}
            />
          </div>

          <div>
            <label htmlFor="businessName" className="block text-sm font-semibold text-[#1A1A1A] mb-1.5">
              Nome do negocio
            </label>
            <input
              id="businessName"
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Ex: Padaria do Joao"
              className="w-full px-4 py-3 rounded-xl border border-[#E8E4DC] bg-white text-[#1A1A1A]
                placeholder:text-[#999999] focus:outline-none focus:ring-2 focus:ring-[#C4A265]/50 focus:border-transparent"
              disabled={submitting}
            />
          </div>

          {formError && (
            <p className="text-sm text-red-600 bg-red-50 px-4 py-2 rounded-lg">{formError}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full gradient-accent text-[#1a1a1a] py-4 rounded-xl text-lg font-semibold
              hover:opacity-90 transition-all disabled:opacity-60 disabled:cursor-not-allowed
              shadow-lg hover:shadow-xl hover:-translate-y-[1px]"
          >
            {submitting ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Liberando relatorio...
              </span>
            ) : (
              'Ver Meu Relatorio Completo'
            )}
          </button>

          <p className="text-xs text-center text-[#999999]">
            Seus dados ficam seguros. Usamos apenas para enviar o relatorio.
          </p>
        </form>

        {/* Contact Info */}
        <div className="mt-6 text-center">
          <p className="text-[#6B6B6B] text-sm font-medium mb-2">Precisa de ajuda? Fale conosco:</p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <a href="mailto:contato@lkdigital.org" className="text-[#C4A265] hover:text-[#A88A52] text-sm font-medium transition">
              contato@lkdigital.org
            </a>
            <a href="tel:+5511946851028" className="text-[#C4A265] hover:text-[#A88A52] text-sm font-medium transition">
              (11) 94685-1028
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}

// --- Main Report ---

function ReportContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [result, setResult] = useState<AuditResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [leadCaptured, setLeadCaptured] = useState(false)
  const [hasHashData, setHasHashData] = useState(false)

  const businessParam = searchParams.get('business')

  useEffect(() => {
    async function loadOrFetch() {
      if (!businessParam) {
        router.push('/')
        return
      }

      // 1. Check for #data= in the URL hash first (shareable link)
      const hash = window.location.hash
      if (hash.startsWith('#data=')) {
        try {
          const encoded = hash.slice(6) // remove '#data='
          const jsonStr = decodeURIComponent(escape(atob(encoded)))
          const data = JSON.parse(jsonStr)
          setResult(data)
          setHasHashData(true)
          setLeadCaptured(true) // skip lead gate for shared links
          setLoading(false)
          return
        } catch { /* fall through */ }
      }

      // 2. Fall back to sessionStorage (backward compat)
      const cached = sessionStorage.getItem('auditResult')
      if (cached) {
        try {
          const data = JSON.parse(cached)
          setResult(data)
          setLoading(false)
          sessionStorage.removeItem('auditResult')
          return
        } catch { /* fall through to fetch */ }
      }

      // 3. Fetch from API as last resort
      try {
        const res = await fetch('/api/audit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ business: businessParam }),
        })
        const data = await res.json()
        if (!res.ok) {
          setError(data.error || 'A auditoria falhou')
        } else {
          setResult(data)
        }
      } catch {
        setError('Falha ao carregar a auditoria. Tente novamente.')
      }
      setLoading(false)
    }

    loadOrFetch()
  }, [businessParam, router])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center gradient-bg">
        <div className="text-center text-[#1A1A1A] px-4">
          <svg className="animate-spin w-12 h-12 mx-auto mb-6 text-[#C4A265]" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <h2 className="text-2xl font-bold mb-2">Analisando seu perfil no Google...</h2>
          <p className="text-[#6B6B6B] text-lg">Estamos verificando tudo para voce</p>
          <p className="text-[#999999] text-sm mt-2">Isso leva de 5 a 15 segundos</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAF8]">
        <div className="text-center max-w-md mx-auto px-4">
          <div className="w-20 h-20 mx-auto mb-6 bg-[#C4A265]/10 rounded-2xl flex items-center justify-center">
            <svg className="w-10 h-10 text-[#C4A265]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-[#1A1A1A] mb-3">Nao conseguimos analisar</h2>
          <p className="text-[#6B6B6B] mb-8 text-lg">{error}</p>
          <button onClick={() => router.push('/')} className="gradient-accent text-[#1a1a1a] px-8 py-4 rounded-xl font-semibold hover:opacity-90 transition text-lg">
            Tentar Outro Negocio
          </button>
        </div>
      </div>
    )
  }

  if (!result) return null

  // Show lead capture form before revealing the report (only if no hash data)
  if (!leadCaptured) {
    return (
      <LeadCaptureForm
        result={result}
        onComplete={() => {
          // Add hash to URL so the current page becomes a shareable link
          if (!window.location.hash.startsWith('#data=') && result) {
            const jsonStr = JSON.stringify(result)
            const encoded = btoa(unescape(encodeURIComponent(jsonStr)))
            window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#data=${encoded}`)
          }
          setLeadCaptured(true)
          trackAuditResult(result.businessName, result.score)
        }}
      />
    )
  }

  // Build share URL: include hash data so recipients see results directly
  const shareUrl = typeof window !== 'undefined'
    ? (() => {
        const hash = window.location.hash
        if (hash.startsWith('#data=')) {
          return `${window.location.origin}/report?business=${encodeURIComponent(businessParam || '')}${hash}`
        }
        // Generate hash from current result for sharing
        if (result) {
          const jsonStr = JSON.stringify(result)
          const encoded = btoa(unescape(encodeURIComponent(jsonStr)))
          return `${window.location.origin}/report?business=${encodeURIComponent(businessParam || '')}#data=${encoded}`
        }
        return `${window.location.origin}/report?business=${encodeURIComponent(businessParam || '')}`
      })()
    : ''

  const whatsappMessage = encodeURIComponent(
    `Oi! Acabei de fazer uma auditoria no meu perfil no Google "${result.businessName}" e tirei ${result.score}/100. Gostaria de ajuda para melhorar meu perfil no Google. Podemos conversar?`
  )
  const whatsappLink = `https://wa.me/11959041799?text=${whatsappMessage}`
  const calendlyLink = 'https://calendly.com/contato-lkdigital/30min'

  function handleCopy() {
    navigator.clipboard.writeText(shareUrl)
    setCopied(true)
    trackShareCopy(result?.businessName || '')
    setTimeout(() => setCopied(false), 2000)
  }

  // Render rating stars
  function renderStars(rating: number) {
    const fullStars = Math.floor(rating)
    const hasHalf = rating - fullStars >= 0.5
    const emptyStars = 5 - fullStars - (hasHalf ? 1 : 0)
    return (
      <span className="inline-flex items-center gap-0.5">
        {Array.from({ length: fullStars }).map((_, i) => (
          <svg key={`full-${i}`} className="w-5 h-5 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
          </svg>
        ))}
        {hasHalf && (
          <svg className="w-5 h-5 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
            <defs>
              <linearGradient id="halfStar">
                <stop offset="50%" stopColor="currentColor" />
                <stop offset="50%" stopColor="#E8E4DC" />
              </linearGradient>
            </defs>
            <path fill="url(#halfStar)" d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
          </svg>
        )}
        {Array.from({ length: emptyStars }).map((_, i) => (
          <svg key={`empty-${i}`} className="w-5 h-5 text-[#E8E4DC]" fill="currentColor" viewBox="0 0 20 20">
            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
          </svg>
        ))}
      </span>
    )
  }

  return (
    <main className="min-h-screen bg-[#FAFAF8]">
      {/* Header */}
      <div className="gradient-bg text-[#1A1A1A]">
        <div className="max-w-4xl mx-auto px-4 py-10 md:py-14">
          <div className="flex items-center justify-between mb-8">
            <button onClick={() => router.push('/')} className="flex items-center gap-1 text-[#999999] hover:text-[#1A1A1A] transition text-sm">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Nova Auditoria
            </button>
            <Image src="/lk-logo.png" alt="LK Digital" width={120} height={40} />
          </div>

          <div className="flex flex-col md:flex-row items-center gap-8 md:gap-12">
            <ScoreRing score={result.score} />
            <div className="text-center md:text-left flex-1">
              <h1 className="text-3xl md:text-4xl font-bold mb-2">{result.businessName}</h1>
              <p className="text-[#999999] mb-3 text-sm">{result.address}</p>

              {/* Rating quick stat */}
              <div className="flex items-center gap-2 mb-4 justify-center md:justify-start">
                {renderStars(result.rating)}
                <span className="text-[#1A1A1A] font-semibold">{result.rating.toFixed(1)}</span>
                <span className="text-[#6B6B6B] text-sm">({result.reviewCount} avaliacoes)</span>
              </div>

              <ScoreVerdict score={result.score} />

              <div className="flex flex-wrap gap-4 mt-6 justify-center md:justify-start text-sm">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 bg-green-500 rounded-full" />
                  <span className="text-[#6B6B6B]"><strong className="text-[#1A1A1A]">{result.summary.passed}</strong> itens OK</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 bg-red-500 rounded-full" />
                  <span className="text-[#6B6B6B]"><strong className="text-[#1A1A1A]">{result.summary.failed}</strong> para corrigir</span>
                </div>
                {result.summary.critical > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 bg-red-400 rounded-full animate-pulse" />
                    <span className="text-red-600"><strong className="text-[#1A1A1A]">{result.summary.critical}</strong> urgentes</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 -mt-6">
        {/* Quick Summary */}
        <div className="mb-8">
          <QuickSummaryCards result={result} />
        </div>

        {/* Top Priorities */}
        <div className="mb-8">
          <TopPriorities checks={result.checks} />
        </div>

        {/* Detail Sections */}
        <div className="space-y-6 mb-10">
          <h2 className="text-xl font-bold text-[#1A1A1A] flex items-center gap-2">
            Analise Detalhada
          </h2>
          {Object.entries(result.categories).map(([cat, checks]) => (
            <CategoryCard key={cat} name={cat} checks={checks} />
          ))}
        </div>

        {/* Share */}
        <div className="bg-white rounded-2xl border border-[#E8E4DC] shadow-sm p-5 mb-10">
          <p className="text-sm font-medium text-[#6B6B6B] mb-3">Compartilhar este relatorio</p>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              readOnly
              value={shareUrl}
              className="flex-1 bg-[#FAFAF8] border border-[#E8E4DC] rounded-xl px-4 py-3 text-sm text-[#6B6B6B] w-full"
              onClick={(e) => (e.target as HTMLInputElement).select()}
            />
            <button
              onClick={handleCopy}
              className={`px-6 py-3 rounded-xl text-sm font-semibold transition whitespace-nowrap ${
                copied
                  ? 'bg-green-600 text-white'
                  : 'gradient-accent text-[#1a1a1a] hover:opacity-90'
              }`}
            >
              {copied ? 'Copiado!' : 'Copiar Link'}
            </button>
          </div>
        </div>

        {/* CTA Section */}
        <div className="rounded-2xl shadow-lg overflow-hidden mb-10 border border-[#E8E4DC]">
          <div className="bg-white p-8 md:p-12 text-center text-[#1A1A1A]">
            <h2 className="text-2xl md:text-3xl font-bold mb-4">
              {result.score < 70
                ? 'Quer que a gente resolva isso pra voce?'
                : 'Quer turbinar seu perfil no Google ainda mais?'}
            </h2>
            <p className="text-[#6B6B6B] mb-8 max-w-xl mx-auto text-lg leading-relaxed">
              {result.score < 70
                ? 'Nossa equipe pode otimizar seu perfil no Google e deixar tudo pronto para atrair mais clientes.'
                : 'Nossos especialistas podem levar seu perfil no Google ao proximo nivel.'}
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <a
                href={whatsappLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackWhatsAppClick(result.score)}
                className="inline-flex items-center justify-center gap-3 bg-[#25D366] hover:bg-[#20bd5a]
                  text-white px-8 py-4 rounded-xl text-lg font-semibold transition-all
                  shadow-lg hover:shadow-xl hover:-translate-y-0.5"
              >
                <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
                Chamar no WhatsApp
              </a>

              <a
                href={calendlyLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackCalendlyClick(result.score)}
                className="inline-flex items-center justify-center gap-3 bg-[#FAFAF8] hover:bg-[#F0EDE6]
                  text-[#1A1A1A] border border-[#E8E4DC] px-8 py-4 rounded-xl text-lg font-semibold transition-all
                  hover:-translate-y-0.5"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                Agendar Consultoria Gratis
              </a>
            </div>

            <p className="mt-6 text-sm text-[#999999]">
              Sem compromisso — a gente so quer te ajudar a crescer.
            </p>
          </div>
        </div>

        {/* Contact Info */}
        <div className="bg-white rounded-2xl border border-[#E8E4DC] shadow-sm p-6 mb-10 text-center">
          <p className="text-[#6B6B6B] font-medium mb-3">Precisa de ajuda? Fale conosco:</p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <a href="mailto:contato@lkdigital.org" className="inline-flex items-center gap-2 text-[#C4A265] hover:text-[#A88A52] font-medium transition">
              contato@lkdigital.org
            </a>
            <a href="tel:+5511946851028" className="inline-flex items-center gap-2 text-[#C4A265] hover:text-[#A88A52] font-medium transition">
              (11) 94685-1028
            </a>
          </div>
        </div>

        {/* Run Another Audit */}
        <div className="text-center pb-12">
          <button
            onClick={() => router.push('/')}
            className="text-[#6B6B6B] hover:text-[#C4A265] font-medium transition text-lg"
          >
            ← Analisar Outro Negocio
          </button>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-[#E8E4DC] py-8 px-4">
        <div className="max-w-5xl mx-auto text-center text-sm text-[#999999]">
          <p>LK Digital — Ferramenta Gratuita de Auditoria de Perfil no Google</p>
        </div>
      </footer>
    </main>
  )
}

export default function ReportPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center gradient-bg">
        <div className="text-center text-[#1A1A1A]">
          <svg className="animate-spin w-12 h-12 mx-auto mb-4 text-[#C4A265]" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className="text-xl">Carregando relatorio...</p>
        </div>
      </div>
    }>
      <ReportContent />
    </Suspense>
  )
}
