import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthService, type SessionUser } from './auth.service';
import { IS_PUBLIC } from './public.decorator';
import { SESSION_COOKIE } from './session-token';

export type AuthedRequest = Request & { user: SessionUser };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    // extension (ADR 0014) sends its long-lived session token as a bearer header; web uses the cookie
    const bearer = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
    const token: unknown = bearer ?? req.cookies?.[SESSION_COOKIE];
    const user = typeof token === 'string' ? await this.auth.validate(token) : null;
    if (!user) throw new UnauthorizedException();
    req.user = user;
    return true;
  }
}
