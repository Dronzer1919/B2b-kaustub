import { TestBed } from '@angular/core/testing';
import { testProviders } from '../../../testing/providers';
import { mockServer } from '../../../testing/mock-server';
import { SessionStore } from '../../core/data/session.store';
import { SignInPage } from './sign-in.page';

const server = mockServer();

describe('SignInPage', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterAll(() => server.close());
  beforeEach(() => TestBed.configureTestingModule({ providers: testProviders }));

  async function submit(email: string, password: string) {
    const fixture = TestBed.createComponent(SignInPage);
    const page = fixture.componentInstance;
    page.form.setValue({ email, password });
    await page.submit();
    await fixture.whenStable();
    return page;
  }

  it('does not send a form that breaks the contract rules', async () => {
    const page = await submit('not-an-email', 'short');
    expect(page.errors().email).toBeTruthy();
    expect(page.errors().password).toBeTruthy();
    expect(TestBed.inject(SessionStore).user()).toBeNull();
  });

  it('shows the server message for wrong details, then signs in', async () => {
    const wrong = await submit('supplier@example.com', 'wrong-password');
    expect(wrong.failure()).toBe('Email or password is incorrect.');
    await submit('supplier@example.com', 'password123');
    expect(TestBed.inject(SessionStore).user()?.role).toBe('supplier');
  });
});
