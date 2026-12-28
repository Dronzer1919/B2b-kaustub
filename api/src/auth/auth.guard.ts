import { CanActivate, ExecutionContext, Injectable, createParamDecorator } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiException } from '../common/errors.js';
import { Db } from '../db/db.js';

export interface User {
  id: string;
  name: string;
  email: string;
  company: string;
  role: 'buyer' | 'supplier' | 'admin';
  supplierId?: string;
}

export const USER_COLUMNS = `id, name, email, company, role, supplier_id AS "supplierId"`;

export const publicUser = ({ supplierId, ...user }: User): User => ({
  id: user.id,
  name: user.name,
  email: user.email,
  company: user.company,
  role: user.role,
  ...(supplierId ? { supplierId } : {}),
});

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly db: Db,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1];
    const id = token
      ? await this.jwt.verifyAsync<{ sub: string }>(token).then(
          (claims) => claims.sub,
          () => null,
        )
      : null;
    // The role is read from the database, so a change takes effect at once.
    const user = id
      ? await this.db.one<User>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1 AND status = 'active'`, [id])
      : undefined;
    if (!user) throw new ApiException(401, 'unauthenticated', 'Sign in to continue.');
    request.user = user;
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): User => context.switchToHttp().getRequest().user,
);
