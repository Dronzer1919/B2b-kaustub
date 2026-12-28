import { Body as Payload, Controller, Global, HttpCode, Module, Post } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { RouteConfig } from '@nestjs/platform-fastify';
import { ApiException, invalid } from '../common/errors.js';
import { Body, text } from '../common/input.js';
import { config } from '../config.js';
import { Db } from '../db/db.js';
import { ApplicationsController } from './applications.controller.js';
import { AuthGuard, USER_COLUMNS, User, publicUser } from './auth.guard.js';
import { hashPassword, passwordMatches } from './passwords.js';
import { UsersController } from './users.controller.js';

const limited = { rateLimit: { max: config.authRateLimit, timeWindow: '1 minute' } };

@Controller('api')
class AuthController {
  constructor(
    private readonly db: Db,
    private readonly jwt: JwtService,
  ) {}

  private async session(user: User) {
    return { token: await this.jwt.signAsync({ sub: user.id }), user: publicUser(user) };
  }

  @Post('session')
  @RouteConfig(limited)
  @HttpCode(200)
  async signIn(@Payload() body: Body) {
    const user = await this.db.one<User & { hash: string; status: string }>(
      `SELECT ${USER_COLUMNS}, status, password_hash AS hash FROM users WHERE lower(email) = lower($1)`,
      [text(body, 'email', 200)],
    );
    const password = typeof body?.['password'] === 'string' ? body['password'] : '';
    if (!user || !(await passwordMatches(password, user.hash)))
      throw new ApiException(401, 'bad_credentials', 'Email or password is incorrect.');
    // Said only after the password matched, so it reveals nothing to a stranger.
    if (user.status !== 'active')
      throw new ApiException(403, 'suspended', 'This account is suspended.');
    return this.session(user);
  }

  /** Open registration creates buyers only. */
  @Post('users')
  @RouteConfig(limited)
  async register(@Payload() body: Body) {
    const name = text(body, 'name', 100);
    const company = text(body, 'company', 100);
    const email = text(body, 'email', 200);
    const password = typeof body?.['password'] === 'string' ? body['password'] : '';
    const fields: Record<string, string> = {};
    if (name.length < 2) fields['name'] = 'Enter your name.';
    if (company.length < 2) fields['company'] = 'Enter your company.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fields['email'] = 'Enter a valid email.';
    if (password.length < 8 || password.length > 200)
      fields['password'] = 'Use at least 8 characters.';
    if (Object.keys(fields).length) throw invalid('Check the highlighted fields.', fields);

    const user = await this.db.one<User>(
      `INSERT INTO users (id, email, password_hash, name, company, role)
       VALUES ($1, $2, $3, $4, $5, 'buyer')
       ON CONFLICT DO NOTHING RETURNING ${USER_COLUMNS}`,
      [await this.db.id('u'), email, await hashPassword(password), name, company],
    );
    if (!user)
      throw invalid('Check the highlighted fields.', {
        email: 'This email is already registered.',
      });
    return this.session(user);
  }
}

@Global()
@Module({
  imports: [JwtModule.register({ secret: config.jwtSecret, signOptions: { expiresIn: '8h' } })],
  controllers: [AuthController, UsersController, ApplicationsController],
  providers: [AuthGuard],
  exports: [AuthGuard, JwtModule],
})
export class AuthModule {}
