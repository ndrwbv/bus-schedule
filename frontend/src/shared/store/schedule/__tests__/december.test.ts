import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { findLinkedLeg, getActiveStops, getScheduleTimes, getTrip } from '../../busStop/const/stops'
import { DirectionsNew, UserDirection } from '../../busStop/Stops'
import { getCircuitsForDate, getCircuitTrip } from '../circuitTrips'
import { CircuitSchedule, ISchedule } from '../ISchedule'

const readSchedule = (filename: string): CircuitSchedule =>
	JSON.parse(
		readFileSync(new URL(`../../../../../../backend/src/data/${filename}.json`, import.meta.url), `utf8`),
	) as CircuitSchedule

const circuits = readSchedule(`schedule-2026-12`)
const previousCircuits = readSchedule(`schedule-2026-11`)
const schedule: ISchedule = { inSP: {}, inLB: {}, out: {}, circuits, previousCircuits }

afterEach(() => vi.useRealTimers())

describe(`December 112С timetable`, () => {
	it(`selects the new tables at midnight in Tomsk and previews tomorrow from the previous date`, () => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date(`2026-12-07T16:59:59Z`))
		expect(getCircuitsForDate(schedule)).toBe(previousCircuits)
		expect(getCircuitsForDate(schedule, `2026-12-08`)).toBe(circuits)
		expect(getCircuitTrip(schedule, `3:0`, DirectionsNew.inLB)[0].time).toBe(`06:17`)
		vi.setSystemTime(new Date(`2026-12-07T17:00:00Z`))
		expect(getCircuitsForDate(schedule)).toBe(circuits)
		expect(getActiveStops(schedule, 2).some(stop => stop.label === `Анны Ахматовой`)).toBe(false)
		expect(getActiveStops(schedule, 6).some(stop => stop.label === `Анны Ахматовой`)).toBe(false)
	})

	it(`uses the published shortened departures and keeps the two legs of the trip linked`, () => {
		const departures = getScheduleTimes(schedule, UserDirection.fromCity, 2, `Лагерный Сад`, `2026-12-08`)
		expect(departures).toHaveLength(28)
		expect(departures.slice(0, 2).map(item => item.time)).toEqual([`05:47`, `06:12`])
		const weekend = getScheduleTimes(schedule, UserDirection.fromCity, 6, `Лагерный Сад`, `2026-12-12`)
		expect(weekend).toHaveLength(15)
		expect(weekend[0]).toMatchObject({ time: `06:17`, tripId: `dec-weekends-lb:0` })
		const trip = getTrip(schedule, weekend[0].direction, 6, 0, weekend[0].tripId)
		expect(trip[0].stop.label).toBe(`Лагерный Сад`)
		expect(trip[trip.length - 1].stop.label).toBe(`Cеребряный бор`)
		const next = findLinkedLeg(schedule, weekend[0], `next`)
		expect(next).toMatchObject({ direction: DirectionsNew.out, tripId: `dec-weekends-lb:0` })
		expect(getScheduleTimes(schedule, UserDirection.fromCity, 6, `Синее небо`, `2026-12-12`)).toEqual([])
		expect(getScheduleTimes(schedule, UserDirection.toCity, 6, `Синее небо`, `2026-12-12`)).toHaveLength(8)
	})

	it(`keeps each printed stop time in its trip, with the original repeated visits`, () => {
		expect(circuits.tables.map(table => table.rows[0].times.length)).toEqual([13, 15, 8, 7])
		for (const table of circuits.tables) {
			const direction = table.via === `park` ? DirectionsNew.inSP : DirectionsNew.inLB
			for (let column = 0; column < table.rows[0].times.length; column++) {
				const id = `${table.id}:${column}`
				const inbound = getCircuitTrip(schedule, id, direction).filter(row => !row.interpolated)
				const outbound = getCircuitTrip(schedule, id, DirectionsNew.out).filter(row => !row.interpolated)
				const shown = [...inbound, ...outbound.slice(1)].map(row => row.time)
				expect(shown).toEqual(table.rows.map(row => row.times[column]).filter(Boolean))
			}
		}
	})
})
