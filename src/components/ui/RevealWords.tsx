import type { CSSProperties } from 'react'

interface RevealWordsProps {
  /** Text to animate. "\n" starts a new line. */
  text: string
  /** ms before the first word starts */
  delay?: number
  /** ms between words */
  stagger?: number
  /** ms each word takes */
  duration?: number
  /** starting offset, any CSS length */
  distance?: string
}

/**
 * Word-by-word entrance (pattern from the Flowstate reference).
 * Visual words are aria-hidden; a screen-reader-only copy carries the real text.
 * Timing lives in CSS (see .word), so prefers-reduced-motion disables it cleanly.
 */
export function RevealWords({ text, delay = 0, stagger = 85, duration = 720, distance = '1.6rem' }: RevealWordsProps) {
  let i = 0
  return (
    <>
      <span className="sr-only">{text.replace(/\n/g, ' ')}</span>
      <span aria-hidden="true">
        {text.split('\n').map((line, li) => (
          <span key={li} className="block">
            {line.split(/\s+/).filter(Boolean).map((word, wi, arr) => {
              const style = { '--d': `${delay + i++ * stagger}ms`, '--dur': `${duration}ms`, '--y': distance } as CSSProperties
              return (
                <span key={wi}>
                  <span className="word" style={style}>{word}</span>
                  {wi < arr.length - 1 ? ' ' : null}
                </span>
              )
            })}
          </span>
        ))}
      </span>
    </>
  )
}
