/**
 * An async iterable of text chunks as an external store. A stream can be read only once, while React may subscribe
 * twice (StrictMode) or remount, so each source has one reader for its whole life, however many components show it.
 */
export interface StreamSnapshot {
  text: string
  status: 'streaming' | 'done' | 'error'
  error: unknown
}

export interface StreamReader {
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => StreamSnapshot
}

const readers = new WeakMap<object, StreamReader>()

/** A `ReadableStream` is not async-iterable in every browser. */
async function* chunksOf(source: AsyncIterable<string> | ReadableStream<string>): AsyncGenerator<string, void, undefined> {
  if (Symbol.asyncIterator in source) {
    yield* source as AsyncIterable<string>
    return
  }
  const reader = source.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      yield value
    }
  } finally {
    reader.releaseLock()
  }
}

export function readerOf(source: AsyncIterable<string> | ReadableStream<string>): StreamReader {
  const known = readers.get(source)
  if (known) return known
  let snapshot: StreamSnapshot = { text: '', status: 'streaming', error: null }
  let started = false
  const listeners = new Set<() => void>()
  const update = (next: Partial<StreamSnapshot>) => {
    snapshot = { ...snapshot, ...next }
    for (const listener of [...listeners]) listener()
  }
  const run = async () => {
    try {
      for await (const chunk of chunksOf(source)) if (chunk) update({ text: snapshot.text + chunk })
      update({ status: 'done' })
    } catch (error) {
      update({ status: 'error', error })
    }
  }
  const reader: StreamReader = {
    subscribe: (listener) => {
      listeners.add(listener)
      if (!started) {
        started = true
        void run()
      }
      return () => void listeners.delete(listener)
    },
    getSnapshot: () => snapshot,
  }
  readers.set(source, reader)
  return reader
}
