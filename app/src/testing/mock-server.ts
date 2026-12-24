import { http, HttpResponse, JsonBodyType } from 'msw';
import { setupServer } from 'msw/node';
import { createMockApi } from '../../tools/mock/api.mjs';

/** MSW server answering from the same mock as the local server. */
export function mockServer() {
  const api = createMockApi();
  return setupServer(
    http.all('*/api/*', async ({ request }) => {
      const result = api({
        method: request.method,
        url: request.url,
        authorization: request.headers.get('authorization'),
        body: request.method === 'GET' ? null : await request.json(),
      });
      return HttpResponse.json(result.body as JsonBodyType, { status: result.status });
    }),
  );
}
