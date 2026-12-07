import dayjs from '../src'
import Utils from '../src/utils'
import '../src/locale/zh-cn'
import '../src/locale/ru'
import {
  compileFormat,
  renderPlan,
  FormatPlanIndex,
  formatPlanIndex
} from '../src/format-plan'

const probe = new Date(2024, 0, 1, 13, 45, 9, 123) // Monday
const mayDay = new Date(2024, 4, 1, 10, 0, 0, 0)

afterEach(() => {
  dayjs.locale('en')
  formatPlanIndex.clear()
})

describe('compiled format plans', () => {
  it('renders the standard tokens exactly like the legacy switch', () => {
    const d = dayjs(probe)
    expect(d.format('YYYY')).toBe('2024')
    expect(d.format('YY')).toBe('24')
    expect(d.format('M')).toBe('1')
    expect(d.format('MM')).toBe('01')
    expect(d.format('MMM')).toBe('Jan') // en has no monthsShort: full name sliced to 3
    expect(d.format('MMMM')).toBe('January')
    expect(d.format('D')).toBe('1')
    expect(d.format('DD')).toBe('01')
    expect(d.format('d')).toBe('1') // Monday is weekday index 1
    expect(d.format('dd')).toBe('Mo') // en has no weekdaysMin: full name sliced to 2
    expect(d.format('ddd')).toBe('Mon')
    expect(d.format('dddd')).toBe('Monday')
    expect(d.format('H')).toBe('13')
    expect(d.format('HH')).toBe('13')
    expect(d.format('h')).toBe('1') // 13h -> 1pm, no leading pad for width 1
    expect(d.format('hh')).toBe('01')
    expect(d.format('a')).toBe('pm')
    expect(d.format('A')).toBe('PM')
    expect(d.format('m')).toBe('45')
    expect(d.format('mm')).toBe('45')
    expect(d.format('s')).toBe('9')
    expect(d.format('ss')).toBe('09')
    expect(d.format('SSS')).toBe('123')
    expect(d.format('YYYY-MM-DD HH:mm:ss')).toBe('2024-01-01 13:45:09')
  })

  it('keeps the quirky scanner semantics for repeated and bracketed text', () => {
    const d = dayjs(probe)
    expect(d.format('Y')).toBe('Y') // a single Y is not a token
    expect(d.format('YYY')).toBe('24Y') // YY + literal Y
    expect(d.format('YYYYY')).toBe('2024Y') // YYYY + literal Y
    expect(d.format('MMMMM')).toBe('January1') // MMMM + M
    expect(d.format('DDD')).toBe('011') // DD + D
    expect(d.format('ddddd')).toBe('Monday1') // dddd + d
    expect(d.format('SS')).toBe('SS') // only SSS is a token
    expect(d.format('SSSS')).toBe('123S') // SSS + literal S
    expect(d.format('[YYYY]')).toBe('YYYY')
    expect(d.format('[hello]')).toBe('hello')
    expect(d.format('[]')).toBe('[]')
    expect(d.format('[')).toBe('[')
    expect(d.format(']')).toBe(']')
    expect(d.format('[xyz')).toBe('[xyz')
    // The first closing bracket ends the group; the inner '[' is content.
    expect(d.format('[a[b]c]')).toBe('a[bc]')
    // Tokens inside brackets are literal text and are not scanned again.
    expect(d.format('YYYY-[MM]-[DD]')).toBe('2024-MM-DD')
    expect(d.format('[日期] YYYY-MM-DD')).toBe('日期 2024-01-01')
  })

  it('produces the same zone strings as Utils.z', () => {
    const d = dayjs(probe)
    expect(d.format('Z')).toBe(Utils.z(d))
    expect(d.format('ZZ')).toBe(Utils.z(d).replace(':', ''))
  })

  it('renders a compiled plan directly', () => {
    const plan = compileFormat('dddd')
    expect(typeof plan[0]).toBe('number')
    expect(renderPlan(plan, dayjs(probe), dayjs(probe).$locale(), 'dddd')).toBe('Monday')
    const literalPlan = compileFormat('[ok]')
    expect(renderPlan(literalPlan, dayjs(probe), dayjs(probe).$locale(), '[ok]')).toBe('ok')
  })

  it('falls back to the full-name slice when a short table is empty', () => {
    dayjs.locale({
      name: 'test-short-fallback',
      weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      months: ['January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'],
      monthsShort: () => ''
    }, null, true)
    const d = dayjs(probe).locale('test-short-fallback')
    expect(d.format('MMM')).toBe('Jan')
  })

  it('covers morning meridiem and millisecond padding widths', () => {
    const morning = dayjs(new Date(2024, 0, 1, 9, 5, 3, 5))
    expect(morning.format('a')).toBe('am')
    expect(morning.format('A')).toBe('AM')
    expect(morning.format('SSS')).toBe('005')
    const midMs = dayjs(new Date(2024, 0, 1, 9, 5, 3, 42))
    expect(midMs.format('SSS')).toBe('042')
    const midnight = dayjs(new Date(2024, 0, 1, 0, 0, 0))
    expect(midnight.format('h')).toBe('12')
    expect(midnight.format('hh')).toBe('12')
    const noon = dayjs(new Date(2024, 0, 1, 12, 0, 0))
    expect(noon.format('h')).toBe('12')
    expect(noon.format('hh')).toBe('12')
  })

  it('renders invalid dates with the locale invalid string', () => {
    expect(dayjs('').format('YYYY-MM-DD')).toBe('Invalid Date')
    dayjs.locale({ name: 'test-invalid', invalidDate: 'bad-date' }, null, true)
    expect(dayjs('').locale('test-invalid').format('YYYY')).toBe('bad-date')
  })

  it('returns an empty string for an unknown opcode', () => {
    const d = dayjs(probe)
    expect(renderPlan([999], d, d.$locale(), 'unknown')).toBe('')
  })
})

