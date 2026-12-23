import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button, buttonClasses, Card, Field, inputClass, PageHeader } from '@/components/ui'
import { useSession } from '@/context/SessionContext'
import { usePlatformData } from '@/context/PlatformDataContext'
import { formatMoneyFull } from '@/lib/format'
import { DEMO_MARKET } from '@/lib/market'
import { MARKET_OPTIONS } from '@/lib/marketplaceDemo'
import {
  ContractError,
  contractBuyerOf,
  contractSupplierOf,
  createPost,
  describeAmount,
  GRADES,
  UNITS,
} from '@/lib/contracts'
import type { ContractGrade, ContractUnit, PostSide } from '@/types'

const today = () => new Date().toISOString().slice(0, 10)

export function PostFormPage() {
  const [params] = useSearchParams()
  const side: PostSide = params.get('side') === 'sell' ? 'sell' : 'buy'
  const { session } = useSession()
  const { addContractPost } = usePlatformData()
  const navigate = useNavigate()
  const owner = side === 'buy' ? contractBuyerOf(session) : contractSupplierOf(session)

  const [crop, setCrop] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState<ContractUnit>('tonne')
  const [grade, setGrade] = useState<ContractGrade>('')
  const [price, setPrice] = useState('')
  const [deliverBy, setDeliverBy] = useState('')
  const [place, setPlace] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  const per = UNITS.find((u) => u.value === unit)!.one
  const total = Number(quantity) * Number(price)

  function submit(e: FormEvent) {
    e.preventDefault()
    try {
      const post = createPost(session, {
        id: `CP-${Date.now().toString().slice(-6)}`,
        side,
        cropId: crop,
        quantity: Number(quantity),
        unit,
        grade,
        pricePerUnit: Number(price),
        currency: DEMO_MARKET.currency,
        deliverBy,
        place,
        note,
        now: new Date().toISOString(),
      })
      addContractPost(post)
      navigate(`/contracts/posts/${post.id}`)
    } catch (err) {
      if (err instanceof ContractError) setError(err.message)
      else throw err
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Link to="/contracts" className={`${buttonClasses('ghost', 'md')} self-start`}>
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Contracts
      </Link>
      <PageHeader
        title={side === 'buy' ? 'Post what you want to buy' : 'Post a harvest to sell'}
        subtitle={
          side === 'buy'
            ? 'Farmers and cooperatives offer to supply part or all of it. Each offer you accept becomes its own contract.'
            : 'Buyers offer to take part or all of it before it’s ready. Each offer you accept becomes its own contract. For produce that’s ready now, list it on the marketplace instead.'
        }
      />

      {!owner ? (
        <Card>
          <p className="text-sm text-ink-700">
            {side === 'buy'
              ? 'Only buyers post what they want to buy.'
              : 'Only farmers and cooperatives post a harvest to sell.'}
          </p>
        </Card>
      ) : (
        <Card className="max-w-2xl">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <p className="text-sm text-ink-600">
              Posting as <span className="font-medium text-ink-800">{owner.name}</span>.
            </p>
            <Field label="Crop">
              <select required className={inputClass} value={crop} onChange={(e) => setCrop(e.target.value)}>
                <option value="">Choose a crop</option>
                {MARKET_OPTIONS.crops.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <Field label="How much">
                <input
                  type="number"
                  inputMode="decimal"
                  required
                  min="0.01"
                  max="1000000"
                  step="any"
                  className={inputClass}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </Field>
              <Field label="Unit">
                <select className={inputClass} value={unit} onChange={(e) => setUnit(e.target.value as ContractUnit)}>
                  {UNITS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Grade">
                <select
                  className={inputClass}
                  value={grade}
                  onChange={(e) => setGrade(e.target.value as ContractGrade)}
                >
                  {GRADES.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={`Price per ${per} (${DEMO_MARKET.currency})`}>
                <input
                  type="number"
                  inputMode="numeric"
                  required
                  min="1"
                  step="any"
                  className={inputClass}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={side === 'buy' ? 'Delivered by' : 'Ready to deliver by'}>
                <input
                  type="date"
                  required
                  min={today()}
                  className={inputClass}
                  value={deliverBy}
                  onChange={(e) => setDeliverBy(e.target.value)}
                />
              </Field>
              <Field label={side === 'buy' ? 'Where to deliver' : 'Where the produce is'}>
                <input
                  required
                  maxLength={150}
                  className={inputClass}
                  placeholder={side === 'buy' ? 'Kigali, Nyabugogo' : 'Kayonza, Kabarondo'}
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Anything else (optional)">
              <textarea
                rows={3}
                maxLength={1000}
                className={inputClass}
                placeholder={side === 'buy' ? 'Packing, variety, how often…' : 'Variety, how it’s packed…'}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            {total > 0 && (
              <p className="text-sm text-ink-700">
                {describeAmount(Number(quantity), unit)} at that price comes to{' '}
                <span className="font-semibold">{formatMoneyFull(Math.round(total), DEMO_MARKET.currency)}</span>.
              </p>
            )}
            {error && (
              <p role="alert" className="text-sm text-status-risk-text">
                {error}
              </p>
            )}
            <Button type="submit" className="self-start">
              Post it
            </Button>
          </form>
        </Card>
      )}
    </div>
  )
}
