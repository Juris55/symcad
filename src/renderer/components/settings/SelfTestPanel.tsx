import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, PlayCircle, XCircle } from 'lucide-react'
import { runSelfTestsAsync, SELF_TEST_COUNT, type SelfTestResult } from '../../features/selfTest/suite'
import { selfTestText } from '../../i18n/selfTest'
import { selfTestName } from '../../i18n/selfTestNames'
import { selfTestDetail } from '../../i18n/selfTestDetails'

export default function SelfTestPanel({ onNotify }: { onNotify: (message: string) => void }) {
  const { i18n } = useTranslation()
  const text = selfTestText(i18n.language)
  // Case names and details come from the suite in Latvian; show them in the
  // chosen language, with the measured numbers kept.
  const nameOf = (result: SelfTestResult) => selfTestName(i18n.language, result.name)
  const detailOf = (result: SelfTestResult) => selfTestDetail(i18n.language, result.detail)
  const [results, setResults] = useState<SelfTestResult[]>([])
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [onlyFailures, setOnlyFailures] = useState(false)
  const [copied, setCopied] = useState(false)

  const run = async () => {
    setRunning(true)
    setResults([])
    setProgress(0)
    const collected: SelfTestResult[] = []
    await runSelfTestsAsync((result, index, total) => {
      collected.push(result)
      setResults([...collected])
      setProgress(Math.round(((index + 1) / total) * 100))
    })
    setRunning(false)
  }

  const failed = results.filter((result) => !result.ok).length
  const shown = onlyFailures ? results.filter((result) => !result.ok) : results
  const groups = [...new Set(shown.map((result) => result.group))]

  const copy = async () => {
    const lines = results.map((result) => `${result.ok ? 'OK  ' : 'FAIL'} [${text.groups[result.group] ?? result.group}] ${nameOf(result)} — ${detailOf(result)}`)
    const raw = results.filter((result) => result.ok).map((result) => `${result.name}: ${result.detail}`)
    const summary = `${results.length - failed}/${results.length} ${text.passed}`
    try {
      await navigator.clipboard.writeText([...lines, '', summary, '', ...raw].join('\n'))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      onNotify(text.copyFailed)
    }
  }

  return (
    <div className="selftest-panel">
      <p className="selftest-intro">{text.intro}</p>

      <div className="selftest-actions">
        <button type="button" className="selftest-run" onClick={() => void run()} disabled={running}>
          <PlayCircle size={16} /> {running ? `${text.running} ${progress}%` : results.length ? text.again : text.run}
        </button>
        <span className="selftest-summary">
          {results.length === 0 && !running ? text.idle.replace('{{count}}', String(SELF_TEST_COUNT)) : null}
          {results.length > 0 ? (
            <>
              <strong>{results.length - failed}/{results.length}</strong> {text.passed}
              {failed > 0 ? <> · <span className="selftest-bad">{failed} {text.failed}</span></> : null}
            </>
          ) : null}
        </span>
        {results.length > 0 ? (
          <div className="selftest-tools">
            <label className="selftest-filter">
              <input type="checkbox" checked={onlyFailures} onChange={(event) => setOnlyFailures(event.currentTarget.checked)} />
              {text.onlyFailed}
            </label>
            <button type="button" className="selftest-copy" onClick={() => void copy()}>{copied ? text.copied : text.copy}</button>
          </div>
        ) : null}
      </div>

      {running ? <div className="selftest-progress"><i style={{ width: `${progress}%` }} /></div> : null}

      {groups.map((group) => (
        <section key={group} className="selftest-group">
          <h4>{text.groups[group] ?? group} <small>{shown.filter((result) => result.group === group).filter((result) => !result.ok).length || ''}</small></h4>
          {shown.filter((result) => result.group === group).map((result) => (
            <div key={`${result.group}-${result.name}`} className={`selftest-row ${result.ok ? 'ok' : 'bad'}`}>
              {result.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
              <span className="selftest-name">{nameOf(result)}</span>
              <span className="selftest-detail" title={result.detail}>{detailOf(result)}</span>
              <span className="selftest-time">{result.ms.toFixed(0)} ms</span>
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
