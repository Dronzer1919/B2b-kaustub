export interface MockRequest {
  method: string;
  url: string;
  authorization?: string | null;
  body?: unknown;
}

export function createMockApi(options?: { demo?: boolean }): (request: MockRequest) => { status: number; body: unknown };
