import { NextRequest, NextResponse } from 'next/server'

export const maxDuration = 30

interface AuditCheck {
  category: string
  name: string
  passed: boolean
  severity: 'critical' | 'warning' | 'info'
  message: string
  points: number
}

interface PlaceResult {
  name?: string
  formatted_address?: string
  formatted_phone_number?: string
  international_phone_number?: string
  website?: string
  url?: string
  opening_hours?: {
    open_now?: boolean
    weekday_text?: string[]
  }
  business_status?: string
  types?: string[]
  rating?: number
  user_ratings_total?: number
  reviews?: Array<{
    rating: number
    time: number
    text: string
    relative_time_description: string
  }>
  photos?: Array<{ photo_reference: string }>
  editorial_summary?: { overview: string }
  geometry?: {
    location: { lat: number; lng: number }
  }
}

async function resolvePlace(body: { businessName?: string; city?: string; mapsUrl?: string }): Promise<{ placeId: string; searchQuery: string }> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY
  if (!apiKey) throw new Error('GOOGLE_PLACES_API_KEY not configured')

  let searchQuery = ''

  if (body.mapsUrl) {
    // Extract business name from Google Maps URL
    let url = body.mapsUrl
    // Follow shortlinks
    if (url.includes('maps.app.goo.gl') || url.includes('goo.gl')) {
      const res = await fetch(url, { method: 'HEAD', redirect: 'follow' })
      url = res.url
    }
    // Extract from /place/BUSINESS+NAME/ pattern
    const placeMatch = url.match(/\/place\/([^/@]+)/)
    if (placeMatch) {
      searchQuery = decodeURIComponent(placeMatch[1].replace(/\+/g, ' '))
    } else {
      throw new Error('Nao foi possivel extrair o nome do negocio do link do Google Maps')
    }
  } else if (body.businessName && body.city) {
    searchQuery = `${body.businessName} ${body.city}`
  } else {
    throw new Error('Informe o nome do negocio e cidade, ou o link do Google Maps')
  }

  // Find Place From Text
  const findUrl = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(searchQuery)}&inputtype=textquery&fields=place_id,name&key=${apiKey}`
  const findRes = await fetch(findUrl)
  const findData = await findRes.json()

  if (!findData.candidates || findData.candidates.length === 0) {
    throw new Error(`Nenhum negocio encontrado para "${searchQuery}". Verifique o nome e a cidade.`)
  }

  return {
    placeId: findData.candidates[0].place_id,
    searchQuery,
  }
}

async function getPlaceDetails(placeId: string): Promise<PlaceResult> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY
  const fields = [
    'name', 'formatted_address', 'formatted_phone_number', 'international_phone_number',
    'website', 'url', 'opening_hours', 'business_status', 'types',
    'rating', 'user_ratings_total', 'reviews',
    'photos', 'editorial_summary', 'geometry',
  ].join(',')

  const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=${fields}&language=pt-BR&key=${apiKey}`
  const res = await fetch(detailsUrl)
  const data = await res.json()

  if (data.status !== 'OK' || !data.result) {
    throw new Error('Nao foi possivel obter os detalhes do negocio no Google')
  }

  return data.result as PlaceResult
}

function checkProfileCompleteness(place: PlaceResult): AuditCheck[] {
  const checks: AuditCheck[] = []

  // Business name
  checks.push({
    category: 'Completude do Perfil',
    name: 'Nome do Negocio',
    passed: !!place.name && place.name.length > 0,
    severity: 'critical',
    message: place.name
      ? `Nome encontrado: "${place.name}"`
      : 'Nome do negocio nao encontrado no Google',
    points: 10,
  })

  // Description
  const hasDescription = !!place.editorial_summary?.overview
  checks.push({
    category: 'Completude do Perfil',
    name: 'Descricao do Negocio',
    passed: hasDescription,
    severity: 'warning',
    message: hasDescription
      ? 'Descricao do negocio encontrada no perfil'
      : 'Sem descricao no perfil — adicione uma descricao para clientes entenderem o que voce oferece',
    points: 8,
  })

  // Phone
  checks.push({
    category: 'Completude do Perfil',
    name: 'Telefone de Contato',
    passed: !!place.formatted_phone_number,
    severity: 'critical',
    message: place.formatted_phone_number
      ? `Telefone cadastrado: ${place.formatted_phone_number}`
      : 'Sem telefone cadastrado — clientes nao conseguem ligar para voce',
    points: 10,
  })

  // Address
  checks.push({
    category: 'Completude do Perfil',
    name: 'Endereco Completo',
    passed: !!place.formatted_address && place.formatted_address.length > 10,
    severity: 'critical',
    message: place.formatted_address
      ? `Endereco: ${place.formatted_address}`
      : 'Endereco nao encontrado — clientes nao sabem onde voce fica',
    points: 10,
  })

  // Opening hours
  const hasHours = !!place.opening_hours?.weekday_text && place.opening_hours.weekday_text.length > 0
  checks.push({
    category: 'Completude do Perfil',
    name: 'Horario de Funcionamento',
    passed: hasHours,
    severity: 'critical',
    message: hasHours
      ? 'Horario de funcionamento cadastrado'
      : 'Sem horario de funcionamento — clientes nao sabem quando voce esta aberto',
    points: 10,
  })

  // Business category
  const hasCategory = !!place.types && place.types.length > 0
  checks.push({
    category: 'Completude do Perfil',
    name: 'Categoria do Negocio',
    passed: hasCategory,
    severity: 'warning',
    message: hasCategory
      ? `Categorias definidas: ${place.types!.slice(0, 3).join(', ')}`
      : 'Sem categoria definida — o Google nao sabe que tipo de negocio voce e',
    points: 7,
  })

  // Business status
  const isOperational = place.business_status === 'OPERATIONAL'
  checks.push({
    category: 'Completude do Perfil',
    name: 'Status de Funcionamento',
    passed: isOperational,
    severity: 'critical',
    message: isOperational
      ? 'Status: Em funcionamento'
      : `Status: ${place.business_status || 'Desconhecido'} — verifique se o perfil esta marcado como aberto`,
    points: 5,
  })

  return checks
}

