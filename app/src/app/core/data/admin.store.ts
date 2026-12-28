import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { createUser } from '../api/fn/users/create-user';
import { ListUsers$Params, listUsers } from '../api/fn/users/list-users';
import { setUserStatus } from '../api/fn/users/set-user-status';
import { AdminUser, UserInput, UserResults } from '../api/models';

export type { AdminUser, UserInput };
export type UserQuery = ListUsers$Params;

/** User management, for administrators. */
@Injectable({ providedIn: 'root' })
export class AdminStore {
  private readonly http = inject(HttpClient);

  users(query: UserQuery): Promise<UserResults> {
    return firstValueFrom(listUsers(this.http, '', query).pipe(map((r) => r.body)));
  }

  addUser(input: UserInput): Promise<AdminUser> {
    return firstValueFrom(createUser(this.http, '', { body: input }).pipe(map((r) => r.body)));
  }

  setStatus(id: string, status: AdminUser['status']): Promise<AdminUser> {
    return firstValueFrom(
      setUserStatus(this.http, '', { id, body: { status } }).pipe(map((r) => r.body)),
    );
  }
}
