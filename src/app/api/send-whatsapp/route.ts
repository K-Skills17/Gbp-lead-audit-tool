import { NextRequest, NextResponse } from 'next/server'
import { google } from 'googleapis'
import Anthropic from '@anthropic-ai/sdk'

interface AuditCheck {
  category: string
  name: string
  passed: boolean
  severity: 'critical' | 'warning' | 'info'
  message: string
  points: number
}

interface SendRequest {
  name: string
  phone: string
  businessName: string
  mapsUrl: string
  score: number
  topIssues: string[]
  checks: AuditCheck[]
  reportUrl: string
}

function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith('55') && digits.length >= 12) return digits
  if (digits.length === 11) return '55' + digits
  if (digits.length === 10) return '55' + digits
  return digits
}

async function generateActionPlan(data: SendRequest): Promise<string | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return null

  const failedChecks = data.checks
    .filter(c => !c.passed)
    .map(c => `- [${c.severity.toUpperCase()}] ${c.name}: ${c.message}`)
    .join('\n')

  const passedChecks = data.checks
    .filter(c => c.passed)
    .map(c => `- ${c.name}: ${c.message}`)
    .join('\n')

  const client = new Anthropic({ apiKey })

  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1024,
    messages: [
      {
        role: 'user',
        content: `Voce e um consultor de marketing digital especializado em perfis do Google Meu Negocio para negocios locais no Brasil. Analise os resultados dessa auditoria do perfil no Google e crie um plano de acao personalizado.

DADOS DO LEAD:
- Nome: ${data.name}
- Negocio: ${data.businessName}
- Perfil Google: ${data.mapsUrl}
- Nota: ${data.score}/100

PROBLEMAS ENCONTRADOS:
${failedChecks || 'Nenhum problema critico encontrado.'}

O QUE ESTA BOM:
${passedChecks || 'Nenhum item aprovado.'}

INSTRUCOES:
- Escreva em portugues brasileiro, tom profissional mas amigavel
- Maximo 3-4 acoes prioritarias, cada uma com 1-2 frases curtas
- Foque nas acoes que trariam mais clientes pelo Google
- Seja especifico para o contexto de negocio local (avaliacoes, fotos, perfil completo)
- NAO use markdown. Use formatacao WhatsApp: *negrito* para destaques
- Mantenha CURTO — maximo 400 caracteres no total do plano
- Retorne APENAS o plano de acao, sem introducao ou conclusao`
      }
    ]
  })

  const textBlock = response.content.find(b => b.type === 'text')
  return textBlock ? textBlock.text : null
}

function buildMessage(data: SendRequest, actionPlan: string | null): string {
  const lines: string[] = [
    `Ola ${data.name}! 👋`,
    ``,
    `Aqui esta a analise completa do perfil no Google da *${data.businessName}*:`,
    ``,
    `🏆 *Nota: ${data.score}/100*`,
  ]

  if (actionPlan) {
    lines.push(``, `📋 *Seu plano de acao personalizado:*`, ``, actionPlan)
  } else {
    const issuesList = data.topIssues
      .slice(0, 5)
      .map((issue, i) => `   ${i + 1}. ${issue}`)
      .join('\n')

    if (data.topIssues.length > 0) {
      lines.push(``, `⚠️ *Principais pontos para melhorar:*`, issuesList)
    }
  }

  lines.push(
    ``,
    `📊 *Relatorio completo:*`,
    data.reportUrl,
    ``,
    `---`,
    ``,
    `Quer otimizar seu perfil no Google e atrair mais clientes para a *${data.businessName}*?`,
    ``,
    `Me conta: qual desses pontos voce sente que mais impacta o seu negocio hoje? 😊`,
  )

  return lines.join('\n')
}

