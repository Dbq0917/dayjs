import moment from 'moment-timezone'
import dayjs from '../../src'
import utc from '../../src/plugin/utc'
import timezone from '../../src/plugin/timezone'
import quarterOfYear from '../../src/plugin/quarterOfYear'
import duration from '../../src/plugin/duration'
import objectSupport from '../../src/plugin/objectSupport'
import '../../src/locale/fr'

dayjs.extend(utc)
dayjs.extend(timezone)
dayjs.extend(quarterOfYear)
dayjs.extend(duration)
dayjs.extend(objectSupport)

const NEW_YORK = 'America/New_York'
const LONDON = 'Europe/London'
const PARIS = 'Europe/Paris'
const SYDNEY = 'Australia/Sydney'

const matchMoment = (actual, expected) => {
  expect(actual.format()).toBe(expected.format())
  expect(actual.valueOf()).toBe(expected.valueOf())
  expect(actual.utcOffset()).toBe(expected.utcOffset())
}

describe('zoned calendar units', () => {
  const cases = [
    ['2021-03-12 19:00', NEW_YORK, 1, 'week'],
    ['2021-03-12 19:00', NEW_YORK, 1, 'month'],
    ['2021-03-12 19:00', NEW_YORK, 1, 'year'],
    ['2021-11-08 12:00', NEW_YORK, -1, 'day'],
    ['2021-03-27 12:00', LONDON, 1, 'day'],
    ['2021-10-28 00:00', PARIS, 1, 'day'],
    ['2023-10-28 00:00', PARIS, 1, 'month'],
    ['2023-04-01 08:00', SYDNEY, 1, 'month'],
    ['2023-09-30 08:00', SYDNEY, 1, 'month']
  ]

  cases.forEach(([input, zone, amount, unit]) => {
    it(`${amount} ${unit} keeps the wall clock and re-resolves ${zone}`, () => {
      const actual = dayjs.tz(input, zone).add(amount, unit)
      const expected = moment.tz(input, zone).add(amount, unit)
      matchMoment(actual, expected)
      expect(dayjs.tz(actual.format('YYYY-MM-DD HH:mm:ss.SSS'), zone).valueOf())
        .toBe(actual.valueOf())
    })
  })

  it('adds exact hours as elapsed time and reports the new offset', () => {
    const shifted = dayjs.tz('2021-03-14 01:00', NEW_YORK).add(2, 'hour')
    expect(shifted.format()).toBe('2021-03-14T04:00:00-04:00')
    expect(shifted.valueOf()).toBe(Date.UTC(2021, 2, 14, 8))
  })

  it('re-resolves setters and startOf across transitions', () => {
    const londonSet = dayjs.tz('2021-10-20 12:00', LONDON).date(31)
    expect(londonSet.utcOffset()).toBe(0)
    expect(londonSet.format()).toBe('2021-10-31T12:00:00Z')
    expect(londonSet.format('YYYY-MM-DDTHH:mm:ssZ'))
      .toBe('2021-10-31T12:00:00+00:00')
    expect(dayjs.tz('2021-03-14 12:00', NEW_YORK).month(3).format())
      .toBe('2021-04-14T12:00:00-04:00')
    expect(dayjs.tz('2023-10-30 12:00', PARIS).startOf('week').format())
      .toBe('2023-10-29T00:00:00+02:00')
    expect(dayjs.tz('2012-03-11 12:00', NEW_YORK).startOf('day').format())
      .toBe('2012-03-11T00:00:00-05:00')
  })

  it('supports quarter, duration and object values through the zoned add chain', () => {
    expect(dayjs.tz('2021-01-15 12:00', NEW_YORK).add(1, 'quarter').format())
      .toBe('2021-04-15T12:00:00-04:00')
    expect(dayjs.tz('2021-03-13 12:00', NEW_YORK)
      .add(dayjs.duration({ days: 1, hours: 1 })).format())
      .toBe('2021-03-14T13:00:00-04:00')
    expect(dayjs.tz('2021-02-14 12:00', NEW_YORK).add({ months: 1 }).format())
      .toBe('2021-03-14T12:00:00-04:00')
    expect(dayjs.tz('2021-03-13 12:00', NEW_YORK).add({ days: 1 }).format())
      .toBe('2021-03-14T12:00:00-04:00')
  })

  it('keeps zone and locale on invalid zoned arithmetic results', () => {
    const french = dayjs.tz('2024-01-15', PARIS).locale('fr')
    expect(french.$L).toBe('fr')

    const invalidUnits = ['day', 'week', 'month', 'year', 'hour', 'minute', 'second', 'millisecond']
    invalidUnits.forEach((unit) => {
      const result = french.add(NaN, unit)
      expect(result.isValid()).toBe(false)
      expect(result.$x.$timezone).toBe(PARIS)
      expect(result.$L).toBe('fr')
    })

    expect(french.set('date', NaN).$x.$timezone).toBe(PARIS)
    expect(dayjs.tz('invalid', PARIS).startOf('day').$x.$timezone).toBe(PARIS)
  })
})

describe('plugins installed before the timezone plugin', () => {
  const loadFreshDayjs = () => {
    jest.resetModules()
    const freshDayjs = require('../../src').default // eslint-disable-line global-require
    const freshUtc = require('../../src/plugin/utc').default // eslint-disable-line global-require
    const freshQuarter = require('../../src/plugin/quarterOfYear').default // eslint-disable-line global-require
    const freshDuration = require('../../src/plugin/duration').default // eslint-disable-line global-require
    const freshObjectSupport = require('../../src/plugin/objectSupport').default // eslint-disable-line global-require
    const freshTimezone = require('../../src/plugin/timezone').default // eslint-disable-line global-require

    freshDayjs.extend(freshQuarter)
    freshDayjs.extend(freshDuration)
    freshDayjs.extend(freshObjectSupport)
    freshDayjs.extend(freshUtc)
    freshDayjs.extend(freshTimezone)
    return freshDayjs
  }

  it('hands quarters, durations and objects through the previous add chain', () => {
    const freshDayjs = loadFreshDayjs()

    expect(freshDayjs.tz('2021-01-15 12:00', NEW_YORK).add(1, 'quarter').format())
      .toBe('2021-04-15T12:00:00-04:00')
    expect(freshDayjs.tz('2021-03-13 12:00', NEW_YORK).add({ days: 1 }).format())
      .toBe('2021-03-14T12:00:00-04:00')
    expect(freshDayjs.tz('2021-03-13 12:00', NEW_YORK)
      .add(freshDayjs.duration({ days: 1 })).format())
      .toBe('2021-03-14T12:00:00-04:00')
  })
})
