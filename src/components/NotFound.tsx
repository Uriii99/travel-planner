import { linkClick } from '../lib/router';

export function NotFound({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="font-medium">{message}</p>
      <a
        href="/"
        onClick={linkClick('/')}
        className="mt-3 inline-block text-brand-600 hover:underline"
      >
        Về danh sách chuyến đi
      </a>
    </div>
  );
}
