import { GetBonusRareInfoMessageComposer, GetCommunication, OctaneEventType } from '@octane/renderer';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { ReactNode, StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BonusRareInfoMessageEvent, mockEventDispatcher } from '../../octane-renderer.mock';
import { SharedHookRegistry } from '../../state/useSharedHook';
import { useBonusRareInfo } from './useBonusRareInfo';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock('../../api', () => ({ SendMessageComposer: send }));

const info = { productType: 'bonusbag20_2', productClassId: 11043, totalCoinsForBonus: 100, coinsStillRequiredToBuy: 100 };
const communication = GetCommunication();

const reply = (data = info) => {
    const event = new BonusRareInfoMessageEvent();
    vi.spyOn(event, 'getParser').mockReturnValue(data);
    mockEventDispatcher.dispatchEvent(event);
};

const Wrapper = ({ children }: { children: ReactNode }) => (
    <StrictMode>
        <SharedHookRegistry>{children}</SharedHookRegistry>
    </StrictMode>
);

const RemainingCredits = () => <span>{useBonusRareInfo().info?.coinsStillRequiredToBuy ?? 'pending'}</span>;

describe('bonus rare request', () => {
    let authenticated: boolean;

    beforeEach(() => {
        vi.useFakeTimers();
        send.mockClear();
        authenticated = true;
        vi.mocked(GetCommunication).mockReturnValue({
            ...communication,
            connection: {
                ...communication.connection,
                get connectionState() {
                    return { ...communication.connection.connectionState, authenticated };
                }
            }
        } as ReturnType<typeof GetCommunication>);
    });

    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    it('retries a dropped login request once', () => {
        const { result } = renderHook(useBonusRareInfo, { wrapper: Wrapper });
        act(() => vi.advanceTimersByTime(0));
        expect(send).toHaveBeenCalledTimes(1);
        expect(send).toHaveBeenCalledWith(expect.any(GetBonusRareInfoMessageComposer));
        act(() => vi.advanceTimersByTime(1500));
        expect(send).toHaveBeenCalledTimes(2);

        act(() => reply());
        expect(result.current.info).toEqual(info);
        act(() => vi.runAllTimers());
        expect(send).toHaveBeenCalledTimes(2);
    });

    it('fetches before the slot mounts, cancels the retry after a reply, and retains later pushes', () => {
        const { rerender } = render(<Wrapper>{null}</Wrapper>);
        act(() => vi.advanceTimersByTime(0));
        expect(send).toHaveBeenCalledTimes(1);

        act(() => reply());
        rerender(
            <Wrapper>
                <RemainingCredits />
            </Wrapper>
        );
        expect(screen.getByText('100')).toBeInTheDocument();

        rerender(<Wrapper>{null}</Wrapper>);
        act(() => reply({ ...info, coinsStillRequiredToBuy: 40 }));
        rerender(
            <Wrapper>
                <RemainingCredits />
            </Wrapper>
        );
        expect(screen.getByText('40')).toBeInTheDocument();

        act(() => vi.runAllTimers());
        expect(send).toHaveBeenCalledTimes(1);
    });

    it('waits for authentication and fetches again after a reconnect', () => {
        const changeAuthentication = (value: boolean) =>
            act(() => {
                authenticated = value;
                mockEventDispatcher.dispatchEvent({ type: OctaneEventType.CONNECTION_STATE_CHANGED });
            });

        authenticated = false;
        render(<Wrapper>{null}</Wrapper>);
        act(() => vi.runAllTimers());
        expect(send).not.toHaveBeenCalled();

        changeAuthentication(true);
        act(() => vi.advanceTimersByTime(0));
        expect(send).toHaveBeenCalledTimes(1);

        changeAuthentication(false);
        act(() => vi.runAllTimers());
        expect(send).toHaveBeenCalledTimes(1);

        changeAuthentication(true);
        act(() => vi.advanceTimersByTime(0));
        expect(send).toHaveBeenCalledTimes(2);
    });
});