describe('zone rendering branches', () => {
  const locale = { weekdays: [], months: [] }
  const fakeInstance = offset => ({
    $y: 2024,
    $M: 0,
    $D: 1,
    $W: 1,
    $H: 0,
    $m: 0,
    $s: 0,
    $ms: 0,
    utcOffset: () => offset
  })

  it('formats signed offsets with padded hours and minutes', () => {
    expect(renderPlan(compileFormat('Z'), fakeInstance(480), locale, 'Z')).toBe('+08:00')
    expect(renderPlan(compileFormat('ZZ'), fakeInstance(480), locale, 'ZZ')).toBe('+0800')
    expect(renderPlan(compileFormat('Z'), fakeInstance(-330), locale, 'Z')).toBe('-05:30')
    expect(renderPlan(compileFormat('ZZ'), fakeInstance(-330), locale, 'ZZ')).toBe('-0530')
    expect(renderPlan(compileFormat('Z'), fakeInstance(600), locale, 'Z')).toBe('+10:00')
    expect(renderPlan(compileFormat('Z'), fakeInstance(0), locale, 'Z')).toBe('+00:00')
    expect(renderPlan(compileFormat('Z'), fakeInstance(-570), locale, 'Z')).toBe('-09:30')
  })

  it('pads short years to four digits', () => {
    const shortYear = Object.assign(fakeInstance(480), { $y: 5 })
    expect(renderPlan(compileFormat('YYYY'), shortYear, locale, 'YYYY')).toBe('0005')
  })
})

describe('locale switching with cached plans', () => {
  it('tracks the current locale for a plan already cached under another locale', () => {
    const fmt = 'dddd MMMM'
    dayjs.locale('en')
    expect(dayjs(probe).format(fmt)).toBe('Monday January')

    dayjs.locale('zh-cn')
    expect(dayjs(probe).format(fmt)).toBe('星期一 一月')
    expect(dayjs(probe).format('dddd')).toBe('星期一')

    dayjs.locale('en')
    expect(dayjs(probe).format(fmt)).toBe('Monday January')
  })

  it('passes the full format string to function-form locale short names', () => {
    dayjs.locale('ru')
    expect(dayjs(probe).format('MMMM')).toBe('январь')
    expect(dayjs(probe).format('D MMMM')).toBe('1 января')
    expect(dayjs(mayDay).format('MMM')).toBe('май')
    expect(dayjs(mayDay).format('D MMM')).toBe('1 мая')
  })
})

describe('FormatPlanIndex', () => {
  it('caches hits and stops admitting new kinds at the capacity', () => {
    const index = new FormatPlanIndex(3)
    const first = index.resolve('YYYY')
    expect(index.size).toBe(1)
    expect(index.resolve('YYYY')).toBe(first)
    index.resolve('MM')
    index.resolve('DD')
    expect(index.size).toBe(3)

    const overflow = index.resolve('HH')
    expect(index.size).toBe(3) // the new batch kind is dropped from the index
    expect(Array.isArray(overflow)).toBe(true) // but the call still gets a plan
    expect(index.stats.admitted).toBe(3)
    expect(index.stats.dropped).toBe(1)
    expect(index.stats.hits).toBe(1)

    index.clear()
    expect(index.size).toBe(0)
    expect(index.stats).toEqual({
      hits: 0, misses: 0, admitted: 0, dropped: 0
    })
  })

  it('is the bounded singleton wired into dayjs', () => {
    expect(dayjs.formatPlans).toBe(formatPlanIndex)
    formatPlanIndex.clear()
    for (let i = 0; i < 5000; i += 1) {
      dayjs(probe).format(`row-${i}-YYYY-MM-DD`)
    }
    expect(formatPlanIndex.size).toBe(formatPlanIndex.limit)
    expect(formatPlanIndex.stats.admitted).toBe(formatPlanIndex.limit)
    expect(formatPlanIndex.stats.dropped).toBeGreaterThan(0)
    // The shared hot format still renders correctly after the flood.
    expect(dayjs(probe).format('YYYY-MM-DD dddd')).toBe('2024-01-01 Monday')
  })
})
