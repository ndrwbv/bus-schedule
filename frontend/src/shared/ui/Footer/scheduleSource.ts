/** Источники сентябрьского расписания. Ссылки на более поздние таблицы приходят из API. */
export const SCHEDULE_SOURCE_DATE = `1 сентября 2026`

export const SCHEDULE_SOURCE_IMAGES = [
	{ label: `Будни`, url: `/schedule/112s-weekdays-2026-09.jpg`, analyticsKey: `source:weekdays` },
	{ label: `Выходные`, url: `/schedule/112s-weekends-2026-09.jpg`, analyticsKey: `source:weekends` },
] as const
