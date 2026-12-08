import { useSelector } from 'react-redux'
import { COPYRIGHT } from 'shared/common'
import { AndrewLytics } from 'shared/lib'
import { getCircuitsForDate } from 'shared/store/schedule/circuitTrips'
import { scheduleSelector, serviceDateSelector } from 'shared/store/schedule/scheduleSlice'

import { ContainerStyled, GrayTextStyled } from '../common'
import { SCHEDULE_SOURCE_DATE, SCHEDULE_SOURCE_IMAGES } from './scheduleSource'
import { FooterStyled, SourceLinksStyled, SourceLinkStyled } from './styled'

export const Footer: React.FC = () => {
	const schedule = useSelector(scheduleSelector)
	const date = useSelector(serviceDateSelector)
	const circuits = getCircuitsForDate(schedule, date)
	const effectiveDate =
		circuits &&
		new Intl.DateTimeFormat(`ru-RU`, { day: `numeric`, month: `long`, year: `numeric`, timeZone: `UTC` }).format(
			new Date(circuits.effectiveFrom),
		)

	return (
		<FooterStyled>
			<ContainerStyled>
				<div>
					<GrayTextStyled>
						{effectiveDate
							? `Расписание с ${effectiveDate}`
							: `Расписание от перевозчика (${SCHEDULE_SOURCE_DATE}). Первоисточник:`}
					</GrayTextStyled>

					<SourceLinksStyled>
						{!circuits &&
							SCHEDULE_SOURCE_IMAGES.map(image => (
								<SourceLinkStyled
									key={image.url}
									href={image.url}
									target="_blank"
									rel="noreferrer"
									onClick={() => AndrewLytics(image.analyticsKey)}
								>
									{image.label}
								</SourceLinkStyled>
							))}
						{circuits && (
							<SourceLinkStyled
								href={circuits.source}
								target="_blank"
								rel="noreferrer"
								onClick={() => AndrewLytics(`source:carrier`)}
							>
								Таблицы перевозчика
							</SourceLinkStyled>
						)}
					</SourceLinksStyled>

					<GrayTextStyled>
						Промежуточные остановки, которых нет в расписании перевозчика, рассчитываются приблизительно —
						по времени соседних остановок.
					</GrayTextStyled>

					<GrayTextStyled>{COPYRIGHT}</GrayTextStyled>
					<GrayTextStyled>v{__APP_VERSION__}</GrayTextStyled>
				</div>
			</ContainerStyled>
		</FooterStyled>
	)
}
