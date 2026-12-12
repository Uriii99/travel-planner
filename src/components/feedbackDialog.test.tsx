// @vitest-environment jsdom
/** Issue #99 "Góp ý / Báo lỗi": the dialog, the account menu entry and the error screen. */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../lib/api';
import { FEEDBACK_DRAFT_KEY, logError, maskRoute } from '../lib/feedback';
import { APP_VERSION } from '../lib/version';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { useToast } from '../store/toast';
import { stubDialog, stubMatchMedia } from '../test/jsdom';
import { AccountMenu } from './AccountMenu';
import { AppErrorBoundary } from './AppErrorBoundary';
import { FeedbackDialog } from './FeedbackDialog';

beforeEach(() => {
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
        tech: expect.objectContaining({ online: true, sync: 'saved' }),
      }),
    );
    expect(onSent).toHaveBeenCalled();
    // Sent: the draft is gone.
    expect(localStorage.getItem(FEEDBACK_DRAFT_KEY)).toBeNull();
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
    openDialog();
    const toggle = screen.getByRole('button', { name: /Xem sẽ gửi gì/ });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const list = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    expect(list.textContent).toContain('/trip/…');
    expect(list.textContent).not.toContain('secret-trip-id');
    expect(within(list).getByText(APP_VERSION)).toBeDefined();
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
    [new ApiError(401, 'Unauthorized'), /đăng nhập lại để gửi/],
    [new ApiError(502, 'Feedback unavailable'), /Chưa gửi được/],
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

  it('not signed in: no report button (sending needs a session)', () => {
    useAuth.setState({ status: 'guest', user: null });
    crash();
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Báo lỗi này' })).toBeNull();
  });
});

describe('feedback helpers', () => {
  it('maskRoute hides the trip id only', () => {
    expect(maskRoute('/trip/abc-123')).toBe('/trip/…');
    expect(maskRoute('/')).toBe('/');
  });

  it('keeps the last 20 errors, newest last', async () => {
    const { recentErrors } = await import('../lib/feedback');
    for (let i = 0; i < 25; i++) logError(new Error(`e${i}`));
    const list = recentErrors();
    expect(list).toHaveLength(20);
    expect(list[19]).toMatch(/^Error: e24/);
  });
});
