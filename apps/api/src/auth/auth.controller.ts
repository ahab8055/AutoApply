import { BadRequestException, Body, Controller, Get, HttpCode, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { loginSchema } from '@autoapply/shared';
import type { Request, Response } from 'express';
import { config } from '../config';
import { AuthService } from './auth.service';
import { Public } from './public.decorator';
import type { AuthedRequest } from './session.guard';
import { SESSION_COOKIE } from './session-token';

const cookieBase = { httpOnly: true, sameSite: 'lax', secure: config.COOKIE_SECURE, path: '/' } as const;

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Email and password required');
    const session = await this.auth.login(parsed.data.email, parsed.data.password);
    if (!session) throw new UnauthorizedException('Invalid email or password');
    res.cookie(SESSION_COOKIE, session.token, { ...cookieBase, expires: session.expiresAt });
    return { ok: true };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token === 'string') await this.auth.logout(token);
    res.clearCookie(SESSION_COOKIE, cookieBase);
    return { ok: true };
  }

  /** Shown once in /automation; the extension stores it and sends it as a bearer token. */
  @Post('extension-token')
  @HttpCode(200)
  extensionToken(@Req() req: AuthedRequest) {
    return this.auth.extensionToken(req.user.id);
  }

  @Get('me')
  me(@Req() req: AuthedRequest) {
    return { email: req.user.email };
  }
}
