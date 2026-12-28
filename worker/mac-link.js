// JavaScript for Automation. No Apple events or permission prompts.
ObjC.import('AppKit')
ObjC.import('ApplicationServices')
ObjC.bindFunction('AXUIElementCopyAttributeValue', ['int', ['id', 'id', 'id*']])
ObjC.bindFunction('AXUIElementCreateApplication', ['id', ['int']])

function get(el, key) {
  const out = Ref()
  if (el && $.AXUIElementCopyAttributeValue(el, $(key), out) === 0) return out[0]
}
function value(el, key) {
  const obj = get(el, key)
  return obj && ObjC.unwrap(obj)
}
function children(el) {
  return value(el, 'AXChildren') || []
}
function role(el) {
  return value(el, 'AXRole')
}

function activePath(window, marker) {
  const editorTitle = 'FIG Editor for Orca'
  const found = []
  let budget = 1800
  function visit(el, depth) {
    if (--budget < 0 || depth > 47) return
    const kind = role(el)
    if (!['AXGroup', 'AXScrollArea', 'AXWebArea', 'AXWindow'].includes(kind)) return
    if (kind === 'AXWebArea') {
      const roots = children(el)
      if (roots.length === 1 && value(roots[0], 'AXDOMIdentifier') === 'app') {
        const toolbar = children(roots[0])[0]
        if (!children(toolbar).some(b => value(b, 'AXDOMIdentifier') === marker)) return
        const frame = get(get(el, 'AXParent'), 'AXParent')
        if (value(frame, 'AXDescription') !== editorTitle) return
        const peers = children(get(frame, 'AXParent'))
        const buttons = peers.filter(node => role(node) === 'AXRadioGroup').flatMap(children)
        if (!buttons.some(b => value(b, 'AXDescription') === editorTitle && value(b, 'AXValue') === 1)) return
        // AXTitle joins two spans with an extra space. Only AXHelp carries the unmodified path.
        const paths = peers.filter(n => role(n) === 'AXGroup').flatMap(children).filter(n =>
          role(n) === 'AXButton' && (ObjC.deepUnwrap(get(n, 'AXDOMClassList')) || []).includes('editor-header-path'))
        if (paths.length === 1) found.push(value(paths[0], 'AXHelp'))
        return
      }
    }
    for (const child of children(el)) visit(child, depth + 1)
  }
  visit(window, 0)
  return budget >= 0 && found.length === 1 ? found[0] : null
}

// Keep a reversible copy in memory only. An unreadable item makes a safe replacement impossible.
function snapshot(pb) {
  const items = $.NSMutableArray.alloc.init
  const current = ObjC.unwrap(pb.pasteboardItems)
  if (!current) return null
  let total = 0
  for (const item of current) {
    const copy = $.NSPasteboardItem.alloc.init
    const types = ObjC.unwrap(item.types)
    if (!types.length) return null
    for (const type of types) {
      const data = item.dataForType(type)
      if (!data || data.isNil() || data.length == null) return null
      total += Number(data.length)
      if (total > 32 * 1024 * 1024 || !copy.setDataForType(data, type)) return null
    }
    items.addObject(copy)
  }
  return items
}

function confirm(message) {
  $.NSFileHandle.fileHandleWithStandardOutput.writeData($(message + '\n').dataUsingEncoding($.NSUTF8StringEncoding))
  const reply = $.NSFileHandle.fileHandleWithStandardInput.availableData
  return ObjC.unwrap($.NSString.alloc.initWithDataEncoding(reply, $.NSUTF8StringEncoding)) === '1'
}

function run([pid, marker, id]) {
  if (pid === 'png') {
    const pb = $.NSPasteboard.generalPasteboard
    const count = pb.changeCount
    const size = Number(marker)
    if (!Number.isInteger(size) || size < 1 || size > 18 * 1024 * 1024) return 'conflict'
    const data = $.NSMutableData.data
    while (data.length < size) {
      const part = $.NSFileHandle.fileHandleWithStandardInput.readDataOfLength(size - data.length)
      if (!part.length) return 'conflict'
      data.appendData(part)
    }
    const prior = snapshot(pb)
    if (!prior || !confirm('ready') || pb.changeCount !== count) return 'conflict'
    return replace(pb, prior, () => pb.setDataForType(data, $.NSPasteboardTypePNG) &&
      data.isEqualToData(pb.dataForType($.NSPasteboardTypePNG)))
  }

  if (!$.AXIsProcessTrusted()) return
  const app = $.NSRunningApplication.runningApplicationWithProcessIdentifier(+pid)
  if (ObjC.unwrap(app.bundleIdentifier) !== 'com.stablyai.orca') return
  const ax = $.AXUIElementCreateApplication(+pid)
  const pb = $.NSPasteboard.generalPasteboard
  const count = pb.changeCount
  // A background webview can publish the new toolbar identifier after the click.
  let path = activePath(get(ax, 'AXMainWindow'), marker)
  for (let attempt = 0; !path && attempt < 3; attempt++) {
    $.NSThread.sleepForTimeInterval(0.12)
    if (pb.changeCount !== count) return
    path = activePath(get(ax, 'AXMainWindow'), marker)
  }
  if (!path) return
  if (!confirm(JSON.stringify(path))) return 'conflict'
  const prior = id && snapshot(pb)
  const current = () => activePath(get(ax, 'AXMainWindow'), marker) === path
  if (!current() || pb.changeCount !== count) return 'conflict'
  if (!id) return 'verified'
  if (!prior) return 'conflict'
  const link = path + '#node=' + id
  return replace(pb, prior, owned => pb.setStringForType($(link), $.NSPasteboardTypeString) &&
    pb.changeCount === owned && ObjC.unwrap(pb.stringForType($.NSPasteboardTypeString)) === link &&
    confirm('check'))
}

function replace(pb, prior, writeAndVerify) {
  const owned = pb.clearContents
  try {
    if (pb.changeCount === owned && writeAndVerify(owned) && pb.changeCount === owned) return 'copied'
  } catch {
    // A disconnected worker cannot approve the final file check.
  }
  if (pb.changeCount !== owned) return 'uncertain'
  const blank = pb.clearContents
  if (pb.changeCount !== blank || (prior.count && !pb.writeObjects(prior))) return 'uncertain'
  return 'conflict'
}
