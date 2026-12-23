import { useState } from 'react'
import { matchDigits, matchText, type SearchOptions } from '@hayzo/arabic'
import { useSite } from '../prefs'
import { PlainField, Samples } from '../ui/kit'
import { T } from '../ui/text'

export const code = `import { matchText, DEFAULT_SEARCH } from '@hayzo/arabic'

const { match, ranges } = matchText('احمد', 'أَحْمَد خالد', DEFAULT_SEARCH)
// ranges point into the original string, marks included`

const PEOPLE = [
  ['أَحْمَد خالد', '+20 10 1234 5678'], ['إيمان عبد الرحمن', '+20 11 2345 6789'], ['فاطمة الزهراء', '+966 50 123 4567'], ['مصطفى كمال', '+20 12 3456 7890'],
  ['مؤمن شوقي', '+966 55 987 6543'], ['عبدالله محمد', '+20 10 9876 5432'], ['Ahmed Khaled', '+20 15 5555 0101'],
] as const

function Highlight({ text, ranges }: { text: string; ranges: readonly [number, number][] }) {
  const range = ranges[0]
  if (!range) return <bdi>{text}</bdi>
  return <bdi>{text.slice(0, range[0])}<mark>{text.slice(range[0], range[1])}</mark>{text.slice(range[1])}</bdi>
}

export default function SearchDemo() {
  const { t } = useSite()
  const [query, setQuery] = useState('احمد')
  const [options, setOptions] = useState<SearchOptions>({ hamza: true, alefMaqsura: true, taaMarbuta: true, ignoreSpaces: true })
  const rows = PEOPLE.map(([name, phone]) => ({ name, phone, m: matchText(query, name, options), digits: matchDigits(query, phone), naive: name.toLowerCase().includes(query.toLowerCase()) }))
  const TOGGLES = [['hamza', { ar: 'الهمزة', en: 'Hamza' }], ['alefMaqsura', { ar: 'ى = ي', en: 'ى = ي' }], ['taaMarbuta', { ar: 'ة = ه', en: 'ة = ه' }], ['ignoreSpaces', { ar: 'المسافات', en: 'Spaces' }]] as const
  return (
    <>
      <PlainField type="search" label={{ ar: 'اسم أو هاتف', en: 'Name or phone' }} value={query} onValue={setQuery} dir="auto" />
      <Samples values={['احمد', 'ايمان', 'فاطمه', 'عبد الله', 'مصطفي', '٠١٠', 'khaled']} onPick={setQuery} />
      <div className="hzs-checks" role="group" aria-label={t({ ar: 'ما يُتجاهل', en: 'Tolerance' })}>
        {TOGGLES.map(([k, label]) => <label key={k} className="hzs-check"><input type="checkbox" checked={options[k]} onChange={(e) => setOptions({ ...options, [k]: e.target.checked })} /><T text={label} /></label>)}
      </div>
      <table className="hzs-table">
        <thead><tr><th scope="col"><T text={{ ar: 'السجل', en: 'Record' }} /></th><th scope="col"><T text={{ ar: 'المحرك', en: 'Engine' }} /></th><th scope="col"><code dir="ltr">includes()</code></th></tr></thead>
        <tbody>{rows.map((r) => {
          const hit = r.m.match || r.digits
          return (
            <tr key={r.phone} data-dim={!hit || undefined}>
              <td><Highlight text={r.name} ranges={r.m.match ? r.m.ranges : []} /> <bdi dir="ltr" className="hzs-hint hzs-num" data-verbatim="">{r.phone.replace(/ /g, '\u00a0')}</bdi></td>
              <td>{t(hit ? { ar: 'مطابق', en: 'Match' } : { ar: '—', en: '—' })}</td>
              <td data-wrong={hit !== r.naive || undefined}>{t(r.naive ? { ar: 'مطابق', en: 'Match' } : { ar: '—', en: '—' })}</td>
            </tr>
          )
        })}</tbody>
      </table>
    </>
  )
}