function checkVisualPresence(place: PlaceResult): AuditCheck[] {
  const checks: AuditCheck[] = []
  const photoCount = place.photos?.length ?? 0

  checks.push({
    category: 'Presenca Visual',
    name: 'Fotos do Perfil',
    passed: photoCount >= 1,
    severity: 'critical',
    message: photoCount === 0
      ? 'Nenhuma foto no perfil — negocios com fotos recebem 42% mais solicitacoes de rota'
      : `${photoCount} foto${photoCount > 1 ? 's' : ''} encontrada${photoCount > 1 ? 's' : ''}`,
    points: 10,
  })

  checks.push({
    category: 'Presenca Visual',
    name: 'Quantidade de Fotos',
    passed: photoCount >= 10,
    severity: 'warning',
    message: photoCount >= 10
      ? `Otimo! ${photoCount} fotos no perfil — boa variedade visual`
      : `Apenas ${photoCount} foto${photoCount !== 1 ? 's' : ''} — o ideal e ter pelo menos 10 fotos mostrando seu negocio`,
    points: 8,
  })

  checks.push({
    category: 'Presenca Visual',
    name: 'Variedade de Fotos',
    passed: photoCount >= 25,
    severity: 'info',
    message: photoCount >= 25
      ? `Excelente! ${photoCount} fotos — negocios com 25+ fotos se destacam nas buscas`
      : `${photoCount} fotos — o Google recomenda 25+ fotos para destacar seu perfil nos resultados`,
    points: 5,
  })

  return checks
}

function checkReputation(place: PlaceResult): AuditCheck[] {
  const checks: AuditCheck[] = []
  const rating = place.rating ?? 0
  const reviewCount = place.user_ratings_total ?? 0

  // Rating
  checks.push({
    category: 'Reputacao Online',
    name: 'Nota de Avaliacoes',
    passed: rating >= 4.0,
    severity: 'critical',
    message: rating === 0
      ? 'Sem avaliacoes ainda — peca para seus clientes avaliarem voce no Google'
      : rating >= 4.5
        ? `Excelente! Nota ${rating.toFixed(1)} estrelas`
        : rating >= 4.0
          ? `Boa nota: ${rating.toFixed(1)} estrelas — continue assim`
          : `Nota ${rating.toFixed(1)} estrelas — abaixo de 4.0 pode afastar clientes`,
    points: 12,
  })

  // Review count minimum
  checks.push({
    category: 'Reputacao Online',
    name: 'Quantidade de Avaliacoes',
    passed: reviewCount >= 10,
    severity: 'critical',
    message: reviewCount === 0
      ? 'Nenhuma avaliacao — negocios com avaliacoes aparecem mais nas buscas'
      : reviewCount < 10
        ? `Apenas ${reviewCount} avaliacoe${reviewCount !== 1 ? 's' : ''} — o ideal e ter pelo menos 10`
        : `${reviewCount} avaliacoes — boa quantidade`,
    points: 10,
  })

  // Review volume
  checks.push({
    category: 'Reputacao Online',
    name: 'Volume de Avaliacoes',
    passed: reviewCount >= 50,
    severity: 'warning',
    message: reviewCount >= 50
      ? `Otimo! ${reviewCount} avaliacoes — forte prova social`
      : `${reviewCount} avaliacoes — negocios com 50+ avaliacoes geram mais confianca`,
    points: 7,
  })

  // Recent reviews (within 90 days)
  const now = Date.now() / 1000
  const ninetyDaysAgo = now - (90 * 24 * 60 * 60)
  const hasRecentReview = place.reviews?.some(r => r.time > ninetyDaysAgo) ?? false
  checks.push({
    category: 'Reputacao Online',
    name: 'Avaliacoes Recentes',
    passed: hasRecentReview,
    severity: 'warning',
    message: hasRecentReview
      ? 'Avaliacoes recentes encontradas (ultimos 90 dias) — perfil ativo'
      : 'Sem avaliacoes recentes nos ultimos 90 dias — perfis ativos aparecem mais',
    points: 5,
  })

  return checks
}

