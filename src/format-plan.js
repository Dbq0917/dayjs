// Compiled format-string plans.
//
// A format string is scanned once and turned into a plan of literal
// chunks and token opcodes. The plan remembers the *walk* (which token
// sits where), but never any locale-specific words: month/weekday names
// and meridiem text are resolved while rendering from the instance's
// current locale, so switching region takes effect on the next call even
// for a plan that has already been cached.

const OP = {
  YEAR4: 1,
  YEAR2: 2,
  MONTH: 3,
  MONTH2: 4,
  MONTH_SHORT: 5,
  MONTH_FULL: 6,
  DAY: 7,
  DAY2: 8,
  WEEKDAY: 9,
  WEEKDAY_MIN: 10,
  WEEKDAY_SHORT: 11,
  WEEKDAY_FULL: 12,
  HOUR: 13,
  HOUR2: 14,
  HOUR12: 15,
  HOUR12_2: 16,
  MERIDIEM_LOWER: 17,
  MERIDIEM_UPPER: 18,
  MINUTE: 19,
  MINUTE2: 20,
  SECOND: 21,
  SECOND2: 22,
  MILLISECOND3: 23,
  ZONE: 24,
  ZONE_COMPACT: 25
}

const RUN_OPS = {
  M: [OP.MONTH, OP.MONTH2, OP.MONTH_SHORT, OP.MONTH_FULL],
  D: [OP.DAY, OP.DAY2],
  d: [OP.WEEKDAY, OP.WEEKDAY_MIN, OP.WEEKDAY_SHORT, OP.WEEKDAY_FULL],
  H: [OP.HOUR, OP.HOUR2],
  h: [OP.HOUR12, OP.HOUR12_2],
  m: [OP.MINUTE, OP.MINUTE2],
  s: [OP.SECOND, OP.SECOND2],
  Z: [OP.ZONE, OP.ZONE_COMPACT]
}

const countRun = (format, index, char, max) => {
  let count = 0
  while (count < max && format[index + count] === char) {
    count += 1
  }
  return count
}

// Match the same token alternatives and greedy lengths as
// C.REGEX_FORMAT, minus the bracketed-literal alternative which the
// compiler handles directly.
const tokenAt = (format, index) => {
  const char = format[index]
  if (char === 'Y') {
    if (format[index + 1] === 'Y' && format[index + 2] === 'Y' && format[index + 3] === 'Y') {
      return { op: OP.YEAR4, length: 4 }
    }
    if (format[index + 1] === 'Y') {
      return { op: OP.YEAR2, length: 2 }
    }
    return null
  }
  if (char === 'S') {
    if (format[index + 1] === 'S' && format[index + 2] === 'S') {
      return { op: OP.MILLISECOND3, length: 3 }
    }
    return null
  }
  const runOps = RUN_OPS[char]
  if (runOps) {
    const max = runOps.length
    const count = countRun(format, index, char, max)
    return { op: runOps[count - 1], length: count }
  }
  if (char === 'a') return { op: OP.MERIDIEM_LOWER, length: 1 }
  if (char === 'A') return { op: OP.MERIDIEM_UPPER, length: 1 }
  return null
}

export const compileFormat = (formatStr) => {
  const plan = []
  const { length } = formatStr
  let index = 0
  let literalStart = 0

  const emitLiteral = (end) => {
    if (end > literalStart) {
      plan.push(formatStr.slice(literalStart, end))
    }
  }

  while (index < length) {
    const char = formatStr[index]
    let bracketClose = -1
    if (char === '[') {
      bracketClose = formatStr.indexOf(']', index + 1)
    }
    // A bracket group needs at least one content character, matching
    // /\[([^\]]+)]/; "[]" falls through as ordinary characters.
    if (bracketClose > index + 1) {
      emitLiteral(index)
      plan.push(formatStr.slice(index + 1, bracketClose))
      literalStart = bracketClose + 1
      index = bracketClose + 1
    } else {
      const token = tokenAt(formatStr, index)
      if (token) {
        emitLiteral(index)
        plan.push(token.op)
        if (token.op === OP.ZONE || token.op === OP.ZONE_COMPACT) {
          plan.needsZone = true
        }
        literalStart = index + token.length
        index += token.length
      } else {
        index += 1
      }
    }
  }

  emitLiteral(length)
  return plan
}

const defaultMeridiem = (hour, minute, isLowercase) => {
  const text = hour < 12 ? 'AM' : 'PM'
  return isLowercase ? text.toLowerCase() : text
}

const pad2 = value => (value < 10 ? `0${value}` : `${value}`)

const pad3 = (value) => {
  if (value < 10) return `00${value}`
  if (value < 100) return `0${value}`
  return `${value}`
}

const padYear4 = (value) => {
  const text = String(value)
  return text.length >= 4 ? text : `${'0000'.slice(text.length)}${text}`
}

