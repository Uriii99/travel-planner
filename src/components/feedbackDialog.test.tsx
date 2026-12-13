// @vitest-environment jsdom
/** Issue #99 "Góp ý / Báo lỗi": the dialog, the account menu entry and the error screen. */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../lib/api';
import { errorLine, FEEDBACK_DRAFT_KEY, logError, maskRoute, recentErrors } from '../lib/feedback';
import { APP_VERSION } from '../lib/version';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { useToast } from '../store/toast';
import { stubDialog, stubMatchMedia } from '../test/jsdom';
import { AccountMenu } from './AccountMenu';
import { AppErrorBoundary } from './AppErrorBoundary';
import { SectionBoundary } from './SectionBoundary';
import { FeedbackDialog } from './FeedbackDialog';

// jsdom has no IndexedDB: "Thoát và xóa dữ liệu" deletes the trips there, irrelevant here.
vi.mock('idb-keyval', async (orig) => ({
  ...(await orig<typeof import('idb-keyval')>()),
  del: vi.fn(() => Promise.resolve()),
}));

// "Thoát và xóa dữ liệu" in another tab, flipped per test.
const wiped = vi.hoisted(() => ({ value: false }));
vi.mock('../lib/userKey', async (orig) => ({
  ...(await orig<typeof import('../lib/userKey')>()),
  localDataWiped: () => wiped.value,
}));

