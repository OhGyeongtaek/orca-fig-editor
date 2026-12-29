export async function openSession(commitInput) {
  let isPen = false
  const session = await orca.document.session({
    decode(content) {
      // Orca delivers UTF-8 PEN JSON to text editors and FIG to binary editors.
      if (content.kind === 'text') {
        isPen = true
        return new TextEncoder().encode(content.text).buffer
      }
      if (content.kind !== 'bytes') throw Error('Only binary FIG files are supported.')
      return content.bytes
    },
    encode: (bytes) => ({ kind: 'bytes', bytes })
  })
  let revision = 0
  let locked = false
  let pending = Promise.resolve()
  session.onReplace(() => {
    revision++
    pending = Promise.resolve()
  })
  // FIG 직렬화가 끝나기 전에 누른 저장도 최신 편집까지 기다려야 한다.
  orca.on('editor.flush', () => {
    commitInput?.()
    return pending
  })
  return {
    get value() {
      return session.value
    },
    get isPen() {
      return isPen
    },
    get readOnly() {
      return isPen || locked || session.readOnly
    },
    // .pen is always read-only. Locking discards every export scheduled before it.
    lock(next) {
      locked = !!next
      if (locked) {
        revision++
        pending = Promise.resolve()
      }
    },
    onReplace: session.onReplace,
    change(exportFile) {
      if (isPen || locked || session.readOnly) return Promise.reject(Error('Read-only document.'))
      const current = ++revision
      pending = pending
        .catch(() => {})
        .then(async () => {
          if (current !== revision) return
          const bytes = await exportFile()
          if (current !== revision) return
          if (isPen || locked || session.readOnly) throw Error('Read-only document.')
          session.change(bytes)
          await session.flush()
        })
      return pending
    }
  }
}