// Mirror Utils.z without its per-call padding allocations. The offset is
// still read from the instance so DST and timezone changes are honored.
const zoneStrings = (instance) => {
  const offset = instance.utcOffset()
  const sign = offset >= 0 ? '+' : '-'
  const absolute = offset < 0 ? -offset : offset
  const hours = Math.floor(absolute / 60)
  const minutes = absolute % 60
  const hourText = hours < 10 ? `0${hours}` : `${hours}`
  const minuteText = minutes < 10 ? `0${minutes}` : `${minutes}`
  return {
    colon: `${sign}${hourText}:${minuteText}`,
    compact: `${sign}${hourText}${minuteText}`
  }
}

// Exact replacement for the old getShort closure, including locales that
// provide the short-name table as a function of (instance, formatString).
const resolveShort = (arr, index, full, length, instance, formatStr) => {
  if (arr) {
    const picked = arr[index] || arr(instance, formatStr)
    if (picked) return picked
  }
  return full[index].slice(0, length)
}

export const renderPlan = (plan, instance, locale, formatStr) => {
  const {
    $y, $M, $D, $W, $H, $m, $s, $ms
  } = instance
  const zone = plan.needsZone ? zoneStrings(instance) : null
  const { weekdays, months, meridiem } = locale
  const meridiemFunc = meridiem || defaultMeridiem
  let output = ''

  for (let i = 0; i < plan.length; i += 1) {
    const piece = plan[i]
    if (typeof piece === 'string') {
      output += piece
    } else {
      switch (piece) {
        case OP.YEAR4:
          output += padYear4($y)
          break
        case OP.YEAR2:
          output += String($y).slice(-2)
          break
        case OP.MONTH:
          output += String($M + 1)
          break
        case OP.MONTH2:
          output += pad2($M + 1)
          break
        case OP.MONTH_SHORT:
          output += resolveShort(locale.monthsShort, $M, months, 3, instance, formatStr)
          break
        case OP.MONTH_FULL:
          output += resolveShort(months, $M, undefined, undefined, instance, formatStr)
          break
        case OP.DAY:
          output += String($D)
          break
        case OP.DAY2:
          output += pad2($D)
          break
        case OP.WEEKDAY:
          output += String($W)
          break
        case OP.WEEKDAY_MIN:
          output += resolveShort(locale.weekdaysMin, $W, weekdays, 2, instance, formatStr)
          break
        case OP.WEEKDAY_SHORT:
          output += resolveShort(locale.weekdaysShort, $W, weekdays, 3, instance, formatStr)
          break
        case OP.WEEKDAY_FULL:
          output += weekdays[$W]
          break
        case OP.HOUR:
          output += String($H)
          break
        case OP.HOUR2:
          output += pad2($H)
          break
        case OP.HOUR12:
          output += String($H % 12 || 12)
          break
        case OP.HOUR12_2:
          output += pad2($H % 12 || 12)
          break
        case OP.MERIDIEM_LOWER:
          output += meridiemFunc($H, $m, true)
          break
        case OP.MERIDIEM_UPPER:
          output += meridiemFunc($H, $m, false)
          break
        case OP.MINUTE:
          output += String($m)
          break
        case OP.MINUTE2:
          output += pad2($m)
          break
        case OP.SECOND:
          output += String($s)
          break
        case OP.SECOND2:
          output += pad2($s)
          break
        case OP.MILLISECOND3:
          output += pad3($ms)
          break
        case OP.ZONE:
          output += zone.colon
          break
        case OP.ZONE_COMPACT:
          output += zone.compact
          break
        default:
          break
      }
    }
  }

  return output
}

// Maximum number of distinct format strings kept in the index. The table
// is bounded on purpose: reports that build a unique format string per
// row must not be able to grow it without limit.
export const FORMAT_PLAN_LIMIT = 128

export class FormatPlanIndex {
  constructor(limit = FORMAT_PLAN_LIMIT) {
    this.limit = limit
    this.table = new Map()
    this.stats = {
      hits: 0,
      misses: 0,
      admitted: 0,
      dropped: 0
    }
  }

  get size() {
    return this.table.size
  }

  clear() {
    this.table.clear()
    this.stats.hits = 0
    this.stats.misses = 0
    this.stats.admitted = 0
    this.stats.dropped = 0
  }

  // Return the cached plan for a format string, compiling it on first
  // sight. Once the index is at capacity (backpressure), a new kind is
  // not admitted: the freshly compiled plan is returned for this call
  // and the whole incoming batch of new kinds is dropped from the index.
  resolve(formatStr) {
    const cached = this.table.get(formatStr)
    if (cached !== undefined) {
      this.stats.hits += 1
      return cached
    }
    this.stats.misses += 1
    const plan = compileFormat(formatStr)
    if (this.table.size >= this.limit) {
      this.stats.dropped += 1
      return plan
    }
    this.table.set(formatStr, plan)
    this.stats.admitted += 1
    return plan
  }
}

export const formatPlanIndex = new FormatPlanIndex()
