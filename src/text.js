import { runsAfterTyping } from '@open-pencil/core/text'
import { paragraphStylesAfterEdit } from '@open-pencil/scene-graph/text'

export function textChanges(node, text, caret = text.length, range) {
  const before = node.text
  const limit = Math.min(before.length, text.length)
  let start = 0
  let suffix = 0
  const tail = text.slice(caret)
  if (range && range[0] < range[1] && range[0] <= caret &&
      before.slice(0, range[0]) === text.slice(0, range[0]) && before.slice(range[1]) === tail) {
    start = range[0]
    suffix = tail.length
  } else {
    if (tail && before.endsWith(tail)) suffix = tail.length
    while (start < limit - suffix && before[start] === text[start]) start++
    while (suffix < limit - start && before.at(-suffix - 1) === text.at(-suffix - 1)) suffix++
  }
  return {
    text,
    styleRuns: runsAfterTyping(node.styleRuns, before.length, start, before.length - suffix,
      text.length - start - suffix),
    textParagraphs: paragraphStylesAfterEdit(node.textParagraphs, before, start, before.length - suffix,
      text.slice(start, text.length - suffix))
  }
}

export function textInk(frame, page) {
  const fill = node => node?.fills.find(item => item.visible && item.type === 'SOLID' && item.opacity && item.color.a)
  const canvas = fill(page)
  const surface = fill(frame)
  function composite(paint, channel, bg) {
    if (!paint) return bg
    return bg + (paint.color[channel] - bg) * paint.opacity * paint.color.a
  }
  const [r, g, b] = ['r', 'g', 'b'].map(channel => {
    const c = composite(surface, channel, composite(canvas, channel, 0.96))
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const luminance = r * 0.2126 + g * 0.7152 + b * 0.0722
  return 1.05 / (luminance + 0.05) > (luminance + 0.05) / 0.05 ? 1 : 0
}
