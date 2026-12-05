import { BonusRareInfoMessageEvent, GetBonusRareInfoMessageComposer } from '@octane/renderer';
import { useEffect, useRef, useState } from 'react';
import { SendMessageComposer } from '../../api';
import { registerSharedHook, useSharedHook } from '../../state/useSharedHook';
import { useConnectionState, useMessageEvent } from '../events';

const BONUS_RARE_RETRY_MS = 1500;

export interface BonusRareInfo {
    productType: string;
    productClassId: number;
    totalCoinsForBonus: number;
    coinsStillRequiredToBuy: number;
}

/**
 * BonusRarePromoWidget: the bonus rare of the credits bonus bag (GetBonusRareInfo 957 ->
 * BonusRareInfo 1533). The server also pushes it after a purchase or a wired reward, so the bar
 * follows without asking again.
 */
const useBonusRareInfoState = () => {
    const [info, setInfo] = useState<BonusRareInfo | null>(null);
    const { authenticated } = useConnectionState();
    const requestTimer = useRef<number | undefined>(undefined);

    useMessageEvent<BonusRareInfoMessageEvent>(BonusRareInfoMessageEvent, (event) => {
        const parser = event.getParser();

        if (!parser) return;

        window.clearTimeout(requestTimer.current);
        setInfo({
            productType: parser.productType ?? '',
            productClassId: parser.productClassId ?? -1,
            totalCoinsForBonus: parser.totalCoinsForBonus ?? 0,
            coinsStillRequiredToBuy: parser.coinsStillRequiredToBuy ?? 0
        });
    });

    useEffect(() => {
        if (!authenticated) return;

        const request = () => SendMessageComposer(new GetBonusRareInfoMessageComposer());

        // Let the startup effects register their listeners and finish the StrictMode remount.
        requestTimer.current = window.setTimeout(() => {
            requestTimer.current = window.setTimeout(request, BONUS_RARE_RETRY_MS);
            request();
        }, 0);

        return () => window.clearTimeout(requestTimer.current);
    }, [authenticated]);

    return { info };
};

// Start with the session registry so the request does not wait for the landing slots.
registerSharedHook(useBonusRareInfoState);

export const useBonusRareInfo = () => useSharedHook(useBonusRareInfoState);