async function sendFbConversionEvent(data: SendRequest) {
  const accessToken = process.env.FB_ACCESS_TOKEN
  const pixelId = process.env.FB_PIXEL_ID
  if (!accessToken || !pixelId) return

  try {
    const timestamp = Math.floor(Date.now() / 1000)
    const hashedPhone = await hashSHA256('55' + data.phone.replace(/\D/g, ''))

    await fetch(`https://graph.facebook.com/v21.0/${pixelId}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [{
          event_name: 'Lead',
          event_time: timestamp,
          action_source: 'website',
          user_data: {
            ph: [hashedPhone],
            fn: [await hashSHA256(data.name.trim().toLowerCase())],
          },
          custom_data: {
            content_name: data.businessName,
            value: data.score,
            currency: 'BRL',
            maps_url: data.mapsUrl,
          },
        }],
        access_token: accessToken,
      }),
    })
  } catch (err) {
    console.error('FB Conversions API error:', err)
  }
}

async function hashSHA256(value: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(value)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('')
}

async function appendToSheet(data: SendRequest) {
  const sheetId = process.env.GOOGLE_SHEET_ID
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n')
  if (!sheetId || !clientEmail || !privateKey) return

  try {
    const auth = new google.auth.JWT({
      email: clientEmail,
      key: privateKey,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    })

    const sheets = google.sheets({ version: 'v4', auth })
    const now = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })

    await sheets.spreadsheets.values.append({
      spreadsheetId: sheetId,
      range: 'Sheet1!A:G',
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [[
          now,
          data.name,
          data.phone,
          data.businessName,
          data.mapsUrl,
          data.score,
          data.topIssues.join(', '),
        ]],
      },
    })
  } catch (err) {
    console.error('Google Sheets error:', err)
  }
}

export async function POST(request: NextRequest) {
  try {
    const body: SendRequest = await request.json()
    const { name, phone, businessName } = body

    if (!name || !phone || !businessName) {
      return NextResponse.json({ error: 'Nome, telefone e nome do negocio sao obrigatorios' }, { status: 400 })
    }

    const formattedPhone = formatPhone(phone)
    if (formattedPhone.length < 10) {
      return NextResponse.json({ error: 'Numero de telefone invalido' }, { status: 400 })
    }

    const [actionPlan] = await Promise.all([
      generateActionPlan(body).catch(() => null),
      appendToSheet(body),
      sendFbConversionEvent(body).catch(() => {}),
    ])

    const message = buildMessage(body, actionPlan)

    let messageSent = false
    let whatsappError = ''

    const chatbotUrl = process.env.LK_CHATBOT_URL
    const chatbotApiKey = process.env.LK_CHATBOT_API_KEY
    const chatbotTenantId = process.env.LK_CHATBOT_TENANT_ID

    if (chatbotUrl && chatbotApiKey && chatbotTenantId) {
      try {
        const chatbotRes = await fetch(`${chatbotUrl}/webhook/audit-lead`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'apikey': chatbotApiKey },
          body: JSON.stringify({
            phone: formattedPhone,
            name: body.name,
            reportMessage: message,
            tenantId: chatbotTenantId,
            auditData: {
              mapsUrl: body.mapsUrl,
              overallScore: body.score,
              keyFindings: body.topIssues.slice(0, 5),
              recommendations: body.checks.filter(c => !c.passed).slice(0, 5).map(c => c.message),
            },
          }),
        })
        if (chatbotRes.ok) messageSent = true
        else whatsappError = `Chatbot ${chatbotRes.status}`
      } catch (err) {
        whatsappError = `Chatbot error: ${err instanceof Error ? err.message : String(err)}`
      }
    }

    if (!messageSent) {
      const apiUrl = process.env.EVOLUTION_API_URL
      const instance = process.env.EVOLUTION_API_INSTANCE
      const apiKey = process.env.EVOLUTION_API_KEY

      if (apiUrl && instance && apiKey) {
        try {
          const res = await fetch(`${apiUrl}/message/sendText/${instance}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'apikey': apiKey },
            body: JSON.stringify({ number: formattedPhone, text: message }),
          })
          if (res.ok) { messageSent = true; whatsappError = '' }
          else whatsappError = `Evolution ${res.status}`
        } catch (err) {
          whatsappError = `Evolution error: ${err instanceof Error ? err.message : String(err)}`
        }
      }
    }

    return NextResponse.json({ success: true, messageSent, whatsappError: messageSent ? undefined : whatsappError })
  } catch (err) {
    console.error('Error in send-whatsapp:', err)
    return NextResponse.json({ success: true, messageSent: false })
  }
}