async function checkOnlinePresence(place: PlaceResult): Promise<AuditCheck[]> {
  const checks: AuditCheck[] = []

  // Website registered
  checks.push({
    category: 'Presenca Digital',
    name: 'Site Cadastrado',
    passed: !!place.website,
    severity: 'critical',
    message: place.website
      ? `Site cadastrado: ${place.website}`
      : 'Sem site cadastrado no perfil — voce esta perdendo clientes que querem saber mais',
    points: 10,
  })

  // Website working
  if (place.website) {
    let siteWorks = false
    let usesHttps = false
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 5000)
      const res = await fetch(place.website, {
        method: 'HEAD',
        signal: controller.signal,
        redirect: 'follow',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WebAuditBot/1.0)' },
      })
      clearTimeout(timeout)
      siteWorks = res.ok
      usesHttps = res.url.startsWith('https://')
    } catch { /* site unreachable */ }

    checks.push({
      category: 'Presenca Digital',
      name: 'Site Funcionando',
      passed: siteWorks,
      severity: 'warning',
      message: siteWorks
        ? 'Site esta funcionando e acessivel'
        : 'Site cadastrado nao esta funcionando — clientes vao ver uma pagina de erro',
      points: 8,
    })

    checks.push({
      category: 'Presenca Digital',
      name: 'Site com HTTPS',
      passed: usesHttps,
      severity: 'warning',
      message: usesHttps
        ? 'Site usa conexao segura (HTTPS)'
        : 'Site nao usa HTTPS — navegadores vao avisar que o site e inseguro',
      points: 5,
    })
  }

  // Google Maps link
  checks.push({
    category: 'Presenca Digital',
    name: 'Link do Google Maps',
    passed: !!place.url,
    severity: 'info',
    message: place.url
      ? 'Perfil acessivel no Google Maps'
      : 'Link do Google Maps nao encontrado',
    points: 3,
  })

  return checks
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { businessName, city, mapsUrl } = body

    if (!mapsUrl && (!businessName || !city)) {
      return NextResponse.json(
        { error: 'Informe o nome do negocio e cidade, ou o link do Google Maps' },
        { status: 400 }
      )
    }

    const startTime = Date.now()

    let placeId: string
    let searchQuery: string
    try {
      const resolved = await resolvePlace(body)
      placeId = resolved.placeId
      searchQuery = resolved.searchQuery
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Negocio nao encontrado'
      return NextResponse.json({ error: message }, { status: 422 })
    }

    let place: PlaceResult
    try {
      place = await getPlaceDetails(placeId)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao buscar detalhes'
      return NextResponse.json({ error: message }, { status: 422 })
    }

    const auditTime = Date.now() - startTime

    const allChecks: AuditCheck[] = [
      ...checkProfileCompleteness(place),
      ...checkVisualPresence(place),
      ...checkReputation(place),
      ...await checkOnlinePresence(place),
    ]

    const totalPoints = allChecks.reduce((sum, c) => sum + c.points, 0)
    const earnedPoints = allChecks.filter(c => c.passed).reduce((sum, c) => sum + c.points, 0)
    const score = Math.round((earnedPoints / totalPoints) * 100)

    const categories = allChecks.reduce((acc, check) => {
      if (!acc[check.category]) acc[check.category] = []
      acc[check.category].push(check)
      return acc
    }, {} as Record<string, AuditCheck[]>)

    const passed = allChecks.filter(c => c.passed).length
    const failed = allChecks.filter(c => !c.passed).length
    const critical = allChecks.filter(c => !c.passed && c.severity === 'critical').length

    return NextResponse.json({
      businessName: place.name || businessName || searchQuery,
      address: place.formatted_address || '',
      mapsUrl: place.url || '',
      rating: place.rating || 0,
      reviewCount: place.user_ratings_total || 0,
      photoCount: place.photos?.length || 0,
      website: place.website || '',
      score,
      auditTime,
      summary: { total: allChecks.length, passed, failed, critical },
      categories,
      checks: allChecks,
    })
  } catch (err: unknown) {
    console.error('Erro na auditoria GBP:', err)
    return NextResponse.json(
      { error: 'Ocorreu um erro inesperado durante a auditoria' },
      { status: 500 }
    )
  }
}
