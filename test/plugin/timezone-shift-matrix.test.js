import moment from 'moment-timezone'
import dayjs from '../../src'
import utc from '../../src/plugin/utc'
import timezone from '../../src/plugin/timezone'

dayjs.extend(utc)
dayjs.extend(timezone)

const NEW_YORK = 'America/New_York'
const LONDON = 'Europe/London'
const SYDNEY = 'Australia/Sydney'
const SANTIAGO = 'America/Santiago'

const BOUNDARY_OFFSETS = Array.from({ length: 61 }, (_, index) => index - 30)

const WINDOWS = [
  { zone: NEW_YORK, anchor: '2021-03-14', label: 'New York spring forward' },
  { zone: NEW_YORK, anchor: '2021-11-07', label: 'New York fall back' },
  { zone: LONDON, anchor: '2021-03-28', label: 'London spring forward' },
  { zone: LONDON, anchor: '2021-10-31', label: 'London fall back' },
  { zone: SYDNEY, anchor: '2021-04-04', label: 'Sydney autumn fall back' },
  { zone: SYDNEY, anchor: '2021-10-03', label: 'Sydney spring forward' },
  { zone: SANTIAGO, anchor: '2021-04-04', label: 'Santiago autumn fall back' },
  { zone: SANTIAGO, anchor: '2021-09-05', label: 'Santiago spring forward' },
  { zone: NEW_YORK, anchor: '2022-12-31', label: 'New York year boundary' },
  { zone: LONDON, anchor: '2022-12-31', label: 'London year boundary' },
  { zone: SYDNEY, anchor: '2022-12-31', label: 'Sydney year boundary' },
  { zone: SANTIAGO, anchor: '2022-12-31', label: 'Santiago year boundary' }
]

const dateString = (anchor, offset) => dayjs.utc(`${anchor}T00:00:00.000Z`)
  .add(offset, 'day')
  .format('YYYY-MM-DD')

const nextDateString = date => dayjs.utc(`${date}T00:00:00.000Z`).add(1, 'day').format('YYYY-MM-DD')

const assertShiftMatchesWallClock = (zone, sourceDate, wallTime) => {
  const sourceWall = `${sourceDate} ${wallTime}`
  const targetDate = nextDateString(sourceDate)
  const targetWall = `${targetDate} ${wallTime}`
  const moved = dayjs.tz(sourceWall, zone).add(1, 'day')
  const expected = moment.tz(targetWall, zone)
  const reparsed = dayjs.tz(targetWall, zone)

  expect(moved.format('YYYY-MM-DD HH:mm:ss')).toBe(targetWall)
  expect(moved.utcOffset()).toBe(expected.utcOffset())
  expect(moved.valueOf()).toBe(expected.valueOf())
  expect(moved.format()).toBe(reparsed.format())
  expect(moved.valueOf()).toBe(reparsed.valueOf())
  expect(moved.$x.$timezone).toBe(zone)

  return moved
}

describe('whole-day shift DST boundary matrix', () => {
  WINDOWS.forEach((windowCase) => {
    it(`checks 61 dates around ${windowCase.label} (${windowCase.zone} ${windowCase.anchor})`, () => {
      let checked = 0
      BOUNDARY_OFFSETS.forEach((offset) => {
        const sourceDate = dateString(windowCase.anchor, offset)
        try {
          assertShiftMatchesWallClock(windowCase.zone, sourceDate, '12:00:00')
        } catch (error) {
          throw new Error(`${windowCase.zone} offset=${offset} source=${sourceDate}\n${error.message}`)
        }
        checked += 1
      })
      expect(checked).toBe(61)
    })
  })

  it('fixes the reported New York 2021-03-14 01:00 incident', () => {
    const original = dayjs.tz('2021-03-14 01:00', NEW_YORK)
    const moved = original.add(1, 'day')

    expect(original.format()).toBe('2021-03-14T01:00:00-05:00')
    expect(original.valueOf()).toBe(Date.UTC(2021, 2, 14, 6))
    expect(moved.format()).toBe('2021-03-15T01:00:00-04:00')
    expect(moved.utcOffset()).toBe(-240)
    expect(moved.valueOf()).toBe(Date.UTC(2021, 2, 15, 5))
    expect(moved.toISOString()).toBe('2021-03-15T05:00:00.000Z')
    expect(moved.valueOf()).toBe(dayjs.tz('2021-03-15 01:00', NEW_YORK).valueOf())
  })

  it('re-resolves London, Sydney and Santiago after their transitions', () => {
    const london = assertShiftMatchesWallClock(LONDON, '2021-10-30', '12:00:00')
    expect(london.utcOffset()).toBe(0)
    expect(london.toISOString()).toBe('2021-10-31T12:00:00.000Z')

    const sydney = assertShiftMatchesWallClock(SYDNEY, '2021-10-03', '01:00:00')
    expect(sydney.utcOffset()).toBe(660)
    expect(sydney.toISOString()).toBe('2021-10-03T14:00:00.000Z')

    const santiago = assertShiftMatchesWallClock(SANTIAGO, '2021-04-03', '12:00:00')
    expect(santiago.utcOffset()).toBe(-240)
    expect(santiago.toISOString()).toBe('2021-04-04T16:00:00.000Z')
  })

  it('keeps the same wall time when shifting repeatedly through a transition window', () => {
    let schedule = dayjs.tz('2021-03-12 01:00', NEW_YORK)
    const dates = []
    for (let day = 0; day < 10; day += 1) {
      dates.push(schedule.format('YYYY-MM-DD HH:mm'))
      schedule = schedule.add(1, 'day')
    }
    expect(dates).toEqual([
      '2021-03-12 01:00',
      '2021-03-13 01:00',
      '2021-03-14 01:00',
      '2021-03-15 01:00',
      '2021-03-16 01:00',
      '2021-03-17 01:00',
      '2021-03-18 01:00',
      '2021-03-19 01:00',
      '2021-03-20 01:00',
      '2021-03-21 01:00'
    ])
    expect(schedule.utcOffset()).toBe(-240)
  })
})

describe('offset-only instances without a zone name', () => {
  it('leaves a fixed-offset instance on the legacy add path', () => {
    const fixedOffset = dayjs('2021-03-14 01:00').utcOffset(-300, true)
    expect(fixedOffset.$x.$timezone).toBeUndefined()
    expect(fixedOffset.$offset).toBe(-300)

    const moved = fixedOffset.add(1, 'day')
    expect(moved.$x.$timezone).toBeUndefined()
    expect(moved.$offset).toBe(-300)
    expect(moved.format('YYYY-MM-DD HH:mm:ss')).toBe('2021-03-15 01:00:00')
  })

  it('leaves ordinary local instances on the legacy add path', () => {
    const local = dayjs('2021-03-14 01:00')
    const moved = local.add(1, 'day')
    expect(moved.$x.$timezone).toBeUndefined()
    expect(moved.format('YYYY-MM-DD HH:mm:ss')).toBe('2021-03-15 01:00:00')
  })
})
