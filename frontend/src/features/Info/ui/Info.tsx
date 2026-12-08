import React, { useState } from 'react'
import SVG from 'react-inlinesvg'
import { useSelector } from 'react-redux'
import { useGetFeaturesQuery } from 'shared/api/scheduleApi'
import { AndrewLytics } from 'shared/lib'
import { getCircuitsForDate } from 'shared/store/schedule/circuitTrips'
import { scheduleSelector, serviceDateSelector } from 'shared/store/schedule/scheduleSlice'
import { ContainerStyled } from 'shared/ui/common'

import InfoCloseCross from '../img/infoclosecross.svg'
import { useGetInfoQuery } from '../model/info'
import { IInfo } from '../types/IInfo'
import { InfoCloseButtonStyled, InfoLinkStyled, InfoTextStyled, InfoWrapperStyled } from './styled'

const InfoMessage: React.FC<{ info: IInfo; storageKey: string }> = ({ info, storageKey }) => {
	const { id, message, link } = info
	const [isHidden, setIsHidden] = useState(() => Number(localStorage.getItem(storageKey)) === id)

	const onLinkClick = (): void => {
		AndrewLytics(`infoBlockLinkClick`)
	}

	const onInfoCrossClick = (): void => {
		setIsHidden(true)
		if (id) localStorage.setItem(storageKey, String(id))

		AndrewLytics(`infoBlockHide`)
	}

	if (isHidden) return null

	return (
		<ContainerStyled>
			<InfoWrapperStyled>
				{link ? (
					<InfoLinkStyled href={link} target="_blank" rel="noreferrer" onClick={onLinkClick}>
						{message}
					</InfoLinkStyled>
				) : (
					<InfoTextStyled>{message}</InfoTextStyled>
				)}
				<InfoCloseButtonStyled
					data-testid="hide-btn"
					aria-label="Закрыть объявление"
					onClick={onInfoCrossClick}
				>
					<SVG className="closebutton" src={InfoCloseCross} aria-hidden="true" />
				</InfoCloseButtonStyled>
			</InfoWrapperStyled>
		</ContainerStyled>
	)
}

export const Info: React.FC = () => {
	const schedule = useSelector(scheduleSelector)
	const serviceDate = useSelector(serviceDateSelector)
	const { data: features } = useGetFeaturesQuery()
	const { data: infoMessage } = useGetInfoQuery()
	const circuits = getCircuitsForDate(schedule, serviceDate)
	const notice =
		circuits?.notice && features?.scheduleNotice !== false
			? { ...circuits.notice, link: circuits.source }
			: undefined
	const info = notice ?? infoMessage

	if (!info?.id || !info.message) return null

	const storageKey = notice ? `scheduleNoticeId` : `infoMessageId`

	return <InfoMessage key={`${storageKey}-${info.id}`} info={info} storageKey={storageKey} />
}
