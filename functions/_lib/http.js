// Small shared helpers: JSON responses and one error type for all handlers.
export class HttpError extends Error {
  constructor(status, message, retryAfter) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter || null;
  }
}

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

// Wrap a handler so thrown HttpErrors become clean JSON errors.
export const guard = (fn) => async (ctx) => {
  try {
    return await fn(ctx);
  } catch (e) {
    if (e instanceof HttpError) {
      return json({ error: e.message }, e.status, e.retryAfter ? { 'retry-after': e.retryAfter } : {});
    }
    console.error(e);
    return json({ error: 'server error' }, 500);
  }
};
