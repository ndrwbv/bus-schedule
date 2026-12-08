export interface CircuitTable {
	id: string
	day: 'weekdays' | 'weekends'
	via: 'park' | 'lb'
	rows: { stop: string; direction: 'fromCity' | 'toCity'; times: (string | null)[] }[]
}
export interface CircuitSchedule {
	effectiveFrom: string
	source: string
	closedStops?: string[]
	notice?: { id: number; message: string }
	tables: CircuitTable[]
}

export interface ISchedule {
	circuits?: CircuitSchedule
	previousCircuits?: CircuitSchedule
	inSP: Record<number, Record<string, string[]>>
	out: Record<number, Record<string, string[]>>
	inLB: Record<number, Record<string, string[]>>
}
