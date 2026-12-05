import { LegacyDataType, RoomObjectVariable } from '@octane/api';
import { EventDispatcher, RoomObjectSamplePlaybackEvent } from '@octane/events';
import { describe, expect, it } from 'vitest';
import { ObjectDataUpdateMessage } from '../../../messages';
import { RoomObject } from '../../RoomObject';
import { FurnitureSoundBlockLogic } from './FurnitureSoundBlockLogic';

describe('FurnitureSoundBlockLogic', () =>
{
    it('plays the same sound on every use of a single-state block', () =>
    {
        const sampleId = 35;
        const object = new RoomObject(1, 1, 'sfx_bass1');
        object.model.setValue(RoomObjectVariable.FURNITURE_REAL_ROOM_OBJECT, 1);

        const events = new EventDispatcher();
        const samples: number[] = [];
        events.addEventListener<RoomObjectSamplePlaybackEvent>(RoomObjectSamplePlaybackEvent.PLAY_SAMPLE, event => samples.push(event.sampleId));

        const soundBlock = new FurnitureSoundBlockLogic();
        soundBlock.eventDispatcher = events;
        object.setLogic(soundBlock);
        soundBlock.initialize({ logic: { soundSample: { id: sampleId, noPitch: false } } });

        soundBlock.processUpdateMessage(new ObjectDataUpdateMessage(0, new LegacyDataType()));
        expect(samples).toEqual([]);

        soundBlock.processUpdateMessage(new ObjectDataUpdateMessage(0, new LegacyDataType()));
        soundBlock.processUpdateMessage(new ObjectDataUpdateMessage(0, new LegacyDataType()));
        expect(samples).toEqual([ sampleId, sampleId ]);
    });
});