beforeEach(() => {
  wiped.value = false;
  stubMatchMedia(false);
  stubDialog();
  localStorage.clear();
  useToast.setState({ toast: null });
  useSync.setState({ online: true, indicator: 'saved' });
  useAuth.setState({
    status: 'authed',
    user: { id: 'u1', username: 'bob' },
    unreachable: false,
    serverError: false,
    expired: false,
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const field = () => screen.getByRole('textbox', { name: 'Mô tả' });
const sendBtn = () => screen.getByRole('button', { name: 'Gửi' });

function openDialog(props: Partial<Parameters<typeof FeedbackDialog>[0]> = {}) {
  const onSent = vi.fn();
  const onClose = vi.fn();
  render(<FeedbackDialog onSent={onSent} onClose={onClose} {...props} />);
  return { onSent, onClose };
}

describe('FeedbackDialog', () => {
  it('sends type, description, version and the technical details', async () => {
    const call = vi.spyOn(api, 'sendFeedback').mockResolvedValue({ ok: true });
    const { onSent } = openDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Góp ý' }));
    fireEvent.change(field(), { target: { value: 'Muốn chia tiền theo nhóm' } });
    await act(async () => fireEvent.click(sendBtn()));
    expect(call).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'idea',
        description: 'Muốn chia tiền theo nhóm',
        version: APP_VERSION,
        tech: expect.objectContaining({ online: true, sync: 'Đã lưu' }),
      }),
    );
    expect(onSent).toHaveBeenCalled();
    // Sent: the draft is gone.
    expect(localStorage.getItem(FEEDBACK_DRAFT_KEY)).toBeNull();
  });

  it('sends the errors logged while the dialog was open (read at the moment of sending)', async () => {
    const call = vi.spyOn(api, 'sendFeedback').mockResolvedValue({ ok: true });
    openDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Góp ý' }));
    act(() => logError(new Error('lỗi xảy ra sau khi mở')));
    fireEvent.change(field(), { target: { value: 'Muốn chia tiền theo nhóm' } });
    await act(async () => fireEvent.click(sendBtn()));
    expect(call).toHaveBeenCalledWith(
      expect.objectContaining({
        tech: expect.objectContaining({
          errors: expect.arrayContaining([expect.stringContaining('lỗi xảy ra sau khi mở')]),
        }),
      }),
    );
  });

  it('touch targets are 44 px below lg: the close button and the "Xem sẽ gửi gì" toggle', () => {
    openDialog();
    expect(screen.getByRole('button', { name: 'Đóng' }).className).toContain('max-lg:min-h-11');
    expect(screen.getByRole('button', { name: /Xem sẽ gửi gì/ }).className).toContain(
      'max-lg:min-h-11',
    );
  });

  it('a newer build waiting for this tab is reported as pendingUpdate: true', async () => {
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { getRegistration: () => Promise.resolve({ waiting: {} }) },
      configurable: true,
    });
    try {
      const call = vi.spyOn(api, 'sendFeedback').mockResolvedValue({ ok: true });
      openDialog();
      fireEvent.click(screen.getByRole('button', { name: 'Góp ý' }));
      fireEvent.change(field(), { target: { value: 'Muốn chia tiền theo nhóm' } });
      await act(async () => fireEvent.click(sendBtn()));
      expect(call).toHaveBeenCalledWith(
        expect.objectContaining({ tech: expect.objectContaining({ pendingUpdate: true }) }),
      );
    } finally {
      Reflect.deleteProperty(navigator, 'serviceWorker');
    }
  });

  it('a service worker that never answers does not hold the send up: after 1 s it counts as "no"', async () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { getRegistration: () => new Promise(() => {}) },
      configurable: true,
    });
    try {
      const call = vi.spyOn(api, 'sendFeedback').mockResolvedValue({ ok: true });
      openDialog();
      fireEvent.click(screen.getByRole('button', { name: 'Góp ý' }));
      fireEvent.change(field(), { target: { value: 'Muốn chia tiền theo nhóm' } });
      await act(async () => {
        fireEvent.click(sendBtn());
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(call).toHaveBeenCalledWith(
        expect.objectContaining({ tech: expect.objectContaining({ pendingUpdate: false }) }),
      );
    } finally {
      vi.useRealTimers();
      Reflect.deleteProperty(navigator, 'serviceWorker');
    }
  });

  it('"Báo lỗi" is picked by default and technical details are ticked', () => {
    openDialog();
    expect(screen.getByRole('button', { name: 'Báo lỗi' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(
      (screen.getByRole('checkbox', { name: /Kèm thông tin kỹ thuật/ }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });

  it('empty description: error under the field, focus there, nothing sent', async () => {
    const call = vi.spyOn(api, 'sendFeedback');
    openDialog();
    fireEvent.change(field(), { target: { value: '   ' } });
    await act(async () => fireEvent.click(sendBtn()));
    expect(call).not.toHaveBeenCalled();
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Viết vài chữ mô tả để gửi.')).toBeDefined();
    expect(document.activeElement).toBe(field());
  });

  it('counts characters and stops at 2000', () => {
    openDialog();
    expect(field().getAttribute('maxLength')).toBe('2000');
    fireEvent.change(field(), { target: { value: 'abc' } });
    expect(screen.getByText('3/2000')).toBeDefined();
  });

  it('unticked: only type, description and version go', async () => {
    const call = vi.spyOn(api, 'sendFeedback').mockResolvedValue({ ok: true });
    openDialog();
    fireEvent.click(screen.getByRole('checkbox', { name: /Kèm thông tin kỹ thuật/ }));
    fireEvent.change(field(), { target: { value: 'Lỗi' } });
    await act(async () => fireEvent.click(sendBtn()));
    expect(call.mock.calls[0]![0]).not.toHaveProperty('tech');
    expect(call.mock.calls[0]![0]).toHaveProperty('version', APP_VERSION);
  });

  it('"Xem sẽ gửi gì" lists the details, with the trip id masked', () => {
    history.replaceState(null, '', '/trip/secret-trip-id');
    logError(new Error('shown-in-preview'));
    openDialog();
    const toggle = screen.getByRole('button', { name: /Xem sẽ gửi gì/ });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const list = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    expect(list.textContent).toContain('/trip/…');
    expect(list.textContent).not.toContain('secret-trip-id');
    expect(within(list).getByText(APP_VERSION)).toBeDefined();
    // The error lines themselves are shown, not only how many.
    expect(list.textContent).toContain('Error: shown-in-preview');
    history.replaceState(null, '', '/');
  });

  it('offline: "Gửi" is disabled with the reason; the draft is kept', () => {
    useSync.setState({ online: false });
    const first = openDialog();
    fireEvent.change(field(), { target: { value: 'Viết khi mất mạng' } });
    expect((sendBtn() as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Cần mạng để gửi/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(first.onClose).toHaveBeenCalled();
    cleanup();
    openDialog();
    expect((field() as HTMLTextAreaElement).value).toBe('Viết khi mất mạng');
  });

  it.each([
    [new ApiError(429, 'Too many reports'), /5 báo cáo trong 1 giờ/],
    [new ApiError(502, 'Feedback unavailable'), /Chưa gửi được/],
    [new ApiError(503, 'Feedback unavailable'), /chưa được bật/],
    [new ApiError(504, 'Feedback maybe sent'), /có thể đã được gửi/],
    [new TypeError('Failed to fetch'), /Không kết nối được/],
  ])('a failed send says why and keeps the text (%s)', async (err, text) => {
    vi.spyOn(api, 'sendFeedback').mockRejectedValue(err);
    const { onSent } = openDialog();
    fireEvent.change(field(), { target: { value: 'Giữ nội dung này' } });
    await act(async () => fireEvent.click(sendBtn()));
    expect(screen.getByRole('alert').textContent).toMatch(text);
    expect(onSent).not.toHaveBeenCalled();
    expect((field() as HTMLTextAreaElement).value).toBe('Giữ nội dung này');
    expect((sendBtn() as HTMLButtonElement).disabled).toBe(false);
  });

  it('401 with an expired session: goes to auth (sign-in screen), the draft is kept', async () => {
    vi.spyOn(api, 'sendFeedback').mockRejectedValue(new ApiError(401, 'Unauthorized'));
    vi.spyOn(api, 'me').mockRejectedValue(new ApiError(401, 'Unauthorized'));
    const expire = vi.spyOn(useAuth.getState(), 'expire');
    openDialog();
    fireEvent.change(field(), { target: { value: 'Giữ lại' } });
    await act(async () => fireEvent.click(sendBtn()));
    expect(expire).toHaveBeenCalledTimes(1);
    expect(api.sendFeedback).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert').textContent).toMatch(/đăng nhập lại để gửi/);
    expect(localStorage.getItem(FEEDBACK_DRAFT_KEY)).toContain('Giữ lại');
  });

  it('401 after another tab rotated the cookie: sent again once, then it goes', async () => {
    const call = vi
      .spyOn(api, 'sendFeedback')
      .mockRejectedValueOnce(new ApiError(401, 'Unauthorized'))
      .mockResolvedValueOnce({ ok: true });
    vi.spyOn(api, 'me').mockResolvedValue({ user: { id: 'u1', username: 'bob' } } as never);
    const { onSent } = openDialog();
    fireEvent.change(field(), { target: { value: 'Thử lại' } });
    await act(async () => fireEvent.click(sendBtn()));
    expect(call).toHaveBeenCalledTimes(2);
    expect(onSent).toHaveBeenCalled();
  });

  it('401 again right after /me said the session is fine: "try later", not "sign in"', async () => {
    vi.spyOn(api, 'sendFeedback').mockRejectedValue(new ApiError(401, 'Unauthorized'));
    vi.spyOn(api, 'me').mockResolvedValue({ user: { id: 'u1', username: 'bob' } } as never);
    openDialog();
    fireEvent.change(field(), { target: { value: 'x' } });
    await act(async () => fireEvent.click(sendBtn()));
    expect(screen.getByRole('alert').textContent).toMatch(/Chưa gửi được/);
  });

  it('401, then /me fails: "try later", never "sign in again" (nothing to sign in to)', async () => {
    vi.spyOn(api, 'sendFeedback').mockRejectedValue(new ApiError(401, 'Unauthorized'));
    vi.spyOn(api, 'me').mockRejectedValue(new ApiError(503, 'Unavailable'));
    openDialog();
    fireEvent.change(field(), { target: { value: 'x' } });
    await act(async () => fireEvent.click(sendBtn()));
    expect(screen.getByRole('alert').textContent).toMatch(/Chưa gửi được/);
  });

  it('401, then the session check itself fails: no resend, no sign-out', async () => {
    const call = vi.spyOn(api, 'sendFeedback').mockRejectedValue(new ApiError(401, 'Unauthorized'));
    vi.spyOn(api, 'me').mockRejectedValue(new TypeError('Failed to fetch'));
    const expire = vi.spyOn(useAuth.getState(), 'expire');
    openDialog();
    fireEvent.change(field(), { target: { value: 'x' } });
    await act(async () => fireEvent.click(sendBtn()));
    expect(call).toHaveBeenCalledTimes(1);
    expect(expire).not.toHaveBeenCalled();
  });

  it('a wiped account (another tab): the open dialog never writes the draft back', async () => {
    openDialog();
    wiped.value = true;
    fireEvent.change(field(), { target: { value: 'sau khi xóa' } });
    expect(localStorage.getItem(FEEDBACK_DRAFT_KEY)).toBeNull();
  });

  it('the draft belongs to this account and goes with "Thoát và xóa dữ liệu"', async () => {
    expect(FEEDBACK_DRAFT_KEY).toMatch(/^travel-planner:feedback-draft:/);
    localStorage.setItem(FEEDBACK_DRAFT_KEY, JSON.stringify({ type: 'bug', description: 'x' }));
    vi.spyOn(api, 'logout').mockResolvedValue(undefined as never);
    vi.spyOn(console, 'error').mockImplementation(() => {}); // jsdom: no location.reload
    await act(async () => useAuth.getState().logout(true));
    expect(localStorage.getItem(FEEDBACK_DRAFT_KEY)).toBeNull();
  });

  it('while sending, Hủy / Esc / Đóng do not close (closing would not stop the report)', async () => {
    let resolve!: (v: { ok: true }) => void;
    vi.spyOn(api, 'sendFeedback').mockReturnValue(new Promise((r) => (resolve = r)));
    const { onClose, onSent } = openDialog();
    fireEvent.change(field(), { target: { value: 'Đang gửi' } });
    await act(async () => fireEvent.click(sendBtn()));
    const cancel = screen.getByRole('button', { name: 'Hủy' }) as HTMLButtonElement;
    expect(cancel.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => resolve({ ok: true }));
    expect(onSent).toHaveBeenCalled();
  });

  it('from a crash: the crash is not listed again among the recent errors', async () => {
    const call = vi.spyOn(api, 'sendFeedback').mockResolvedValue({ ok: true });
    logError(new Error('dup-crash'));
    const crash = recentErrors().at(-1)!;
    openDialog({ crash });
    await act(async () => fireEvent.click(sendBtn()));
    const sent = call.mock.calls[0]![0];
    expect(sent.crash).toBe(crash);
    expect(sent.tech?.errors).not.toContain(crash);
  });

  it('from a crash: type fixed to "Báo lỗi", description optional, crash attached', async () => {
    const call = vi.spyOn(api, 'sendFeedback').mockResolvedValue({ ok: true });
    openDialog({ crash: 'TypeError: boom' });
    expect(screen.queryByRole('button', { name: 'Góp ý' })).toBeNull();
    expect(screen.getByText(/TypeError: boom/)).toBeDefined();
    await act(async () => fireEvent.click(sendBtn()));
    expect(call).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'bug', description: '', crash: 'TypeError: boom' }),
    );
  });
});

describe('account menu entry', () => {
  it('"Góp ý / Báo lỗi" opens the dialog; sending shows the thanks toast', async () => {
    vi.spyOn(api, 'sendFeedback').mockResolvedValue({ ok: true });
    render(<AccountMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản bob' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Góp ý / Báo lỗi' }));
    screen.getByRole('dialog', { name: 'Góp ý / Báo lỗi' });
    fireEvent.change(field(), { target: { value: 'Ổn' } });
    await act(async () => fireEvent.click(sendBtn()));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(useToast.getState().toast?.message).toBe('Đã gửi, cảm ơn bạn!');
  });
});

describe('error screen entry', () => {
  function Boom(): never {
    throw new TypeError('kaboom');
  }
  const crash = () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <AppErrorBoundary>
        <Boom />
      </AppErrorBoundary>,
    );
  };

  it('a signed-in user can report the crash, and is thanked on the screen', async () => {
    const call = vi.spyOn(api, 'sendFeedback').mockResolvedValue({ ok: true });
    crash();
    fireEvent.click(screen.getByRole('button', { name: 'Báo lỗi này' }));
    screen.getByRole('dialog', { name: 'Báo lỗi' });
    await act(async () => fireEvent.click(sendBtn()));
    expect(call.mock.calls[0]![0].crash).toMatch(/^TypeError: kaboom/);
    expect(screen.getByText('Đã gửi báo cáo, cảm ơn bạn!')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Báo lỗi này' })).toBeNull();
  });

  it('a crash while sign-in is still pending: one /me for both, the button once it answers', async () => {
    useAuth.setState({ status: 'unknown', user: null });
    let answer!: (v: { user: { id: string; username: string } }) => void;
    const me = vi.spyOn(api, 'me').mockReturnValue(new Promise((r) => (answer = r)));
    void useAuth.getState().check(); // App's own check, still waiting
    crash();
    expect(screen.queryByRole('button', { name: 'Báo lỗi này' })).toBeNull();
    expect(me).toHaveBeenCalledTimes(1); // the error screen shares it, no second /me
    await act(async () => answer({ user: { id: 'u1', username: 'bob' } }));
    expect(screen.getByRole('button', { name: 'Báo lỗi này' })).toBeDefined();
  });

  it('after sending from the error screen, focus lands on the thanks, not on the page', async () => {
    vi.spyOn(api, 'sendFeedback').mockResolvedValue({ ok: true });
    crash();
    fireEvent.click(screen.getByRole('button', { name: 'Báo lỗi này' }));
    await act(async () => fireEvent.click(sendBtn()));
    expect(document.activeElement).toBe(screen.getByText('Đã gửi báo cáo, cảm ơn bạn!'));
  });

  it('session gone while reporting from the error screen: the dialog stays and says why', async () => {
    vi.spyOn(api, 'sendFeedback').mockRejectedValue(new ApiError(401, 'Unauthorized'));
    const me = vi.spyOn(api, 'me');
    crash();
    fireEvent.click(screen.getByRole('button', { name: 'Báo lỗi này' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'đang kéo thẻ' } });
    act(() => {
      useAuth.setState({ status: 'guest', user: null });
    });
    await act(async () => fireEvent.click(sendBtn()));
    expect(me).not.toHaveBeenCalled(); // no sign-in screen to send the user to from here
    expect(screen.getByRole('dialog', { name: 'Báo lỗi' })).toBeDefined();
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('đang kéo thẻ');
    expect(screen.getByText(/bấm Tải lại, đăng nhập/)).toBeDefined();
  });

  it('error screen: no promise that the text survives (no draft is kept there)', async () => {
    vi.spyOn(api, 'sendFeedback').mockRejectedValue(new ApiError(502, 'Feedback unavailable'));
    crash();
    fireEvent.click(screen.getByRole('button', { name: 'Báo lỗi này' }));
    await act(async () => fireEvent.click(sendBtn()));
    expect(screen.getByText(/Chưa gửi được/).textContent).not.toMatch(/vẫn được giữ/);
  });

  it('error screen: Gửi follows the browser online flag (sync may never have started)', () => {
    useSync.setState({ online: false });
    crash();
    fireEvent.click(screen.getByRole('button', { name: 'Báo lỗi này' }));
    expect((sendBtn() as HTMLButtonElement).disabled).toBe(false); // jsdom: navigator.onLine is true
  });

  it('an error that cannot even be read still leaves the screen up', () => {
    function Weird(): never {
      throw Object.create(null);
    }
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <AppErrorBoundary>
        <Weird />
      </AppErrorBoundary>,
    );
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeDefined();
    expect(errorLine(Object.create(null))).toBe('Lỗi không đọc được');
  });

  it('a crash on the very first render: the error screen asks who is signed in itself', async () => {
    useAuth.setState({ status: 'unknown', user: null });
    const me = vi.spyOn(api, 'me').mockResolvedValue({ user: { id: 'u1', username: 'bob' } });
    await act(async () => crash());
    expect(me).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Báo lỗi này' })).toBeDefined();
  });

  it('an error a section boundary catches is listed among the recent errors', () => {
    function Map(): never {
      throw new Error('map-chunk-failed');
    }
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <SectionBoundary label="bản đồ">
        <Map />
      </SectionBoundary>,
    );
    expect(recentErrors().at(-1)).toMatch(/^Error: map-chunk-failed/);
  });

  it('the report part failing never blanks the error screen', () => {
    crash();
    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(() => {
      throw new Error('browser quirk');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Báo lỗi này' }));
    expect(screen.getByText(/Chưa mở được phần báo lỗi/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeDefined();
  });

  it('not signed in: no report button (sending needs a session)', () => {
    useAuth.setState({ status: 'guest', user: null });
    crash();
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Báo lỗi này' })).toBeNull();
  });
});

describe('feedback helpers', () => {
  it('maskRoute says which screen, never which trip — mistyped links included', () => {
    expect(maskRoute('/trip/abc-123')).toBe('/trip/…');
    expect(maskRoute('/')).toBe('/');
    expect(maskRoute('//trip/Da-Lat-cuoi-tuan')).toBe('(trang không tồn tại)');
    expect(maskRoute('/trips/ten-chuyen-di')).toBe('(trang không tồn tại)');
  });

  it('errorLine: a real frame, never the header line even with an "@" in the message', () => {
    const e = new Error('user a@b.c not found');
    e.stack = 'Error: user a@b.c not found\n    at load (app.js:3:9)';
    expect(errorLine(e)).toBe('Error: user a@b.c not found · at load (app.js:3:9)');
    const ff = new Error('x');
    ff.stack = 'load@https://app.test/a.js:3:9\n';
    expect(errorLine(ff)).toBe('Error: x · load@https://app.test/a.js:3:9');
  });

  it('errorLine: a message line that looks like a frame is never taken as one (Chrome)', () => {
    const e = new Error('liên hệ\nat nguyen@mail.vn:2');
    e.stack = 'Error: liên hệ\nat nguyen@mail.vn:2\n    at load (app.js:3:9)';
    expect(errorLine(e)).toBe('Error: liên hệ\nat nguyen@mail.vn:2 · at load (app.js:3:9)');
  });

  it('errorLine: an apostrophe is not an opening quote — the data after it is still blanked', () => {
    const e = new Error("Couldn't parse 'Hà Nội – mã đặt ABC123'");
    e.stack = '';
    expect(errorLine(e)).toBe("Error: Couldn't parse '…'");
    const plain = new Error("Couldn't load");
    plain.stack = '';
    expect(errorLine(plain)).toBe("Error: Couldn't load");
  });

  it('errorLine: a subclass renamed after super() still has its message skipped (Chrome)', () => {
    class AppErr extends Error {
      constructor(m: string) {
        super(m);
        this.name = 'AppErr';
      }
    }
    const e = new AppErr('Lỗi lưu\nat Hà Nội cùng gia đình');
    e.stack = 'Error: Lỗi lưu\nat Hà Nội cùng gia đình\n    at save (app.js:9:1)';
    expect(errorLine(e)).toBe('AppErr: Lỗi lưu\nat Hà Nội cùng gia đình · at save (app.js:9:1)');
  });

  it('errorLine: a thrown {code, message} object keeps its message', () => {
    expect(errorLine({ code: 'E1', message: 'quota exceeded' })).toBe('Error: quota exceeded');
    expect(errorLine({ name: 'QuotaError', message: 'full' })).toBe('QuotaError: full');
  });

  it('errorLine: a thrown string gets no frame pointing into this module', () => {
    expect(errorLine('timeout')).toBe('Error: timeout');
  });

  it('errorLine blanks quoted text that may be data, keeps code identifiers', () => {
    const e = new SyntaxError(`Unexpected token 'a', "{"name":"Đà Lạt"}" is not valid JSON`);
    e.stack = '';
    expect(errorLine(e)).toBe(`SyntaxError: Unexpected token 'a', "…" is not valid JSON`);
    const t = new TypeError("Cannot read properties of undefined (reading 'title')");
    t.stack = '';
    expect(errorLine(t)).toContain("(reading 'title')");
    const n = new Error("Không tìm thấy 'Chuyến đi Huế'");
    n.stack = '';
    expect(errorLine(n)).toBe("Error: Không tìm thấy '…'");
  });

  it('keeps the last 20 errors, newest last', async () => {
    const { recentErrors } = await import('../lib/feedback');
    for (let i = 0; i < 25; i++) logError(new Error(`e${i}`));
    const list = recentErrors();
    expect(list).toHaveLength(20);
    expect(list[19]).toMatch(/^Error: e24/);
  });
});
