import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { config } from '../config';
import type { AuthedRequest } from '../auth/session.guard';
import { SESSION_COOKIE } from '../auth/session-token';
import { AccountService } from './account.service';

@Controller('account')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get('export')
  async export(@Req() req: AuthedRequest, @Res() res: Response) {
    res.set({ 'content-type': 'application/json', 'content-disposition': `attachment; filename="autoapply-export-${new Date().toISOString().slice(0, 10)}.json"` });
    res.send(JSON.stringify(await this.account.export(req.user.id), null, 2));
  }

  @Post('delete')
  @HttpCode(200)
  async delete(@Req() req: AuthedRequest, @Body() body: { password?: unknown }, @Res({ passthrough: true }) res: Response) {
    const r = await this.account.delete(req.user.id, body?.password);
    res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', secure: config.COOKIE_SECURE, path: '/' });
    return r;
  }
}
