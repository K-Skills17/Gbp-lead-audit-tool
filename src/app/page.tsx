'use client'

import { useState } from 'react'
import Image from 'next/image'
import { trackAuditSubmit } from '@/lib/analytics'

export default function Home() {
  const [businessName, setBusinessName] = useState('')
  const [city, setCity] = useState('')
  const [mapsUrl, setMapsUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [useUrl, setUseUrl] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (useUrl ? !mapsUrl.trim() : (!businessName.trim() || !city.trim())) return

    setLoading(true)
    setError('')
    trackAuditSubmit(useUrl ? mapsUrl.trim() : `${businessName.trim()} - ${city.trim()}`)

    try {
      const body = useUrl
        ? { mapsUrl: mapsUrl.trim() }
        : { businessName: businessName.trim(), city: city.trim() }

      const res = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Algo deu errado')
        setLoading(false)
        return
      }

      sessionStorage.setItem('auditResult', JSON.stringify(data))
      const encodedName = encodeURIComponent(data.businessName || businessName.trim())
      window.location.href = `/report?business=${encodedName}`
    } catch {
      setError('Erro de conexao. Verifique sua internet e tente novamente.')
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen">
      <div className="gradient-bg text-[#1A1A1A]">
        <div className="max-w-4xl mx-auto px-4 py-20 text-center">
          <div className="mb-10">
            <Image src="/lk-logo.png" alt="LK Digital" width={180} height={60} className="mx-auto" priority />
          </div>

          <div className="inline-flex items-center gap-2 bg-[#C4A265]/10 rounded-full px-4 py-1.5 text-sm mb-8 border border-[#C4A265]/20">
            <span className="w-2 h-2 bg-[#C4A265] rounded-full animate-pulse" />
            <span className="text-[#6B6B6B]">Auditoria gratuita e instantanea — sem cadastro</span>
          </div>

          <h1 className="text-4xl md:text-6xl font-bold mb-6 leading-tight">
            Seu Google Meu Negocio
            <span className="block gradient-accent bg-clip-text text-transparent">
              Esta Perdendo Clientes?
            </span>
          </h1>

          <p className="text-lg md:text-xl text-[#6B6B6B] mb-12 max-w-2xl mx-auto">
            Receba uma auditoria gratuita e instantanea do seu perfil no Google.
            Verificamos completude, avaliacoes, fotos e presenca digital — em segundos.
          </p>

          <form onSubmit={handleSubmit} className="max-w-2xl mx-auto">
            {/* Toggle between name+city and Maps URL */}
            <div className="flex justify-center gap-4 mb-6">
              <button
                type="button"
                onClick={() => setUseUrl(false)}
                className={`text-sm font-medium px-4 py-2 rounded-lg transition-all ${!useUrl ? 'bg-[#C4A265]/20 text-[#1A1A1A] border border-[#C4A265]/40' : 'text-[#6B6B6B] hover:text-[#1A1A1A]'}`}
              >
                Nome + Cidade
              </button>
              <button
                type="button"
                onClick={() => setUseUrl(true)}
                className={`text-sm font-medium px-4 py-2 rounded-lg transition-all ${useUrl ? 'bg-[#C4A265]/20 text-[#1A1A1A] border border-[#C4A265]/40' : 'text-[#6B6B6B] hover:text-[#1A1A1A]'}`}
              >
                Link do Google Maps
              </button>
            </div>

            {useUrl ? (
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex-1 relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#999999]">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </div>
                  <input
                    type="text"
                    value={mapsUrl}
                    onChange={(e) => setMapsUrl(e.target.value)}
                    placeholder="Cole o link do Google Maps do negocio"
                    className="w-full pl-12 pr-4 py-4 rounded-xl bg-white text-[#1A1A1A] text-lg placeholder:text-[#999999] focus:outline-none focus:ring-2 focus:ring-[#C4A265]/50 border border-[#E8E4DC] shadow-sm"
                    disabled={loading}
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading || !mapsUrl.trim()}
                  className="gradient-accent text-[#1a1a1a] px-8 py-4 rounded-xl text-lg font-semibold hover:opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl hover:-translate-y-[1px] whitespace-nowrap"
                >
                  {loading ? (
                    <span className="flex items-center justify-center gap-2">
                      <svg className="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Analisando...
                    </span>
                  ) : 'Auditar Perfil'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1 relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#999999]">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                      </svg>
                    </div>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Nome do negocio (ex: Clinica Sorriso)"
                      className="w-full pl-12 pr-4 py-4 rounded-xl bg-white text-[#1A1A1A] text-lg placeholder:text-[#999999] focus:outline-none focus:ring-2 focus:ring-[#C4A265]/50 border border-[#E8E4DC] shadow-sm"
                      disabled={loading}
                    />
                  </div>
                  <div className="flex-1 relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#999999]">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    </div>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Cidade (ex: Sao Paulo, SP)"
                      className="w-full pl-12 pr-4 py-4 rounded-xl bg-white text-[#1A1A1A] text-lg placeholder:text-[#999999] focus:outline-none focus:ring-2 focus:ring-[#C4A265]/50 border border-[#E8E4DC] shadow-sm"
                      disabled={loading}
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading || !businessName.trim() || !city.trim()}
                  className="w-full gradient-accent text-[#1a1a1a] px-8 py-4 rounded-xl text-lg font-semibold hover:opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl hover:-translate-y-[1px]"
                >
                  {loading ? (
                    <span className="flex items-center justify-center gap-2">
                      <svg className="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Analisando...
                    </span>
                  ) : 'Auditar Meu Perfil no Google'}
                </button>
              </div>
            )}

            {error && (
              <div className="mt-4 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-red-600 text-sm">
                {error}
              </div>
            )}
          </form>

          <p className="mt-6 text-sm text-[#999999]">
            Leva de 5 a 10 segundos. Verificamos completude do perfil, avaliacoes, fotos e presenca online.
          </p>
        </div>
      </div>

      <section className="py-20 px-4 bg-[#FAFAF8]">
        <div className="max-w-5xl mx-auto">
          <div className="flex justify-center mb-4">
            <div className="w-6 h-px bg-[#C4A265]" />
          </div>
          <h2 className="text-3xl font-bold text-center text-[#1A1A1A] mb-4">O Que Verificamos</h2>
          <p className="text-center text-[#6B6B6B] mb-12 max-w-2xl mx-auto">
            Nossa auditoria cobre os fatores mais importantes que determinam se seu perfil no Google atrai ou afasta clientes.
          </p>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              { icon: '📋', title: 'Completude do Perfil', desc: 'Nome, descricao, telefone, endereco, horario de funcionamento e categoria do negocio.' },
              { icon: '📸', title: 'Presenca Visual', desc: 'Quantidade e qualidade de fotos do seu negocio no Google.' },
              { icon: '⭐', title: 'Reputacao Online', desc: 'Nota media, quantidade de avaliacoes e avaliacoes recentes dos clientes.' },
              { icon: '🌐', title: 'Presenca Digital', desc: 'Se o site esta cadastrado, funcionando e seguro com HTTPS.' },
              { icon: '📍', title: 'Localizacao', desc: 'Endereco completo e coordenadas no Google Maps para clientes encontrarem voce.' },
              { icon: '🔍', title: 'Visibilidade', desc: 'Categorias corretas e status de funcionamento para aparecer nas buscas certas.' },
            ].map((item) => (
              <div key={item.title} className="bg-white rounded-xl p-6 border border-[#E8E4DC] shadow-sm hover:border-[#C4A265]/40 transition-all hover:-translate-y-[1px] hover:shadow-md">
                <div className="text-2xl mb-3">{item.icon}</div>
                <h3 className="font-semibold text-[#1A1A1A] mb-2">{item.title}</h3>
                <p className="text-sm text-[#6B6B6B]">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-[#E8E4DC] py-8 px-4 bg-[#FAFAF8]">
        <div className="max-w-5xl mx-auto text-center text-sm text-[#999999]">
          <p>LK Digital — Ferramenta Gratuita de Auditoria do Google Meu Negocio</p>
        </div>
      </footer>
    </main>
  )
}
