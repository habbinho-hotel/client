import { RoomObjectCategory } from '@octane/api';
import { GetConfiguration } from '@octane/configuration';
import { GetEventDispatcher } from '@octane/events';
import { afterEach, describe, expect, it } from 'vitest';
import { RoomSessionManager } from '../../../session/src/RoomSessionManager';
import { CommunicationManager } from '../CommunicationManager';
import { GetCommunication } from '../GetCommunication';
import {
    FigureSetIdsMessageEvent,
    FurnitureAliasesComposer,
    FurnitureFloorAddEvent,
    FurnitureFloorRemoveEvent,
    FurnitureListComposer,
    FurnitureListEvent,
    FurniturePlaceComposer,
    PurchaseFromCatalogComposer,
    PurchaseOKMessageEvent,
    RedeemItemClothingComposer
} from '../messages';
import { readE2eEnvironment } from './e2eEnvironment';
import { waitFor } from './waitFor';

// Standard Polaris catalog offer for the Gatsby bundle and the figure set it unlocks.
const PAGE_ID = 201;
const OFFER_ID = 4685;
const FURNI_CLASS_ID = 6282;
const FIGURE_SET_ID = 3322;
const CLASSNAME = 'clothing_gatsby';

describe('Polaris clothing lifecycle', () =>
{
    let manager: CommunicationManager = null;

    afterEach(() =>
    {
        manager?.connection.dispose();
        manager?.dispose();
        GetEventDispatcher().removeAllListeners();
        GetConfiguration().resetConfiguration();
    });

    it('buys one clothing bundle and unlocks its figure set only when bound', async () =>
    {
        const environment = readE2eEnvironment(process.env);
        const configuration = GetConfiguration();
        configuration.resetConfiguration();
        configuration.setValue('socket.url', environment.wsUrl);
        configuration.setValue('sso.ticket', environment.ssoTicket);
        configuration.setValue('crypto.ws.enabled', false);
        configuration.setValue('system.pong.manually', false);

        manager = GetCommunication();
        (manager as unknown as { _machineIdPromise: Promise<string> })._machineIdPromise = Promise.resolve('IID-E2E-CLOTHING');
        const roomSessionManager = new RoomSessionManager();
        await roomSessionManager.init();

        const connection = manager.connection;
        const wardrobeUpdates: Array<{ ownedSets: number[]; boundNames: string[]; mappedName: string }> = [];
        const purchases: Array<{ offerId: number; price: number; productIds: number[] }> = [];
        const purchasedItemIds = new Set<number>();
        const placedItemIds = new Set<number>();
        const removedItemIds = new Set<number>();

        connection.addMessageEvent(new FigureSetIdsMessageEvent((event: FigureSetIdsMessageEvent) =>
        {
            const parser = event.getParser();
            wardrobeUpdates.push({
                ownedSets: parser.figureSetIds,
                boundNames: parser.boundsFurnitureNames,
                mappedName: parser.figureSetNameMap[FIGURE_SET_ID]
            });
        }));
        connection.addMessageEvent(new PurchaseOKMessageEvent((event: PurchaseOKMessageEvent) =>
        {
            const offer = event.getParser().offer;
            purchases.push({ offerId: offer.offerId, price: offer.priceCredits, productIds: offer.products.map(product => product.furniClassId) });
        }));
        connection.addMessageEvent(new FurnitureListEvent((event: FurnitureListEvent) =>
        {
            for(const item of event.getParser().fragment.values())
            {
                if(item.spriteId === FURNI_CLASS_ID) purchasedItemIds.add(item.itemId);
            }
        }));
        connection.addMessageEvent(new FurnitureFloorAddEvent((event: FurnitureFloorAddEvent) =>
        {
            placedItemIds.add(event.getParser().item.itemId);
        }));
        connection.addMessageEvent(new FurnitureFloorRemoveEvent((event: FurnitureFloorRemoveEvent) =>
        {
            removedItemIds.add(event.getParser().itemId);
        }));

        await manager.init();
        connection.ready();

        await waitFor(() => wardrobeUpdates.length > 0, { timeoutMs: 10000, description: 'initial wardrobe at login' });
        expect(wardrobeUpdates.at(-1).ownedSets).not.toContain(FIGURE_SET_ID);
        expect(wardrobeUpdates.at(-1).mappedName).toBe(CLASSNAME);

        expect(roomSessionManager.createSession(environment.roomId)).toBe(true);
        connection.send(new FurnitureAliasesComposer());
        await waitFor(async () =>
        {
            const response = await fetch(`${ environment.probeUrl }/room-state?userId=${ environment.userId }`);
            if(!response.ok) throw new Error(`Room-state probe failed with HTTP ${ response.status }`);

            return ((await response.json()) as { roomId: number }).roomId === environment.roomId;
        }, { timeoutMs: 10000, description: 'entry into the fixture room' });

        connection.send(new PurchaseFromCatalogComposer(PAGE_ID, OFFER_ID, '', 1));
        await waitFor(() => purchases.length > 0, { timeoutMs: 10000, description: 'catalog purchase confirmation' });
        expect(purchases).toEqual([ { offerId: OFFER_ID, price: 6, productIds: [ FURNI_CLASS_ID ] } ]);

        connection.send(new FurnitureListComposer());
        await waitFor(() => purchasedItemIds.size > 0, { timeoutMs: 10000, description: 'clothing bundle in refreshed inventory' });
        expect(purchasedItemIds.size).toBe(1);
        expect(wardrobeUpdates.at(-1).ownedSets).not.toContain(FIGURE_SET_ID);
        const [ itemId ] = purchasedItemIds;

        connection.send(new FurniturePlaceComposer(itemId, RoomObjectCategory.FLOOR, '', 5, 5, 2));
        await waitFor(() => placedItemIds.has(itemId), { timeoutMs: 10000, description: 'placement of the clothing bundle' });

        connection.send(new RedeemItemClothingComposer(itemId));
        await waitFor(() => removedItemIds.has(itemId) && wardrobeUpdates.at(-1).ownedSets.includes(FIGURE_SET_ID), {
            timeoutMs: 10000, description: 'bundle consumed and figure set granted'
        });
        expect(wardrobeUpdates.at(-1).boundNames).toContain(CLASSNAME);
        expect(wardrobeUpdates.at(-1).mappedName).toBe(CLASSNAME);
    });
});
