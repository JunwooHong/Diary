import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, formatDay, type Entry, type Story } from '../api'
import { useAuth } from '../auth'
import Avatar from '../avatar/AvatarView'
import { moodOf } from '../avatar/options'
import { useBlink, useSpeech } from '../avatar/useTalking'
import AppBar from '../components/AppBar'
import EntryCard from '../components/EntryCard'
import { PlayIcon, StopIcon } from '../components/Icons'

/** 按句号、问号、感叹号切句，太短的句子并到前一句。 */
function splitSentences(text: string) {
  const raw = text.match(/[^。！？!?]+[。！？!?]*/g) ?? [text]
  const out: string[] = []
  for (const s of raw.map((x) => x.trim()).filter(Boolean)) {
    if (out.length && s.length < 6) out[out.length - 1] += s
    else out.push(s)
  }
  return out
}

export default function DayPage() {
  const { day = '' } = useParams()
  const { user } = useAuth()
  const [entries, setEntries] = useState<Entry[]>([])
  const [story, setStory] = useState<Story | null>(null)
  const [loadingStory, setLoadingStory] = useState(false)
  const [error, setError] = useState('')
  const [current, setCurrent] = useState<number | null>(null)
  const cancelRef = useRef<(() => void) | null>(null)
  const blink = useBlink()
  const tts = useSpeech()

  useEffect(() => { api.day(day).then(setEntries).catch((e) => setError(e.message)) }, [day])

  const sentences = story ? splitSentences(story.text) : []
  const mood = story?.mood ?? entries.at(-1)?.mood ?? 'calm'
  const playing = current !== null

  async function getStory() {
    setLoadingStory(true); setError('')
    try {
      const s = await api.story(day)
      setStory(s)
      return s
    } catch (e) { setError((e as Error).message); return null } finally { setLoadingStory(false) }
  }

  function stop() {
    cancelRef.current?.()
    cancelRef.current = null
    tts.stop()
    setCurrent(null)
  }

  async function play() {
    const s = story ?? (await getStory())
    if (!s?.text) return
    const list = splitSentences(s.text)
    if (!tts.supported) { setCurrent(0); return } // 不能朗读时，只显示文字
    cancelRef.current = tts.speakSentences(list, setCurrent, () => { cancelRef.current = null; setCurrent(null) })
  }

  // 日记被修改后，讲述稿需要重新获取
  function onEntryChange(updated: Entry) {
    setEntries((p) => p.map((x) => (x.id === updated.id ? updated : x)))
    setStory(null)
  }

  useEffect(() => () => cancelRef.current?.(), [])

  const bubble = playing ? sentences[current!] : null
  const shortDay = `${Number(day.slice(5, 7))}月${Number(day.slice(8))}日`
  const hasDone = entries.some((e) => e.status === 'done')

  return (
    <>
      <AppBar title={formatDay(day)} back="/journal" />
      <section className="hero">
        <div className="hero-inner">
          <Avatar config={user?.avatar} mood={mood} mouthOpen={tts.open} blink={blink} size={190}
            className={playing ? 'avatar-big talking' : 'avatar-big'} />
          <div className={`bubble ${playing ? 'show' : ''}`} aria-live="polite">
            {bubble ?? (hasDone ? `想听我讲讲${shortDay}那天发生了什么吗？` : entries.length ? '那天的录音还在整理中，等我一下…' : '这一天没有日记。')}
          </div>
          {playing && <div className="dots">{sentences.map((_, i) => <span key={i} className={i <= current! ? 'on' : ''} />)}</div>}
        </div>
      </section>

      <main className="container stack-lg">
        {hasDone && (
          <div className="center-col">
            {!playing ? (
              <button className="primary big-button" onClick={play} disabled={loadingStory}>
                <PlayIcon /> {loadingStory ? '我想一想怎么讲…' : '听我讲这一天'}
              </button>
            ) : (
              <button className="big-button outline" onClick={stop}><StopIcon /> 先停一下</button>
            )}
            {!tts.supported && <p className="muted small">这个浏览器不能朗读，我把要说的话写在气泡里了。</p>}
            {story && !story.ready && <p className="muted small">还有录音在整理中，稍后再听会更完整。</p>}
          </div>
        )}
        {error && <p className="error">{error}</p>}

        {story?.text && !playing && (
          <details className="card story-text">
            <summary>看文字版</summary>
            <p>{story.text}</p>
          </details>
        )}

        {entries.length > 0 && (
          <section className="stack">
            <h2 className="section-title">那天的原声 · {entries.length} 段</h2>
            {entries.map((e) => (
              <EntryCard key={e.id} entry={e} onChange={onEntryChange}
                onDelete={(id) => { setEntries((p) => p.filter((x) => x.id !== id)); setStory(null) }} />
            ))}
          </section>
        )}
        {entries.length > 0 && <p className="muted small center-text">心情：{moodOf(mood).emoji} {moodOf(mood).label}</p>}
      </main>
    </>
  )
}
