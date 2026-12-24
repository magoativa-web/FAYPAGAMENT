import { useEffect, useState, type ReactNode } from 'react'
import { Input, Select } from './ui'

const UFS: [string, string][] = [
  ['AC', 'Acre'], ['AL', 'Alagoas'], ['AP', 'Amapá'], ['AM', 'Amazonas'], ['BA', 'Bahia'],
  ['CE', 'Ceará'], ['DF', 'Distrito Federal'], ['ES', 'Espírito Santo'], ['GO', 'Goiás'],
  ['MA', 'Maranhão'], ['MT', 'Mato Grosso'], ['MS', 'Mato Grosso do Sul'], ['MG', 'Minas Gerais'],
  ['PA', 'Pará'], ['PB', 'Paraíba'], ['PR', 'Paraná'], ['PE', 'Pernambuco'], ['PI', 'Piauí'],
  ['RJ', 'Rio de Janeiro'], ['RN', 'Rio Grande do Norte'], ['RS', 'Rio Grande do Sul'],
  ['RO', 'Rondônia'], ['RR', 'Roraima'], ['SC', 'Santa Catarina'], ['SP', 'São Paulo'],
  ['SE', 'Sergipe'], ['TO', 'Tocantins'],
]

const citiesCache = new Map<string, string[]>()

async function loadCities(uf: string): Promise<string[]> {
  const cached = citiesCache.get(uf)
  if (cached) return cached
  const response = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`)
  if (!response.ok) throw new Error('Não foi possível carregar as cidades.')
  const data = (await response.json()) as { nome: string }[]
  const names = data.map((item) => item.nome)
  citiesCache.set(uf, names)
  return names
}

/** Separa "Cidade/UF" (formato salvo) em cidade e sigla do estado. */
export function parseCity(value: string): { city: string; uf: string } {
  const match = value.trim().match(/^(.*)\/([A-Za-z]{2})$/)
  if (!match) return { city: '', uf: '' }
  return { city: match[1].trim(), uf: match[2].toUpperCase() }
}

export function CityPicker({ value, onChange }: { value: string; onChange: (value: string) => void }): ReactNode {
  const { city, uf } = parseCity(value)
  const [selectedUf, setSelectedUf] = useState(uf)
  const [cities, setCities] = useState<string[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')

  useEffect(() => {
    if (!selectedUf) {
      setCities([])
      setStatus('idle')
      return
    }
    let active = true
    setStatus('loading')
    loadCities(selectedUf)
      .then((list) => {
        if (!active) return
        setCities(list)
        setStatus('idle')
      })
      .catch(() => {
        if (active) setStatus('error')
      })
    return () => {
      active = false
    }
  }, [selectedUf])

  // Cidade já salva que não está na lista oficial continua aparecendo para não se perder.
  const options = city && !cities.includes(city) ? [city, ...cities] : cities

  return (
    <div className="city-picker">
      <Select
        aria-label="Estado"
        value={selectedUf}
        onChange={(event) => {
          setSelectedUf(event.target.value)
          onChange('')
        }}
      >
        <option value="">UF</option>
        {UFS.map(([sigla, nome]) => (
          <option key={sigla} value={sigla}>{sigla} · {nome}</option>
        ))}
      </Select>
      {status === 'error' ? (
        <Input
          aria-label="Cidade"
          value={city}
          placeholder="Digite a cidade"
          onChange={(event) => onChange(event.target.value ? `${event.target.value}/${selectedUf}` : '')}
        />
      ) : (
        <Select
          aria-label="Cidade"
          value={city}
          disabled={!selectedUf || status === 'loading'}
          onChange={(event) => onChange(event.target.value ? `${event.target.value}/${selectedUf}` : '')}
        >
          <option value="">
            {!selectedUf ? 'Escolha o estado' : status === 'loading' ? 'Carregando cidades...' : 'Selecione a cidade'}
          </option>
          {options.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </Select>
      )}
    </div>
  )
}
